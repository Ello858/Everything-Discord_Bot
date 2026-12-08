# Changelog

## v0.0.0 — first cloud-ready release

Everything below was verified against a live Discord server, including real voice playback.

### Added

- **Dashboard Test bot button** — dry-runs every slash command and every subcommand, checks the database, yt-dlp/ffmpeg, Gemini and Discord's command registration, then writes one plain-text report to `self-test-report.txt`.
- **Cloud deployment** — `Dockerfile` (with `ffmpeg` and `yt-dlp` inside), `docker-compose.yml`, `Procfile`, `railway.json`, `render.yaml` and [`docs/CLOUD.md`](docs/CLOUD.md), covering Railway, Render, Fly.io and a plain VPS.
- **`DASHBOARD_READONLY`** is now a first-class deployment mode: configure with environment variables, keep the dashboard viewable, and still run the self-test.

### Fixed

- **Voice could never connect.** Discord made end-to-end encrypted voice (DAVE) mandatory in March 2026; `@discordjs/voice` 0.18 silently failed with close code 4017, which surfaced as "Discord did not respond in time". Upgraded to 0.19.2, which negotiates DAVE.
- **`/help` timed out** ("The application did not respond"). It probed `yt-dlp` and `ffmpeg` before acknowledging the interaction, which can exceed Discord's three-second window. It now acknowledges first, caches the probe and runs both checks in parallel.
- **AI features returned "unavailable"** because Google retired `gemini-2.5-flash` on 1 December 2026. The default is now `gemini-3.5-flash-lite`; retired model names are swapped for their replacements, and a 404 with a suggested model is retried automatically.
- **Fresh installs had no slash commands.** `AUTO_REGISTER_COMMANDS` now defaults to `true`.
- **`npm start` failed on a fresh download** ("Cannot find module dist/index.js"). It now compiles first.
- **`/ai ask` could crash** on an empty message. Empty input is handled now.
- **Repository links** pointed at the old music-bot repository; they now point at [Ello858/Everything-Discord_Bot](https://github.com/Ello858/Everything-Discord_Bot).

### Changed

- `@discordjs/voice` 0.18 → 0.19.2, `zod` 3 → 4.6.7 (`npm audit` reports 0 vulnerabilities).
- Node requirement raised to **22.12+** (needed by the newer voice library).
- Windows setup instructions use explicit `winget` package IDs, which avoids the "multiple packages found" error.
- The self-test report is git-ignored so it cannot be committed by accident.