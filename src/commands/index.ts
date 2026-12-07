/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import type { BotCommand } from '../core/command.js';
import settings from './config/settings.js';
import setup from './config/setup.js';
import status from './config/status.js';
import help from './utility/help.js';
import word from './moderation/word.js';
import { moderationCommands } from './moderation/moderation.js';
import { counterAdmin, leaderboard, serverStats, terms, default as swearstats } from './counter/counter.js';
import ai from './ai/ai.js';
import { musicCommands } from './music/music.js';

/**
 * Every slash command, in one registry. /help and the command deploy script
 * both read from this list, so they can never drift apart.
 */
export const ALL_COMMANDS: BotCommand[] = [
  settings,
  setup,
  status,
  help,
  word,
  ...moderationCommands,
  swearstats,
  leaderboard,
  serverStats,
  terms,
  counterAdmin,
  ai,
  ...musicCommands,
];

export function commandJson(): unknown[] {
  return ALL_COMMANDS.map((command) => command.data.toJSON());
}
