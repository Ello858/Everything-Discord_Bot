/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
export interface TrackCandidate {
  id: string;
  title: string;
  artist: string;
  uploader: string;
  durationSec: number;
  url: string;
  thumbnail?: string;
  viewCount?: number;
  source: 'youtube' | 'soundcloud' | 'direct';
  /** Best-effort official-channel detection. */
  official: boolean;
  explicit?: boolean;
}

export interface RankingPreferences {
  /** Server-level preference (music.prioritizeOriginals). */
  prioritizeOriginals: boolean;
  /** Explicit request signals from the AI intent or heuristic parser. */
  wantsRemix: boolean;
  wantsLive: boolean;
  wantsCover: boolean;
  wantsInstrumental: boolean;
  wantsSlowed?: boolean;
  artist?: string;
  title?: string;
  maxDurationSec: number;
  allowExplicit: boolean;
  /** Words the listener wants to avoid, e.g. "remix". */
  excludeTerms?: string[];
}

const REMIX_RE = /\b(remix|rmx|bootleg|mashup|mash-up|flip|edit|vip mix)\b/i;
const SLOWED_RE = /\b(slowed|reverb|sped\s?up|speed\s?up|nightcore|daycore|8d|bass\s?boost|chipmunk)\b/i;
const COVER_RE = /\b(cover|karaoke|instrumental|fan\s?made|ai\s?cover|tribute)\b/i;
const LIVE_RE = /\b(live|concert|performance|session|unplugged)\b/i;
const LYRICS_RE = /\b(lyrics?|letra|paroles)\b/i;
const OFFICIAL_AUDIO_RE = /\bofficial\s+(audio|music\s+video|video|visualizer)\b/i;

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasPhrase(haystack: string, needle: string): boolean {
  const normalizedNeedle = normalize(needle);
  if (!normalizedNeedle) return false;
  return ` ${normalize(haystack)} `.includes(` ${normalizedNeedle} `);
}

/**
 * Score a candidate. Positive is good; anything strongly violating the stated
 * preference (a nightcore upload for "play the original") is pushed far below
 * zero and filtered out by rankCandidates when better options exist.
 */
export function scoreCandidate(track: TrackCandidate, prefs: RankingPreferences): number {
  let score = 100;
  const title = track.title;
  const haystack = `${track.title} ${track.uploader}`;

  const isRemix = REMIX_RE.test(title);
  const isSlowed = SLOWED_RE.test(title);
  const isCover = COVER_RE.test(title);
  const isLive = LIVE_RE.test(title);
  const isLyrics = LYRICS_RE.test(title);

  const preferOriginals = prefs.prioritizeOriginals;
  const wantsRemix = prefs.wantsRemix || prefs.wantsSlowed === true;

  if (!wantsRemix) {
    if (isRemix) score -= 70;
    if (isSlowed) score -= 80;
    if (isCover && !prefs.wantsCover) score -= 45;
    if (isLyrics) score -= 4;
  } else {
    // The request explicitly asked for a remix/slowed version: favour those and
    // demote the plain original so the user actually gets what they asked for.
    if (isRemix || isSlowed) score += 45;
    else score -= 10;
  }

  if (isLive) score += prefs.wantsLive ? 35 : -45;
  if (isCover && prefs.wantsCover) score += 30;
  if (/\binstrumental\b/i.test(title)) score += prefs.wantsInstrumental ? 30 : -15;

  if (preferOriginals) {
    if (track.official) score += 40;
    else score -= 10;
    if (OFFICIAL_AUDIO_RE.test(title)) score += 10;
  } else if (track.official) {
    score += 10;
  }

  if (prefs.artist) {
    if (hasPhrase(track.artist, prefs.artist) || hasPhrase(track.uploader, prefs.artist)) score += 35;
    else if (normalize(haystack).includes(normalize(prefs.artist))) score += 15;
    else score -= 20;
  }

  if (prefs.title) {
    if (hasPhrase(track.title, prefs.title)) score += 40;
    else if (normalize(track.title).includes(normalize(prefs.title))) score += 18;
  }

  if (prefs.maxDurationSec > 0 && track.durationSec > prefs.maxDurationSec) score -= 120;
  if (track.durationSec > 0 && track.durationSec < 40) score -= 40;
  if (track.durationSec > 45 && track.durationSec < 60) score -= 6;

  if (!prefs.allowExplicit && track.explicit) score -= 70;

  for (const term of prefs.excludeTerms ?? []) {
    if (term && normalize(haystack).includes(normalize(term))) score -= 60;
  }

  if (typeof track.viewCount === 'number' && track.viewCount > 0) {
    score += Math.min(12, Math.log10(track.viewCount) * 2);
  }

  return score;
}

/** Rank candidates, dropping clear mismatches when a good option exists. */
export function rankCandidates(tracks: TrackCandidate[], prefs: RankingPreferences): TrackCandidate[] {
  // Explicit tracks are never offered when the server/user disallows them.
  const eligible = prefs.allowExplicit ? tracks : tracks.filter((track) => !track.explicit);
  const scored = eligible.map((track) => ({ track, score: scoreCandidate(track, prefs) }));
  scored.sort((a, b) => b.score - a.score);
  const positive = scored.filter((entry) => entry.score > 0);
  const usable = positive.length > 0 ? positive : scored;
  return usable.map((entry) => entry.track);
}

export const ORIGINAL_PRIORITY_PATTERNS = {
  remix: REMIX_RE,
  slowed: SLOWED_RE,
  cover: COVER_RE,
  live: LIVE_RE,
  lyrics: LYRICS_RE,
};
