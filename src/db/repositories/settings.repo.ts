/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import type { Db } from '../index.js';
import type { GuildSettings } from '../../domain/settings.js';

export class SettingsRepository {
  constructor(private readonly db: Db) {}

  getRaw(guildId: string): unknown | null {
    const row = this.db.prepare('SELECT data FROM guild_settings WHERE guild_id = ?').get(guildId) as
      | { data: string }
      | undefined;
    if (!row) return null;
    try {
      return JSON.parse(row.data) as unknown;
    } catch {
      return null;
    }
  }

  save(guildId: string, settings: GuildSettings): void {
    this.db
      .prepare(
        `INSERT INTO guild_settings (guild_id, data, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(guild_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
      )
      .run(guildId, JSON.stringify(settings), Date.now());
  }

  delete(guildId: string): void {
    this.db.prepare('DELETE FROM guild_settings WHERE guild_id = ?').run(guildId);
  }

  allGuildIds(): string[] {
    return (this.db.prepare('SELECT guild_id FROM guild_settings').all() as { guild_id: string }[]).map(
      (row) => row.guild_id,
    );
  }
}
