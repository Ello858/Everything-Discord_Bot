/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import type { Db } from '../index.js';
import type { ModerationAction, ModerationCategory } from '../../domain/settings.js';
import { normalizeTerm, type WordMatchMode, type WordRecord } from '../../domain/words.js';

interface WordRow {
  id: number;
  guild_id: string;
  term: string;
  normalized: string;
  category: string;
  match_mode: string;
  case_sensitive: number;
  enabled: number;
  do_count: number;
  do_moderate: number;
  do_log: number;
  action: string;
  created_by: string;
  created_at: number;
}

function toRecord(row: WordRow): WordRecord {
  return {
    id: row.id,
    guildId: row.guild_id,
    term: row.term,
    normalized: row.normalized,
    category: row.category as ModerationCategory | 'custom',
    matchMode: row.match_mode as WordMatchMode,
    caseSensitive: Boolean(row.case_sensitive),
    enabled: Boolean(row.enabled),
    doCount: Boolean(row.do_count),
    doModerate: Boolean(row.do_moderate),
    doLog: Boolean(row.do_log),
    action: row.action as ModerationAction,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

export interface AddWordInput {
  guildId: string;
  term: string;
  category: ModerationCategory | 'custom';
  matchMode: WordMatchMode;
  caseSensitive: boolean;
  doCount: boolean;
  doModerate: boolean;
  doLog: boolean;
  action: ModerationAction;
  createdBy: string;
}

export class WordsRepository {
  constructor(private readonly db: Db) {}

  list(guildId: string): WordRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM guild_words WHERE guild_id = ? ORDER BY created_at ASC')
      .all(guildId) as WordRow[];
    return rows.map(toRecord);
  }

  get(guildId: string, id: number): WordRecord | null {
    const row = this.db.prepare('SELECT * FROM guild_words WHERE guild_id = ? AND id = ?').get(guildId, id) as
      | WordRow
      | undefined;
    return row ? toRecord(row) : null;
  }

  find(guildId: string, term: string, category?: string): WordRecord[] {
    const normalized = normalizeTerm(term);
    const rows = category
      ? (this.db
          .prepare('SELECT * FROM guild_words WHERE guild_id = ? AND normalized = ? AND category = ?')
          .all(guildId, normalized, category) as WordRow[])
      : (this.db
          .prepare('SELECT * FROM guild_words WHERE guild_id = ? AND normalized = ?')
          .all(guildId, normalized) as WordRow[]);
    return rows.map(toRecord);
  }

  add(input: AddWordInput): WordRecord {
    const normalized = normalizeTerm(input.term);
    const info = this.db
      .prepare(
        `INSERT INTO guild_words
          (guild_id, term, normalized, category, match_mode, case_sensitive, enabled,
           do_count, do_moderate, do_log, action, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(guild_id, normalized, category) DO UPDATE SET
           term = excluded.term,
           match_mode = excluded.match_mode,
           case_sensitive = excluded.case_sensitive,
           do_count = excluded.do_count,
           do_moderate = excluded.do_moderate,
           do_log = excluded.do_log,
           action = excluded.action`,
      )
      .run(
        input.guildId,
        input.term.trim(),
        normalized,
        input.category,
        input.matchMode,
        input.caseSensitive ? 1 : 0,
        input.doCount ? 1 : 0,
        input.doModerate ? 1 : 0,
        input.doLog ? 1 : 0,
        input.action,
        input.createdBy,
        Date.now(),
      );
    const id = Number(info.lastInsertRowid);
    const existing = this.db
      .prepare('SELECT * FROM guild_words WHERE guild_id = ? AND normalized = ? AND category = ?')
      .get(input.guildId, normalized, input.category) as WordRow | undefined;
    if (existing) return toRecord(existing);
    const fallback = this.get(input.guildId, id);
    if (!fallback) throw new Error('Failed to store word');
    return fallback;
  }

  remove(guildId: string, id: number): boolean {
    return this.db.prepare('DELETE FROM guild_words WHERE guild_id = ? AND id = ?').run(guildId, id).changes > 0;
  }

  removeByTerm(guildId: string, term: string): number {
    return this.db
      .prepare('DELETE FROM guild_words WHERE guild_id = ? AND normalized = ?')
      .run(guildId, normalizeTerm(term)).changes;
  }

  setEnabled(guildId: string, id: number, enabled: boolean): boolean {
    return (
      this.db
        .prepare('UPDATE guild_words SET enabled = ? WHERE guild_id = ? AND id = ?')
        .run(enabled ? 1 : 0, guildId, id).changes > 0
    );
  }

  update(
    guildId: string,
    id: number,
    patch: Partial<Pick<WordRecord, 'doCount' | 'doModerate' | 'doLog' | 'action' | 'category' | 'matchMode' | 'caseSensitive'>>,
  ): boolean {
    const sets: string[] = [];
    const values: unknown[] = [];
    if (patch.doCount !== undefined) {
      sets.push('do_count = ?');
      values.push(patch.doCount ? 1 : 0);
    }
    if (patch.doModerate !== undefined) {
      sets.push('do_moderate = ?');
      values.push(patch.doModerate ? 1 : 0);
    }
    if (patch.doLog !== undefined) {
      sets.push('do_log = ?');
      values.push(patch.doLog ? 1 : 0);
    }
    if (patch.action !== undefined) {
      sets.push('action = ?');
      values.push(patch.action);
    }
    if (patch.category !== undefined) {
      sets.push('category = ?');
      values.push(patch.category);
    }
    if (patch.matchMode !== undefined) {
      sets.push('match_mode = ?');
      values.push(patch.matchMode);
    }
    if (patch.caseSensitive !== undefined) {
      sets.push('case_sensitive = ?');
      values.push(patch.caseSensitive ? 1 : 0);
    }
    if (sets.length === 0) return false;
    values.push(guildId, id);
    return (
      this.db.prepare(`UPDATE guild_words SET ${sets.join(', ')} WHERE guild_id = ? AND id = ?`).run(...values).changes > 0
    );
  }

  countAll(guildId: string): number {
    const row = this.db.prepare('SELECT COUNT(*) AS c FROM guild_words WHERE guild_id = ?').get(guildId) as {
      c: number;
    };
    return row.c;
  }

  // ── Allowlist ─────────────────────────────────────────────────────────────

  allowlist(guildId: string): string[] {
    const rows = this.db
      .prepare('SELECT normalized FROM guild_allowlist WHERE guild_id = ? ORDER BY normalized ASC')
      .all(guildId) as { normalized: string }[];
    return rows.map((row) => row.normalized);
  }

  addAllow(guildId: string, term: string): void {
    this.db
      .prepare('INSERT OR IGNORE INTO guild_allowlist (guild_id, normalized, created_at) VALUES (?, ?, ?)')
      .run(guildId, normalizeTerm(term), Date.now());
  }

  removeAllow(guildId: string, term: string): boolean {
    return (
      this.db
        .prepare('DELETE FROM guild_allowlist WHERE guild_id = ? AND normalized = ?')
        .run(guildId, normalizeTerm(term)).changes > 0
    );
  }

  deleteGuildData(guildId: string): void {
    this.db.prepare('DELETE FROM guild_words WHERE guild_id = ?').run(guildId);
    this.db.prepare('DELETE FROM guild_allowlist WHERE guild_id = ?').run(guildId);
  }
}
