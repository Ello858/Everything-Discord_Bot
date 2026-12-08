# Everything Discord Bot

**Made by [Ello858](https://github.com/Ello858).** Source-available — credit required, commercial use licensed at 7% of gross revenue. See [License](#license).

**Version 0.0.0** · Node 22.12+ · Docker-ready · 24 slash commands

An all-in-one Discord bot for servers that want serious moderation **and** fun community features, with every single feature independently switchable per server.

> **Honest status:** this is a complete, working bot. It type-checks, builds, passes its tests, and it has been run against a live Discord server: slash commands register and answer, and real playback through yt-dlp + ffmpeg into a voice channel is confirmed working. AI features switch themselves off without a Gemini API key. Music playback needs `yt-dlp` and `ffmpeg` installed on the host (see [Setup](docs/SETUP.md)).

---

## From music bot to everything bot

This project started life as **[Discord Music Bot](https://github.com/Ello858/Everything-Discord_Bot/tree/Legacy-Bot-Code)** — a rebuild of an open-source bot that no longer worked, wired around FFmpeg, Lavalink and MongoDB so playback was reliable and liked tracks had somewhere to live. It did one job, and did it well: play music in Discord.

Everything Discord Bot is that same bot, scaled up. Instead of bolting features onto a Lavalink/MongoDB stack, the whole project was rebuilt as one Node.js/TypeScript service — and the music bot grew into a bot that runs the rest of the server too.

| Then — Discord Music Bot | Now — Everything Discord Bot |
| --- | --- |
| Music playback through a Lavalink server | Native playback: **yt-dlp + FFmpeg** stream straight into Discord voice, with no extra server to host |
| MongoDB for liked tracks | **SQLite** in one file — per-server settings, warnings, moderation cases, counter events, chat memory and music preferences, with automatic migrations |
| Music commands only | **24 slash commands** across moderation, filters, counters, AI chat and music |
| Configured by editing files | An interactive **`/settings`** panel per server, plus a **web dashboard** for setup, bot identity, live logs and start/stop controls |
| pnpm monorepo | A single strict TypeScript app with a production build, tests and full documentation |

The music core carried over intact — FFmpeg audio, Discord voice, queues and playback controls — and everything else was built around it.

## What it does today

Every feature below is independently switchable per server, so a community can use the parts it wants and ignore the rest:

- **Traditional moderation** — warnings, timeouts, kicks, bans, purges, slowmode, channel locks, anti-spam and anti-raid.
- **AI moderation** — Gemini reads context to catch what word lists miss, with hard safety rails.
- **Custom word filters** — your own words and phrases, each matched as a whole word, phrase or substring.
- **A swear counter + leaderboards** — every kind of language has its own switch, counts are deduplicated, and counting never punishes anyone.
- **A Gemini chatbot** — mentions or `/ai ask`, with per-channel memory, rate limits and prompt-injection protection.
- **Real music playback** — yt-dlp + ffmpeg into Discord voice, with queue controls and AI-assisted discovery that prefers original releases.
- **A web dashboard** — starting the bot opens a local control room where you paste your credentials, set the bot's name/status/activity, start and stop it, watch live logs, and press **Test bot** to check every command and service at once.
- **A one-click self-test** — the dashboard's **Test bot** button dry-runs every slash command and subcommand, checks the database, yt-dlp/ffmpeg, Gemini and the Discord command registration, and writes one readable report to `self-test-report.txt`.

Discord-side features are configured from the `/settings` panel and stored in SQLite. The dashboard handles first-time setup and monitoring.

---

## What is new in v0.0.0

| Change | Why it matters |
| --- | --- |
| **Encrypted voice support** (`@discordjs/voice` 0.19.2 with DAVE) | Discord made end-to-end encrypted voice mandatory in March 2026. Older voice libraries join the channel and then time out, which looked like "Discord did not respond in time". Music now joins E2EE channels. |
| **Test bot button + `self-test-report.txt`** | One click checks all 24 commands, every subcommand, the database, the music tools, Gemini and command registration, then writes every problem into a single file. |
| **Commands register automatically** | `AUTO_REGISTER_COMMANDS` now defaults to on, so a fresh install gets `/setup`, `/settings` and the rest without running a deploy script. |
| **Gemini model upkeep** | The default is now `gemini-3.5-flash-lite` (Google retired `gemini-2.5-flash` on 1 December 2026). Retired model names are swapped for their replacements automatically, and if Google ever retires a model the bot reads the replacement out of the error and switches to it. |
| **`npm start` builds first** | No more "Cannot find module dist/index.js" after a fresh download. |
| **Node 22.12+** | Required by the newer voice library. |
| **`/help` answers instantly** | The tool check used to run before the reply and could exceed Discord's three-second window. It is now deferred and cached. |

---

## Independence guarantees

These are design rules, enforced by separate services and confirmed by tests:

| Rule | How it works |
| --- | --- |
| AI moderation does not depend on AI chat | Separate services, separate toggles, separate rate limits. |
| Swear counting does not depend on moderation | `CounterService` only needs the counter toggles, the matcher and the database. |
| Music does not depend on Gemini | Keyword intent parsing and provider search work with no AI key. |
| Detection ≠ punishment | A category can log or count without deleting, warning or timing out. |
| Counting ≠ punishment | Counter actions never call the moderation executor. |
| Allowing profanity ≠ allowing racism | Every moderation category **and** every counter category has its own switch. |
| AI failure does not disable the word filter | Sensitive word matches fall back to the administrator's configured action. |
| No uncertain AI bans | AI bans/kicks require ≥ 90 % confidence **and** review flags off; otherwise they become a logged review case. |

---

## Quick start

```bash
# Requirements: Node.js 22.12+ (Node 24 recommended)
# For music: ffmpeg + yt-dlp installed on the host
npm install
npm run dev
```

The dashboard opens at <http://localhost:3000>. Paste your **bot token** and **application ID**, optionally a Gemini key, then press **Save & connect**. The bot connects, creates the database and registers its slash commands automatically. Press **Test bot** at any time to check every command and service and get a report file.

Then in your server: **`/setup`** → **`/settings`**.

Prefer a file? Copy `.env.example` to `.env`, fill it in, and run `npm start` — it compiles the bot and starts it, and the dashboard still opens and will show the saved state.

Full walkthrough: [docs/SETUP.md](docs/SETUP.md) · [dashboard guide](docs/DASHBOARD.md).

---

## Deploy in the cloud

A `Dockerfile` (with `ffmpeg` and `yt-dlp` inside), `docker-compose.yml`, `Procfile`, `railway.json` and `render.yaml` are included, so this can be hosted instead of run on your PC.

| Platform | Works? |
| --- | --- |
| Railway, Render, Fly.io, Docker on a VPS, any Procfile host | ✅ Deploy the Dockerfile, mount a volume at `/app/data`, set the env vars |
| Vercel, Netlify, Cloudflare Workers | ❌ Cannot host a Discord bot — serverless has no long-lived gateway connection, no persistent disk, no `ffmpeg`/`yt-dlp` |

Set `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DATABASE_URL=/app/data/everything-discord-bot.db`, `DASHBOARD_HOST=0.0.0.0`, `DASHBOARD_PASSWORD`, `DASHBOARD_OPEN=false` and `DASHBOARD_READONLY=true` as environment variables in the platform, then press **Test bot** on the deployed dashboard to verify it.

Step-by-step per platform: **[docs/CLOUD.md](docs/CLOUD.md)**. Release notes: **[CHANGELOG.md](CHANGELOG.md)** (current release **v0.0.0**).

---

## Commands

| Command | What it does | Who |
| --- | --- | --- |
| `/settings` | Interactive panel for every feature, channel, role and number | Administrators |
| `/setup` | Check bot permissions, Gemini and music tools; mark setup complete | Administrators |
| `/status` | Bot health, uptime, service availability and this server's switches | Everyone |
| `/help` | Every command, permission and current feature status | Everyone |
| `/word add / remove / list / allow / unallow / mode` | Manage custom words and the allowlist | Administrators |
| `/warn / timeout / kick / ban / unban` | Manual moderation with cases and warnings | Moderators |
| `/purge / slowmode / lock / unlock` | Channel and message cleanup | Moderators |
| `/warnings / cases` | Warning and case history | Moderators |
| `/swearstats` | Per-member counted statistics | Everyone (public switch) |
| `/leaderboard` | Top members or words | Everyone (public switch) |
| `/serverstats` / `/swearterms` | Server-wide statistics | Everyone (public switch) |
| `/counter info / reset` | Counter configuration and data reset | Administrators |
| `/ai ask / forget / status` | Chat with the assistant, clear memory, inspect config | Everyone / moderators |
| `/play` | Queue a search, link or vague request | Everyone (DJ-aware) |
| `/music pause / resume / skip / stop / queue / nowplaying / volume / loop / shuffle / seek / remove / leave / autoplay` | Playback controls | Everyone (DJ-aware) |

Full details and permissions: [docs/COMMANDS.md](docs/COMMANDS.md).

---

## Configuration

`/settings` opens a per-server panel with these sections:

| Section | Controls |
| --- | --- |
| General | Timezone, embed colour, staff roles, welcome message and channel, welcome DMs |
| AI moderation | On/off, strictness, confidence threshold, call rate limit, per-category rules, exemptions, review bans/kicks, AI log channel |
| Moderation categories | 21 categories, each with its own switch, action (`ignore` → `ban`) and confidence threshold |
| Traditional moderation | DM punished users, require reasons, warning expiry, anti-spam (limit/window/action), anti-raid (joins/action) |
| Words | Detection switch, default action, plus `/word` management |
| Counter | Master switch, per-user/server/public stats, quote handling, each language category, retention, reset schedule, milestones, exemptions |
| Leaderboards | Leaderboards on/off, public/private, milestone announcements |
| Chat | Chat on/off, mentions, channel allowlist, personality, extra instructions, memory, rate limit, output size |
| Music | Playback, autoplay, smart queue, original preference, explicit filter, volume, queue limits, DJ roles |
| AI music discovery | Toggle only; keyword search always remains available |
| Logging | Master switch, default channel, per-category switch and channel |
| Permissions | Staff roles and settings-manager roles |
| Privacy | Store AI chat history, purge window |
| Data | Reset counter, clear warnings, delete custom words, purge one member's data, reset all settings — each with confirmation |

Every input is validated (timezone names, hex colours, numeric ranges, milestone lists) before it is saved.

---

## Data and privacy

- SQLite in WAL mode, one settings document per server, automatic migrations on startup (`src/db/migrations.ts`).
- **Counter events store no message content** — only the matched term key, a safe public label, category and timestamps. Duplicate delivery and edits are handled with a unique `(message_id, user_id, term_key, occurrence)` index.
- **Sensitive words use neutral labels** in stats and leaderboards; raw slurs are never echoed publicly.
- AI chat history is optional, per server, and purged hourly once older than the configured window.
- A member's stored data can be purged from **Settings → Data**.

---

## Project structure

```
src/
  index.ts                 starts the dashboard, then connects the bot
  bot/runtime.ts           owns the Discord client, database and services
  dashboard/               setup page, live logs, status API, browser opener
  config/env.ts            validated, reloadable environment
  config/store.ts          safe .env writer used by the dashboard
  core/                    command interface, context, logger, rate limiter
  domain/                  settings schema, lexicon, matcher, time, music intent/ranking
  db/                      SQLite connection, migrations, repositories
  services/
    self-test.service.ts   dashboard Test bot: dry-runs every command, writes the report
    moderation/            traditional pipeline, AI classifier, safe action executor
    counter/               counting, milestones, retention, scheduled resets
    ai/                    Gemini REST client and chat service
    music/                 yt-dlp provider, AI intent, per-guild playback manager
  ui/                      embeds, statistics, settings panel, help
  handlers/                settings panel + music button interactions
  commands/                every slash command, grouped by category
  events/                  message, interaction, member and voice listeners
  scripts/                 register commands, run migrations
tests/                     logic, safety and payload validation tests
docs/                      setup, cloud deployment, commands, testing, troubleshooting
Dockerfile                 cloud image with ffmpeg + yt-dlp and a /app/data volume
.dockerignore              keeps secrets, tests and local data out of the image
docker-compose.yml         VPS deployment with a persistent volume
Procfile, railway.json     Railway / Heroku-style process and health settings
render.yaml                Render blueprint with env vars and a disk
CHANGELOG.md               release notes
```

---

## Verification

```bash
npm run typecheck    # strict TypeScript
npm test             # 69 tests
npm run build        # production build
```

What the tests cover: occurrence counting and deduplication, repeated words, quoted/code/URL stripping, allowlists, word modes, category independence, AI/counter/music independence, original-vs-remix ranking, explicit and duration filtering, timezone-aware periods, prompt-injection-safe reply sanitising, permission checks, Discord component/command payload limits, the dashboard's auth and read-only rules, secret redaction, and `.env` writing.

A manual checklist (counters, toggles, persistence, permissions, counter accuracy) is in [docs/TESTING.md](docs/TESTING.md).

---

## Limitations you should know

- **Music requires host tools.** `yt-dlp` and `ffmpeg` must be installed and on `PATH` (or configured via `YTDLP_PATH`/`FFMPEG_PATH`). The bot streams audio from the source; it does not bypass DRM, and you are responsible for complying with the source's terms of service.
- **Gemini is optional.** Without `GEMINI_API_KEY`, AI moderation, AI chat and AI music discovery switch themselves off. Traditional moderation, counting, custom words and music playback keep working.
- **The dashboard is local by default.** It binds to 127.0.0.1 and refuses to expose credential editing on a public interface without `DASHBOARD_PASSWORD`.
- **Single process, single instance.** SQLite and in-memory queue state are designed for one bot process per database file — run exactly one replica. On a cloud host, mount a volume at `/app/data`, otherwise the database is recreated on every deploy.
- **AI needs a current model.** Google retires Gemini models regularly; the bot auto-switches to the replacement named in Google's error, but an outdated key or model can still make Gemini features unavailable until the key works.
- **The self-test does not play audio.** It runs every command as a member with no permissions and no voice channel, so commands stop at their guards. Real playback and voice joining are always verified with `/play` in a real channel.

---

## Documentation

- [Setup and invite](docs/SETUP.md)
- [Web dashboard](docs/DASHBOARD.md)
- [Server deployment (systemd)](docs/DEPLOYMENT.md)
- [Commands and permissions](docs/COMMANDS.md)
- [Cloud deployment](docs/CLOUD.md)
- [Changelog](CHANGELOG.md)
- [Manual test plan](docs/TESTING.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)

---

## License

Source-available under the **[Everything Discord Bot License (EDBL) v1.0](LICENSE)** — this is **not** an OSI open-source license.

- **Free for non-commercial use.** Fork it, modify it, self-host it, learn from it.
- **Credit is mandatory.** The credit “Everything Discord Bot by Ello858” must stay in the README, the source files, the bot's help output and the dashboard. Removing it is a license breach.
- **Commercial use needs permission.** Selling it, hosting it as a paid service or using it in a monetized product requires a written commercial license from Ello858 and **7% of the gross revenue** derived from that use.
- **Contributions are welcome.** Pull requests are accepted under the same license.

The binding terms are in [LICENSE](LICENSE) and [NOTICE](NOTICE). For commercial licensing, contact Ello858 on GitHub.

## Repository

[**Ello858/Everything-Discord_Bot**](https://github.com/Ello858/Everything-Discord_Bot) — the home of both the original music bot and Everything Discord Bot. If you find it useful, consider giving the repository a ⭐.
