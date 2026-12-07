/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { MIGRATIONS } from './migrations.js';
import { logger } from '../core/logger.js';

export type Db = Database.Database;

export function databasePath(location = process.env.DATABASE_URL ?? './data/everything-discord-bot.db'): string {
  return location === ':memory:' ? location : resolve(location);
}

export function runMigrations(db: Db): void {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at INTEGER NOT NULL
  );`);
  const applied = new Set(
    (db.prepare('SELECT version FROM schema_migrations').all() as { version: number }[]).map((row) => row.version),
  );
  const insert = db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)');
  const apply = db.transaction(() => {
    for (const migration of MIGRATIONS) {
      if (applied.has(migration.version)) continue;
      db.exec(migration.sql);
      insert.run(migration.version, migration.name, Date.now());
      logger.info({ version: migration.version, name: migration.name }, 'Applied database migration');
    }
  });
  apply();
}

export function openDatabase(location = process.env.DATABASE_URL ?? './data/everything-discord-bot.db'): Db {
  const path = databasePath(location);
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.pragma('synchronous = NORMAL');
  runMigrations(db);
  return db;
}

/** Fetch or store a small key/value marker (used for reset scheduling). */
export function getMeta(db: Db, key: string): string | null {
  const row = db.prepare('SELECT value FROM bot_meta WHERE key = ?').get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setMeta(db: Db, key: string, value: string): void {
  db.prepare('INSERT INTO bot_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
    key,
    value,
  );
}
