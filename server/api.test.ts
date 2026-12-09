import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { app, db } from "../index.js";
import http from "node:http";
import type { AddressInfo } from "node:net";

let server: http.Server;
let baseUrl = "";
before(async () => {
  server = app.listen(0);
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});
after(() => {
  server.close();
  db.close();
});

test("health endpoint returns ok", async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  const body = await response.json() as { status: string };
  assert.equal(body.status, "ok");
});

test("task can be created and completed for points", async () => {
  const beforeProfile = await (await fetch(`${baseUrl}/api/profile`)).json() as { points: number };
  const create = await fetch(`${baseUrl}/api/tasks`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "Test mission", category: "QA", reward: 20 }),
  });
  assert.equal(create.status, 201);
  const task = await create.json() as { id: number };
  const complete = await fetch(`${baseUrl}/api/tasks/${task.id}/complete`, { method: "POST" });
  assert.equal(complete.status, 200);
  const result = await complete.json() as { earned: number; profile: { points: number } };
  assert.equal(result.earned, 20);
  assert.equal(result.profile.points, beforeProfile.points + 20);
});
