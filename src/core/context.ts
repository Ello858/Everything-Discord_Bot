/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import type { Client } from 'discord.js';
import type { Db } from '../db/index.js';
import type { SettingsService } from '../services/settings.service.js';
import type { LoggingService } from '../services/logging.service.js';
import type { ModerationService } from '../services/moderation/moderation.service.js';
import type { CounterService } from '../services/counter/counter.service.js';
import type { ChatService } from '../services/ai/chat.service.js';
import type { MusicManager } from '../services/music/manager.js';
import type { MusicProvider } from '../services/music/provider.js';
import type { ActionExecutor } from '../services/moderation/actions.js';
import type { GeminiService } from '../services/ai/gemini.js';
import type { WordsRepository } from '../db/repositories/words.repo.js';
import type { ModerationRepository } from '../db/repositories/moderation.repo.js';
import type { CounterRepository } from '../db/repositories/counter.repo.js';
import type { ChatRepository } from '../db/repositories/chat.repo.js';
import type { MusicRepository } from '../db/repositories/music.repo.js';
import type { SettingsRepository } from '../db/repositories/settings.repo.js';
import type { BotCommand } from './command.js';

export interface Repositories {
  settings: SettingsRepository;
  words: WordsRepository;
  cases: ModerationRepository;
  counter: CounterRepository;
  chat: ChatRepository;
  music: MusicRepository;
}

/**
 * Everything a command or event needs. Services are constructed once at
 * startup and passed around, which keeps modules independent and testable.
 */
export interface AppContext {
  client: Client<true>;
  db: Db;
  repos: Repositories;
  settings: SettingsService;
  logs: LoggingService;
  moderation: ModerationService;
  actions: ActionExecutor;
  counter: CounterService;
  chat: ChatService;
  music: MusicManager;
  provider: MusicProvider;
  gemini: GeminiService;
  commands: BotCommand[];
  startedAt: number;
}
