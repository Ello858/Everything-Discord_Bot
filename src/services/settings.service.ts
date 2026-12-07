/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import type { SettingsRepository } from '../db/repositories/settings.repo.js';
import {
  resolveSettings,
  setSetting,
  type GuildSettings,
} from '../domain/settings.js';
import { childLogger } from '../core/logger.js';

const log = childLogger('settings');
const CACHE_TTL_MS = 60_000;

interface CacheEntry {
  settings: GuildSettings;
  loadedAt: number;
}

/**
 * One settings document per Discord server. Reads are cached briefly because
 * every message touches settings; writes update the cache immediately so the
 * panel always reflects what was just saved.
 */
export class SettingsService {
  private readonly cache = new Map<string, CacheEntry>();

  constructor(private readonly repo: SettingsRepository) {}

  get(guildId: string): GuildSettings {
    const cached = this.cache.get(guildId);
    if (cached && Date.now() - cached.loadedAt < CACHE_TTL_MS) return cached.settings;
    return this.load(guildId);
  }

  load(guildId: string): GuildSettings {
    const raw = this.repo.getRaw(guildId);
    const settings = resolveSettings(raw);
    this.cache.set(guildId, { settings, loadedAt: Date.now() });
    return settings;
  }

  save(guildId: string, settings: GuildSettings): GuildSettings {
    const normalized = resolveSettings(settings);
    this.repo.save(guildId, normalized);
    this.cache.set(guildId, { settings: normalized, loadedAt: Date.now() });
    return normalized;
  }

  set(guildId: string, path: string, value: unknown): GuildSettings {
    const current = this.get(guildId);
    const next = setSetting(current, path, value);
    return this.save(guildId, next);
  }

  update(guildId: string, mutate: (settings: GuildSettings) => GuildSettings): GuildSettings {
    const next = mutate(structuredClone(this.get(guildId)));
    return this.save(guildId, next);
  }

  invalidate(guildId?: string): void {
    if (guildId) this.cache.delete(guildId);
    else this.cache.clear();
  }

  /** Create sensible defaults for a brand-new server without marking setup done. */
  ensure(guildId: string): GuildSettings {
    const raw = this.repo.getRaw(guildId);
    if (raw) return this.get(guildId);
    log.info({ guildId }, 'Creating default settings for new guild');
    return this.save(guildId, resolveSettings(null));
  }

  knownGuildIds(): string[] {
    return this.repo.allGuildIds();
  }

  allCached(): { guildId: string; settings: GuildSettings }[] {
    return [...this.cache.entries()].map(([guildId, entry]) => ({ guildId, settings: entry.settings }));
  }
}
