/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { Client, Events, GatewayIntentBits, Partials, REST, Routes } from 'discord.js';
import type { Env } from '../config/env.js';
import { isConfigured, splitArgs } from '../config/env.js';
import { childLogger } from '../core/logger.js';
import type { AppContext } from '../core/context.js';
import { openDatabase, type Db } from '../db/index.js';
import { SettingsRepository } from '../db/repositories/settings.repo.js';
import { WordsRepository } from '../db/repositories/words.repo.js';
import { ModerationRepository } from '../db/repositories/moderation.repo.js';
import { CounterRepository } from '../db/repositories/counter.repo.js';
import { ChatRepository } from '../db/repositories/chat.repo.js';
import { MusicRepository } from '../db/repositories/music.repo.js';
import { SettingsService } from '../services/settings.service.js';
import { LoggingService } from '../services/logging.service.js';
import { GeminiService } from '../services/ai/gemini.js';
import { ChatService } from '../services/ai/chat.service.js';
import { CounterService } from '../services/counter/counter.service.js';
import { ActionExecutor } from '../services/moderation/actions.js';
import { AiModerator } from '../services/moderation/ai.js';
import { ModerationService } from '../services/moderation/moderation.service.js';
import { MusicProvider } from '../services/music/provider.js';
import { MusicAi } from '../services/music/ai.js';
import { MusicManager } from '../services/music/manager.js';
import { ALL_COMMANDS, commandJson } from '../commands/index.js';
import { runSelfTest, type SelfTestReport } from '../services/self-test.service.js';
import { registerEvents } from '../events/index.js';
import { presenceFor } from './presence.js';

const log = childLogger('runtime');

export interface BotSnapshot {
  running: boolean;
  ready: boolean;
  tag: string | null;
  username: string | null;
  id: string | null;
  guilds: number;
  ping: number;
  uptimeMs: number;
  commands: number;
}

export interface ToolStatus {
  ok: boolean;
  missing: string[];
}

function createClient(): Client {
  return new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildVoiceStates,
      GatewayIntentBits.GuildModeration,
    ],
    partials: [Partials.Message, Partials.Channel, Partials.GuildMember],
  });
}

