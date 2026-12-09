FROM node:22-bookworm-slim
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.25.0 --activate
COPY server/package.json ./
RUN pnpm install
COPY server ./
ENV NODE_ENV=production
ENV PORT=3000
ENV DATABASE_PATH=/data/purronaut.db
RUN mkdir -p /data
EXPOSE 3000
VOLUME ["/data"]
CMD ["pnpm", "start"]
