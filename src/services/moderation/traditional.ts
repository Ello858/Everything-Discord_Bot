/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import {
  EmbedBuilder,
  PermissionFlagsBits,
  type Guild,
  type GuildMember,
  type NewsChannel,
  type Role,
  type TextChannel,
} from 'discord.js';
import type { GuildSettings } from '../../domain/settings.js';
import type { CaseRecord, ModerationRepository } from '../../db/repositories/moderation.repo.js';
import type { LoggingService } from '../logging.service.js';
import { canModerate } from '../permissions.service.js';
import { childLogger } from '../../core/logger.js';

const log = childLogger('traditional');

/** Error whose message is safe to show to the person running the command. */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserFacingError';
  }
}

export class TraditionalModeration {
  constructor(
    private readonly cases: ModerationRepository,
    private readonly logs: LoggingService,
    private readonly botId: string,
  ) {}

  private check(guild: Guild, moderator: GuildMember, target: GuildMember): void {
    const result = canModerate(guild, moderator, target, guild.members.me);
    if (!result.ok) throw new UserFacingError(result.reason ?? 'Action not allowed.');
  }

  private async dm(target: GuildMember, guild: Guild, title: string, reason: string, enabled: boolean): Promise<void> {
    if (!enabled) return;
    try {
      await target.send({
        embeds: [
          new EmbedBuilder()
            .setTitle(`Moderation in ${guild.name}`)
            .setColor(0xed4245)
            .setDescription(`**${title}**\nReason: ${reason.slice(0, 1000)}`)
            .setTimestamp(new Date()),
        ],
      });
    } catch {
      // DMs closed.
    }
  }

  private audit(
    guild: Guild,
    action: string,
    targetId: string,
    moderator: GuildMember,
    reason: string,
    caseNumber?: number,
  ): void {
    void this.logs.log(guild, 'moderation', {
      title: `Moderation: ${action}`,
      color: 0xed4245,
      fields: [
        { name: 'Member', value: `<@${targetId}> (${targetId})`, inline: true },
        { name: 'Moderator', value: `<@${moderator.id}>`, inline: true },
        { name: 'Case', value: caseNumber ? `#${caseNumber}` : 'n/a', inline: true },
        { name: 'Reason', value: reason.slice(0, 1000) || 'No reason provided' },
      ],
    });
  }

  async warn(
    guild: Guild,
    moderator: GuildMember,
    target: GuildMember,
    reason: string,
    settings: GuildSettings,
  ): Promise<CaseRecord> {
    this.check(guild, moderator, target);
    if (settings.moderation.traditional.requireReason && !reason.trim()) {
      throw new UserFacingError('A reason is required on this server.');
    }
    const record = this.cases.createCase({
      guildId: guild.id,
      type: 'warn',
      userId: target.id,
      moderatorId: moderator.id,
      reason: reason || 'No reason provided',
    });
    const expiryDays = settings.moderation.traditional.warnExpiryDays;
    this.cases.addWarning({
      guildId: guild.id,
      userId: target.id,
      moderatorId: moderator.id,
      reason: reason || 'No reason provided',
      caseNumber: record.caseNumber,
      expiresAt: expiryDays > 0 ? Date.now() + expiryDays * 86_400_000 : null,
    });
    await this.dm(target, guild, 'You received a warning', reason || 'No reason provided', settings.moderation.traditional.dmPunishedUsers);
    this.audit(guild, 'Warning', target.id, moderator, reason, record.caseNumber);
    return record;
  }

  warnings(guildId: string, userId: string) {
    return this.cases.activeWarnings(guildId, userId);
  }

  async clearWarnings(
    guild: Guild,
    moderator: GuildMember,
    userId: string,
    settings: GuildSettings,
  ): Promise<{ cleared: number; caseNumber: number }> {
    const cleared = this.cases.clearWarnings(guild.id, userId);
    const record = this.cases.createCase({
      guildId: guild.id,
      type: 'clearwarnings',
      userId,
      moderatorId: moderator.id,
      reason: `Cleared ${cleared} warning(s)`,
      source: 'manual',
    });
    this.audit(guild, 'Clear warnings', userId, moderator, `Cleared ${cleared} warning(s)`, record.caseNumber);
    return { cleared, caseNumber: record.caseNumber };
  }

  async timeout(
    guild: Guild,
    moderator: GuildMember,
    target: GuildMember,
    minutes: number,
    reason: string,
    settings: GuildSettings,
  ): Promise<CaseRecord> {
    this.check(guild, moderator, target);
    const minutesClamped = Math.max(1, Math.min(minutes, 40_320));
    if (!guild.members.me?.permissions.has(PermissionFlagsBits.ModerateMembers)) {
      throw new UserFacingError('I need the **Moderate Members** permission.');
    }
    await target.timeout(minutesClamped * 60_000, `${moderator.user.tag}: ${reason}`.slice(0, 500));
    const record = this.cases.createCase({
      guildId: guild.id,
      type: 'timeout',
      userId: target.id,
      moderatorId: moderator.id,
      reason: `${reason || 'No reason provided'} (${minutesClamped}m)`,
      metadata: { minutes: minutesClamped },
    });
    await this.dm(target, guild, `You were timed out for ${minutesClamped} minutes`, reason, settings.moderation.traditional.dmPunishedUsers);
    this.audit(guild, 'Timeout', target.id, moderator, reason, record.caseNumber);
    return record;
  }

