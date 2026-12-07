/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import type { ModerationAction, ModerationCategory } from './settings.js';

export type WordMatchMode = 'word' | 'phrase' | 'substring';

export interface WordRecord {
  id: number;
  guildId: string;
  term: string;
  normalized: string;
  category: ModerationCategory | 'custom';
  matchMode: WordMatchMode;
  caseSensitive: boolean;
  enabled: boolean;
  doCount: boolean;
  doModerate: boolean;
  doLog: boolean;
  action: ModerationAction;
  createdBy: string;
  createdAt: number;
}

export function normalizeTerm(term: string): string {
  return term.trim().toLowerCase().replace(/\s+/g, ' ');
}