function waitForReady(client: Client, timeoutMs = 30_000): Promise<void> {
  if (client.isReady()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Discord did not become ready within 30 seconds.')), timeoutMs);
    client.once(Events.ClientReady, () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

function buildContext(readyClient: Client<true>, db: Db, config: Env): AppContext {
  const repos = {
    settings: new SettingsRepository(db),
    words: new WordsRepository(db),
    cases: new ModerationRepository(db),
    counter: new CounterRepository(db),
    chat: new ChatRepository(db),
    music: new MusicRepository(db),
  };
  const settings = new SettingsService(repos.settings);
  const logs = new LoggingService(readyClient, settings);
  const gemini = new GeminiService(config.GEMINI_API_KEY, config.GEMINI_MODEL);
  const provider = new MusicProvider({
    ytdlpPath: config.YTDLP_PATH,
    ffmpegPath: config.FFMPEG_PATH,
    ytdlpExtraArgs: splitArgs(config.YTDLP_EXTRA_ARGS),
    ffmpegExtraArgs: splitArgs(config.FFMPEG_EXTRA_ARGS),
  });
  const actions = new ActionExecutor(repos.cases, logs, readyClient.user.id);
  const chat = new ChatService(gemini, settings, repos.chat);
  const counter = new CounterService({
    client: readyClient,
    settings,
    words: repos.words,
    counter: repos.counter,
    chat: repos.chat,
    logs,
  });
  const moderation = new ModerationService({
    client: readyClient,
    settings,
    words: repos.words,
    actions,
    ai: new AiModerator(gemini),
    logs,
  });
  const music = new MusicManager({
    client: readyClient,
    settings,
    provider,
    ai: new MusicAi(gemini),
    prefs: repos.music,
    logs,
  });

  return {
    client: readyClient,
    db,
    repos,
    settings,
    logs,
    moderation,
    actions,
    counter,
    chat,
    music,
    provider,
    gemini,
    commands: ALL_COMMANDS,
    startedAt: Date.now(),
  };
}

/**
 * Owns the Discord client, database and every service for one running bot.
 * The dashboard can start, stop and reconnect it without restarting Node.
 */
export class BotRuntime {
  private client: Client | null = null;
  private context: AppContext | null = null;
  private db: Db | null = null;
  private maintenanceTimer: NodeJS.Timeout | null = null;
  private startedAt = 0;
  private toolCache: { at: number; value: ToolStatus } | null = null;
  private startPromise: Promise<void> | null = null;

  get running(): boolean {
    return Boolean(this.client);
  }

  get ready(): boolean {
    return Boolean(this.client?.isReady());
  }

  getContext(): AppContext | null {
    return this.context;
  }

  snapshot(): BotSnapshot {
    const client = this.client;
    return {
      running: Boolean(client),
      ready: Boolean(client?.isReady()),
      tag: client?.user?.tag ?? null,
      username: client?.user?.username ?? null,
      id: client?.user?.id ?? null,
      guilds: client?.guilds.cache.size ?? 0,
      ping: client?.ws.ping ?? 0,
      uptimeMs: this.startedAt > 0 ? Date.now() - this.startedAt : 0,
      commands: ALL_COMMANDS.length,
    };
  }

  /** Dry-runs every slash command and writes one report file. */
  async selfTest(): Promise<SelfTestReport> {
    return runSelfTest(this.context);
  }

  async tools(): Promise<ToolStatus> {
    if (!this.context) return { ok: false, missing: ['bot offline'] };
    if (this.toolCache && Date.now() - this.toolCache.at < 30_000) return this.toolCache.value;
    let value: ToolStatus;
    try {
      value = await this.context.provider.checkTools();
    } catch {
      value = { ok: false, missing: ['could not check tools'] };
    }
    this.toolCache = { at: Date.now(), value };
    return value;
  }

  async start(config: Env): Promise<void> {
    if (this.startPromise) return this.startPromise;
    this.startPromise = this.doStart(config).finally(() => {
      this.startPromise = null;
    });
    return this.startPromise;
  }

  private async doStart(config: Env): Promise<void> {
    if (this.client) {
      if (this.client.isReady()) return;
      await this.stop();
    }
    if (!isConfigured(config)) {
      throw new Error('Add a Discord bot token and application ID before starting the bot.');
    }

    let client: Client | null = null;
    let db: Db | null = null;
    try {
      db = openDatabase(config.DATABASE_URL);
      client = createClient();
      await client.login(config.DISCORD_TOKEN);
      await waitForReady(client);

      const readyClient = client as Client<true>;
      const context = buildContext(readyClient, db, config);
      this.client = client;
      this.db = db;
      this.context = context;
      this.startedAt = Date.now();
      this.toolCache = null;

      registerEvents(client, () => this.context);
      readyClient.user.setPresence(presenceFor(config));
      await this.applyUsername(readyClient, config);

      log.info(
        { user: readyClient.user.tag, guilds: readyClient.guilds.cache.size, commands: ALL_COMMANDS.length },
        'Everything Discord Bot is online',
      );

      for (const guild of readyClient.guilds.cache.values()) {
        try {
          context.settings.ensure(guild.id);
        } catch (error) {
          log.warn({ err: error, guildId: guild.id }, 'Could not initialise guild settings');
        }
      }

      if (config.AUTO_REGISTER_COMMANDS) {
        await this.deployCommands(config);
      }

      try {
        const tools = await context.provider.checkTools();
        this.toolCache = { at: Date.now(), value: tools };
        if (!tools.ok) {
          log.warn({ missing: tools.missing }, 'Music tools are missing; playback will fail until they are installed');
        }
      } catch {
        // Non-fatal.
      }

      const runMaintenance = () => {
        try {
          this.context?.counter.runMaintenance();
          this.context?.settings.invalidate();
        } catch (error) {
          log.error({ err: error }, 'Maintenance pass failed');
        }
      };
      runMaintenance();
      this.maintenanceTimer = setInterval(runMaintenance, 3_600_000);
      this.maintenanceTimer.unref();
    } catch (error) {
      try {
        client?.destroy();
      } catch {
        // already gone
      }
      try {
        db?.close();
      } catch {
        // already closed
      }
      this.client = null;
      this.db = null;
      this.context = null;
      this.startedAt = 0;
      throw error;
    }
  }

  private async applyUsername(client: Client<true>, config: Env): Promise<void> {
    const desired = config.BOT_NAME.trim();
    if (!desired || desired === client.user.username) return;
    try {
      await client.user.setUsername(desired);
      log.info({ username: desired }, 'Bot username updated');
    } catch (error) {
      // Discord rate-limits username changes; a failed rename must not stop the bot.
      log.warn({ err: error, username: desired }, 'Could not change the bot username (Discord rate-limits this)');
    }
  }

  async stop(): Promise<void> {
    if (this.maintenanceTimer) {
      clearInterval(this.maintenanceTimer);
      this.maintenanceTimer = null;
    }
    const client = this.client;
    const context = this.context;
    const db = this.db;
    this.client = null;
    this.context = null;
    this.db = null;
    this.startedAt = 0;
    this.toolCache = null;

    try {
      context?.music.shutdown();
    } catch {
      // best effort
    }
    try {
      client?.destroy();
    } catch {
      // already destroyed
    }
    try {
      db?.close();
    } catch {
      // already closed
    }
    if (client) log.info('Bot stopped');
  }

  async restart(config: Env): Promise<void> {
    await this.stop();
    await this.start(config);
  }

  private async deployCommands(config: Env): Promise<void> {
    const rest = new REST().setToken(config.DISCORD_TOKEN);
    const body = commandJson();
    try {
      if (config.DISCORD_GUILD_ID) {
        await rest.put(Routes.applicationGuildCommands(config.DISCORD_CLIENT_ID, config.DISCORD_GUILD_ID), { body });
        log.info({ guildId: config.DISCORD_GUILD_ID, commands: body.length }, 'Registered slash commands in guild');
      } else {
        await rest.put(Routes.applicationCommands(config.DISCORD_CLIENT_ID), { body });
        log.info({ commands: body.length }, 'Registered global slash commands (may take up to an hour)');
      }
    } catch (error) {
      log.error({ err: error }, 'Slash command registration failed');
    }
  }
}
