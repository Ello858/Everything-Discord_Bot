/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
/**
 * A structured interpretation of a natural-language music request. Both Gemini
 * and the heuristic fallback produce this shape, so the rest of the music stack
 * does not care which one ran.
 */
export interface MusicIntent {
  query: string;
  artist?: string;
  title?: string;
  genre?: string;
  mood?: string;
  language?: string;
  era?: string;
  wantsRemix: boolean;
  wantsSlowed: boolean;
  wantsLive: boolean;
  wantsCover: boolean;
  wantsInstrumental: boolean;
  explicitOk: boolean;
  similarTo?: string;
  count: number;
}

export const DEFAULT_INTENT: MusicIntent = {
  query: '',
  wantsRemix: false,
  wantsSlowed: false,
  wantsLive: false,
  wantsCover: false,
  wantsInstrumental: false,
  explicitOk: true,
  count: 1,
};

const LANGUAGE_WORDS = [
  'hindi', 'punjabi', 'tamil', 'telugu', 'spanish', 'korean', 'japanese', 'chinese', 'french',
  'german', 'arabic', 'portuguese', 'italian', 'russian', 'turkish', 'english', 'urdu', 'bengali',
];

const MOOD_WORDS = [
  'chill', 'relaxing', 'sad', 'happy', 'energetic', 'gym', 'workout', 'party', 'sleep', 'study',
  'focus', 'romantic', 'angry', 'hype', 'calm', 'emotional', 'dark', 'uplifting', 'driving',
];

const GENRE_WORDS = [
  'rock', 'pop', 'hip hop', 'hip-hop', 'rap', 'synthwave', 'metal', 'jazz', 'classical', 'edm',
  'house', 'techno', 'lo-fi', 'lofi', 'indie', 'country', 'r&b', 'rnb', 'k-pop', 'bollywood',
  'punk', 'blues', 'reggae', 'dubstep', 'drum and bass', 'ambient', 'instrumental', 'orchestral',
];

function findWord(text: string, words: string[]): string | undefined {
  const lower = ` ${text.toLowerCase()} `;
  return words.find((word) => lower.includes(` ${word} `));
}

/** Keyword-based interpretation; good enough to keep music working without AI. */
export function heuristicIntent(raw: string): MusicIntent {
  const text = raw.trim();
  const lower = text.toLowerCase();
  const intent: MusicIntent = { ...DEFAULT_INTENT, query: text };

  const similar = /\b(?:similar to|like|sounds like)\s+(.+)$/i.exec(text);
  if (similar?.[1]) intent.similarTo = similar[1].replace(/[.?!]+$/, '').trim();

  intent.wantsRemix = /\b(remix|rmx|mashup|edit|bootleg)\b/i.test(lower);
  intent.wantsSlowed = /\b(slowed|reverb|sped up|speed up|nightcore|8d)\b/i.test(lower);
  intent.wantsLive = /\blive\b/i.test(lower);
  intent.wantsCover = /\bcover\b/i.test(lower);
  intent.wantsInstrumental = /\binstrumental\b/i.test(lower);
  intent.explicitOk = !/\b(clean|no explicit|family friendly)\b/i.test(lower);

  intent.language = findWord(lower, LANGUAGE_WORDS);
  intent.mood = findWord(lower, MOOD_WORDS);
  intent.genre = findWord(lower, GENRE_WORDS);

  const decade = /\b(19|20)\d0s\b/.exec(lower);
  if (decade?.[0]) intent.era = decade[0];

  const year = /\b(19|20)\d{2}\b/.exec(lower);
  if (!intent.era && year?.[0]) intent.era = year[0];

  // "play X by Y" / "X by Y" gives a clean title/artist split.
  const byMatch = /\b(.+?)\s+by\s+([^,]+)$/i.exec(text.replace(/^play\s+/i, ''));
  if (byMatch?.[1] && byMatch[2] && !intent.similarTo) {
    intent.title = byMatch[1].trim();
    intent.artist = byMatch[2].trim();
  }

  // "play <artist> songs" is a common phrasing.
  const artistSongs = /\bplay\s+(?:some\s+|popular\s+|the\s+)?(.+?)\s+songs?\b/i.exec(text);
  if (artistSongs?.[1] && !intent.artist) intent.artist = artistSongs[1].trim();

  return intent;
}

/** Search text handed to the provider. */
export function buildSearchQuery(intent: MusicIntent): string {
  if (intent.similarTo) {
    return `${intent.similarTo} ${intent.mood ?? ''} ${intent.genre ?? ''} similar songs`.trim();
  }
  if (intent.artist && intent.title) return `${intent.artist} ${intent.title}`;
  if (intent.artist) return `${intent.artist} ${intent.genre ?? ''} ${intent.mood ?? ''} songs`.trim();
  const parts = [intent.title, intent.query, intent.genre, intent.mood, intent.language, intent.era].filter(Boolean);
  return [...new Set(parts)].join(' ').slice(0, 200);
}
