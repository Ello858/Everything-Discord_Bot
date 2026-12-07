/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { EmbedBuilder, SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { defineCommand } from '../../core/command.js';
import { PERIOD_LABELS } from '../../domain/time.js';
import { requireAdmin } from '../../services/permissions.service.js';
import { leaderboardEmbed, serverStatsEmbed, userStatsEmbed, wordLeaderboardEmbed } from '../../ui/stats.js';
import { COLORS, errorEmbed, humanNumber, successEmbed } from '../../ui/theme.js';
import { addPeriodOption, displayName, readPeriod } from '../helpers.js';

function nameResolver(interaction: ChatInputCommandInteraction): (userId: string) => string {
  const cache = interaction.guild?.members.cache;
  return (userId: string) => cache?.get(userId)?.displayName ?? `Member ${userId.slice(-4)}`;
}

export default defineCommand({
  data: new SlashCommandBuilder()
    .setName('swearstats')
    .setDescription('Show counted swear statistics (counting only — never punishment)')
    .addUserOption((option) => option.setName('user').setDescription('Show one member (defaults to you)').setRequired(false))
    .addStringOption((option) => addPeriodOption(option)),
  category: 'Counter',
  guildOnly: true,
  async execute(interaction, ctx) {
    const settings = ctx.settings.get(interaction.guildId!);
    const guildId = interaction.guildId!;
    if (!settings.counter.enabled) {
      await interaction.reply({ embeds: [errorEmbed('The swear counter is disabled on this server.')], ephemeral: true });
      return;
    }
    const user = interaction.options.getUser('user') ?? interaction.user;
    const period = readPeriod(interaction.options.getString('period'));
    const isSelf = user.id === interaction.user.id;
    const ephemeral = !settings.counter.publicStats || (!isSelf && !settings.counter.perUserStats);

    if (isSelf && !settings.counter.perUserStats) {
      await interaction.reply({ embeds: [errorEmbed('Per-user statistics are disabled on this server.')], ephemeral: true });
      return;
    }

    const stats = ctx.counter.userStats(guildId, user.id, period, settings.general.timezone);
    const displayNameValue = await displayName(interaction.guild, user.id);
    const embed = userStatsEmbed({
      displayName: displayNameValue,
      stats,
      period,
      categoryLabel: (category) => ctx.counter.categoryLabel(category),
    });
    await interaction.reply({ embeds: [embed], ephemeral });
  },
});

export const leaderboard: ReturnType<typeof defineCommand> = defineCommand({
  data: new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('Top counted members or words')
    .addStringOption((option) =>
      option
        .setName('type')
        .setDescription('Members or words')
        .setRequired(false)
        .addChoices({ name: 'Members', value: 'users' }, { name: 'Words', value: 'words' }),
    )
    .addStringOption((option) => addPeriodOption(option)),
  category: 'Counter',
  guildOnly: true,
  async execute(interaction, ctx) {
    const settings = ctx.settings.get(interaction.guildId!);
    const guildId = interaction.guildId!;
    if (!settings.counter.enabled || !settings.counter.leaderboards) {
      await interaction.reply({ embeds: [errorEmbed('Leaderboards are disabled on this server.')], ephemeral: true });
      return;
    }
    const period = readPeriod(interaction.options.getString('period'));
    const type = interaction.options.getString('type') ?? 'users';
    const ephemeral = !settings.counter.publicLeaderboards || (!settings.counter.perUserStats && type === 'users');

    const resolveName = nameResolver(interaction);
    const embed =
      type === 'words'
        ? wordLeaderboardEmbed({
            title: 'Most counted words',
            period,
            terms: ctx.counter.terms(guildId, period, settings.general.timezone, 10),
            categoryLabel: (category) => ctx.counter.categoryLabel(category),
          })
        : leaderboardEmbed({
            title: 'Swear leaderboard',
            subtitle: 'counting only — this is not a punishment list',
            period,
            users: ctx.counter.leaderboard(guildId, period, settings.general.timezone, 10),
            resolveName,
            championLabel: 'Current title holder',
          });
    await interaction.reply({ embeds: [embed], ephemeral });
  },
});

export const serverStats: ReturnType<typeof defineCommand> = defineCommand({
  data: new SlashCommandBuilder()
    .setName('serverstats')
    .setDescription('Server-wide counted statistics')
    .addStringOption((option) => addPeriodOption(option)),
  category: 'Counter',
  guildOnly: true,
  async execute(interaction, ctx) {
    const settings = ctx.settings.get(interaction.guildId!);
    if (!settings.counter.enabled || !settings.counter.serverStats) {
      await interaction.reply({ embeds: [errorEmbed('Server statistics are disabled on this server.')], ephemeral: true });
      return;
    }
    const period = readPeriod(interaction.options.getString('period'));
    const summary = ctx.counter.summary(interaction.guildId!, period, settings.general.timezone);
    const embed = serverStatsEmbed({
      guildName: interaction.guild!.name,
      summary,
      period,
      resolveName: nameResolver(interaction),
      categoryLabel: (category) => ctx.counter.categoryLabel(category),
    });
    await interaction.reply({ embeds: [embed], ephemeral: !settings.counter.publicStats });
  },
});

export const terms: ReturnType<typeof defineCommand> = defineCommand({
  data: new SlashCommandBuilder()
    .setName('swearterms')
    .setDescription('Most counted words for this server')
    .addStringOption((option) => addPeriodOption(option)),
  category: 'Counter',
  guildOnly: true,
  async execute(interaction, ctx) {
    const settings = ctx.settings.get(interaction.guildId!);
    if (!settings.counter.enabled || !settings.counter.serverStats) {
      await interaction.reply({ embeds: [errorEmbed('Server statistics are disabled on this server.')], ephemeral: true });
      return;
    }
    const period = readPeriod(interaction.options.getString('period'));
    const embed = wordLeaderboardEmbed({
      title: 'Most counted words',
      period,
      terms: ctx.counter.terms(interaction.guildId!, period, settings.general.timezone, 10),
      categoryLabel: (category) => ctx.counter.categoryLabel(category),
    });
    await interaction.reply({ embeds: [embed], ephemeral: !settings.counter.publicStats });
  },
});

export const counterAdmin: ReturnType<typeof defineCommand> = defineCommand({
  data: new SlashCommandBuilder()
    .setName('counter')
    .setDescription('Counter administration')
    .addSubcommand((sub) => sub.setName('info').setDescription('Show what the counter is recording'))
    .addSubcommand((sub) => sub.setName('reset').setDescription('Delete every counted occurrence in this server')),
  category: 'Counter',
  guildOnly: true,
  adminOnly: true,
  async execute(interaction, ctx) {
    const gate = await requireAdmin(interaction, () => ctx.settings.get(interaction.guildId!));
    if (!gate.ok || !gate.settings) return;
    const guildId = interaction.guildId!;
    if (interaction.options.getSubcommand() === 'reset') {
      await interaction.deferReply({ ephemeral: true });
      const removed = ctx.counter.reset(guildId);
      await interaction.editReply({ embeds: [successEmbed(`Deleted **${humanNumber(removed)}** counted occurrences. Settings were kept.`)] });
      return;
    }
    const settings = gate.settings;
    const categories = Object.entries(settings.counter.categories)
      .map(([category, rule]) => `${rule.enabled ? '🟢' : '🔴'} ${ctx.counter.categoryLabel(category)}`)
      .join('\n');
    const embed = new EmbedBuilder()
      .setColor(COLORS.warning)
      .setTitle('Counter configuration')
      .addFields(
        {
          name: 'Switches',
          value: [
            `Counter: ${settings.counter.enabled ? 'on' : 'off'}`,
            `Per-user: ${settings.counter.perUserStats ? 'on' : 'off'}`,
            `Server: ${settings.counter.serverStats ? 'on' : 'off'}`,
            `Public stats: ${settings.counter.publicStats ? 'on' : 'off'}`,
            `Leaderboards: ${settings.counter.leaderboards ? 'on' : 'off'}`,
            `Public leaderboards: ${settings.counter.publicLeaderboards ? 'on' : 'off'}`,
          ].join('\n'),
          inline: true,
        },
        { name: 'Kinds of language', value: categories, inline: true },
        {
          name: 'Schedule',
          value: [
            `Reset: ${settings.counter.resetSchedule}`,
            `Retention: ${settings.counter.retentionDays === 0 ? 'forever' : `${settings.counter.retentionDays} days`}`,
            `Periods: ${Object.values(PERIOD_LABELS).join(', ')}`,
            `Timezone: ${settings.general.timezone}`,
          ].join('\n'),
        },
        { name: 'Independent', value: 'Counting never triggers moderation, and disabling AI never disables counting.' },
      )
      .setTimestamp(new Date());
    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
});
