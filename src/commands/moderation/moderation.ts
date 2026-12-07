/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import {
  EmbedBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type GuildMember,
  type TextChannel,
} from 'discord.js';
import { defineCommand, type BotCommand } from '../../core/command.js';
import { canModerate, requireModerator } from '../../services/permissions.service.js';
import { memberOf } from '../helpers.js';
import { COLORS, errorEmbed, humanNumber, successEmbed, truncate } from '../../ui/theme.js';

async function resolveTarget(
  interaction: Parameters<BotCommand['execute']>[0],
): Promise<GuildMember | null> {
  const user = interaction.options.getUser('user', true);
  return interaction.guild!.members.fetch(user.id).catch(() => null);
}

function reasonOf(interaction: Parameters<BotCommand['execute']>[0]): string {
  return interaction.options.getString('reason')?.trim() || 'No reason provided.';
}

const warn: BotCommand = defineCommand({
  data: new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Warn a member and record it as a case')
    .addUserOption((option) => option.setName('user').setDescription('Member to warn').setRequired(true))
    .addStringOption((option) => option.setName('reason').setDescription('Why').setRequired(false).setMaxLength(500)),
  category: 'Moderation',
  guildOnly: true,
  async execute(interaction, ctx) {
    const settings = ctx.settings.get(interaction.guildId!);
    if (!(await requireModerator(interaction, settings))) return;
    if (settings.moderation.traditional.requireReason && !interaction.options.getString('reason')) {
      await interaction.reply({ embeds: [errorEmbed('This server requires a reason for moderation actions.')], ephemeral: true });
      return;
    }
    const target = await resolveTarget(interaction);
    if (!target) {
      await interaction.reply({ embeds: [errorEmbed('That member is not in this server.')], ephemeral: true });
      return;
    }
    const check = canModerate(interaction.guild!, memberOf(interaction)!, target, interaction.guild!.members.me);
    if (!check.ok) {
      await interaction.reply({ embeds: [errorEmbed(check.reason ?? 'I cannot warn that member.')], ephemeral: true });
      return;
    }
    await interaction.deferReply({ ephemeral: true });
    const result = await ctx.actions.apply({
      guild: interaction.guild!,
      member: target,
      action: 'warn',
      reason: reasonOf(interaction),
      source: 'manual',
      actorId: interaction.user.id,
      settings,
    });
    const warnings = ctx.repos.cases.countActiveWarnings(interaction.guildId!, target.id);
    await interaction.editReply({
      embeds: [
        result.applied
          ? successEmbed(`${target} warned. They now have **${warnings}** active warning(s). ${result.detail}`)
          : errorEmbed(result.detail),
      ],
    });
  },
});

const timeout: BotCommand = defineCommand({
  data: new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Time a member out')
    .addUserOption((option) => option.setName('user').setDescription('Member').setRequired(true))
    .addIntegerOption((option) =>
      option.setName('minutes').setDescription('Duration in minutes (1–40320)').setRequired(true).setMinValue(1).setMaxValue(40320),
    )
    .addStringOption((option) => option.setName('reason').setDescription('Why').setRequired(false).setMaxLength(500)),
  category: 'Moderation',
  guildOnly: true,
  async execute(interaction, ctx) {
    const settings = ctx.settings.get(interaction.guildId!);
    if (!(await requireModerator(interaction, settings))) return;
    const target = await resolveTarget(interaction);
    if (!target) {
      await interaction.reply({ embeds: [errorEmbed('That member is not in this server.')], ephemeral: true });
      return;
    }
    const check = canModerate(interaction.guild!, memberOf(interaction)!, target, interaction.guild!.members.me);
    if (!check.ok) {
      await interaction.reply({ embeds: [errorEmbed(check.reason ?? 'I cannot time out that member.')], ephemeral: true });
      return;
    }
    await interaction.deferReply({ ephemeral: true });
    const minutes = interaction.options.getInteger('minutes', true);
    const result = await ctx.actions.apply({
      guild: interaction.guild!,
      member: target,
      action: 'timeout',
      timeoutMinutes: minutes,
      reason: reasonOf(interaction),
      source: 'manual',
      actorId: interaction.user.id,
      settings,
    });
    await interaction.editReply({ embeds: [result.applied ? successEmbed(`${target} timed out for ${minutes}m. ${result.detail}`) : errorEmbed(result.detail)] });
  },
});

