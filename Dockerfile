FROM node:22-bookworm-slim
WORKDIR /app

# Install frontend dependencies and build the Expo web client.
COPY package.json ./
RUN npm install --include=dev
COPY App.tsx index.ts app.json tsconfig.json ./
COPY assets ./assets
RUN npx expo export --platform web

# Install backend dependencies separately so better-sqlite3 builds with npm.
COPY server/package.json ./server/package.json
RUN cd server && npm install --include=dev
COPY server ./server

ENV NODE_ENV=production
ENV PORT=3000
ENV DATABASE_PATH=/data/purronaut.db
RUN mkdir -p /data
EXPOSE 3000
VOLUME ["/data"]
CMD ["npm", "--prefix", "server", "start"]
