FROM node:22-slim AS builder
WORKDIR /app

COPY webapp/package*.json ./webapp/
COPY server/package*.json ./server/
RUN npm --prefix webapp ci && npm --prefix server ci

COPY webapp ./webapp
COPY server ./server
RUN npm --prefix webapp run build && npm --prefix server run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    fonts-liberation \
    fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

COPY server/package*.json ./server/
RUN npm --prefix server ci --omit=dev

COPY --from=builder /app/webapp/dist ./webapp/dist
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/server/assets ./server/assets
COPY welcome_video_hd.mp4 ./welcome_video_hd.mp4
RUN mkdir -p /app/server/data

WORKDIR /app/server
EXPOSE 3000
CMD ["node", "dist/index.js"]
