# Web dashboard

Everything Discord Bot starts a small web dashboard with the bot. It is the easiest way to set the bot up: enter your details in the browser, press **Save & connect**, and watch the logs as it comes online.

```
npm start        # or: npm run dev
```

The console prints `Everything Discord Bot dashboard ready` with a URL, usually <http://localhost:3000>, and your default browser opens automatically. Set `DASHBOARD_OPEN=false` to stop the automatic tab.

You can also open the dashboard before the bot is configured — it shows a **Setup needed** badge and asks for credentials.

## What is on the page

### Status cards

- **Bot status** — Online, Connecting, Offline or Setup needed.
- **Servers** — how many Discord servers the bot is in.
- **Gateway ping** — Discord WebSocket latency.
- **Uptime** — since this bot connection started.
- **AI engine** — the Gemini model, or “Not configured”.

### Connect your bot

| Field | Required | Notes |
| --- | --- | --- |
| Bot token | yes | From Discord Developer Portal → Bot → Reset Token. Saved to `.env` with owner-only permissions. |
| Application (client) ID | yes | General Information page. |
| Test server ID | no | Makes slash commands appear instantly in that server. Leave blank for global commands. |
| Gemini API key | no | Enables AI moderation, chat and music discovery. Everything else works without it. |
| Gemini model | no | Defaults to `gemini-3.5-flash-lite`. A retired model name is switched to its replacement automatically. |
| Database file | advanced | SQLite path, default `./data/everything-discord-bot.db`. |
| yt-dlp / ffmpeg paths | advanced | Only needed when the binaries are not on `PATH`. |
| Register commands on start | advanced | Runs slash-command registration every time the bot starts. |

### Bot identity

| Field | Notes |
| --- | --- |
| Bot username | 2–32 letters, numbers, dots or underscores. Leave blank to keep the name set in the Discord Developer Portal. Discord rate-limits username changes, so a rename may take a moment to appear. |
| Online status | Online, Idle, Do not disturb or Invisible. |
| Activity type | Watching, Playing, Listening or Competing. |
| Activity text | Up to 128 characters, for example “over the server”. Displayed as **Watching over the server**. |

Identity changes are saved with the rest of the form and applied when the bot connects or restarts. If Discord rejects a rename (rate limit, name already taken, invalid characters), the bot keeps running and the reason appears in the live log.

Saved secrets are **never sent back to the browser**. Once a token or key is saved, the field shows “Saved — leave blank to keep it”. Leaving it blank during a later save keeps the old value.

Buttons:

- **Save & connect** — writes `.env`, reconnects the bot and registers commands if that option is on.
- **Start bot** — connects using the saved configuration.
- **Test bot** — dry-runs every slash command and writes the results, including every error, to `self-test-report.txt` in the bot folder. Commands run with a member that has no permissions or voice channel, so nothing is changed in Discord; music controls are skipped while the bot is playing.
- **Stop / Restart bot** — top-right controls for the current session.

### Live logs

A streaming console of everything the bot logs, with level filters (Info, Warnings, Errors, Debug), auto-scroll and a clear-view button. Logs stay in memory only (last 500 entries) and are never written to disk by the dashboard. Tokens and API keys are redacted before they reach the browser.

## Security

- The dashboard binds to **127.0.0.1** by default, so only this machine can reach it.
- If you set `DASHBOARD_HOST=0.0.0.0`, Everything Discord Bot **refuses to start the dashboard** unless `DASHBOARD_PASSWORD` is set; it falls back to localhost and logs a warning.
- With a password, the browser shows a normal HTTP Basic login. Any username works; the password is what matters.
- `DASHBOARD_READONLY=true` disables saving configuration and start/stop controls. Use it for a shared preview.
- `.env` is written atomically with `0600` permissions and is ignored by Git.
- Health endpoints (`/health`, `/status`) stay open for monitoring but contain no secrets.

## Environment variables

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | Dashboard and health port. `0` disables the dashboard. |
| `DASHBOARD_HOST` | `127.0.0.1` | Interface to bind. Public interfaces require a password. |
| `DASHBOARD_PASSWORD` | empty | Basic-auth password for the dashboard. |
| `DASHBOARD_OPEN` | `true` | Open the browser on startup. |
| `DASHBOARD_READONLY` | `false` | Disable writes and bot controls. |
| `BOT_NAME` | empty | Username to apply on connect. Empty keeps Discord's current name. |
| `BOT_STATUS` | `online` | `online`, `idle`, `dnd` or `invisible`. |
| `BOT_ACTIVITY_TYPE` | `Watching` | `Playing`, `Watching`, `Listening` or `Competing`. |
| `BOT_ACTIVITY_TEXT` | `/help · /settings` | Activity text shown in Discord. |

## HTTP endpoints

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/` | GET | Dashboard page. |
| `/api/state` | GET | Server stats, safe configuration summary and recent logs. |
| `/api/logs` | GET | Recent log entries as JSON. |
| `/api/logs/stream` | GET | Server-Sent Events stream of new logs. |
| `/api/config` | POST | Save credentials (blocked in read-only mode). |
| `/api/bot/start` · `stop` · `restart` | POST | Bot lifecycle (blocked in read-only mode). |
| `/health` | GET | `200` when ready, `503` while starting or unconfigured. |
| `/status` | GET | JSON summary for monitors. |

## Troubleshooting

- **Port already in use** — change `PORT` in `.env`, or stop the process using it.
- **Browser did not open** — open the URL printed in the console. Headless servers never auto-open.
- **“Setup needed” after saving** — check the log panel; the token or client ID was rejected by Discord.
- **Password prompt keeps appearing** — the password is read from `.env`; restart after changing it.
- **Dashboard unreachable from another machine** — it is local-only by default. Set `DASHBOARD_HOST=0.0.0.0` **and** `DASHBOARD_PASSWORD`, then allow the port in your firewall.
- **The bot name did not change** — Discord rate-limits username changes and needs a unique name using only letters, numbers, dots or underscores. Check the live log for the exact reason; the other settings still applied.
- **Status or activity is wrong** — identity settings apply when the bot connects. Press **Restart bot** after changing them.
