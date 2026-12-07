/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
export interface Migration {
  version: number;
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial_schema',
    sql: `
      CREATE TABLE guild_settings (
        guild_id   TEXT PRIMARY KEY,
        data       TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE guild_words (
        id             INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id       TEXT NOT NULL,
        term           TEXT NOT NULL,
        normalized     TEXT NOT NULL,
        category       TEXT NOT NULL DEFAULT 'custom',
        match_mode     TEXT NOT NULL DEFAULT 'word',
        case_sensitive INTEGER NOT NULL DEFAULT 0,
        enabled        INTEGER NOT NULL DEFAULT 1,
        do_count       INTEGER NOT NULL DEFAULT 1,
        do_moderate    INTEGER NOT NULL DEFAULT 0,
        do_log         INTEGER NOT NULL DEFAULT 1,
        action         TEXT NOT NULL DEFAULT 'warn',
        created_by     TEXT NOT NULL,
        created_at     INTEGER NOT NULL,
        UNIQUE (guild_id, normalized, category)
      );
      CREATE INDEX idx_words_guild ON guild_words (guild_id);

      CREATE TABLE guild_allowlist (
        guild_id   TEXT NOT NULL,
        normalized TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (guild_id, normalized)
      );

      CREATE TABLE swear_events (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id     TEXT NOT NULL,
        user_id      TEXT NOT NULL,
        channel_id   TEXT NOT NULL,
        message_id   TEXT NOT NULL,
        term_key     TEXT NOT NULL,
        public_label TEXT NOT NULL,
        category     TEXT NOT NULL,
        occurrence   INTEGER NOT NULL,
        counted_at   INTEGER NOT NULL
      );
      CREATE UNIQUE INDEX uq_swear_occurrence
        ON swear_events (message_id, user_id, term_key, occurrence);
      CREATE INDEX idx_swear_guild_time ON swear_events (guild_id, counted_at);
      CREATE INDEX idx_swear_user_time ON swear_events (guild_id, user_id, counted_at);
      CREATE INDEX idx_swear_category ON swear_events (guild_id, category);
      CREATE INDEX idx_swear_term ON swear_events (guild_id, term_key);

      CREATE TABLE milestone_awards (
        guild_id    TEXT NOT NULL,
        user_id     TEXT NOT NULL,
        milestone   INTEGER NOT NULL,
        announced_at INTEGER NOT NULL,
        PRIMARY KEY (guild_id, user_id, milestone)
      );

      CREATE TABLE moderation_cases (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id    TEXT NOT NULL,
        case_number INTEGER NOT NULL,
        type        TEXT NOT NULL,
        user_id     TEXT NOT NULL,
        moderator_id TEXT NOT NULL,
        reason      TEXT,
        source      TEXT NOT NULL DEFAULT 'manual',
        metadata    TEXT,
        created_at  INTEGER NOT NULL,
        UNIQUE (guild_id, case_number)
      );
      CREATE INDEX idx_cases_guild_user ON moderation_cases (guild_id, user_id);
      CREATE INDEX idx_cases_guild_time ON moderation_cases (guild_id, created_at);

      CREATE TABLE warnings (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id     TEXT NOT NULL,
        user_id      TEXT NOT NULL,
        moderator_id TEXT NOT NULL,
        reason       TEXT,
        case_number  INTEGER,
        active       INTEGER NOT NULL DEFAULT 1,
        created_at   INTEGER NOT NULL,
        expires_at   INTEGER
      );
      CREATE INDEX idx_warnings_guild_user ON warnings (guild_id, user_id, active);

      CREATE TABLE chat_messages (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id   TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        user_id    TEXT NOT NULL,
        role       TEXT NOT NULL,
        content    TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX idx_chat_channel_time ON chat_messages (guild_id, channel_id, created_at);
      CREATE INDEX idx_chat_user_time ON chat_messages (guild_id, user_id, created_at);

      CREATE TABLE music_preferences (
        guild_id   TEXT NOT NULL,
        user_id    TEXT NOT NULL,
        data       TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (guild_id, user_id)
      );

      CREATE TABLE counter_meta (
        guild_id      TEXT PRIMARY KEY,
        last_reset_at INTEGER NOT NULL,
        period        TEXT NOT NULL
      );

      CREATE TABLE bot_meta (
        key   TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `,
  },
];
