/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import {
  EmbedBuilder,
  PermissionFlagsBits,
  type Guild,
  type GuildMember,
  type Message,
  type PartialMessage,
} from 'discord.js';
import type {
  GuildSettings,
  ModerationAction,
} from '../../domain/settings.js';
import type { ModerationRepository } from '../../db/repositories/moderation.repo.js';
import type { LoggingService } from '../logging.service.js';
import { canModerate } from '../permissions.service.js';
import { childLogger } from '../../core/logger.js';

const log = childLogger('actions');

export const ACTION_RANK: Record<ModerationAction, number> = {
  ignore: 0,
  count: 1,
  log: 2,
  warn: 3,
  delete: 4,
  timeout: 5,
  kick: 6,
  ban: 7,
};

export function strongestAction(actions: ModerationAction[]): ModerationAction {
  return actions.reduce<ModerationAction>(
    (strongest, action) => (ACTION_RANK[action] > ACTION_RANK[strongest] ? action : strongest),
    'ignore',
  );
}

export function isPunitive(action: ModerationAction): boolean {
  return ACTION_RANK[action] >= ACTION_RANK.warn;
}

export interface ApplyActionOptions {
  guild: Guild;
  member: GuildMember | null;
  message?: Message | PartialMessage | null;
  action: ModerationAction;
  reason: string;
  source: 'ai' | 'words' | 'anti_spam' | 'anti_raid' | 'manual';
  /** Who or what triggered it; the bot's id for automod. */
  actorId: string;
  category?: string;
  confidence?: number;
  timeoutMinutes?: number;
  metadata?: Record<string, unknown>;
  settings: GuildSettings;
}

export interface ActionResult {
  action: ModerationAction;
  applied: boolean;
  detail: string;
  requiresReview?: boolean;
}

/**
 * Single place where a punishment actually happens. It enforces role hierarchy,
 * Discord permissions and the rule that an uncertain AI prediction can never ban
 * or kick somebody outright: those are downgraded to a logged review case.
 */
export class ActionExecutor {
  constructor(
    private readonly cases: ModerationRepository,
    private readonly logs: LoggingService,
    private readonly botId: string,
  ) {}

