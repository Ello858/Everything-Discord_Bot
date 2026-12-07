/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import {
  EmbedBuilder,
  PermissionFlagsBits,
  type Client,
  type GuildMember,
  type Message,
  type PartialMessage,
} from 'discord.js';
import { compileMatcher, findMatches, type TermMatch } from '../../domain/matcher.js';
import { needsAiReview } from '../../domain/lexicon.js';
import {
  CATEGORY_META,
  type GuildSettings,
  type ModerationAction,
  type ModerationCategory,
} from '../../domain/settings.js';
import type { SettingsService } from '../settings.service.js';
import type { LoggingService } from '../logging.service.js';
import type { WordsRepository } from '../../db/repositories/words.repo.js';
import { ActionExecutor, strongestAction } from './actions.js';
import type { AiModerator } from './ai.js';
import { SlidingWindowLimiter } from '../../core/limiter.js';
import { childLogger } from '../../core/logger.js';

const log = childLogger('moderation');

interface RecentMessage {
  at: number;
  content: string;
}

const ACTION_LABEL: Record<ModerationAction, string> = {
  ignore: 'ignore',
  count: 'count only',
  log: 'log only',
  warn: 'warn',
  delete: 'delete',
  timeout: 'timeout',
  kick: 'kick',
  ban: 'ban',
};

export interface ModerationDeps {
  client: Client<true>;
  settings: SettingsService;
  words: WordsRepository;
  actions: ActionExecutor;
  ai: AiModerator;
  logs: LoggingService;
}

/**
 * The message pipeline. Each stage is independent:
 *  - anti-spam runs on its own counters
 *  - word filters work with or without Gemini
 *  - AI moderation adds context and can only act through ActionExecutor
 *  - the swear counter is a completely separate service
 */
export class ModerationService {
  private readonly recentByUser = new Map<string, RecentMessage[]>();
  private readonly spamHistory = new Map<string, RecentMessage[]>();
  private readonly recentByChannel = new Map<string, string[]>();
  private readonly spamCooldown = new Map<string, number>();
  private readonly joins = new Map<string, number[]>();
  private readonly aiLimiter = new SlidingWindowLimiter();

  constructor(private readonly deps: ModerationDeps) {}

  get aiAvailable(): boolean {
    return this.deps.ai.available;
  }

  private isExempt(
    settings: GuildSettings,
    member: GuildMember | null,
    channelId: string,
    scope: { channels: string[]; roles: string[]; users: string[] },
  ): boolean {
    if (scope.channels.includes(channelId)) return true;
    if (!member) return false;
    if (scope.users.includes(member.id)) return true;
    return member.roles.cache.some((role) => scope.roles.includes(role.id));
  }

