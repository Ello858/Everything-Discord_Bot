/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import 'dotenv/config';
import { openDatabase, databasePath } from '../db/index.js';

const location = process.env.DATABASE_URL ?? './data/everything-discord-bot.db';
const db = openDatabase(location);
const version = db.prepare('SELECT MAX(version) AS version FROM schema_migrations').get() as { version: number | null };
console.log(`Database ready at ${databasePath(location)} (schema version ${version.version ?? 0}).`);
db.close();
