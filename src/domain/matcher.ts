/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { CATEGORY_META, type CounterCategory, type GuildSettings, type ModerationAction, type ModerationCategory } from './settings.js';
import { LEXICON } from './lexicon.js';
import { normalizeTerm, type WordMatchMode, type WordRecord } from './words.js';

export interface CompiledTerm {
  /** Stable identity: normalized term + category. */
  key: string;
  term: string;
  /** Neutral text safe to show publicly. */
  label: string;
  category: ModerationCategory | null;
  counterCategory: CounterCategory;
  sensitive: boolean;
  source: 'builtin' | 'custom';
  wordId: number | null;
  matchMode: WordMatchMode;
  doCount: boolean;
  doModerate: boolean;
  doLog: boolean;
  action: ModerationAction;
  regex: RegExp;
}

export interface TermMatch {
  term: CompiledTerm;
  index: number;
  text: string;
}

const REGEX_SPECIALS = /[.*+?^${}()|[\]\\]/g;

function escapeRegex(value: string): string {
  return value.replace(REGEX_SPECIALS, '\\$&');
}

function buildRegex(term: string, mode: WordMatchMode, caseSensitive: boolean): RegExp {
  const flags = caseSensitive ? 'gu' : 'giu';
  const escaped = escapeRegex(term);
  if (mode === 'substring') return new RegExp(escaped, flags);
  if (mode === 'phrase') {
    const parts = escaped.split(/\s+/).filter(Boolean);
    return new RegExp(`(?<![\\p{L}\\p{N}_])${parts.join('[\\s\\p{Z}]+')}(?![\\p{L}\\p{N}_])`, flags);
  }
  return new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, flags);
}

/**
 * Remove material that should not be attributed to the author: code blocks,
 * inline code, blockquotes, quoted speech and URLs. Characters are replaced
 * with spaces so match offsets still line up with the original message.
 */
export function stripIgnorable(content: string): string {
  return content
    .replace(/```[\s\S]*?```/g, (m) => ' '.repeat(m.length))
    .replace(/`[^`\n]+`/g, (m) => ' '.repeat(m.length))
    .replace(/^[ \t]*>.*$/gm, (m) => ' '.repeat(m.length))
    .replace(/https?:\/\/\S+/gi, (m) => ' '.repeat(m.length))
    .replace(/"[^"\n]{1,600}"/g, (m) => ' '.repeat(m.length))
    .replace(/[“”«»][^“”«»\n]{1,600}[“”«»]/g, (m) => ' '.repeat(m.length));
}

export interface MatcherOptions {
  settings: GuildSettings;
  words: WordRecord[];
  allowlist: string[];
}

/** Build the complete matcher: built-in lexicon (filtered by toggles) + guild words. */
export function compileMatcher({ settings, words, allowlist }: MatcherOptions): CompiledTerm[] {
  const allowed = new Set(allowlist.map((entry) => normalizeTerm(entry)));
  const compiled = new Map<string, CompiledTerm>();
  const counterEnabled = settings.counter.enabled;
  const detectionEnabled = settings.words.detectionEnabled;

  for (const entry of LEXICON) {
    const normalized = normalizeTerm(entry.term);
    if (allowed.has(normalized)) continue;
    const rule = settings.moderation.ai.categories[entry.category];
    const sensitive = CATEGORY_META[entry.category].sensitive;
    const counterRule = settings.counter.categories[entry.counterCategory];
    const doCount = counterEnabled && Boolean(counterRule?.enabled);
    // Word detection is its own feature and stays alive without Gemini. Each
    // category's ON/OFF switch and action still apply.
    const doModerate = detectionEnabled && rule.enabled && rule.action !== 'ignore';
    if (!doCount && !doModerate) continue;
    const key = `${normalized}::${entry.category}`;
    compiled.set(key, {
      key,
      term: entry.term,
      label: entry.label,
      category: entry.category,
      counterCategory: entry.counterCategory,
      sensitive,
      source: 'builtin',
      wordId: null,
      matchMode: 'phrase',
      doCount,
      doModerate,
      doLog: true,
      action: rule.action,
      regex: buildRegex(entry.term, 'phrase', false),
    });
  }

  for (const word of words) {
    if (!word.enabled) continue;
    const normalized = normalizeTerm(word.term);
    if (!normalized || allowed.has(normalized)) continue;
    const isCustomCategory = word.category === 'custom';
    const rule = isCustomCategory ? null : settings.moderation.ai.categories[word.category as ModerationCategory];
    const sensitive = isCustomCategory ? false : CATEGORY_META[word.category as ModerationCategory].sensitive;
    const counterEnabledForCustom = Boolean(settings.counter.categories.custom?.enabled);
    const doCount = word.doCount && counterEnabled && counterEnabledForCustom;
    const doModerate = detectionEnabled && word.doModerate && (rule?.enabled ?? true);
    if (!doCount && !doModerate) continue;
    const action = isCustomCategory ? word.action : (rule?.action ?? word.action);
    const key = `${normalized}::custom::${word.id}`;
    compiled.set(key, {
      key,
      term: word.term,
      label: sensitive ? `${CATEGORY_META[word.category as ModerationCategory].label} (custom term)` : word.term,
      category: isCustomCategory ? null : (word.category as ModerationCategory),
      counterCategory: 'custom',
      sensitive,
      source: 'custom',
      wordId: word.id,
      matchMode: word.matchMode,
      doCount,
      doModerate,
      doLog: word.doLog,
      action,
      regex: buildRegex(word.term, word.matchMode, word.caseSensitive),
    });
  }

  return [...compiled.values()];
}

/** Every occurrence in `content`, including repeats of the same word. */
export function findMatches(content: string, terms: CompiledTerm[], ignoreQuotedText: boolean): TermMatch[] {
  if (!content || terms.length === 0) return [];
  const haystack = ignoreQuotedText ? stripIgnorable(content) : content;
  const raw: { term: CompiledTerm; index: number; text: string; length: number }[] = [];

  for (const entry of terms) {
    entry.regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = entry.regex.exec(haystack)) !== null) {
      const text = match[0];
      if (!text) {
        entry.regex.lastIndex += 1;
        continue;
      }
      raw.push({ term: entry, index: match.index, text, length: text.length });
    }
  }

  raw.sort((a, b) => a.index - b.index || b.length - a.length);
  const accepted: TermMatch[] = [];
  let lastEnd = -1;
  for (const candidate of raw) {
    if (candidate.index < lastEnd) continue;
    accepted.push({ term: candidate.term, index: candidate.index, text: candidate.text });
    lastEnd = candidate.index + candidate.length;
  }
  return accepted;
}

/** Occurrence index per term key so repeated words in one message are distinct. */
export function occurrenceKey(match: TermMatch, seen: Map<string, number>): string {
  const next = (seen.get(match.term.key) ?? 0) + 1;
  seen.set(match.term.key, next);
  return next.toString();
}