  async handleMessage(message: Message | PartialMessage): Promise<void> {
    if (!message.inGuild() || message.author?.bot) return;
    const guild = message.guild;
    if (!guild || !message.member || !message.content) return;

    const settings = this.deps.settings.get(guild.id);
    const member = message.member;
    const authorId = message.author.id;
    const channelId = message.channelId;

    this.rememberContext(channelId, `${message.author.username}: ${message.content}`);

    // ── Anti-spam (independent of AI and word filters) ──────────────────────
    if (settings.moderation.antiSpam.enabled) {
      const action = this.checkAntiSpam(settings, guild.id, authorId, channelId, message.content);
      if (action) {
        await this.deps.actions.apply({
          guild,
          member,
          message,
          action,
          reason: `Anti-spam: more than ${settings.moderation.antiSpam.maxMessages} messages in ${settings.moderation.antiSpam.windowSeconds}s`,
          source: 'anti_spam',
          actorId: this.deps.client.user.id,
          category: 'spam',
          settings,
          timeoutMinutes: 10,
        });
        return;
      }
    }

    const exempt = this.isExempt(settings, member, channelId, {
      channels: settings.moderation.ai.exemptChannelIds,
      roles: settings.moderation.ai.exemptRoleIds,
      users: settings.moderation.ai.exemptUserIds,
    });

    const words = this.deps.words.list(guild.id);
    const allowlist = this.deps.words.allowlist(guild.id);
    const terms = compileMatcher({ settings, words, allowlist });
    const matches = findMatches(message.content, terms, settings.counter.ignoreQuotedText);
    const moderationMatches = matches.filter((match) => match.term.doModerate);
    const aiActive = settings.moderation.ai.enabled && this.deps.ai.available;
    const handled = new Set<ModerationCategory>();
    const deferred: { category: ModerationCategory; action: ModerationAction; labels: string[] }[] = [];

    if (!exempt) {
      // ── Local heuristics that do not need Gemini ─────────────────────────
      await this.applyHeuristics(message, settings, member, handled);

      // ── Word / phrase filter ─────────────────────────────────────────────
      for (const [category, group] of this.groupByCategory(moderationMatches)) {
        const rule = settings.moderation.ai.categories[category];
        if (!rule?.enabled) continue;
        if (handled.has(category)) continue;
        const sensitive = CATEGORY_META[category].sensitive;
        const labels = [...new Set(group.map((match) => match.term.label))];
        if (sensitive && aiActive) {
          // Let Gemini read the context before punishing a slur in a quote.
          deferred.push({ category, action: rule.action, labels });
          continue;
        }
        await this.applyRule(message, settings, member, category, rule.action, group, handled);
      }

      // ── AI moderation ───────────────────────────────────────────────────
      let aiFailed = false;
      if (
        aiActive &&
        !exempt &&
        needsAiReview(message.content, moderationMatches.length > 0, message.mentions.users.has(this.deps.client.user.id)) &&
        this.aiLimiter.take(guild.id, settings.moderation.ai.maxAiCallsPerMinute, 60_000)
      ) {
        const outcome = await this.deps.ai.classify({
          guildName: guild.name,
          channelName: 'name' in message.channel ? message.channel.name ?? 'unknown' : 'unknown',
          authorName: message.author.username,
          content: message.content,
          recentContext: (this.recentByChannel.get(channelId) ?? []).slice(0, -1),
          settings,
          strictness: settings.moderation.ai.strictness,
        });

        if (outcome.ran && outcome.triggers.length > 0) {
          const primary = outcome.triggers[0]!;
          if (!handled.has(primary.category)) {
            if (outcome.action === 'delete' || outcome.action === 'warn' || outcome.action === 'timeout' || outcome.action === 'kick' || outcome.action === 'ban') {
              await this.deps.actions.apply({
                guild,
                member,
                message,
                action: outcome.action,
                reason: outcome.reason,
                source: 'ai',
                actorId: this.deps.client.user.id,
                category: primary.category,
                confidence: primary.confidence,
                settings,
                timeoutMinutes: 10,
                metadata: { categories: outcome.triggers.map((trigger) => trigger.category) },
              });
            } else if (outcome.action === 'log') {
              void this.deps.logs.log(guild, 'ai_moderation', {
                title: 'AI moderation: logged',
                description: outcome.reason,
                color: 0xfee75c,
                fields: [{ name: 'Member', value: `<@${authorId}>` }],
              });
            }
          }
          for (const trigger of outcome.triggers) handled.add(trigger.category);
          for (const item of deferred) handled.add(item.category);
        } else if (outcome.error) {
          aiFailed = true;
          log.debug({ guildId: guild.id, error: outcome.error }, 'AI moderation failed; using word fallback');
        }
      }

      // If Gemini is unreachable, sensitive word matches fall back to the
      // administrator's configured action so the server stays protected.
      if (deferred.length > 0 && (aiFailed || !aiActive)) {
        for (const item of deferred) {
          if (handled.has(item.category)) continue;
          await this.deps.actions.apply({
            guild,
            member,
            message,
            action: item.action,
            reason: `Matched ${item.labels.join(', ')} (word filter fallback)`,
            source: 'words',
            actorId: this.deps.client.user.id,
            category: item.category,
            confidence: 1,
            settings,
            timeoutMinutes: 10,
          });
          handled.add(item.category);
        }
      }
    }
  }

