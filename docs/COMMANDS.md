# Commands and permissions

Legacy `!` commands do not exist; everything is a slash command. `admin` means server **Administrator**, **Manage Server**, or a role configured under **Settings → Permissions**.

## Configuration

### `/settings [section]`
Opens the interactive panel. Optional `section` jumps straight to one of: general, ai moderation, moderation categories, traditional moderation, words, counter, leaderboards, chat, music, AI music discovery, logging, permissions, privacy, data.

- **Who:** admin.
- **Notes:** every control saves immediately. Buttons show `ON`/`OFF`; the “Change a setting…” menu opens channel, role, member, choice, number and text editors. Destructive data actions require a second confirmation.

### `/setup`
Checks bot permissions, Gemini and music tools, and common channel configuration. Marks setup complete.

- **Who:** admin.

### `/status`
Shows uptime, gateway ping, guild count, Gemini and music-tool availability, and this server's feature switches.

- **Who:** everyone.

### `/help`
Lists every command, required permissions and current feature status.

- **Who:** everyone.

## Custom words

### `/word add term [category] [mode] [action] [count] [moderate]`
Adds a custom word or phrase.

- `mode`: `word` (whole word), `phrase` (flexible spaces), `substring` (inside other words).
- `category`: any moderation category or `custom`.
- `count`: include in swear statistics (default true).
- `moderate`: run moderation when matched (default true).
- **Who:** admin.

### `/word remove term`
Removes all custom entries matching that term. **Who:** admin.

### `/word list`
Lists custom words with mode, category, action and flags, plus the allowlist. **Who:** admin.

### `/word allow term` / `/word unallow term`
The allowlist suppresses detection **and** counting for a term. **Who:** admin.

### `/word mode term mode`
Changes the match mode of an existing custom word. **Who:** admin.

## Moderation

All manual commands check role hierarchy and Discord permissions before acting, create a case, and honour “DM punished users” and “Require reasons”.

| Command | Options | Who |
| --- | --- | --- |
| `/warn` | `user`, `reason?` | Moderator |
| `/timeout` | `user`, `minutes` (1–40320), `reason?` | Moderator |
| `/kick` | `user`, `reason?` | Moderator |
| `/ban` | `user`, `reason?`, `delete_messages?` | Moderator |
| `/unban` | `user_id`, `reason?` | Moderator |
| `/purge` | `amount` (1–100), `user?` | Moderator |
| `/slowmode` | `seconds` (0–21600) | Moderator |
| `/lock` / `/unlock` | — | Moderator |
| `/warnings` | `user?` | Moderator |
| `/cases` | `user` | Moderator |

“Moderator” means Kick, Ban, Timeout or Manage Messages permission, or a configured staff role.

## Counter and statistics

| Command | Options | Who |
| --- | --- | --- |
| `/swearstats` | `user?`, `period?` | Everyone, governed by public/per-user switches |
| `/leaderboard` | `type?` (`users`/`words`), `period?` | Everyone, governed by leaderboard switches |
| `/serverstats` | `period?` | Everyone, governed by server/public switches |
| `/swearterms` | `period?` | Everyone, governed by server/public switches |
| `/counter info` | — | Admin |
| `/counter reset` | — | Admin |

`period` is `daily`, `weekly`, `monthly` or `alltime` (default). Periods use the server timezone from **Settings → General**.

Counters only count. They never warn, delete, timeout, kick or ban.

## AI

| Command | Options | Who |
| --- | --- | --- |
| `/ai ask` | `prompt`, `private?` | Everyone, if chat is enabled |
| `/ai forget` | — | Moderator |
| `/ai status` | — | Everyone |

Mentioning the bot also works when **Settings → Chat → Reply to mentions** is on and the channel is allowed.

## Music

| Command | Options | Who |
| --- | --- | --- |
| `/play` | `query`, `count?` (1–25) | Everyone, DJ-aware |
| `/music pause` / `resume` | — | DJ |
| `/music skip` | `amount?` | DJ |
| `/music stop` / `clear` | — (stop clears the queue) | DJ |
| `/music queue` / `nowplaying` | — | Everyone |
| `/music volume` | `level?` (1–100; omit to show) | DJ |
| `/music loop` | `mode?` (`off`/`track`/`queue`; omit to cycle) | DJ |
| `/music shuffle` | — | DJ |
| `/music seek` | `seconds` | DJ |
| `/music remove` | `position` | DJ |
| `/music leave` | — | DJ |
| `/music autoplay` | — | DJ |

DJ rules: if **DJ roles** is empty, everyone may control music. Otherwise members need one of those roles, or Administrator/Manage Server.

The now-playing message has pause/resume, skip, stop, loop and queue buttons; the queue view has a “now playing” button.

## Permission summary for the bot

Required for core features:

- View Channels, Send Messages, Embed Links, Read Message History
- Manage Messages (delete), Moderate Members (timeout), Kick Members, Ban Members
- Connect, Speak (music)

Optional:

- Manage Channels — `/lock`, `/unlock`, `/slowmode`
- Manage Roles — only if you enable role-management features; never above the bot's own role
- Attach Files, Add Reactions, Send Messages in Threads — cosmetic extras

The bot's role must be above any role it moderates.
