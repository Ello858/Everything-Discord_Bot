/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import type { Db } from '../index.js';
import type { CounterCategory } from '../../domain/settings.js';

export interface RecordEventInput {
  guildId: string;
  userId: string;
  channelId: string;
  messageId: string;
  termKey: string;
  publicLabel: string;
  category: CounterCategory;
  occurrence: number;
  countedAt: number;
}

export interface CategoryCount {
  category: string;
  count: number;
}

export interface TermCount {
  termKey: string;
  label: string;
  category: string;
  count: number;
}

export interface UserCount {
  userId: string;
  count: number;
}

export interface ServerSummary {
  total: number;
  distinctTerms: number;
  categories: CategoryCount[];
  terms: TermCount[];
  users: UserCount[];
}

export class CounterRepository {
  constructor(private readonly db: Db) {}

  /** Insert one occurrence. Duplicate (message, term, occurrence) rows are ignored. */
  record(input: RecordEventInput): boolean {
    const info = this.db
      .prepare(
        `INSERT OR IGNORE INTO swear_events
          (guild_id, user_id, channel_id, message_id, term_key, public_label, category, occurrence, counted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.guildId,
        input.userId,
        input.channelId,
        input.messageId,
        input.termKey,
        input.publicLabel,
        input.category,
        input.occurrence,
        input.countedAt,
      );
    return info.changes > 0;
  }

  /** Re-count an edited message from scratch. */
  deleteForMessage(messageId: string): void {
    this.db.prepare('DELETE FROM swear_events WHERE message_id = ?').run(messageId);
  }

  deleteUserData(guildId: string, userId: string): number {
    return this.db.prepare('DELETE FROM swear_events WHERE guild_id = ? AND user_id = ?').run(guildId, userId).changes;
  }

  resetGuild(guildId: string): number {
    this.db.prepare('DELETE FROM milestone_awards WHERE guild_id = ?').run(guildId);
    return this.db.prepare('DELETE FROM swear_events WHERE guild_id = ?').run(guildId).changes;
  }

  deleteOlderThan(cutoff: number, guildId?: string): number {
    if (guildId) {
      return this.db
        .prepare('DELETE FROM swear_events WHERE guild_id = ? AND counted_at < ?')
        .run(guildId, cutoff).changes;
    }
    return this.db.prepare('DELETE FROM swear_events WHERE counted_at < ?').run(cutoff).changes;
  }

  total(guildId: string, since = 0): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS c FROM swear_events WHERE guild_id = ? AND counted_at >= ?')
      .get(guildId, since) as { c: number };
    return row.c;
  }

  userTotal(guildId: string, userId: string, since = 0): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS c FROM swear_events WHERE guild_id = ? AND user_id = ? AND counted_at >= ?')
      .get(guildId, userId, since) as { c: number };
    return row.c;
  }

  userCategoryBreakdown(guildId: string, userId: string, since = 0): CategoryCount[] {
    return this.db
      .prepare(
        `SELECT category, COUNT(*) AS count FROM swear_events
         WHERE guild_id = ? AND user_id = ? AND counted_at >= ?
         GROUP BY category ORDER BY count DESC`,
      )
      .all(guildId, userId, since) as CategoryCount[];
  }

  userTopTerm(guildId: string, userId: string, since = 0): TermCount | null {
    const row = this.db
      .prepare(
        `SELECT term_key AS termKey, public_label AS label, category, COUNT(*) AS count
         FROM swear_events WHERE guild_id = ? AND user_id = ? AND counted_at >= ?
         GROUP BY term_key, public_label, category ORDER BY count DESC LIMIT 1`,
      )
      .get(guildId, userId, since) as TermCount | undefined;
    return row ?? null;
  }

  userRank(guildId: string, userId: string, since = 0): number {
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS rank FROM (
           SELECT user_id, COUNT(*) AS c FROM swear_events
           WHERE guild_id = ? AND counted_at >= ?
           GROUP BY user_id HAVING c > (
             SELECT COUNT(*) FROM swear_events WHERE guild_id = ? AND user_id = ? AND counted_at >= ?
           )
         )`,
      )
      .get(guildId, since, guildId, userId, since) as { rank: number };
    return row.rank + 1;
  }

  categories(guildId: string, since = 0): CategoryCount[] {
    return this.db
      .prepare(
        `SELECT category, COUNT(*) AS count FROM swear_events
         WHERE guild_id = ? AND counted_at >= ?
         GROUP BY category ORDER BY count DESC`,
      )
      .all(guildId, since) as CategoryCount[];
  }

  termCounts(guildId: string, since = 0, limit = 10): TermCount[] {
    return this.db
      .prepare(
        `SELECT term_key AS termKey, public_label AS label, category, COUNT(*) AS count
         FROM swear_events WHERE guild_id = ? AND counted_at >= ?
         GROUP BY term_key, public_label, category
         ORDER BY count DESC LIMIT ?`,
      )
      .all(guildId, since, limit) as TermCount[];
  }

  leaderboard(guildId: string, since = 0, limit = 10): UserCount[] {
    return this.db
      .prepare(
        `SELECT user_id AS userId, COUNT(*) AS count FROM swear_events
         WHERE guild_id = ? AND counted_at >= ?
         GROUP BY user_id ORDER BY count DESC LIMIT ?`,
      )
      .all(guildId, since, limit) as UserCount[];
  }

  summary(guildId: string, since = 0): ServerSummary {
    const total = this.total(guildId, since);
    const distinct = this.db
      .prepare('SELECT COUNT(DISTINCT term_key) AS c FROM swear_events WHERE guild_id = ? AND counted_at >= ?')
      .get(guildId, since) as { c: number };
    return {
      total,
      distinctTerms: distinct.c,
      categories: this.categories(guildId, since),
      terms: this.termCounts(guildId, since, 5),
      users: this.leaderboard(guildId, since, 5),
    };
  }

  // ── Reset scheduling ──────────────────────────────────────────────────────

  getResetMeta(guildId: string): { lastResetAt: number; period: string } | null {
    const row = this.db
      .prepare('SELECT last_reset_at AS lastResetAt, period FROM counter_meta WHERE guild_id = ?')
      .get(guildId) as { lastResetAt: number; period: string } | undefined;
    return row ?? null;
  }

  setResetMeta(guildId: string, lastResetAt: number, period: string): void {
    this.db
      .prepare(
        `INSERT INTO counter_meta (guild_id, last_reset_at, period) VALUES (?, ?, ?)
         ON CONFLICT(guild_id) DO UPDATE SET last_reset_at = excluded.last_reset_at, period = excluded.period`,
      )
      .run(guildId, lastResetAt, period);
  }

  // ── Milestones ────────────────────────────────────────────────────────────

  hasMilestone(guildId: string, userId: string, milestone: number): boolean {
    return Boolean(
      this.db
        .prepare('SELECT 1 FROM milestone_awards WHERE guild_id = ? AND user_id = ? AND milestone = ?')
        .get(guildId, userId, milestone),
    );
  }

  awardMilestone(guildId: string, userId: string, milestone: number): void {
    this.db
      .prepare('INSERT OR IGNORE INTO milestone_awards (guild_id, user_id, milestone, announced_at) VALUES (?, ?, ?, ?)')
      .run(guildId, userId, milestone, Date.now());
  }
}
