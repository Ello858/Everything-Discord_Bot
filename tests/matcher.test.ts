import './env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { compileMatcher, findMatches, stripIgnorable } from '../src/domain/matcher.js';
import { resolveSettings } from '../src/domain/settings.js';
import type { WordRecord } from '../src/domain/words.js';

function matcher(settings = resolveSettings(null), words: WordRecord[] = [], allowlist: string[] = []) {
  return compileMatcher({ settings, words, allowlist });
}

function wordsIn(content: string, options?: { settings?: ReturnType<typeof resolveSettings>; allowlist?: string[]; quoted?: boolean }) {
  return findMatches(content, matcher(options?.settings, [], options?.allowlist), options?.quoted ?? true).map((match) => match.term.term);
}

test('whole-word matching ignores substrings of unrelated words', () => {
  assert.deepEqual(wordsIn('what a scrap'), []);
  assert.deepEqual(wordsIn('what a crap'), ['crap']);
});

test('repeated occurrences of the same word are all returned', () => {
  assert.deepEqual(wordsIn('fuck fuck fuck'), ['fuck', 'fuck', 'fuck']);
});

test('longer terms win over their shorter prefix at the same position', () => {
  assert.deepEqual(wordsIn('that is fucking awful'), ['fucking']);
});

test('phrases match with flexible whitespace', () => {
  assert.deepEqual(wordsIn('you son   of a bitch'), ['son of a bitch']);
});

test('allowlisted words are removed from detection', () => {
  assert.deepEqual(wordsIn('fuck shit', { allowlist: ['fuck'] }), ['shit']);
});

test('blockquotes, inline code, code blocks and URLs are ignored', () => {
  const content = ['> fuck', '`shit`', '```', 'bastard', '```', 'see https://example.com/crap'].join('\n');
  assert.deepEqual(wordsIn(content), []);
});

test('ignoring quoted text can be disabled', () => {
  assert.deepEqual(wordsIn('"fuck"', { quoted: false }), ['fuck']);
  assert.deepEqual(wordsIn('"fuck"', { quoted: true }), []);
});

test('stripIgnorable preserves string length so offsets still line up', () => {
  const source = 'hello "fuck" world';
  const stripped = stripIgnorable(source);
  assert.equal(stripped.length, source.length);
  assert.ok(!stripped.includes('fuck'));
});

test('custom words honour word, phrase and substring modes', () => {
  const base = {
    guildId: 'g1',
    caseSensitive: false,
    enabled: true,
    doCount: true,
    doModerate: true,
    doLog: true,
    action: 'delete' as const,
    createdBy: 'admin',
    createdAt: Date.now(),
  };
  const customWord = (id: number, term: string, matchMode: WordRecord['matchMode']): WordRecord => ({
    ...base,
    id,
    term,
    normalized: term.toLowerCase(),
    category: 'custom',
    matchMode,
  });
  const settings = resolveSettings(null);
  const terms = compileMatcher({
    settings,
    words: [customWord(1, 'zzz', 'word'), customWord(2, 'qqq', 'substring'), customWord(3, 'two words', 'phrase')],
    allowlist: [],
  });
  assert.deepEqual(findMatches('azzzb', terms, false), []);
  assert.deepEqual(findMatches('aqqqb', terms, false).map((match) => match.text), ['qqq']);
  assert.deepEqual(findMatches('two   words', terms, false).map((match) => match.text), ['two   words']);
});

test('disabled categories do not produce moderation matches', () => {
  const settings = resolveSettings(null);
  settings.moderation.ai.categories.general_profanity.enabled = false;
  settings.moderation.ai.categories.general_profanity.action = 'delete';
  const terms = compileMatcher({ settings, words: [], allowlist: [] });
  const profanity = terms.filter((term) => term.category === 'general_profanity');
  assert.ok(profanity.length > 0, 'the counter may still track the word');
  assert.equal(profanity.filter((term) => term.doModerate).length, 0, 'but moderation must be off');
});
