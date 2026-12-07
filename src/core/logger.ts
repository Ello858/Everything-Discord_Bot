/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import pino from 'pino';
import pretty from 'pino-pretty';
import { logBufferStream } from './log-buffer.js';

// Logging deliberately reads the environment directly instead of the validated
// config: database migrations and tests must work without a Discord token.
const level = process.env.LOG_LEVEL ?? 'info';
const prettyEnabled = process.env.LOG_PRETTY === '1' || process.env.LOG_PRETTY?.toLowerCase() === 'true';

const redact = [
  'token',
  'apiKey',
  '*.token',
  '*.apiKey',
  'GEMINI_API_KEY',
  'DISCORD_TOKEN',
  'password',
  'authorization',
];

const consoleStream = prettyEnabled
  ? pretty({ colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname,scope', sync: true })
  : process.stdout;

// One stream for the terminal, one for the dashboard. The ring buffer keeps a
// bounded copy in memory only; nothing is written to disk by the dashboard.
export const logger = pino(
  {
    level,
    redact: { paths: redact, censor: '[redacted]' },
  },
  pino.multistream([
    { level: 'trace', stream: consoleStream as NodeJS.WritableStream },
    { level: 'trace', stream: logBufferStream },
  ]),
);

export type Logger = typeof logger;

export function childLogger(scope: string): Logger {
  return logger.child({ scope });
}
