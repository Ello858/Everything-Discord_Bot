/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Collection, PermissionsBitField, type ChatInputCommandInteraction, type Guild } from 'discord.js';
import type { BotCommand } from '../core/command.js';
import type { AppContext } from '../core/context.js';
import { childLogger } from '../core/logger.js';

const log = childLogger('self-test');

const SUB_COMMAND = 1;
const SUB_COMMAND_GROUP = 2;
const NAME_PATTERN = /^[a-z0-9_-]{1,32}$/;
const MAX_DESCRIPTION = 100;
const MAX_OPTIONS = 25;

/** Music controls that would disturb a live session, skipped only while the bot is playing. */
const MUTATING_MUSIC_CONTROLS = new Set([
  'pause',
  'resume',
  'skip',
  'stop',
  'leave',
  'volume',
  'loop',
  'shuffle',
  'seek',
  'remove',
  'autoplay',
]);

export type SelfTestStatus = 'pass' | 'fail' | 'skipped';

export interface SelfTestCheck {
  name: string;
  status: SelfTestStatus;
  detail: string;
  durationMs: number;
}

export interface SelfTestReport {
  ok: boolean;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  bot: string;
  guild: string | null;
  file: string;
  checks: SelfTestCheck[];
  errors: string[];
}

interface JsonOption {
  type: number;
  name: string;
  description: string;
  required?: boolean;
  options?: JsonOption[];
}

interface JsonCommand {
  name: string;
  description: string;
  options?: JsonOption[];
}

function ms(value: number): string {
  return `${Math.max(0, Math.round(value * 10) / 10)} ms`;
}

function describeError(error: unknown): string {
  if (error instanceof Error) {
    const stack = error.stack ? error.stack.split('\n').slice(0, 6).join('\n') : '';
    return stack ? `${error.name}: ${error.message}\n${stack}` : `${error.name}: ${error.message}`;
  }
  return String(error);
}

// ── Definition checks ───────────────────────────────────────────────────────

function validateOptions(options: JsonOption[], path: string, depth: number): string[] {
  const problems: string[] = [];
  if (options.length > MAX_OPTIONS) {
    problems.push(`${path} has ${options.length} options (Discord allows ${MAX_OPTIONS}).`);
  }
  if (depth > 2) {
    problems.push(`${path} nests subcommands more than two levels deep.`);
  }

  const hasSubcommands = options.some((option) => option.type === SUB_COMMAND || option.type === SUB_COMMAND_GROUP);
  const hasPlain = options.some((option) => option.type !== SUB_COMMAND && option.type !== SUB_COMMAND_GROUP);
  if (hasSubcommands && hasPlain) {
    problems.push(`${path} mixes subcommands with plain options, which Discord rejects.`);
  }

  const seen = new Set<string>();
  let sawOptional = false;
  for (const option of options) {
    if (!NAME_PATTERN.test(option.name)) {
      problems.push(`${path} option "${option.name}" must be 1–32 lowercase letters, numbers, "-" or "_".`);
    }
    if (seen.has(option.name)) problems.push(`${path} has two options named "${option.name}".`);
    seen.add(option.name);

    if (!option.description || option.description.length > MAX_DESCRIPTION) {
      problems.push(`${path} option "${option.name}" needs a description of 1–${MAX_DESCRIPTION} characters.`);
    }
    if (option.type === SUB_COMMAND_GROUP && !(option.options ?? []).length) {
      problems.push(`${path} subcommand group "${option.name}" has no subcommands.`);
    }
    if (option.required) {
      if (sawOptional) problems.push(`${path} option "${option.name}" is required but comes after an optional option.`);
    } else {
      sawOptional = true;
    }
    if (option.options?.length) {
      problems.push(...validateOptions(option.options, `${path} ${option.name}`, depth + 1));
    }
  }
  return problems;
}

function validateCommand(command: BotCommand, seenNames: Set<string>): string[] {
  const json = command.data.toJSON() as JsonCommand;
  const problems: string[] = [];
  if (!NAME_PATTERN.test(json.name)) {
    problems.push(`Command name "${json.name}" must be 1–32 lowercase letters, numbers, "-" or "_".`);
  }
  if (seenNames.has(json.name)) problems.push(`Command "/${json.name}" is registered twice.`);
  seenNames.add(json.name);
  if (!json.description || json.description.length < 1 || json.description.length > MAX_DESCRIPTION) {
    problems.push(`Command "/${json.name}" needs a description of 1–${MAX_DESCRIPTION} characters.`);
  }
  if (typeof command.execute !== 'function') problems.push(`Command "/${json.name}" has no execute function.`);
  if (json.options?.length) problems.push(...validateOptions(json.options, `/${json.name}`, 1));
  return problems;
}