const kick: BotCommand = defineCommand({
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Kick a member')
    .addUserOption((option) => option.setName('user').setDescription('Member').setRequired(true))
    .addStringOption((option) => option.setName('reason').setDescription('Why').setRequired(false).setMaxLength(500)),
  category: 'Moderation',
  guildOnly: true,
  async execute(interaction, ctx) {
    const settings = ctx.settings.get(interaction.guildId!);
    if (!(await requireModerator(interaction, settings))) return;
    if (settings.moderation.traditional.requireReason && !interaction.options.getString('reason')) {
      await interaction.reply({ embeds: [errorEmbed('This server requires a reason for moderation actions.')], ephemeral: true });
      return;
    }
    const target = await resolveTarget(interaction);
    if (!target) {
      await interaction.reply({ embeds: [errorEmbed('That member is not in this server.')], ephemeral: true });
      return;
    }
    const check = canModerate(interaction.guild!, memberOf(interaction)!, target, interaction.guild!.members.me);
    if (!check.ok) {
      await interaction.reply({ embeds: [errorEmbed(check.reason ?? 'I cannot kick that member.')], ephemeral: true });
      return;
    }
    await interaction.deferReply({ ephemeral: true });
    const result = await ctx.actions.apply({
      guild: interaction.guild!,
      member: target,
      action: 'kick',
      reason: reasonOf(interaction),
      source: 'manual',
      actorId: interaction.user.id,
      settings,
    });
    await interaction.editReply({ embeds: [result.applied ? successEmbed(result.detail) : errorEmbed(result.detail)] });
  },
});

const ban: BotCommand = defineCommand({
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Ban a member, even if they already left')
    .addUserOption((option) => option.setName('user').setDescription('User').setRequired(true))
    .addStringOption((option) => option.setName('reason').setDescription('Why').setRequired(false).setMaxLength(500))
    .addBooleanOption((option) => option.setName('delete_messages').setDescription('Delete their last 7 days of messages').setRequired(false)),
  category: 'Moderation',
  guildOnly: true,
  async execute(interaction, ctx) {
    const settings = ctx.settings.get(interaction.guildId!);
    if (!(await requireModerator(interaction, settings))) return;
    if (settings.moderation.traditional.requireReason && !interaction.options.getString('reason')) {
      await interaction.reply({ embeds: [errorEmbed('This server requires a reason for moderation actions.')], ephemeral: true });
      return;
    }
    await interaction.deferReply({ ephemeral: true });
    const guild = interaction.guild!;
    const user = interaction.options.getUser('user', true);
    const reason = reasonOf(interaction);
    if (user.id === guild.ownerId) {
      await interaction.editReply({ embeds: [errorEmbed('The server owner cannot be banned.')] });
      return;
    }
    if (user.id === ctx.client.user.id) {
      await interaction.editReply({ embeds: [errorEmbed('I cannot ban myself.')] });
      return;
    }
    const member = await guild.members.fetch(user.id).catch(() => null);
    if (member) {
      const check = canModerate(guild, memberOf(interaction)!, member, guild.members.me);
      if (!check.ok) {
        await interaction.editReply({ embeds: [errorEmbed(check.reason ?? 'I cannot ban that member.')] });
        return;
      }
      const result = await ctx.actions.apply({
        guild,
        member,
        action: 'ban',
        reason,
        source: 'manual',
        actorId: interaction.user.id,
        settings,
      });
      await interaction.editReply({ embeds: [result.applied ? successEmbed(result.detail) : errorEmbed(result.detail)] });
      return;
    }
    if (!guild.members.me?.permissions.has(PermissionFlagsBits.BanMembers)) {
      await interaction.editReply({ embeds: [errorEmbed('I need the Ban Members permission.')] });
      return;
    }
    try {
      await guild.bans.create(user.id, {
        reason: reason.slice(0, 500),
        deleteMessageSeconds: interaction.options.getBoolean('delete_messages') ? 7 * 86_400 : 0,
      });
      const record = ctx.repos.cases.createCase({
        guildId: guild.id,
        type: 'ban',
        userId: user.id,
        moderatorId: interaction.user.id,
        reason,
        source: 'manual',
      });
      await interaction.editReply({ embeds: [successEmbed(`Banned ${user.tag} by ID (case #${record.caseNumber}).`)] });
    } catch {
      await interaction.editReply({ embeds: [errorEmbed('Discord rejected the ban. Check my permissions and role position.')] });
    }
  },
});

