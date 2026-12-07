# Troubleshooting

## The bot is offline

- **`Setup needed` in the dashboard** — add your bot token and application ID in the form and press **Save & connect**. A token alone is not enough; both are required.
- **`Discord login failed` / `An invalid token was provided`** — reset the token in the Developer Portal and update `.env`. Tokens are invalidated when reset.
- **`Used disallowed intents`** — enable **Server Members** and **Message Content** under Bot → Privileged Gateway Intents.
- **Process exits immediately** — run `npm run build && node dist/index.js` and read the last log lines.
- **Native module error (`better-sqlite3`)** — install build tools (`build-essential python3` on Debian, Xcode tools on macOS) and run `npm install` again.

## Slash commands do not appear

- Commands register automatically on startup (`AUTO_REGISTER_COMMANDS=true`, the default). To do it manually, run `npm run register`.
- With `DISCORD_GUILD_ID` set, commands appear instantly in that server; without it, global commands can take up to an hour.
- Check the bot was invited with the `applications.commands` scope (use the invite URL in [SETUP.md](SETUP.md)).
- Discord caches commands: fully restart your Discord client.
- If registration fails with `Missing Access`, the bot is not in that guild or the client ID is wrong.

## Moderation is not acting

Check, in order:

1. **Message Content Intent** is enabled — without it, message text is empty.
2. The category is enabled under **Settings → Moderation categories**, and its action is not `ignore`.
3. **Settings → AI moderation** is on for AI decisions; word-based moderation also needs **Custom word detection** on.
4. The channel, role or user is not in an exemption list.
5. The bot has Manage Messages (delete), Moderate Members (timeout), Kick/Ban Members, and its role is **above** the target's highest role.
6. The target is not the server owner or the bot itself.
7. Look at the configured **moderation** or **AI moderation** log channel; the action result is logged there.

## Counting is not working

1. **Settings → Counter** master switch is on.
2. The specific language category is on (general, strong, insults, slurs, custom).
3. The channel/role/user is not counter-exempt.
4. The word is not on the allowlist (`/word list`).
5. Quoted text is ignored by default — `"fuck"` and `> fuck` are intentionally skipped.
6. Only whole words match by default. For inside-word matches, add a custom word with mode `substring`.
7. `/swearstats` shows *per-user* stats, which has its own switch. `/serverstats` has another.

## AI features are off

- `GEMINI_API_KEY` must be set in `.env` and the process restarted.
- `/ai status` shows whether the key is detected.
- **429 / quota** — the client retries with backoff and then reports busy. Lower **AI calls per minute** in settings or upgrade the Gemini quota.
- AI moderation failing does **not** disable word-based moderation: sensitive word matches fall back to the configured action.
- AI chat and AI moderation are separate switches; turning one off does not affect the other.

## Music does not play

- **`missing yt-dlp` / `missing ffmpeg`** in `/status` — install both and restart. Or set absolute paths with `YTDLP_PATH`/`FFMPEG_PATH`.
- **`I need Connect and Speak`** — grant those permissions in the voice channel.
- **`I could not join that voice channel`** — check the channel's user limit, region, and that the bot is not already playing elsewhere in the guild.
- **`No tracks matched`** — try a more specific query or a direct link.
- **`The music search failed`** — `yt-dlp` may be outdated. Update it (`pip3 install -U yt-dlp` or re-download the binary).
- **Age-restricted / login-required tracks** — provide cookies via `YTDLP_EXTRA_ARGS=--cookies /path/cookies.txt` if the source allows it.
- **DRM-protected content is not supported** and will not play.
- **Audio cuts out after a while** — Discord voice reconnects automatically; if it persists, check host CPU and `journalctl -u everything-discord-bot`.

## Settings panel problems

- **“Only server administrators…”** — you need Administrator, Manage Server, or a role added under **Settings → Permissions → Settings manager roles**. Ask an admin to add your role.
- **A setting will not save** — validation rejects invalid timezones, non-hex colours, out-of-range numbers and empty welcome messages. The message explains which rule failed.
- **The panel expired** — reopen `/settings`. Buttons stop working after Discord's interaction timeout.

## Database errors

- **`SQLITE_BUSY`** — another process is using the same database file. Run exactly one bot instance per `DATABASE_URL`.
- **`no such table`** — run `npm run migrate`.
- **Corrupt or want a fresh start** — stop the bot, back up and delete `data/everything-discord-bot.db` (plus `-wal`/`-shm`), then run `npm run migrate`. This deletes all server data.
- **Permission denied writing `data/`** — ensure the service user owns the project folder (`chown -R everything-discord-bot:everything-discord-bot /opt/everything-discord-bot`).

## Dashboard

- **Port already in use** — another process owns `PORT`. Change `PORT` in `.env` (for example `3001`) and restart.
- **Browser did not open** — open the URL printed in the console. Headless servers never open a browser; use an SSH tunnel.
- **Password prompt keeps appearing** — set/change `DASHBOARD_PASSWORD` in `.env` and restart; then use any username with that password.
- **Dashboard unreachable from another machine** — local-only by default. Set `DASHBOARD_HOST=0.0.0.0` **and** `DASHBOARD_PASSWORD`, allow the port in the firewall, and prefer HTTPS.
- **Save fails with “Configuration saved, but the bot could not connect”** — the file was written but Discord rejected the token/client ID; read the live log panel, fix the value and save again.
- **Everything is greyed out** — `DASHBOARD_READONLY=true` is set. Change it to `false` and restart.
- **Log panel is empty** — logs are in-memory since startup. Restart the bot and watch the panel as it connects.

## Logs and diagnostics

- `journalctl -u everything-discord-bot -f` for systemd, or the console in development.
- `GET /health` returns `200` when the gateway is ready, `503` while starting.
- `GET /status` returns guild count, command count, memory and uptime.
- Set `LOG_LEVEL=debug` for more detail; tokens and API keys are redacted automatically.
