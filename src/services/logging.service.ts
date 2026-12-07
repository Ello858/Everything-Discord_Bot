/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { EmbedBuilder, type Client, type Guild, type GuildBasedChannel } from 'discord.js';
import type { LogCategory, GuildSettings } from '../domain/settings.js';
import type { SettingsService } from './settings.service.js';
import { childLogger } from '../core/logger.js';

const log = childLogger('logging');

export interface LogPayload {
  title: string;
  description?: string;
  fields?: { name: string; value: string; inline?: boolean }[];
  color?: number;
  thumbnail?: string;
  footer?: string;
}

function isSendable(channel: GuildBasedChannel | null): channel is GuildBasedChannel & {
  send: (options: { embeds: EmbedBuilder[] }) => Promise<unknown>;
} {
  return Boolean(channel && channel.isTextBased() && 'send' in channel);
}

/**
 * Delivers log embeds to the channel configured for a category, falling back to
 * the server's default log channel. Each category can be turned off on its own;
 * a disabled or missing channel is never an error.
 */
export class LoggingService {
  constructor(
    private readonly client: Client,
    private readonly settings: SettingsService,
  ) {}

  async log(guild: Guild | null, category: LogCategory, payload: LogPayload): Promise<void> {
    if (!guild) return;
    let settings: GuildSettings;
    try {
      settings = this.settings.get(guild.id);
    } catch {
      return;
    }
    if (!settings.logging.enabled) return;
    const rule = settings.logging.categories[category];
    if (!rule?.enabled) return;
    const channelId = rule.channelId ?? settings.logging.defaultChannelId;
    if (!channelId) return;

    try {
      const channel = guild.channels.cache.get(channelId) ?? (await guild.channels.fetch(channelId).catch(() => null));
      if (!isSendable(channel)) return;
      const embed = new EmbedBuilder()
        .setTitle(payload.title.slice(0, 250))
        .setColor(payload.color ?? 0x5865f2)
        .setTimestamp(new Date());
      if (payload.description) embed.setDescription(payload.description.slice(0, 4000));
      if (payload.fields?.length) embed.addFields(payload.fields.slice(0, 20));
      if (payload.thumbnail) embed.setThumbnail(payload.thumbnail);
      if (payload.footer) embed.setFooter({ text: payload.footer.slice(0, 200) });
      await channel.send({ embeds: [embed] });
    } catch (error) {
      log.debug({ err: error, guildId: guild.id, category }, 'Failed to deliver log message');
    }
  }

  /** Simple readiness check used by /status. */
  channelFor(guildId: string, category: LogCategory): string | null {
    const settings = this.settings.get(guildId);
    const rule = settings.logging.categories[category];
    if (!settings.logging.enabled || !rule?.enabled) return null;
    return rule.channelId ?? settings.logging.defaultChannelId;
  }
}