// ── Dry-run interaction ─────────────────────────────────────────────────────

interface RunVariant {
  label: string;
  subcommand?: string;
  subcommandGroup?: string;
}

function variantsOf(command: BotCommand): RunVariant[] {
  const json = command.data.toJSON() as JsonCommand;
  const options = json.options ?? [];
  const subcommands = options.filter((option) => option.type === SUB_COMMAND);
  const groups = options.filter((option) => option.type === SUB_COMMAND_GROUP);
  if (subcommands.length === 0 && groups.length === 0) return [{ label: `/${json.name}` }];

  const variants: RunVariant[] = [];
  for (const sub of subcommands) variants.push({ label: `/${json.name} ${sub.name}`, subcommand: sub.name });
  for (const group of groups) {
    for (const sub of group.options ?? []) {
      variants.push({ label: `/${json.name} ${group.name} ${sub.name}`, subcommand: sub.name, subcommandGroup: group.name });
    }
  }
  return variants;
}

/**
 * A fake interaction that records replies and can never touch a real message.
 * The member has no permissions, no roles and no voice channel, so every
 * command stops at its permission or usage guard before doing anything.
 */
function fakeInteraction(ctx: AppContext, guild: Guild, commandName: string, variant: RunVariant) {
  const replies: string[] = [];
  const push = (kind: string) => {
    replies.push(kind);
    return Promise.resolve();
  };

  const member = {
    id: ctx.client.user.id,
    displayName: 'Self-test',
    guild,
    voice: { channel: null },
    permissions: new PermissionsBitField(0n),
    roles: { cache: new Collection() },
  };

  // Required values get an empty stand-in so the command reaches its own
  // validation instead of failing on a null; optional values stay null so
  // "not provided" behaviour is tested.
  const options = {
    getSubcommand: () => variant.subcommand ?? null,
    getSubcommandGroup: () => variant.subcommandGroup ?? null,
    getString: (_name: string, required?: boolean) => (required ? '' : null),
    getInteger: (_name: string, required?: boolean) => (required ? 1 : null),
    getNumber: (_name: string, required?: boolean) => (required ? 1 : null),
    getBoolean: () => false,
    getUser: () => null,
    getMember: () => null,
    getChannel: () => null,
    getRole: () => null,
    getAttachment: () => null,
  };

  const interaction = {
    id: `self-test-${commandName}`,
    commandName,
    type: 2,
    guild,
    guildId: guild.id,
    channelId: guild.systemChannelId ?? guild.channels.cache.find((channel) => channel.isTextBased())?.id ?? guild.id,
    user: ctx.client.user,
    member,
    memberPermissions: new PermissionsBitField(0n),
    options,
    replied: false,
    deferred: false,
    inGuild: () => true,
    inCachedGuild: () => true,
    reply: (payload?: unknown) => {
      void payload;
      return push('reply');
    },
    deferReply: () => push('defer'),
    editReply: () => push('edit'),
    followUp: () => push('followUp'),
    update: () => push('update'),
    showModal: () => push('modal'),
  };

  return { interaction: interaction as unknown as ChatInputCommandInteraction, replies };
}

// ── Runner ──────────────────────────────────────────────────────────────────

function reportText(report: SelfTestReport): string {
  const lines: string[] = [];
  lines.push('Everything Discord Bot — self-test report');
  lines.push('=========================================');
  lines.push(`Generated: ${report.finishedAt}`);
  lines.push(`Bot: ${report.bot}`);
  lines.push(`Server used for the test: ${report.guild ?? 'none (the bot is not in a server)'}`);
  lines.push(`Duration: ${ms(report.durationMs)}`);
  lines.push(`Result: ${report.ok ? 'everything passed' : `${report.errors.length} error(s)`}`);
  lines.push('');

  const sections: { title: string; match: (check: SelfTestCheck) => boolean }[] = [
    { title: 'Command definitions', match: (check) => check.name.startsWith('definition:') },
    { title: 'Command dry runs', match: (check) => check.name.startsWith('run:') },
    { title: 'Services', match: (check) => check.name.startsWith('service:') },
    { title: 'Slash command registration', match: (check) => check.name.startsWith('registration:') },
  ];

  for (const section of sections) {
    const checks = report.checks.filter(section.match);
    if (checks.length === 0) continue;
    lines.push(`-- ${section.title} --`);
    for (const check of checks) {
      const label = check.status.toUpperCase().padEnd(7, ' ');
      lines.push(`${label} ${check.name.split(':').slice(1).join(':')}  (${ms(check.durationMs)})`);
      if (check.detail) lines.push(`        ${check.detail.replace(/\n/g, '\n        ')}`);
    }
    lines.push('');
  }

  lines.push('-- Errors --');
  if (report.errors.length === 0) {
    lines.push('No errors were found.');
  } else {
    report.errors.forEach((error, index) => {
      lines.push(`${index + 1}) ${error}`);
      lines.push('');
    });
  }
  lines.push('');
  lines.push('Everything Discord Bot by Ello858 — licensed, credit required.');
  return lines.join('\n');
}

