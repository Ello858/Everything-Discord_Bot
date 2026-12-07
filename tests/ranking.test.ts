import './env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { rankCandidates, scoreCandidate, type RankingPreferences, type TrackCandidate } from '../src/domain/music/ranking.js';

function track(overrides: Partial<TrackCandidate> & { title: string }): TrackCandidate {
  return {
    id: overrides.id ?? overrides.title,
    artist: overrides.artist ?? 'Artist',
    uploader: overrides.uploader ?? 'Uploader',
    durationSec: overrides.durationSec ?? 200,
    url: overrides.url ?? `https://example.com/${encodeURIComponent(overrides.title)}`,
    source: overrides.source ?? 'youtube',
    official: overrides.official ?? false,
    viewCount: overrides.viewCount ?? 1000,
    ...overrides,
  };
}

function prefs(overrides: Partial<RankingPreferences> = {}): RankingPreferences {
  return {
    prioritizeOriginals: true,
    wantsRemix: false,
    wantsLive: false,
    wantsCover: false,
    wantsInstrumental: false,
    maxDurationSec: 3600,
    allowExplicit: true,
    ...overrides,
  };
}

test('the original release outranks a popular nightcore remix', () => {
  const original = track({ title: 'Song', official: true, viewCount: 1000 });
  const remix = track({ title: 'Song (Nightcore Remix)', viewCount: 50_000_000 });
  const ranked = rankCandidates([remix, original], prefs());
  assert.equal(ranked[0]?.title, 'Song');
  assert.ok(scoreCandidate(original, prefs()) > scoreCandidate(remix, prefs()));
});

test('requesting a remix flips the preference', () => {
  const original = track({ title: 'Song', official: true });
  const remix = track({ title: 'Song (Remix)' });
  const ranked = rankCandidates([original, remix], prefs({ wantsRemix: true }));
  assert.equal(ranked[0]?.title, 'Song (Remix)');
});

test('live versions are demoted unless requested', () => {
  const studio = track({ title: 'Song' });
  const live = track({ title: 'Song (Live at Wembley)' });
  assert.equal(rankCandidates([live, studio], prefs())[0]?.title, 'Song');
  assert.equal(rankCandidates([studio, live], prefs({ wantsLive: true }))[0]?.title, 'Song (Live at Wembley)');
});

test('tracks longer than the limit are removed', () => {
  const short = track({ title: 'Short', durationSec: 180 });
  const long = track({ title: 'Long', durationSec: 7200 });
  const ranked = rankCandidates([short, long], prefs({ maxDurationSec: 3600 }));
  assert.deepEqual(ranked.map((entry) => entry.title), ['Short']);
});

test('explicit tracks are filtered when not allowed', () => {
  const clean = track({ title: 'Clean' });
  const explicit = track({ title: 'Explicit', explicit: true });
  const ranked = rankCandidates([clean, explicit], prefs({ allowExplicit: false }));
  assert.deepEqual(ranked.map((entry) => entry.title), ['Clean']);
});

test('artist match boosts the intended result', () => {
  const wanted = track({ title: 'Numb', artist: 'Linkin Park', official: true });
  const other = track({ title: 'Numb', artist: 'Cover Band', official: true });
  const ranked = rankCandidates([other, wanted], prefs({ artist: 'Linkin Park', title: 'Numb' }));
  assert.equal(ranked[0]?.artist, 'Linkin Park');
});

test('official uploads outrank unofficial reuploads', () => {
  const official = track({ title: 'Song', official: true });
  const reupload = track({ title: 'Song', official: false, viewCount: 9_000_000 });
  assert.equal(rankCandidates([reupload, official], prefs())[0]?.official, true);
});