const unban: BotCommand = defineCommand({
  data: new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Unban a user ID')
    .addStringOption((option) => option.setName('user_id').setDescription('The user ID to unban').setRequired(true).setMaxLength(25))
    .addStringOption((option) => option.setName('reason').setDescription('Why').setRequired(false).setMaxLength(500)),
  category: 'Moderation',
  guildOnly: true,
  async execute(interaction, ctx) {
    const settings = ctx.settings.get(interaction.guildId!);
    if (!(await requireModerator(interaction, settings))) return;
    const userId = interaction.options.getString('user_id', true).trim();
    if (!/^\d{15,25}$/.test(userId)) {
      await interaction.reply({ embeds: [errorEmbed('That is not a valid user ID.')], ephemeral: true });
      return;
    }
    await interaction.deferReply({ ephemeral: true });
    const guild = interaction.guild!;
    const existing = await guild.bans.fetch(userId).catch(() => null);
    if (!existing) {
      await interaction.editReply({ embeds: [errorEmbed('That user is not banned.')] });
      return;
    }
    try {
      await guild.bans.remove(userId, reasonOf(interaction).slice(0, 500));
      ctx.repos.cases.createCase({
        guildId: guild.id,
        type: 'note',
        userId,
        moderatorId: interaction.user.id,
        reason: `Unbanned: ${reasonOf(interaction)}`,
        source: 'manual',
      });
      await interaction.editReply({ embeds: [successEmbed(`Unbanned <@${userId}>.`)] });
    } catch {
      await interaction.editReply({ embeds: [errorEmbed('Discord rejected the unban. Check my permissions.')] });
    }
  },
});

const purge: BotCommand = defineCommand({
  data: new SlashCommandBuilder()
    .setName('purge')
    .setDescription('Delete recent messages in this channel')
    .addIntegerOption((option) =>
      option.setName('amount').setDescription('How many messages (1–100)').setRequired(true).setMinValue(1).setMaxValue(100),
    )
    .addUserOption((option) => option.setName('user').setDescription('Only delete this member’s messages').setRequired(false)),
  category: 'Moderation',
  guildOnly: true,
  async execute(interaction, ctx) {
    const settings = ctx.settings.get(interaction.guildId!);
    if (!(await requireModerator(interaction, settings))) return;
    const channel = interaction.channel;
    if (!channel || !channel.isTextBased() || !('bulkDelete' in channel)) {
      await interaction.reply({ embeds: [errorEmbed('I can only purge in text channels.')], ephemeral: true });
      return;
    }
    await interaction.deferReply({ ephemeral: true });
    const amount = interaction.options.getInteger('amount', true);
    const user = interaction.options.getUser('user');
    try {
      const fetched = await (channel as TextChannel).messages.fetch({ limit: Math.min(amount, 100) });
      const targets = [...fetched.values()].filter((message) => !user || message.author.id === user.id);
      const deleted = await (channel as TextChannel).bulkDelete(targets, true);
      await interaction.editReply({ embeds: [successEmbed(`Deleted **${deleted.size}** message(s).`)] });
    } catch {
      await interaction.editReply({
        embeds: [errorEmbed('Could not delete those messages. Messages older than 14 days cannot be bulk deleted.')],
      });
    }
  },
});

const slowmode: BotCommand = defineCommand({
  data: new SlashCommandBuilder()
    .setName('slowmode')
    .setDescription('Set slowmode for this channel')
    .addIntegerOption((option) =>
      option.setName('seconds').setDescription('0 to disable, up to 21600').setRequired(true).setMinValue(0).setMaxValue(21600),
    ),
  category: 'Moderation',
  guildOnly: true,
  async execute(interaction, ctx) {
    const settings = ctx.settings.get(interaction.guildId!);
    if (!(await requireModerator(interaction, settings))) return;
    const channel = interaction.channel;
    if (!channel || !('setRateLimitPerUser' in channel)) {
      await interaction.reply({ embeds: [errorEmbed('Slowmode is not available here.')], ephemeral: true });
      return;
    }
    const seconds = interaction.options.getInteger('seconds', true);
    await channel.setRateLimitPerUser(seconds, `Set by ${interaction.user.tag}`);
    await interaction.reply({ embeds: [successEmbed(seconds === 0 ? 'Slowmode disabled.' : `Slowmode set to ${seconds}s.`)], ephemeral: true });
  },
});

