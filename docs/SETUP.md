# Setup

This walks you from zero to a running bot. No prior Discord bot experience needed.

## 1. Create the Discord application

1. Open <https://discord.com/developers/applications> and click **New Application**. Name it Everything Discord Bot (or anything).
2. Open **Bot** in the sidebar.
3. Click **Reset Token** and copy the token. Keep it private — anyone with it controls the bot.
4. On **General Information**, copy the **Application ID**.

You will paste both into the dashboard in step 5.

## 2. Enable the required intents

Still under **Bot**:

- **Server Members Intent** → ON (needed for joins, warnings, member lookups).
- **Message Content Intent** → ON (needed to read messages for moderation and counting).

Without Message Content, moderation and counting silently see empty messages. `/setup` will warn you if permissions are missing, but Discord does not expose intent state to bots — check this page yourself.

## 3. Invite the bot

Open this URL, replacing `YOUR_CLIENT_ID`:

```
https://discord.com/api/oauth2/authorize?client_id=YOUR_CLIENT_ID&permissions=1374694796374&scope=bot%20applications.commands
```

That permission integer includes:

View Channels, Send Messages, Send Messages in Threads, Embed Links, Attach Files, Read Message History, Add Reactions, Manage Messages, Moderate Members, Kick Members, Ban Members, Connect, Speak, Use Voice Activity, Manage Channels, Manage Roles.

Notes:

- **Manage Roles** is only needed if you want the bot to manage roles; Everything Discord Bot will never act on roles above its own. You may remove it from the integer if you prefer.
- After inviting, drag Everything Discord Bot's role **above** the roles it should moderate. Discord refuses to punish members with an equal or higher role.
- Music needs **Connect** and **Speak** in the voice channels members use.

## 4. Install

Requirements:

- **Node.js 22.12+** (Node 24 recommended). Check with `node -v`. `@discordjs/voice` 0.19 requires 22.12 or newer for Discord's mandatory end-to-end encrypted voice.
- **Build tools** for the SQLite native module:
  - Debian/Ubuntu: `sudo apt install -y build-essential python3`
  - macOS: `xcode-select --install`
  - Windows: install the "Desktop development with C++" workload in Visual Studio Build Tools.
- **Music only:** `ffmpeg` and `yt-dlp` on `PATH`.
  - Debian/Ubuntu: `sudo apt install -y ffmpeg python3-pip && sudo pip3 install -U yt-dlp`
  - macOS: `brew install ffmpeg yt-dlp`
  - Windows: `winget install Gyan.FFmpeg --source winget` then `winget install yt-dlp.yt-dlp --source winget`

```bash
npm install
```

If `better-sqlite3` fails to build, install the build tools above and run `npm install` again.

Hosting it on a server instead of your own machine (Railway, Render, Fly.io, Docker)? See [CLOUD.md](CLOUD.md) — the included `Dockerfile` already contains `ffmpeg` and `yt-dlp`.

## 5. Start the dashboard and connect

```bash
npm run dev
```

Everything Discord Bot starts a small web dashboard and opens it in your browser (usually <http://localhost:3000>). It runs **before** the bot connects, so it works even with no configuration.

In the dashboard:

1. Paste the **bot token** from step 1.
2. Paste the **application (client) ID** from step 1.
3. Optional: a **Gemini API key** for AI features (<https://aistudio.google.com/apikey>).
4. Optional: your **test server ID** for instant slash commands.
5. Optionally set the **bot username**, online status and activity under **Bot identity**.
6. Press **Save & connect**.

The bot writes the details to `.env`, creates the SQLite database, connects to Discord and shows live logs on the right. If something is wrong, the log panel explains it and the status card stays on “Setup needed”.

For production (no automatic browser tab), use:

```bash
npm run build
npm start
```

The full dashboard guide, including security and the password option, is in [DASHBOARD.md](DASHBOARD.md).

### Alternative: configure `.env` by hand

Copy the example file and fill it in instead of using the form:

```bash
cp .env.example .env
```

| Variable | Required | Meaning |
| --- | --- | --- |
| `DISCORD_TOKEN` | yes | Bot token. |
| `DISCORD_CLIENT_ID` | yes | Application ID. |
| `DISCORD_GUILD_ID` | no | Test server ID for instant slash commands. |
| `BOT_NAME` | no | Bot username to apply on connect (2–32 letters, numbers, dots or underscores). |
| `BOT_STATUS` / `BOT_ACTIVITY_TYPE` / `BOT_ACTIVITY_TEXT` | no | Online status and activity shown in Discord. |
| `GEMINI_API_KEY` | no | Enables AI moderation, chat and music discovery. |
| `GEMINI_MODEL` | no | Defaults to `gemini-3.5-flash-lite`. Retired models (`gemini-2.5-flash`, `gemini-2.5-pro`) are swapped for their replacements automatically. |
| `DATABASE_URL` | no | SQLite path, default `./data/everything-discord-bot.db`. |
| `PORT` | no | Dashboard and health port, default `3000`. |
| `DASHBOARD_HOST` | no | `127.0.0.1` by default. Public hosts require a password. |
| `DASHBOARD_PASSWORD` | no | Basic-auth protection for the dashboard. |
| `DASHBOARD_OPEN` | no | Open the browser on startup. |
| `DASHBOARD_READONLY` | no | Disable config changes and bot controls. |
| `AUTO_REGISTER_COMMANDS` | no | Register commands on every startup. |
| `YTDLP_PATH` / `FFMPEG_PATH` | no | Only if the binaries are not on `PATH`. |

Then:

```bash
npm run migrate     # creates data/everything-discord-bot.db (also happens automatically on bot start)
npm run register    # uploads slash commands
npm run build && npm start
```

Never commit `.env` — it is already in `.gitignore`.

## 6. First-run checklist in Discord

1. `/setup` — confirm all permission ticks are green and Gemini/music status is what you expect.
2. `/settings` → **General** — set the timezone (needed for daily/weekly stats), staff roles and welcome channel.
3. `/settings` → **Moderation categories** — review each category's switch and action. Sensitive categories default to `delete` + AI context check.
4. `/settings` → **Counter** — decide which kinds of language to count, whether stats are public, and the reset schedule.
5. `/settings` → **Logging** — pick a log channel and enable the categories you care about.
6. Send a test message containing a common swear word. Check:
   - `/swearstats` shows it counted.
   - The moderation log (if enabled) shows the action, if that category is set to act.
7. `/play never gonna give you up` in a voice channel (music host only).

## Invite summary

- Scopes: `bot`, `applications.commands`.
- Permissions: `1374694796374` (full) or `1099548421126` (without Manage Roles / Manage Channels / Attach Files / Add Reactions / thread messages).
- The bot role must sit above moderated roles.