  /** Called when a member leaves so buffers do not grow forever. */
  forgetUser(userId: string): void {
    this.recentByUser.delete(userId);
    for (const key of this.spamHistory.keys()) {
      if (key.endsWith(`:${userId}`)) this.spamHistory.delete(key);
    }
  }

  /** Message edits: moderation sees the new text, counting is redone separately. */
  async handleMessageUpdate(message: Message | PartialMessage): Promise<void> {
    if (!message.inGuild() || message.author?.bot) return;
    await this.handleMessage(message);
  }

  // ── Internals ─────────────────────────────────────────────────────────────

  private rememberContext(channelId: string, line: string): void {
    const list = this.recentByChannel.get(channelId) ?? [];
    list.push(line.slice(0, 400));
    if (list.length > 10) list.shift();
    this.recentByChannel.set(channelId, list);
  }

  private groupByCategory(matches: TermMatch[]): Map<ModerationCategory, TermMatch[]> {
    const groups = new Map<ModerationCategory, TermMatch[]>();
    for (const match of matches) {
      const category = match.term.category;
      if (!category) continue;
      const list = groups.get(category) ?? [];
      list.push(match);
      groups.set(category, list);
    }
    return groups;
  }

  private async applyRule(
    message: Message | PartialMessage,
    settings: GuildSettings,
    member: GuildMember,
    category: ModerationCategory,
    action: ModerationAction,
    group: TermMatch[],
    handled: Set<ModerationCategory>,
  ): Promise<void> {
    const labels = [...new Set(group.map((match) => match.term.label))];
    const result = await this.deps.actions.apply({
      guild: message.guild!,
      member,
      message,
      action,
      reason: `Matched ${CATEGORY_META[category].label.toLowerCase()}: ${labels.join(', ')}`,
      source: 'words',
      actorId: this.deps.client.user.id,
      category,
      confidence: 1,
      settings,
      timeoutMinutes: 10,
    });
    if (result.applied) handled.add(category);
    else if (action !== 'ignore') {
      log.debug({ guildId: message.guildId, category, detail: result.detail }, 'Word action not applied');
    }
  }

  private async applyHeuristics(
    message: Message | PartialMessage,
    settings: GuildSettings,
    member: GuildMember,
    handled: Set<ModerationCategory>,
  ): Promise<void> {
    const content = message.content ?? '';
    const capsRule = settings.moderation.ai.categories.excessive_caps;
    if (capsRule?.enabled && !handled.has('excessive_caps')) {
      const letters = content.replace(/[^A-Za-z]/g, '');
      const upper = content.replace(/[^A-Z]/g, '');
      if (letters.length >= 14 && upper.length / letters.length >= 0.75) {
        await this.deps.actions.apply({
          guild: message.guild!,
          member,
          message,
          action: capsRule.action,
          reason: 'Excessive capitals',
          source: 'words',
          actorId: this.deps.client.user.id,
          category: 'excessive_caps',
          settings,
        });
        handled.add('excessive_caps');
      }
    }

    const repeatedRule = settings.moderation.ai.categories.repeated_messages;
    if (repeatedRule?.enabled && !handled.has('repeated_messages')) {
      const key = `${message.guildId}:${member.id}`;
      const normalized = content.trim().toLowerCase();
      const history = (this.recentByUser.get(key) ?? []).filter((entry) => Date.now() - entry.at < 120_000);
      history.push({ at: Date.now(), content: normalized });
      if (history.length > 20) history.shift();
      this.recentByUser.set(key, history);
      const repeats = history.filter((entry) => entry.content === normalized && normalized.length > 0).length;
      if (repeats >= 4) {
        await this.deps.actions.apply({
          guild: message.guild!,
          member,
          message,
          action: repeatedRule.action,
          reason: 'Repeated the same message 4+ times in two minutes',
          source: 'words',
          actorId: this.deps.client.user.id,
          category: 'repeated_messages',
          settings,
        });
        handled.add('repeated_messages');
      }
    }
  }

