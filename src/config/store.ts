/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { chmod, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';

/** Fields the setup dashboard is allowed to change. */
export interface ConfigPatch {
  token?: string;
  clientId?: string;
  guildId?: string;
  botName?: string;
  botStatus?: string;
  botActivityType?: string;
  botActivityText?: string;
  geminiKey?: string;
  geminiModel?: string;
  databaseUrl?: string;
  ytdlpPath?: string;
  ffmpegPath?: string;
  autoRegister?: boolean;
}

interface ManagedKey {
  key: string;
  value: string;
}

function quote(value: string): string {
  // dotenv understands double-quoted values and their escapes.
  return JSON.stringify(value);
}

/** Collect only the values actually supplied, translating to env variable names. */
export function patchToEnv(patch: ConfigPatch): ManagedKey[] {
  const out: ManagedKey[] = [];
  const add = (key: string, value: string | undefined) => {
    if (value !== undefined) out.push({ key, value });
  };
  add('DISCORD_TOKEN', patch.token?.trim());
  add('DISCORD_CLIENT_ID', patch.clientId?.trim());
  add('DISCORD_GUILD_ID', patch.guildId?.trim());
  add('BOT_NAME', patch.botName?.trim());
  add('BOT_STATUS', patch.botStatus?.trim());
  add('BOT_ACTIVITY_TYPE', patch.botActivityType?.trim());
  add('BOT_ACTIVITY_TEXT', patch.botActivityText?.trim());
  add('GEMINI_API_KEY', patch.geminiKey?.trim());
  add('GEMINI_MODEL', patch.geminiModel?.trim());
  add('DATABASE_URL', patch.databaseUrl?.trim());
  add('YTDLP_PATH', patch.ytdlpPath?.trim());
  add('FFMPEG_PATH', patch.ffmpegPath?.trim());
  if (patch.autoRegister !== undefined) add('AUTO_REGISTER_COMMANDS', patch.autoRegister ? 'true' : 'false');
  return out;
}

/**
 * Update `.env` in place without destroying comments or unrelated variables.
 * The file is written atomically with owner-only permissions, and the running
 * process environment is updated so the bot reconnects with the new values.
 */
export async function saveEnvFile(
  patch: ConfigPatch,
  file = resolve(process.cwd(), '.env'),
): Promise<string[]> {
  const entries = patchToEnv(patch);
  if (entries.length === 0) return [];

  let original = '';
  try {
    original = await readFile(file, 'utf8');
  } catch {
    original = '';
  }

  const lines = original.split(/\r?\n/);
  const remaining = new Map(entries.map((entry) => [entry.key, entry.value]));
  const changed: string[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    const match = /^\s*([A-Z0-9_]+)\s*=/.exec(line);
    if (!match) continue;
    const key = match[1]!;
    if (!remaining.has(key)) continue;
    lines[index] = `${key}=${quote(remaining.get(key)!)}`;
    remaining.delete(key);
    changed.push(key);
  }

  if (remaining.size > 0) {
    if (lines.length > 0 && lines[lines.length - 1] !== '') lines.push('');
    lines.push('# Saved from the Everything Discord Bot dashboard');
    for (const [key, value] of remaining) {
      lines.push(`${key}=${quote(value)}`);
      changed.push(key);
    }
  }

  let output = lines.join('\n');
  if (!output.endsWith('\n')) output += '\n';

  await mkdir(dirname(file), { recursive: true });
  const temp = `${file}.tmp`;
  await writeFile(temp, output, { encoding: 'utf8', mode: 0o600 });
  await rename(temp, file);
  await chmod(file, 0o600).catch(() => null);

  for (const entry of entries) {
    process.env[entry.key] = entry.value;
  }

  return [...new Set(changed)];
}
