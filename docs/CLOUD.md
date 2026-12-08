# Deploying in the cloud (v0.0.0)

Everything Discord Bot is a **long-running process**: it holds one Discord gateway connection, keeps SQLite on disk, and runs a small web dashboard. That decides which platforms can host it.

| Platform | Works? | Notes |
| --- | --- | --- |
| **Railway** | ✅ Yes | Dockerfile is detected automatically, volumes supported. Best one-click option. |
| **Render** | ✅ Yes | Use the included `render.yaml`. A persistent disk needs a paid instance type. |
| **Fly.io** | ✅ Yes | `fly launch` uses the Dockerfile; create a volume for `/app/data`. |
| **Docker on a VPS** | ✅ Yes | `docker compose up -d --build`. Cheapest long-term. |
| **Koyeb / Heroku-style** | ✅ Yes | They read the `Procfile`; attach a volume if the platform offers one. |
| **Vercel** | ❌ No | Serverless functions cannot hold a Discord gateway connection, have no persistent disk for SQLite, and include no `ffmpeg`/`yt-dlp`. A bot cannot run there. |
| **Netlify / Cloudflare Workers** | ❌ No | Same reasons as Vercel. |
| **Replit / Codespaces** | ⚠️ Sometimes | Only while the workspace is awake; the bot disconnects when it sleeps. |

> If a platform is not on the ✅ list, it almost certainly cannot keep a Discord bot online. That is a platform limit, not something this repository can work around.

---

## 1. Values you must set

Set these in the platform's **environment variables** panel. On a server there is no `.env` file to edit, and anything the dashboard writes is lost when the container restarts — so the platform is the source of truth.

| Variable | Required | Value |
| --- | --- | --- |
| `DISCORD_TOKEN` | yes | Bot token from the Discord developer portal |
| `DISCORD_CLIENT_ID` | yes | Application (client) ID |
| `DATABASE_URL` | yes (cloud) | `/app/data/everything-discord-bot.db` |
| `DASHBOARD_HOST` | yes (cloud) | `0.0.0.0` — the container must listen on all interfaces to be reachable |
| `DASHBOARD_PASSWORD` | strongly recommended | Anything long and random; the dashboard becomes HTTPS + password protected |
| `DASHBOARD_OPEN` | recommended | `false` — there is no browser to open on a server |
| `DASHBOARD_READONLY` | recommended | `true` — configuration comes from env vars, not the live dashboard |
| `PORT` | usually automatic | The platform normally injects this; the dashboard listens on it |
| `GEMINI_API_KEY` | optional | Enables AI moderation, AI chat and AI music discovery |
| `GEMINI_MODEL` | optional | Defaults to `gemini-3.5-flash-lite` |
| `DISCORD_GUILD_ID` | optional | Registers commands in one server instantly instead of globally |
| `LOG_LEVEL` | optional | `info` by default |

**Storage:** mount a volume at **`/app/data`**. That directory holds the SQLite database (settings, warnings, cases, counters, chat memory). Without a volume the bot works, but every deploy starts with a fresh database.

**One replica only.** Two containers sharing one token fight over the gateway, and two containers sharing one SQLite file corrupt it. Keep the instance count at 1.

---

## 2. Railway (recommended)

1. Push this repository to GitHub (branch `everything-discord-bot`).
2. In Railway: **New Project → Deploy from GitHub repo** and pick the repository.
3. Railway reads `railway.json` and builds the `Dockerfile`. The image already contains `ffmpeg` and `yt-dlp`.
4. Open **Variables** and add the values from the table above (`DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DATABASE_URL=/app/data/everything-discord-bot.db`, `DASHBOARD_HOST=0.0.0.0`, `DASHBOARD_PASSWORD=...`, `DASHBOARD_OPEN=false`, `DASHBOARD_READONLY=true`).
5. Open **Volumes → Add volume**, mount it at **`/app/data`**.
6. Deploy. The logs should show `Everything Discord Bot dashboard ready` and then `Everything Discord Bot is online (ElloBot#1135)`.
7. Open the generated domain, sign in with `DASHBOARD_PASSWORD`, and press **Test bot**. The self-test works in read-only mode and writes `self-test-report.txt` inside the container.

Health checks use `/status`, which always returns `200`; `/health` deliberately returns `503` until the bot is connected, so do not point a health check at it.

---

## 3. Render

1. **New → Blueprint**, pick the repository. `render.yaml` creates the service, the env vars and a 1 GB disk at `/app/data`.
2. Fill in the three secret values (`DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DASHBOARD_PASSWORD`) when prompted — they are marked `sync: false`, so Render asks instead of storing them in the file.
3. Deploy. Render needs a paid instance type because the free plan has no disks; without a disk the database resets on every deploy.

---

## 4. Fly.io

```bash
fly launch --dockerfile Dockerfile --no-deploy
fly volumes create ebot_data --size 1
fly secrets set DISCORD_TOKEN=... DISCORD_CLIENT_ID=... DASHBOARD_PASSWORD=...
```

Add this to the generated `fly.toml`:

```toml
[http_service]
  internal_port = 3000
  force_https = true

[[mounts]]
  source = "ebot_data"
  destination = "/app/data"
```

Then `fly deploy`. Keep `min_machines_running = 1` and one machine only.

---

## 5. Docker on a VPS (e.g. Hetzner, DigitalOcean)

```bash
git clone https://github.com/Ello858/Everything-Discord_Bot.git
cd Everything-Discord_Bot
git checkout everything-discord-bot
cp .env.example .env      # add DISCORD_TOKEN and DISCORD_CLIENT_ID
docker compose up -d --build
docker compose logs -f
```

The database lives in the `ebot-data` volume. The dashboard is on port 3000 — put Nginx or Caddy in front of it with HTTPS if you expose it, and always keep `DASHBOARD_PASSWORD` set.

Plain Docker, without Compose:

```bash
docker build -t ebot .
docker run -d --name ebot --restart unless-stopped -p 3000:3000 \
  -e DISCORD_TOKEN=... -e DISCORD_CLIENT_ID=... -e DASHBOARD_PASSWORD=... \
  -v ebot-data:/app/data ebot
```

---

## 6. After it is running

- **Slash commands** register automatically on first start (global commands can take up to an hour to appear in Discord; set `DISCORD_GUILD_ID` to make them instant in one server).
- **The dashboard** is reachable at the platform's URL. `DASHBOARD_READONLY=true` disables saving settings and starting/stopping the bot there — change env vars and redeploy instead. The **Test bot** button still works and is the fastest way to check a deployment.
- **Logs** are streamed by the platform; the dashboard shows the last 500 entries too.
- **Music** needs the container image (it ships `ffmpeg` + `yt-dlp`). If you deploy with a buildpack instead of the Dockerfile, install both, or music is disabled while everything else keeps working.
- **Updating**: push to `everything-discord-bot`; Railway/Render redeploy automatically. The volume and database stay.

---

## 7. Security checklist

- Never commit `.env` — it is ignored by `.gitignore` and `.dockerignore`.
- Set `DASHBOARD_PASSWORD` before exposing the dashboard to the internet.
- Tokens belong in the platform's secret/env panel, never in the repository, a screenshot or an issue.
- The bot needs only its own permissions in Discord; do not give it Administrator unless you have a reason.
