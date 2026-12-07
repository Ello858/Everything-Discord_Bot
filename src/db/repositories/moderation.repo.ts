/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import type { Db } from '../index.js';

export type CaseType =
  | 'warn'
  | 'timeout'
  | 'kick'
  | 'ban'
  | 'unban'
  | 'clearwarnings'
  | 'note'
  | 'ai_action'
  | 'automod';

export interface CaseRecord {
  id: number;
  guildId: string;
  caseNumber: number;
  type: CaseType;
  userId: string;
  moderatorId: string;
  reason: string | null;
  source: string;
  metadata: Record<string, unknown> | null;
  createdAt: number;
}

export interface WarningRecord {
  id: number;
  guildId: string;
  userId: string;
  moderatorId: string;
  reason: string | null;
  caseNumber: number | null;
  active: boolean;
  createdAt: number;
  expiresAt: number | null;
}

interface CaseRow {
  id: number;
  guild_id: string;
  case_number: number;
  type: string;
  user_id: string;
  moderator_id: string;
  reason: string | null;
  source: string;
  metadata: string | null;
  created_at: number;
}

interface WarningRow {
  id: number;
  guild_id: string;
  user_id: string;
  moderator_id: string;
  reason: string | null;
  case_number: number | null;
  active: number;
  created_at: number;
  expires_at: number | null;
}

function toCase(row: CaseRow): CaseRecord {
  let metadata: Record<string, unknown> | null = null;
  if (row.metadata) {
    try {
      metadata = JSON.parse(row.metadata) as Record<string, unknown>;
    } catch {
      metadata = null;
    }
  }
  return {
    id: row.id,
    guildId: row.guild_id,
    caseNumber: row.case_number,
    type: row.type as CaseType,
    userId: row.user_id,
    moderatorId: row.moderator_id,
    reason: row.reason,
    source: row.source,
    metadata,
    createdAt: row.created_at,
  };
}

function toWarning(row: WarningRow): WarningRecord {
  return {
    id: row.id,
    guildId: row.guild_id,
    userId: row.user_id,
    moderatorId: row.moderator_id,
    reason: row.reason,
    caseNumber: row.case_number,
    active: Boolean(row.active),
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

export interface CreateCaseInput {
  guildId: string;
  type: CaseType;
  userId: string;
  moderatorId: string;
  reason?: string | null;
  source?: string;
  metadata?: Record<string, unknown> | null;
}

export class ModerationRepository {
  constructor(private readonly db: Db) {}

  createCase(input: CreateCaseInput): CaseRecord {
    const run = this.db.transaction((): CaseRecord => {
      const row = this.db
        .prepare('SELECT COALESCE(MAX(case_number), 0) + 1 AS next FROM moderation_cases WHERE guild_id = ?')
        .get(input.guildId) as { next: number };
      const now = Date.now();
      const info = this.db
        .prepare(
          `INSERT INTO moderation_cases
            (guild_id, case_number, type, user_id, moderator_id, reason, source, metadata, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          input.guildId,
          row.next,
          input.type,
          input.userId,
          input.moderatorId,
          input.reason ?? null,
          input.source ?? 'manual',
          input.metadata ? JSON.stringify(input.metadata) : null,
          now,
        );
      const stored = this.db
        .prepare('SELECT * FROM moderation_cases WHERE id = ?')
        .get(Number(info.lastInsertRowid)) as CaseRow;
      return toCase(stored);
    });
    return run();
  }

  addWarning(input: {
    guildId: string;
    userId: string;
    moderatorId: string;
    reason: string | null;
    caseNumber: number | null;
    expiresAt: number | null;
  }): WarningRecord {
    const info = this.db
      .prepare(
        `INSERT INTO warnings (guild_id, user_id, moderator_id, reason, case_number, active, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
      )
      .run(
        input.guildId,
        input.userId,
        input.moderatorId,
        input.reason,
        input.caseNumber,
        Date.now(),
        input.expiresAt,
      );
    const row = this.db.prepare('SELECT * FROM warnings WHERE id = ?').get(Number(info.lastInsertRowid)) as WarningRow;
    return toWarning(row);
  }

  activeWarnings(guildId: string, userId: string): WarningRecord[] {
    const now = Date.now();
    this.db
      .prepare(
        'UPDATE warnings SET active = 0 WHERE guild_id = ? AND user_id = ? AND active = 1 AND expires_at IS NOT NULL AND expires_at < ?',
      )
      .run(guildId, userId, now);
    const rows = this.db
      .prepare('SELECT * FROM warnings WHERE guild_id = ? AND user_id = ? AND active = 1 ORDER BY created_at DESC')
      .all(guildId, userId) as WarningRow[];
    return rows.map(toWarning);
  }

  warningsForGuild(guildId: string, limit = 50): WarningRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM warnings WHERE guild_id = ? ORDER BY created_at DESC LIMIT ?')
      .all(guildId, limit) as WarningRow[];
    return rows.map(toWarning);
  }

  clearWarnings(guildId: string, userId: string | null): number {
    if (userId) {
      return this.db
        .prepare('UPDATE warnings SET active = 0 WHERE guild_id = ? AND user_id = ? AND active = 1')
        .run(guildId, userId).changes;
    }
    return this.db.prepare('UPDATE warnings SET active = 0 WHERE guild_id = ? AND active = 1').run(guildId).changes;
  }

  countActiveWarnings(guildId: string, userId: string): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS c FROM warnings WHERE guild_id = ? AND user_id = ? AND active = 1')
      .get(guildId, userId) as { c: number };
    return row.c;
  }

  listCases(guildId: string, userId: string, limit = 10): CaseRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM moderation_cases WHERE guild_id = ? AND user_id = ? ORDER BY id DESC LIMIT ?')
      .all(guildId, userId, limit) as CaseRow[];
    return rows.map(toCase);
  }

  deleteUserData(guildId: string, userId: string): void {
    this.db.prepare('DELETE FROM warnings WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
    this.db.prepare('DELETE FROM moderation_cases WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
  }
}
