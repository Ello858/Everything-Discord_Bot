/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { ActivityType } from 'discord.js';
import type { Env } from '../config/env.js';

const ACTIVITY_TYPES: Record<Env['BOT_ACTIVITY_TYPE'], ActivityType> = {
  Playing: ActivityType.Playing,
  Watching: ActivityType.Watching,
  Listening: ActivityType.Listening,
  Competing: ActivityType.Competing,
};

/** Presence derived from the saved identity settings. */
export function presenceFor(config: Env): {
  status: Env['BOT_STATUS'];
  activities: { name: string; type: ActivityType }[];
} {
  return {
    status: config.BOT_STATUS,
    activities: [
      {
        name: (config.BOT_ACTIVITY_TEXT.trim() || '/help · /settings').slice(0, 128),
        type: ACTIVITY_TYPES[config.BOT_ACTIVITY_TYPE],
      },
    ],
  };
}
