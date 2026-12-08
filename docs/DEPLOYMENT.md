# Deployment

Everything Discord Bot is one Node.js process plus a SQLite file. A small VPS (1 vCPU, 1 GB RAM) is plenty for a normal community server.

## Before you start

- Node.js 22.12+ (Node 24 recommended)
- `ffmpeg` and `yt-dlp` for music
- A bot token and application ID
- A folder that persists, e.g. `/opt/everything-discord-bot`

## Option A — VPS with systemd (recommended)

```bash
sudo apt update
sudo apt install -y git build-essential python3 python3-pip ffmpeg
sudo pip3 install -U yt-dlp     # or use the official yt-dlp binary

sudo useradd --system --create-home --shell /usr/sbin/nologin everything-discord-bot
sudo mkdir -p /opt/everything-discord-bot
sudo chown everything-discord-bot:everything-discord-bot /opt/everything-discord-bot
sudo -u everything-discord-bot git clone <your-repo> /opt/everything-discord-bot
cd /opt/everything-discord-bot

sudo -u everything-discord-bot npm ci
sudo -u everything-discord-bot cp .env.example .env
sudo -u everything-discord-bot nano .env       # add the token, client id, optional Gemini key
sudo -u everything-discord-bot npm run migrate
sudo -u everything-discord-bot npm run build
sudo -u everything-discord-bot npm run register
```

Create `/etc/systemd/system/everything-discord-bot.service`:

```ini
[Unit]
Description=Everything Discord Bot
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=everything-discord-bot
WorkingDirectory=/opt/everything-discord-bot
EnvironmentFile=/opt/everything-discord-bot/.env
ExecStart=/usr/bin/node dist/index.js
Restart=on-failure
RestartSec=5
# Keep private data private
UMask=0077

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now everything-discord-bot
sudo systemctl status everything-discord-bot
sudo journalctl -u everything-discord-bot -f
```

### Dashboard and health endpoint

With `PORT=3000`, the process serves a web dashboard on `/` plus:

- `GET /health` — `200` when the gateway is ready, `503` while starting or unconfigured.
- `GET /status` — JSON with guild count, command count, memory and uptime.

On a server, keep `DASHBOARD_HOST=127.0.0.1` and reach it through an SSH tunnel:

```bash
ssh -L 3000:127.0.0.1:3000 everything-discord-bot@your-server
# then open http://localhost:3000 on your own machine
```

To expose it deliberately, set `DASHBOARD_PASSWORD` **and** `DASHBOARD_HOST=0.0.0.0`. Everything Discord Bot refuses to bind a public interface without a password. Put it behind HTTPS (Caddy/nginx) rather than opening the port to the internet, because configuration changes and bot controls are reachable from the dashboard. For a shared read-only preview, set `DASHBOARD_READONLY=true`.

Leave `PORT=0` to disable the dashboard and health server entirely.

## Option B — Docker

The bot is a normal Node process, so any Node image works. A minimal Dockerfile:

```dockerfile
FROM node:22-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg python3 python3-pip ca-certificates \
 && pip3 install --break-system-packages -U yt-dlp \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

ENV NODE_ENV=production
CMD ["node", "dist/index.js"]
```

Run it with a persistent volume for the database:

```bash
docker build -t everything-discord-bot .
docker run -d --name everything-discord-bot \
  --env-file .env \
  -e DATABASE_URL=/data/everything-discord-bot.db \
  -v everything-discord-bot-data:/data \
  --restart unless-stopped \
  everything-discord-bot
```

`yt-dlp` needs regular updates when sites change. Rebuild the image monthly, or mount a newer binary.

## Updating

```bash
cd /opt/everything-discord-bot
sudo -u everything-discord-bot git pull
sudo -u everything-discord-bot npm ci
sudo -u everything-discord-bot npm run build
sudo -u everything-discord-bot npm run migrate      # safe: only applies new migrations
sudo systemctl restart everything-discord-bot
```

Slash commands only need re-registering when a command definition changes:

```bash
sudo -u everything-discord-bot npm run register
```

## Backups

The database is `data/everything-discord-bot.db` (plus `-wal` and `-shm` while running). For a consistent backup:

```bash
sudo systemctl stop everything-discord-bot
sudo -u everything-discord-bot sqlite3 data/everything-discord-bot.db ".backup '/opt/backups/everything-discord-bot-$(date +%F).db'"
sudo systemctl start everything-discord-bot
```

Or copy the file while the bot is stopped. Restore by replacing the file and restarting.

## Operational notes

- **One process per database.** SQLite and in-memory music queues are not designed for multiple bot instances.
- **Command registration** is global by default; set `DISCORD_GUILD_ID` for instant updates while testing, then remove it for production.
- **Memory** stays modest, but music streams spawn `yt-dlp` and `ffmpeg` child processes per track. Ensure the host has enough RAM/CPU for concurrent playback.
- **Secrets** live only in `.env` or your host's secret manager. The logger redacts tokens and API keys, and the dashboard never sends saved secrets back to the browser.
- **Dashboard** is local-only by default. Never expose it publicly without `DASHBOARD_PASSWORD`, and prefer an SSH tunnel or HTTPS reverse proxy.
- **Graceful shutdown** stops music, closes the database and the health server on `SIGINT`/`SIGTERM`.
