/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import type { CounterCategory, ModerationCategory } from './settings.js';

/**
 * Built-in detection vocabulary.
 *
 * Terms are matched as whole words (or phrases) so innocent substrings inside
 * unrelated words never match. Sensitive terms carry a neutral public label
 * that is what appears in statistics and leaderboards; the raw slur is never
 * echoed back into a public channel.
 *
 * The lists are deliberately conservative: the point is a fast, predictable
 * safety net. Gemini reads context for the nuanced decisions.
 */
export interface LexiconTerm {
  term: string;
  category: ModerationCategory;
  counterCategory: CounterCategory;
  label: string;
}

const term = (
  word: string,
  category: ModerationCategory,
  counterCategory: CounterCategory,
  label?: string,
): LexiconTerm => ({ term: word, category, counterCategory, label: label ?? word });

export const LEXICON: LexiconTerm[] = [
  // General profanity ────────────────────────────────────────────────────────
  ...['fuck', 'fucking', 'fucked', 'fucker', 'fuckers', 'shit', 'shitty', 'bitch', 'bitches', 'bastard', 'asshole', 'assholes', 'arsehole', 'dick', 'dickhead', 'prick', 'pussy', 'cunt', 'twat', 'wanker', 'bollocks', 'crap', 'piss', 'pissing', 'damn', 'bloody hell'].map(
    (w) => term(w, 'general_profanity', 'general'),
  ),

  // Strong profanity ─────────────────────────────────────────────────────────
  ...['motherfucker', 'motherfucking', 'cocksucker', 'clusterfuck', 'fuckface', 'asswipe', 'dipshit', 'shithead', 'son of a bitch', 'piece of shit'].map(
    (w) => term(w, 'strong_profanity', 'strong'),
  ),

  // Insults ──────────────────────────────────────────────────────────────────
  ...['idiot', 'moron', 'dumbass', 'imbecile', 'scumbag', 'loser', 'worthless', 'pathetic', 'cretin'].map((w) =>
    term(w, 'bullying', 'insults'),
  ),
  term('retard', 'bullying', 'insults', 'ableist slur'),
  term('retarded', 'bullying', 'insults', 'ableist slur'),

  // Racial and ethnic slurs (public-safe labels only) ────────────────────────
  ...['nigger', 'niggers', 'nigga', 'niggas'].map((w) => term(w, 'racial_slurs', 'slurs', 'N-word slur')),
  ...['spic', 'spics', 'wetback', 'wetbacks', 'chink', 'chinks', 'gook', 'gooks', 'paki', 'pakis', 'raghead', 'ragheads', 'kike', 'kikes', 'coon', 'coons', 'beaner', 'beaners'].map(
    (w) => term(w, 'racial_slurs', 'slurs', 'racial slur'),
  ),

  // Homophobia / transphobia ─────────────────────────────────────────────────
  ...['faggot', 'faggots', 'fag', 'fags', 'dyke', 'dykes'].map((w) => term(w, 'homophobia', 'slurs', 'homophobic slur')),
  ...['tranny', 'trannies', 'shemale', 'shemales'].map((w) => term(w, 'transphobia', 'slurs', 'transphobic slur')),

  // Sexism ───────────────────────────────────────────────────────────────────
  ...['whore', 'whores', 'slut', 'sluts', 'skank', 'skanks', 'femoid', 'femoids'].map((w) =>
    term(w, 'sexism', 'slurs', 'sexist slur'),
  ),

  // Racist and hateful phrases ───────────────────────────────────────────────
  ...['white power', 'master race', 'heil hitler', 'race traitor', 'go back to your country', 'gas the jews'].map((w) =>
    term(w, 'hate_speech', 'slurs', 'hateful phrase'),
  ),
  ...['dirty jew', 'muslim terrorist', 'christian scum', 'jewish scum'].map((w) =>
    term(w, 'religious_discrimination', 'slurs', 'religious slur'),
  ),

  // Harassment, threats, sexual harassment ───────────────────────────────────
  ...['kill yourself', 'kys', 'go die', 'you should die', 'i will kill you', "i'll kill you", 'i will hurt you', 'death threat'].map(
    (w) => term(w, 'threats', 'general'),
  ),
  ...['nobody likes you', 'everyone hates you', 'you are worthless', 'go hang yourself'].map((w) =>
    term(w, 'harassment', 'general'),
  ),
  ...['send nudes', 'show me your tits', 'suck my dick', 'rape you', 'i will rape you'].map((w) =>
    term(w, 'sexual_harassment', 'general'),
  ),

  // Scams, phishing, NSFW ────────────────────────────────────────────────────
  ...['free nitro', 'free discord nitro', 'steam gift', 'claim your prize', 'crypto giveaway', 'double your bitcoin', 'free robux', 'free v-bucks'].map(
    (w) => term(w, 'scams', 'general'),
  ),
  ...['verify your account', 'verify your login', 'login to claim', 'claim your nitro'].map((w) =>
    term(w, 'phishing', 'general'),
  ),
  ...['porn', 'porno', 'hentai', 'nudes', 'onlyfans', 'xxx'].map((w) => term(w, 'nsfw', 'general')),
];

/** Matches that always indicate a suspicious message worth asking Gemini about. */
export const SUSPICIOUS_PATTERNS: RegExp[] = [
  /\b(?:https?:\/\/|www\.)\S+/i,
  /\bdiscord(?:app)?\.(?:gift|com\/gift)/i,
  /\b(?:nitro|steam|gift|airdrop|giveaway|crypto|bitcoin)\b/i,
  /\b(?:kill|rape|hurt|dox|swat)\b/i,
  /\b(?:nigg|fagg|retard|tranny|kys)\w*/i,
  /(.)\1{6,}/,
  /\b[A-Z]{12,}\b/,
];

export function looksSuspicious(content: string): boolean {
  return SUSPICIOUS_PATTERNS.some((pattern) => pattern.test(content));
}

/**
 * Rough "this message deserves an AI look" prefilter. Non-suspicious messages
 * never reach the Gemini API, which keeps quota use and latency low.
 */
export function needsAiReview(content: string, hasTermHit: boolean, mentionedBot: boolean): boolean {
  if (hasTermHit || mentionedBot) return true;
  if (looksSuspicious(content)) return true;
  return false;
}
