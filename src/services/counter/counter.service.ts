/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { EmbedBuilder, type Guild, type Message, type PartialMessage } from 'discord.js';
import type { Client } from 'discord.js';
import { compileMatcher, findMatches } from '../../domain/matcher.js';
import type { CounterRepository, ServerSummary, TermCount, UserCount } from '../../db/repositories/counter.repo.js';
import type { WordsRepository } from '../../db/repositories/words.repo.js';
import type { ChatRepository } from '../../db/repositories/chat.repo.js';
import type { SettingsService } from '../settings.service.js';
import type { LoggingService } from '../logging.service.js';
import { startOfPeriod, type StatsPeriod } from '../../domain/time.js';
import {
  CATEGORY_META,
  COUNTER_CATEGORY_LABELS,
  type CounterCategory,
  type GuildSettings,
} from '../../domain/settings.js';
import { childLogger } from '../../core/logger.js';

const log = childLogger('counter');

export interface CounterDeps {
  client: Client;
  settings: SettingsService;
  words: WordsRepository;
  counter: CounterRepository;
  chat: ChatRepository;
  logs: LoggingService;
}

export interface UserStats {
  total: number;
  rank: number;
  categories: { category: string; count: number }[];
  topTerm: TermCount | null;
}

/**
 * Counting is fully independent from moderation: it only needs the counter
 * toggles, the word matcher and the database. Nothing here punishes anybody.
 */
export class CounterService {
  constructor(private readonly deps: CounterDeps) {}

  async handleMessage(message: Message | PartialMessage): Promise<number> {
    if (!message.inGuild() || message.author?.bot || !message.content) return 0;
    const guild = message.guild;
    const member = message.member;
    if (!guild || !member) return 0;

    const settings = this.deps.settings.get(guild.id);
    if (!settings.counter.enabled) return 0;
    if (settings.counter.exemptChannelIds.includes(message.channelId)) return 0;
    if (settings.counter.exemptUserIds.includes(member.id)) return 0;
    if (member.roles.cache.some((role) => settings.counter.exemptRoleIds.includes(role.id))) return 0;

    const words = this.deps.words.list(guild.id);
    const allowlist = this.deps.words.allowlist(guild.id);
    const terms = compileMatcher({ settings, words, allowlist });
    const matches = findMatches(message.content, terms, settings.counter.ignoreQuotedText);
    const countedAt = Math.min(message.createdTimestamp || Date.now(), Date.now());
    const seen = new Map<string, number>();
    let inserted = 0;

    for (const match of matches) {
      if (!match.term.doCount) continue;
      const categoryRule = settings.counter.categories[match.term.counterCategory];
      if (!categoryRule?.enabled) continue;
      if (!settings.counter.perUserStats && !settings.counter.serverStats) continue;
      const occurrence = (seen.get(match.term.key) ?? 0) + 1;
      seen.set(match.term.key, occurrence);
      const added = this.deps.counter.record({
        guildId: guild.id,
        userId: member.id,
        channelId: message.channelId,
        messageId: message.id,
        termKey: match.term.key,
        publicLabel: match.term.label,
        category: match.term.counterCategory,
        occurrence,
        countedAt,
      });
      if (added) inserted += 1;
    }

    if (inserted > 0) {
      await this.checkMilestones(guild, member.id, settings, message.channelId);
    }
    return inserted;
  }

  /** Edited messages are recounted from their new content. */
  async handleMessageUpdate(message: Message | PartialMessage): Promise<number> {
    if (!message.inGuild() || message.author?.bot) return 0;
    this.deps.counter.deleteForMessage(message.id);
    return this.handleMessage(message);
  }