async function setLocked(interaction: Parameters<BotCommand['execute']>[0], locked: boolean): Promise<void> {
  const channel = interaction.channel;
  if (!channel || !('permissionOverwrites' in channel)) {
    await interaction.reply({ embeds: [errorEmbed('I cannot change permissions in this channel.')], ephemeral: true });
    return;
  }
  try {
    await channel.permissionOverwrites.edit(interaction.guild!.roles.everyone, {
      SendMessages: locked ? false : null,
    });
    await interaction.reply({
      embeds: [successEmbed(locked ? 'Channel locked. Members can no longer send messages.' : 'Channel unlocked.')],
      ephemeral: true,
    });
  } catch {
    await interaction.reply({ embeds: [errorEmbed('I need the Manage Channels permission to do that.')], ephemeral: true });
  }
}

const lock: BotCommand = defineCommand({
  data: new SlashCommandBuilder().setName('lock').setDescription('Prevent @everyone from sending messages here'),
  category: 'Moderation',
  guildOnly: true,
  async execute(interaction, ctx) {
    const settings = ctx.settings.get(interaction.guildId!);
    if (!(await requireModerator(interaction, settings))) return;
    await setLocked(interaction, true);
  },
});

const unlock: BotCommand = defineCommand({
  data: new SlashCommandBuilder().setName('unlock').setDescription('Restore @everyone’s ability to send messages here'),
  category: 'Moderation',
  guildOnly: true,
  async execute(interaction, ctx) {
    const settings = ctx.settings.get(interaction.guildId!);
    if (!(await requireModerator(interaction, settings))) return;
    await setLocked(interaction, false);
  },
});

const warnings: BotCommand = defineCommand({
  data: new SlashCommandBuilder()
    .setName('warnings')
    .setDescription('Show active warnings for a member')
    .addUserOption((option) => option.setName('user').setDescription('Member (defaults to you)').setRequired(false)),
  category: 'Moderation',
  guildOnly: true,
  async execute(interaction, ctx) {
    const settings = ctx.settings.get(interaction.guildId!);
    if (!(await requireModerator(interaction, settings))) return;
    const user = interaction.options.getUser('user') ?? interaction.user;
    const list = ctx.repos.cases.activeWarnings(interaction.guildId!, user.id);
    const embed = new EmbedBuilder()
      .setColor(list.length > 0 ? COLORS.warning : COLORS.success)
      .setTitle(`Active warnings · ${user.username}`)
      .setDescription(
        list.length > 0
          ? list
              .slice(0, 20)
              .map((warning) => `**#${warning.caseNumber ?? warning.id}** ${truncate(warning.reason, 120)} · <t:${Math.floor(warning.createdAt / 1000)}:R>`)
              .join('\n')
          : 'No active warnings.',
      )
      .setTimestamp(new Date());
    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
});

const cases: BotCommand = defineCommand({
  data: new SlashCommandBuilder()
    .setName('cases')
    .setDescription('Show recent moderation cases for a member')
    .addUserOption((option) => option.setName('user').setDescription('Member').setRequired(true)),
  category: 'Moderation',
  guildOnly: true,
  async execute(interaction, ctx) {
    const settings = ctx.settings.get(interaction.guildId!);
    if (!(await requireModerator(interaction, settings))) return;
    const user = interaction.options.getUser('user', true);
    const list = ctx.repos.cases.listCases(interaction.guildId!, user.id, 15);
    const embed = new EmbedBuilder()
      .setColor(COLORS.neutral)
      .setTitle(`Moderation cases · ${user.username}`)
      .setDescription(
        list.length > 0
          ? list
              .map(
                (record) =>
                  `**#${record.caseNumber}** \`${record.type}\` · ${truncate(record.reason, 120)} · <t:${Math.floor(record.createdAt / 1000)}:d>`,
              )
              .join('\n')
              .slice(0, 3800)
          : 'No cases recorded for this member.',
      )
      .setFooter({ text: `${humanNumber(list.length)} shown` })
      .setTimestamp(new Date());
    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
});

export const moderationCommands: BotCommand[] = [warn, timeout, kick, ban, unban, purge, slowmode, lock, unlock, warnings, cases];
