/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import 'dotenv/config';
import { z } from 'zod';

/** Boolean from env: undefined uses the provided default. */
const bool = (fallback: boolean) =>
  z
    .string()
    .optional()
    .transform((value) => (value === undefined ? fallback : value === '1' || value.toLowerCase() === 'true'));

const envSchema = z.object({
  // Deliberately optional: the dashboard can start before the bot is configured.
  DISCORD_TOKEN: z.string().default(''),
  DISCORD_CLIENT_ID: z.string().default(''),
  DISCORD_GUILD_ID: z.string().optional(),

  // Bot identity shown in Discord
  BOT_NAME: z.string().default(''),
  BOT_STATUS: z.enum(['online', 'idle', 'dnd', 'invisible']).default('online'),
  BOT_ACTIVITY_TYPE: z.enum(['Playing', 'Watching', 'Listening', 'Competing']).default('Watching'),
  BOT_ACTIVITY_TEXT: z.string().default('/help · /settings'),

  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  DATABASE_URL: z.string().default('./data/everything-discord-bot.db'),
  LOG_LEVEL: z.string().default('info'),
  LOG_PRETTY: bool(false),
  PORT: z.coerce.number().int().min(0).max(65535).default(3000),
  // On by default so a fresh install gets /setup and /settings immediately.
  AUTO_REGISTER_COMMANDS: bool(true),

  // Web dashboard
  DASHBOARD_HOST: z.string().default('127.0.0.1'),
  DASHBOARD_PASSWORD: z.string().optional(),
  DASHBOARD_OPEN: bool(true),
  DASHBOARD_READONLY: bool(false),

  // Music
  YTDLP_PATH: z.string().default('yt-dlp'),
  FFMPEG_PATH: z.string().default('ffmpeg'),
  YTDLP_EXTRA_ARGS: z.string().default(''),
  FFMPEG_EXTRA_ARGS: z.string().default(''),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Parse the environment on demand, so the dashboard can save new credentials
 * and reload them without restarting the process.
 */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  • ${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return parsed.data;
}

/** The bot needs both a token and an application id before it can log in. */
export function isConfigured(config: Env): boolean {
  return config.DISCORD_TOKEN.trim().length >= 10 && config.DISCORD_CLIENT_ID.trim().length >= 10;
}

/** AI features disable themselves when this is false. */
export function hasGeminiKey(config: Env): boolean {
  return Boolean(config.GEMINI_API_KEY && config.GEMINI_API_KEY.trim().length > 0);
}

export function splitArgs(raw: string): string[] {
  return raw
    .split(' ')
    .map((part) => part.trim())
    .filter(Boolean);
}

export function isLoopbackHost(host: string): boolean {
  return ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host.trim().toLowerCase());
}