  async apply(options: ApplyActionOptions): Promise<ActionResult> {
    let action = options.action;
    let requiresReview = false;
    let note = '';

    if (action === 'ignore' || action === 'count') {
      return { action, applied: false, detail: 'No action required.' };
    }

    if (action === 'log') {
      this.logDecision(options, 'Logged only');
      return { action, applied: true, detail: 'Logged only.' };
    }

    const member = options.member;
    const isAi = options.source === 'ai';
    const confidence = options.confidence ?? 1;

    if ((action === 'ban' || action === 'kick') && isAi) {
      if (confidence < 0.9) {
        action = 'log';
        requiresReview = true;
        note = `AI confidence ${(confidence * 100).toFixed(0)}% is too low to ${options.action}; logged for review.`;
      } else if (action === 'ban' && options.settings.moderation.ai.requireReviewForBan) {
        action = 'log';
        requiresReview = true;
        note = 'Ban requires moderator review (AI moderation settings).';
      } else if (action === 'kick' && options.settings.moderation.ai.requireReviewForKick) {
        action = 'log';
        requiresReview = true;
        note = 'Kick requires moderator review (AI moderation settings).';
      }
    }

    if (action === 'log') {
      this.logDecision(options, note || 'Logged only');
      return { action, applied: true, detail: note || 'Logged only.', requiresReview };
    }

    if (!member) {
      return { action, applied: false, detail: 'Member is no longer in the server.' };
    }

    const guild = options.guild;
    const botMember = guild.members.me;
    if (!botMember) return { action, applied: false, detail: 'Bot member not cached.' };

    // Punishments never touch staff who outrank the bot or the actor.
    if (action !== 'warn' && action !== 'delete') {
      const actor = options.actorId === this.botId ? botMember : await guild.members.fetch(options.actorId).catch(() => null);
      const check = actor ? canModerate(guild, actor, member, botMember) : { ok: true as const };
      if (!check.ok) {
        return { action, applied: false, detail: check.reason ?? 'Role hierarchy prevents this action.' };
      }
    }

    try {
      switch (action) {
        case 'warn': {
          const record = this.cases.createCase({
            guildId: guild.id,
            type: options.source === 'ai' ? 'ai_action' : options.source === 'manual' ? 'warn' : 'automod',
            userId: member.id,
            moderatorId: this.botId,
            reason: options.reason,
            source: options.source,
            metadata: this.metadata(options),
          });
          this.cases.addWarning({
            guildId: guild.id,
            userId: member.id,
            moderatorId: this.botId,
            reason: options.reason,
            caseNumber: record.caseNumber,
            expiresAt: null,
          });
          await this.dm(member, options, `warning (case #${record.caseNumber})`);
          this.logDecision(options, `Warning issued (case #${record.caseNumber})`);
          return { action, applied: true, detail: `Warning issued (case #${record.caseNumber}).`, requiresReview };
        }
        case 'delete': {
          if (options.message) {
            await options.message.delete().catch(() => null);
          }
          this.cases.createCase({
            guildId: guild.id,
            type: options.source === 'manual' ? 'note' : 'automod',
            userId: member.id,
            moderatorId: this.botId,
            reason: options.reason,
            source: options.source,
            metadata: this.metadata(options),
          });
          this.logDecision(options, 'Message deleted');
          return { action, applied: true, detail: 'Message deleted.', requiresReview };
        }
        case 'timeout': {
          const minutes = Math.max(1, Math.min(options.timeoutMinutes ?? 10, 40_320));
          if (!botMember.permissions.has(PermissionFlagsBits.ModerateMembers)) {
            return { action, applied: false, detail: 'I need the Moderate Members permission to time out.' };
          }
          await member.timeout(minutes * 60_000, options.reason.slice(0, 500));
          const record = this.cases.createCase({
            guildId: guild.id,
            type: 'timeout',
            userId: member.id,
            moderatorId: this.botId,
            reason: `${options.reason} (${minutes}m)`,
            source: options.source,
            metadata: this.metadata(options),
          });
          await this.dm(member, options, `a ${minutes} minute timeout (case #${record.caseNumber})`);
          this.logDecision(options, `Timed out for ${minutes}m (case #${record.caseNumber})`);
          return { action, applied: true, detail: `Timed out for ${minutes} minutes (case #${record.caseNumber}).`, requiresReview };
        }
        case 'kick': {
          if (!botMember.permissions.has(PermissionFlagsBits.KickMembers)) {
            return { action, applied: false, detail: 'I need the Kick Members permission.' };
          }
          const record = this.cases.createCase({
            guildId: guild.id,
            type: 'kick',
            userId: member.id,
            moderatorId: this.botId,
            reason: options.reason,
            source: options.source,
            metadata: this.metadata(options),
          });
          await this.dm(member, options, `a kick (case #${record.caseNumber})`);
          await member.kick(options.reason.slice(0, 500));
          this.logDecision(options, `Kicked (case #${record.caseNumber})`);
          return { action, applied: true, detail: `Kicked (case #${record.caseNumber}).`, requiresReview };
        }
        case 'ban': {
          if (!botMember.permissions.has(PermissionFlagsBits.BanMembers)) {
            return { action, applied: false, detail: 'I need the Ban Members permission.' };
          }
          const record = this.cases.createCase({
            guildId: guild.id,
            type: 'ban',
            userId: member.id,
            moderatorId: this.botId,
            reason: options.reason,
            source: options.source,
            metadata: this.metadata(options),
          });
          await this.dm(member, options, `a ban (case #${record.caseNumber})`);
          await member.ban({ reason: options.reason.slice(0, 500) });
          this.logDecision(options, `Banned (case #${record.caseNumber})`);
          return { action, applied: true, detail: `Banned (case #${record.caseNumber}).`, requiresReview };
        }
        default:
          return { action, applied: false, detail: 'Unknown action.' };
      }
    } catch (error) {
      log.warn({ err: error, guildId: guild.id, action }, 'Failed to apply moderation action');
      return { action, applied: false, detail: 'Discord rejected the action (check my permissions).' };
    }
  }

  private metadata(options: ApplyActionOptions): Record<string, unknown> {
    return {
      category: options.category ?? null,
      confidence: options.confidence ?? null,
      trigger: options.source,
      channelId: options.message?.channelId ?? null,
      messageId: options.message?.id ?? null,
      ...options.metadata,
    };
  }

  private async dm(member: GuildMember, options: ApplyActionOptions, outcome: string): Promise<void> {
    const shouldDm =
      options.source === 'manual'
        ? options.settings.moderation.traditional.dmPunishedUsers
        : options.settings.moderation.ai.dmActionedUsers;
    if (!shouldDm) return;
    if (!member.manageable) return;
    try {
      const embed = new EmbedBuilder()
        .setTitle(`Moderation in ${options.guild.name}`)
        .setColor(0xed4245)
        .setDescription(`You received ${outcome}.\n**Reason:** ${options.reason.slice(0, 1000)}`)
        .setTimestamp(new Date());
      await member.send({ embeds: [embed] });
    } catch {
      // DMs closed - not an error.
    }
  }

  private logDecision(options: ApplyActionOptions, outcome: string): void {
    const category = options.source === 'ai' ? 'ai_moderation' : 'moderation';
    void this.logs.log(options.guild, category, {
      title: options.source === 'ai' ? 'AI moderation decision' : 'Automated moderation',
      color: isPunitive(options.action) ? 0xed4245 : 0xfee75c,
      description: `**Outcome:** ${outcome}`,
      fields: [
        { name: 'Member', value: `<@${options.member?.id ?? 'unknown'}>`, inline: true },
        { name: 'Action', value: options.action, inline: true },
        { name: 'Category', value: options.category ?? options.source, inline: true },
        { name: 'Confidence', value: options.confidence ? `${(options.confidence * 100).toFixed(0)}%` : 'n/a', inline: true },
        { name: 'Reason', value: options.reason.slice(0, 1000) },
      ],
    });
  }
}