async function safeWrite(file: string, text: string): Promise<void> {
  try {
    await writeFile(file, text, 'utf8');
  } catch (error) {
    log.error({ err: error, file }, 'Could not write the self-test report');
  }
}

/**
 * Runs every slash command in a safe dry run and writes one report file.
 *
 * Commands are executed with a fake interaction whose member has no
 * permissions, no roles and no voice channel, so each command stops at its
 * permission or usage check instead of changing anything in Discord. Music
 * controls are skipped while the bot is playing, and volume/loop/autoplay are
 * restored afterwards.
 */
async function performSelfTest(ctx: AppContext | null): Promise<SelfTestReport> {
  const startedAt = new Date();
  const file = resolve(process.cwd(), 'self-test-report.txt');
  const checks: SelfTestCheck[] = [];
  const errors: string[] = [];

  const add = (name: string, status: SelfTestStatus, detail: string, durationMs: number) => {
    checks.push({ name, status, detail, durationMs });
    if (status === 'fail') errors.push(`${name.split(':').slice(1).join(':')} — ${detail}`);
  };

  const report: SelfTestReport = {
    ok: false,
    startedAt: startedAt.toLocaleString(),
    finishedAt: startedAt.toLocaleString(),
    durationMs: 0,
    bot: 'not connected',
    guild: null,
    file,
    checks,
    errors,
  };

  if (!ctx) {
    add('service:bot', 'fail', 'The bot is not running, so no command could be tested. Start the bot and run the test again.', 0);
    report.finishedAt = new Date().toLocaleString();
    report.ok = false;
    await safeWrite(file, reportText(report));
    return report;
  }

  report.bot = `${ctx.client.user.tag} (${ctx.client.user.id})`;
  const guild = ctx.client.guilds.cache.first() ?? null;
  report.guild = guild ? `${guild.name} (${guild.id})` : null;

  // 1. Definitions: everything Discord validates when commands are registered.
  const seenNames = new Set<string>();
  for (const command of ctx.commands) {
    const start = performance.now();
    const problems = validateCommand(command, seenNames);
    const json = command.data.toJSON() as JsonCommand;
    if (problems.length === 0) add(`definition:/${json.name}`, 'pass', 'definition is valid', performance.now() - start);
    else add(`definition:/${json.name}`, 'fail', problems.join('\n'), performance.now() - start);
  }

  // 2. Dry runs: execute every command and every subcommand.
  const musicState = guild ? ctx.music.state(guild.id) : null;
  const baseVolume = musicState?.volume ?? 70;
  const baseLoop = musicState?.loop ?? 'off';
  const baseAutoplay = musicState?.autoplay ?? false;
  const musicBusy = Boolean(musicState && (musicState.current || musicState.queue.length > 0 || musicState.connection));

  for (const command of ctx.commands) {
    if (!guild) {
      add(`run:/${(command.data.toJSON() as JsonCommand).name}`, 'skipped', 'no server available', 0);
      continue;
    }
    for (const variant of variantsOf(command)) {
      const json = command.data.toJSON() as JsonCommand;
      if (json.name === 'music' && musicBusy && variant.subcommand && MUTATING_MUSIC_CONTROLS.has(variant.subcommand)) {
        add(`run:${variant.label}`, 'skipped', 'skipped so live playback is not interrupted', 0);
        continue;
      }
      const start = performance.now();
      const fake = fakeInteraction(ctx, guild, json.name, variant);
      try {
        await command.execute(fake.interaction, ctx);
        const replied = fake.replies.length > 0;
        add(
          `run:${variant.label}`,
          'pass',
          replied ? `answered (${fake.replies.join(', ')})` : 'ran without errors (no reply expected)',
          performance.now() - start,
        );
      } catch (error) {
        add(`run:${variant.label}`, 'fail', describeError(error), performance.now() - start);
      }
    }
  }

  // Restore music settings the dry run touched.
  if (guild) {
    try {
      ctx.music.setVolume(guild.id, baseVolume);
      ctx.music.setLoop(guild.id, baseLoop);
      if (ctx.music.state(guild.id).autoplay !== baseAutoplay) ctx.music.toggleAutoplay(guild.id);
    } catch {
      // Restoring is best effort.
    }
  }

  // 3. Services.
  {
    const start = performance.now();
    try {
      const tools = await ctx.provider.checkTools();
      if (tools.ok) add('service:music-tools', 'pass', 'yt-dlp and ffmpeg respond', performance.now() - start);
      else add('service:music-tools', 'fail', `missing: ${tools.missing.join(', ')}`, performance.now() - start);
    } catch (error) {
      add('service:music-tools', 'fail', describeError(error), performance.now() - start);
    }
  }

  {
    const start = performance.now();
    try {
      const settings = ctx.settings.get(guild?.id ?? ctx.client.guilds.cache.first()?.id ?? 'self-test');
      add('service:database', 'pass', `settings loaded (music ${settings.music.enabled ? 'on' : 'off'}, counter ${settings.counter.enabled ? 'on' : 'off'})`, performance.now() - start);
    } catch (error) {
      add('service:database', 'fail', describeError(error), performance.now() - start);
    }
  }

  {
    const start = performance.now();
    if (!ctx.gemini.available) {
      add('service:gemini', 'skipped', 'no Gemini API key is set, so AI features are off', performance.now() - start);
    } else {
      const result = await ctx.gemini.generateText({
        label: 'self-test',
        system: 'You are a health check. Answer with one word.',
        prompt: 'Reply with the single word OK.',
        temperature: 0,
        maxOutputTokens: 16,
        timeoutMs: 25_000,
      });
      if (result.ok) add('service:gemini', 'pass', `${ctx.gemini.model} answered`, performance.now() - start);
      else add('service:gemini', 'fail', result.error, performance.now() - start);
    }
  }

  // 4. Registration: what Discord actually has for this application.
  {
    const start = performance.now();
    const local = new Set(ctx.commands.map((command) => (command.data.toJSON() as JsonCommand).name));
    try {
      const application = ctx.client.application;
      if (!application) throw new Error('The Discord application is not available yet.');
      const global = await application.commands.fetch();
      const globalNames = new Set(global.map((command) => command.name));
      const missingGlobal = [...local].filter((name) => !globalNames.has(name));
      if (missingGlobal.length === 0) {
        add('registration:global', 'pass', `${globalNames.size} global commands match this build`, performance.now() - start);
      } else {
        add('registration:global', 'fail', `not registered globally: ${missingGlobal.join(', ')}`, performance.now() - start);
      }

      for (const server of ctx.client.guilds.cache.values()) {
        const serverStart = performance.now();
        const commands = await server.commands.fetch();
        const names = new Set(commands.map((command) => command.name));
        // Global commands show up in every server, so a command only counts as
        // missing when it is in neither the server's own commands nor global.
        const localToServer = [...local].filter((name) => !names.has(name) && !globalNames.has(name));
        if (localToServer.length === 0) {
          const direct = [...local].every((name) => names.has(name));
          add(
            `registration:${server.name}`,
            'pass',
            direct
              ? `${names.size} server commands match this build`
              : 'every command is available here through the global registration',
            performance.now() - serverStart,
          );
        } else {
          add(
            `registration:${server.name}`,
            'fail',
            `not available in this server: ${localToServer.join(', ')}`,
            performance.now() - serverStart,
          );
        }
      }
    } catch (error) {
      add('registration:global', 'fail', describeError(error), performance.now() - start);
    }
  }

  const finishedAt = new Date();
  report.finishedAt = finishedAt.toLocaleString();
  report.durationMs = finishedAt.getTime() - startedAt.getTime();
  report.ok = !report.checks.some((check) => check.status === 'fail');
  await safeWrite(file, reportText(report));

  log.info(
    { file, errors: report.errors.length, checks: report.checks.length },
    report.ok ? 'Self-test passed' : 'Self-test found problems',
  );
  return report;
}

/**
 * Never throws: an unexpected failure is recorded in the report file so the
 * dashboard always has something to show.
 */
export async function runSelfTest(ctx: AppContext | null): Promise<SelfTestReport> {
  try {
    return await performSelfTest(ctx);
  } catch (error) {
    const now = new Date();
    const file = resolve(process.cwd(), 'self-test-report.txt');
    const detail = describeError(error);
    const report: SelfTestReport = {
      ok: false,
      startedAt: now.toLocaleString(),
      finishedAt: now.toLocaleString(),
      durationMs: 0,
      bot: ctx ? `${ctx.client.user.tag} (${ctx.client.user.id})` : 'not connected',
      guild: null,
      file,
      checks: [{ name: 'service:bot', status: 'fail', detail, durationMs: 0 }],
      errors: [`The self-test itself crashed — ${detail}`],
    };
    log.error({ err: error }, 'Self-test crashed');
    await safeWrite(file, reportText(report));
    return report;
  }
}