  private checkAntiSpam(
    settings: GuildSettings,
    guildId: string,
    userId: string,
    channelId: string,
    content: string,
  ): ModerationAction | null {
    const key = `${guildId}:${userId}`;
    const cooldown = this.spamCooldown.get(key) ?? 0;
    if (Date.now() < cooldown) return null;

    const windowMs = settings.moderation.antiSpam.windowSeconds * 1000;
    const history = (this.spamHistory.get(key) ?? []).filter((entry) => Date.now() - entry.at < windowMs);
    history.push({ at: Date.now(), content: content.trim().toLowerCase().slice(0, 200) });
    this.spamHistory.set(key, history);

    const duplicate = history.filter((entry) => entry.content === content.trim().toLowerCase()).length;
    if (history.length > settings.moderation.antiSpam.maxMessages || duplicate >= 4) {
      this.spamCooldown.set(key, Date.now() + 30_000);
      return settings.moderation.antiSpam.action === 'ignore' ? null : settings.moderation.antiSpam.action;
    }
    return null;
  }

  // ── Member joins: welcome + anti-raid ─────────────────────────────────────

  async handleMemberJoin(member: GuildMember): Promise<void> {
    const guild = member.guild;
    const settings = this.deps.settings.get(guild.id);

    if (settings.welcome.enabled && settings.welcome.channelId) {
      try {
        const channel = guild.channels.cache.get(settings.welcome.channelId) ??
          (await guild.channels.fetch(settings.welcome.channelId).catch(() => null));
        if (channel?.isTextBased() && 'send' in channel) {
          const text = settings.welcome.message
            .replaceAll('{user}', `<@${member.id}>`)
            .replaceAll('{server}', guild.name)
            .replaceAll('{memberCount}', String(guild.memberCount));
          await channel.send({
            embeds: [
              new EmbedBuilder()
                .setDescription(text.slice(0, 4000))
                .setColor(settings.general.embedColor)
                .setThumbnail(member.displayAvatarURL()),
            ],
          });
        }
      } catch (error) {
        log.debug({ err: error, guildId: guild.id }, 'Welcome message failed');
      }
      if (settings.welcome.dmEnabled) {
        await member
          .send(`Welcome to **${guild.name}**! ${settings.welcome.message.replaceAll('{user}', member.user.username).replaceAll('{server}', guild.name).replaceAll('{memberCount}', String(guild.memberCount))}`)
          .catch(() => null);
      }
    }

    if (!settings.moderation.antiRaid.enabled) return;
    const key = guild.id;
    const cutoff = Date.now() - 60_000;
    const joins = (this.joins.get(key) ?? []).filter((timestamp) => timestamp > cutoff);
    joins.push(Date.now());
    this.joins.set(key, joins);
    if (joins.length <= settings.moderation.antiRaid.joinsPerMinute) return;

    void this.deps.logs.log(guild, 'members', {
      title: 'Anti-raid triggered',
      color: 0xed4245,
      description: `${joins.length} joins in the last minute (limit ${settings.moderation.antiRaid.joinsPerMinute}).`,
    });

    if (settings.moderation.antiRaid.action === 'kick') {
      await this.deps.actions.apply({
        guild,
        member,
        action: 'kick',
        reason: 'Anti-raid: too many joins in a short time',
        source: 'anti_raid',
        actorId: this.deps.client.user.id,
        settings,
      });
    } else if (settings.moderation.antiRaid.action === 'lockdown') {
      if (guild.members.me?.permissions.has(PermissionFlagsBits.ManageGuild)) {
        await guild
          .setVerificationLevel(4, 'Anti-raid lockdown')
          .catch(() => null);
      }
    }
  }
}