  private async checkMilestones(
    guild: Guild,
    userId: string,
    settings: GuildSettings,
    fallbackChannelId: string,
  ): Promise<void> {
    if (!settings.counter.milestoneAnnouncements) return;
    const milestones = [...settings.counter.milestones].filter((value) => Number.isFinite(value) && value > 0).sort((a, b) => a - b);
    if (milestones.length === 0) return;
    const total = this.deps.counter.userTotal(guild.id, userId);
    for (const milestone of milestones) {
      if (total < milestone) break;
      if (this.deps.counter.hasMilestone(guild.id, userId, milestone)) continue;
      this.deps.counter.awardMilestone(guild.id, userId, milestone);

      const channelId = settings.counter.milestoneChannelId ?? fallbackChannelId;
      const channel = guild.channels.cache.get(channelId) ?? (await guild.channels.fetch(channelId).catch(() => null));
      if (channel?.isTextBased() && 'send' in channel) {
        await channel
          .send({
            embeds: [
              new EmbedBuilder()
                .setTitle('Milestone reached')
                .setColor(0xfee75c)
                .setDescription(`<@${userId}> has now reached **${milestone.toLocaleString()}** tracked occurrences.`)
                .setFooter({ text: 'Counting only — no punishment involved.' })
                .setTimestamp(new Date()),
            ],
          })
          .catch(() => null);
      }
      void this.deps.logs.log(guild, 'counter', {
        title: 'Counter milestone',
        description: `<@${userId}> reached ${milestone.toLocaleString()} occurrences.`,
        color: 0xfee75c,
      });
    }
  }

  summary(guildId: string, period: StatsPeriod, timeZone: string): ServerSummary {
    return this.deps.counter.summary(guildId, this.since(period, timeZone));
  }

  userStats(guildId: string, userId: string, period: StatsPeriod, timeZone: string): UserStats {
    const since = this.since(period, timeZone);
    return {
      total: this.deps.counter.userTotal(guildId, userId, since),
      rank: this.deps.counter.userRank(guildId, userId, since),
      categories: this.deps.counter.userCategoryBreakdown(guildId, userId, since),
      topTerm: this.deps.counter.userTopTerm(guildId, userId, since),
    };
  }

  leaderboard(guildId: string, period: StatsPeriod, timeZone: string, limit = 10): UserCount[] {
    return this.deps.counter.leaderboard(guildId, this.since(period, timeZone), limit);
  }

  terms(guildId: string, period: StatsPeriod, timeZone: string, limit = 10): TermCount[] {
    return this.deps.counter.termCounts(guildId, this.since(period, timeZone), limit);
  }

  since(period: StatsPeriod, timeZone: string): number {
    return startOfPeriod(period, timeZone);
  }

  reset(guildId: string): number {
    return this.deps.counter.resetGuild(guildId);
  }

  categoryLabel(category: string): string {
    if (category in COUNTER_CATEGORY_LABELS) {
      return COUNTER_CATEGORY_LABELS[category as CounterCategory];
    }
    const meta = CATEGORY_META[category as keyof typeof CATEGORY_META];
    return meta?.label ?? category;
  }

  /**
   * Hourly maintenance: retention windows, scheduled counter resets and AI
   * chat history expiry. Runs for every guild the bot has saved settings for.
   */
  runMaintenance(): void {
    const now = new Date();
    for (const guildId of this.deps.settings.knownGuildIds()) {
      let settings: GuildSettings;
      try {
        settings = this.deps.settings.get(guildId);
      } catch {
        continue;
      }
      if (settings.counter.retentionDays > 0) {
        const cutoff = Date.now() - settings.counter.retentionDays * 86_400_000;
        this.deps.counter.deleteOlderThan(cutoff, guildId);
      }
      const schedule = settings.counter.resetSchedule;
      if (schedule !== 'none') {
        const periodStart = startOfPeriod(schedule, settings.general.timezone, now);
        const meta = this.deps.counter.getResetMeta(guildId);
        if (!meta) {
          this.deps.counter.setResetMeta(guildId, periodStart, schedule);
        } else if (meta.lastResetAt < periodStart) {
          const removed = this.deps.counter.resetGuild(guildId);
          this.deps.counter.setResetMeta(guildId, periodStart, schedule);
          log.info({ guildId, removed, schedule }, 'Scheduled counter reset');
        }
      }
    }
    const chatCutoff = Date.now() - 30 * 86_400_000;
    this.deps.chat.purgeOlderThan(chatCutoff);
  }
}