  async removeTimeout(guild: Guild, moderator: GuildMember, target: GuildMember, reason: string): Promise<void> {
    this.check(guild, moderator, target);
    await target.timeout(null, `${moderator.user.tag}: ${reason}`.slice(0, 500));
    const record = this.cases.createCase({
      guildId: guild.id,
      type: 'timeout',
      userId: target.id,
      moderatorId: moderator.id,
      reason: `Timeout removed: ${reason || 'No reason provided'}`,
      source: 'manual',
    });
    this.audit(guild, 'Timeout removed', target.id, moderator, reason, record.caseNumber);
  }

  async kick(
    guild: Guild,
    moderator: GuildMember,
    target: GuildMember,
    reason: string,
    settings: GuildSettings,
  ): Promise<CaseRecord> {
    this.check(guild, moderator, target);
    if (!guild.members.me?.permissions.has(PermissionFlagsBits.KickMembers)) {
      throw new UserFacingError('I need the **Kick Members** permission.');
    }
    const record = this.cases.createCase({
      guildId: guild.id,
      type: 'kick',
      userId: target.id,
      moderatorId: moderator.id,
      reason: reason || 'No reason provided',
    });
    await this.dm(target, guild, 'You were kicked', reason, settings.moderation.traditional.dmPunishedUsers);
    await target.kick(`${moderator.user.tag}: ${reason}`.slice(0, 500));
    this.audit(guild, 'Kick', target.id, moderator, reason, record.caseNumber);
    return record;
  }

  async ban(
    guild: Guild,
    moderator: GuildMember,
    target: GuildMember,
    reason: string,
    settings: GuildSettings,
    deleteMessageSeconds = 0,
  ): Promise<CaseRecord> {
    this.check(guild, moderator, target);
    if (!guild.members.me?.permissions.has(PermissionFlagsBits.BanMembers)) {
      throw new UserFacingError('I need the **Ban Members** permission.');
    }
    const record = this.cases.createCase({
      guildId: guild.id,
      type: 'ban',
      userId: target.id,
      moderatorId: moderator.id,
      reason: reason || 'No reason provided',
    });
    await this.dm(target, guild, 'You were banned', reason, settings.moderation.traditional.dmPunishedUsers);
    await target.ban({ reason: `${moderator.user.tag}: ${reason}`.slice(0, 500), deleteMessageSeconds });
    this.audit(guild, 'Ban', target.id, moderator, reason, record.caseNumber);
    return record;
  }

  async unban(guild: Guild, moderator: GuildMember, userId: string, reason: string): Promise<CaseRecord> {
    if (!guild.members.me?.permissions.has(PermissionFlagsBits.BanMembers)) {
      throw new UserFacingError('I need the **Ban Members** permission.');
    }
    const existing = await guild.bans.fetch(userId).catch(() => null);
    if (!existing) throw new UserFacingError('That user is not banned.');
    await guild.members.unban(userId, `${moderator.user.tag}: ${reason}`.slice(0, 500));
    const record = this.cases.createCase({
      guildId: guild.id,
      type: 'unban',
      userId,
      moderatorId: moderator.id,
      reason: reason || 'No reason provided',
    });
    this.audit(guild, 'Unban', userId, moderator, reason, record.caseNumber);
    return record;
  }

  async purge(channel: TextChannel | NewsChannel, count: number, moderator: GuildMember): Promise<number> {
    if (!channel.permissionsFor(channel.guild.members.me!)?.has(PermissionFlagsBits.ManageMessages)) {
      throw new UserFacingError('I need the **Manage Messages** permission in that channel.');
    }
    const deleted = await channel.bulkDelete(Math.max(1, Math.min(count, 100)), true);
    this.audit(channel.guild, 'Purge', channel.id, moderator, `Deleted ${deleted.size} messages in <#${channel.id}>`);
    return deleted.size;
  }

  async setSlowmode(channel: TextChannel, seconds: number, moderator: GuildMember): Promise<void> {
    await channel.setRateLimitPerUser(Math.max(0, Math.min(seconds, 21_600)), `by ${moderator.user.tag}`);
    this.audit(channel.guild, 'Slowmode', channel.id, moderator, `${seconds}s in <#${channel.id}>`);
  }

  async setLocked(channel: TextChannel, locked: boolean, moderator: GuildMember): Promise<void> {
    const everyone = channel.guild.roles.everyone;
    await channel.permissionOverwrites.edit(everyone, { SendMessages: locked ? false : null });
    this.audit(channel.guild, locked ? 'Channel locked' : 'Channel unlocked', channel.id, moderator, `<#${channel.id}>`);
  }

  async toggleRole(
    guild: Guild,
    moderator: GuildMember,
    target: GuildMember,
    role: Role,
    add: boolean,
  ): Promise<void> {
    const me = guild.members.me;
    if (!me?.permissions.has(PermissionFlagsBits.ManageRoles)) {
      throw new UserFacingError('I need the **Manage Roles** permission.');
    }
    if (role.position >= me.roles.highest.position) {
      throw new UserFacingError('That role is above my highest role, so I cannot manage it.');
    }
    if (role.managed) throw new UserFacingError('That role is managed by an integration and cannot be assigned.');
    if (add) await target.roles.add(role, `by ${moderator.user.tag}`);
    else await target.roles.remove(role, `by ${moderator.user.tag}`);
    this.audit(guild, add ? 'Role added' : 'Role removed', target.id, moderator, `<@&${role.id}>`);
    log.debug({ guildId: guild.id, roleId: role.id, add }, 'Role updated');
  }
}
