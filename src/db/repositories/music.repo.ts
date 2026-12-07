/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import type { Db } from '../index.js';

export interface MusicPreferences {
  genres: string[];
  artists: string[];
  /** Set when the listener asked for remixes / slowed versions. */
  preferRemix: boolean;
  excludeExplicit: boolean;
}

export const DEFAULT_MUSIC_PREFERENCES: MusicPreferences = {
  genres: [],
  artists: [],
  preferRemix: false,
  excludeExplicit: false,
};

export class MusicRepository {
  constructor(private readonly db: Db) {}

  get(guildId: string, userId: string): MusicPreferences {
    const row = this.db
      .prepare('SELECT data FROM music_preferences WHERE guild_id = ? AND user_id = ?')
      .get(guildId, userId) as { data: string } | undefined;
    if (!row) return { ...DEFAULT_MUSIC_PREFERENCES, genres: [], artists: [] };
    try {
      const parsed = JSON.parse(row.data) as Partial<MusicPreferences>;
      return {
        genres: Array.isArray(parsed.genres) ? parsed.genres.filter((g): g is string => typeof g === 'string') : [],
        artists: Array.isArray(parsed.artists) ? parsed.artists.filter((a): a is string => typeof a === 'string') : [],
        preferRemix: Boolean(parsed.preferRemix),
        excludeExplicit: Boolean(parsed.excludeExplicit),
      };
    } catch {
      return { ...DEFAULT_MUSIC_PREFERENCES, genres: [], artists: [] };
    }
  }

  save(guildId: string, userId: string, prefs: MusicPreferences): void {
    this.db
      .prepare(
        `INSERT INTO music_preferences (guild_id, user_id, data, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(guild_id, user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
      )
      .run(guildId, userId, JSON.stringify(prefs), Date.now());
  }

  delete(guildId: string, userId: string): void {
    this.db.prepare('DELETE FROM music_preferences WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
  }
}
