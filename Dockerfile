# Everything Discord Bot — cloud image (Railway, Render, Fly.io, any Docker host).
#
# Includes ffmpeg and yt-dlp so music playback works, builds the TypeScript
# once, and keeps SQLite in /app/data so it survives restarts when that
# directory is mounted as a volume.
#
#   docker build -t everything-discord-bot .
#   docker run -d --name ebot -p 3000:3000 \
#     -e DISCORD_TOKEN=... -e DISCORD_CLIENT_ID=... \
#     -v ebot-data:/app/data everything-discord-bot

# ── Build stage ─────────────────────────────────────────────────────────────
FROM node:24-bookworm-slim AS build
WORKDIR /app

# Toolchain for native modules (better-sqlite3) if no prebuilt binary matches.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ ca-certificates \
 && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# ── Runtime stage ───────────────────────────────────────────────────────────
FROM node:24-bookworm-slim AS runtime

ENV NODE_ENV=production \
    DASHBOARD_OPEN=false \
    DASHBOARD_HOST=0.0.0.0 \
    PORT=3000 \
    DATABASE_URL=/app/data/everything-discord-bot.db

# ffmpeg decodes audio; yt-dlp resolves the source.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg python3 python3-pip ca-certificates \
 && pip3 install --break-system-packages --no-cache-dir -U yt-dlp \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
RUN npm prune --omit=dev

COPY --from=build /app/dist ./dist
COPY LICENSE NOTICE README.md ./

RUN mkdir -p /app/data && chown -R node:node /app
USER node
VOLUME ["/app/data"]
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/status').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/index.js"]
