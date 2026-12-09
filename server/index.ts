import cors from "cors";
import Database from "better-sqlite3";
import express from "express";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const filePath = fileURLToPath(import.meta.url);
const databasePath = process.env.DATABASE_PATH ?? path.join(path.dirname(filePath), "data", "purronaut.db");
fs.mkdirSync(path.dirname(databasePath), { recursive: true });
const db = new Database(databasePath);
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS profiles (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    nickname TEXT NOT NULL,
    points INTEGER NOT NULL DEFAULT 0,
    level INTEGER NOT NULL DEFAULT 1,
    streak INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    reward INTEGER NOT NULL DEFAULT 10,
    done INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TEXT
  );
  CREATE TABLE IF NOT EXISTS rewards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    required_level INTEGER NOT NULL,
    emoji TEXT NOT NULL
  );
`);

const seedProfile = db.prepare("INSERT OR IGNORE INTO profiles (id, nickname) VALUES (1, ?)");
seedProfile.run(process.env.PURRONAUT_NICKNAME ?? "Cosmo Captain");
const rewardCount = db.prepare("SELECT COUNT(*) as count FROM rewards").get() as { count: number };
if (rewardCount.count === 0) {
  const insertReward = db.prepare("INSERT INTO rewards (title, description, required_level, emoji) VALUES (?, ?, ?, ?)");
  const seed = db.transaction(() => {
    insertReward.run("Moon Boots", "Первые шаги по лунной поверхности", 1, "🥾");
    insertReward.run("Nebula Window", "Окно в новую галактику", 2, "🪟");
    insertReward.run("Jetpack", "Ускоритель для больших планов", 3, "🚀");
    insertReward.run("Captain Badge", "Знак настоящего командора", 5, "🎖️");
  });
  seed();
}

const app = express();
app.use(cors());
app.use(express.json());

function profile() {
  return db.prepare("SELECT id, nickname, points, level, streak FROM profiles WHERE id = 1").get();
}
function levelForPoints(points: number) {
  return Math.max(1, Math.floor(points / 100) + 1);
}

app.get("/api/health", (_req, res) => res.json({ status: "ok", service: "purronaut-server" }));
app.get("/api/profile", (_req, res) => res.json(profile()));
app.patch("/api/profile", (req, res) => {
  const nickname = String(req.body?.nickname ?? "").trim().slice(0, 32);
  if (!nickname) return res.status(400).json({ error: "nickname is required" });
  db.prepare("UPDATE profiles SET nickname = ? WHERE id = 1").run(nickname);
  return res.json(profile());
});

app.get("/api/tasks", (_req, res) => {
  const rows = db.prepare("SELECT id, title, category, reward, done, created_at as createdAt, completed_at as completedAt FROM tasks ORDER BY done ASC, id DESC").all();
  res.json(rows);
});
app.post("/api/tasks", (req, res) => {
  const title = String(req.body?.title ?? "").trim().slice(0, 80);
  const category = String(req.body?.category ?? "Personal").trim().slice(0, 30) || "Personal";
  const reward = Math.min(50, Math.max(5, Number(req.body?.reward ?? 10)));
  if (!title) return res.status(400).json({ error: "title is required" });
  const result = db.prepare("INSERT INTO tasks (title, category, reward) VALUES (?, ?, ?)").run(title, category, reward);
  return res.status(201).json(db.prepare("SELECT id, title, category, reward, done FROM tasks WHERE id = ?").get(result.lastInsertRowid));
});
app.post("/api/tasks/:id/complete", (req, res) => {
  const id = Number(req.params.id);
  const task = db.prepare("SELECT id, reward, done FROM tasks WHERE id = ?").get(id) as { id: number; reward: number; done: number } | undefined;
  if (!task) return res.status(404).json({ error: "task not found" });
  if (task.done) return res.json({ task, profile: profile(), earned: 0 });
  const complete = db.transaction(() => {
    db.prepare("UPDATE tasks SET done = 1, completed_at = CURRENT_TIMESTAMP WHERE id = ?").run(id);
    const current = profile() as { points: number; level: number; streak: number };
    const points = current.points + task.reward;
    db.prepare("UPDATE profiles SET points = ?, level = ?, streak = streak + 1 WHERE id = 1").run(points, levelForPoints(points));
  });
  complete();
  return res.json({ task: db.prepare("SELECT id, title, category, reward, done FROM tasks WHERE id = ?").get(id), profile: profile(), earned: task.reward });
});
app.delete("/api/tasks/:id", (req, res) => {
  const result = db.prepare("DELETE FROM tasks WHERE id = ?").run(Number(req.params.id));
  if (!result.changes) return res.status(404).json({ error: "task not found" });
  return res.status(204).send();
});

app.get("/api/rewards", (_req, res) => {
  const current = profile() as { level: number };
  const rows = db.prepare("SELECT id, title, description, required_level as requiredLevel, emoji FROM rewards ORDER BY required_level ASC").all() as Array<{ requiredLevel: number }>;
  res.json(rows.map(reward => ({ ...reward, unlocked: current.level >= reward.requiredLevel })));
});

const webDirectory = path.join(path.dirname(filePath), "..", "dist");
app.use(express.static(webDirectory));
app.get("*", (_req, res, next) => {
  if (_req.path.startsWith("/api/")) return next();
  return res.sendFile(path.join(webDirectory, "index.html"));
});

const port = Number(process.env.PORT ?? 3000);
if (process.env.NODE_ENV !== "test") {
  app.listen(port, "0.0.0.0", () => console.log(`Purronaut API listening on ${port}`));
}

export { app, db };
