FROM node:22-bookworm-slim
WORKDIR /app
COPY server/package.json ./
RUN npm install --include=dev
COPY server ./
ENV NODE_ENV=production
ENV PORT=3000
ENV DATABASE_PATH=/data/purronaut.db
RUN mkdir -p /data
EXPOSE 3000
VOLUME ["/data"]
CMD ["npm", "start"]
