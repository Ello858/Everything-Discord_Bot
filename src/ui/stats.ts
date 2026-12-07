/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { EmbedBuilder } from 'discord.js';
import type { ServerSummary, TermCount, UserCount } from '../db/repositories/counter.repo.js';
import type { UserStats } from '../services/counter/counter.service.js';
import { COLORS, humanNumber } from './theme.js';
import { PERIOD_LABELS, type StatsPeriod } from '../domain/time.js';

export type NameResolver = (userId: string) => string;

export function medal(index: number): string {
  return ['🥇', '🥈', '🥉'][index] ?? `**${index + 1}.**`;
}

export function categoryLabeler(labels: Record<string, string>): (category: string) => string {
  return (category) => labels[category] ?? category.replaceAll('_', ' ');
}

export function serverStatsEmbed(options: {
  guildName: string;
  summary: ServerSummary;
  period: StatsPeriod;
  resolveName: NameResolver;
  categoryLabel: (category: string) => string;
}): EmbedBuilder {
  const { summary, period, resolveName, categoryLabel } = options;
  const embed = new EmbedBuilder()
    .setColor(COLORS.warning)
    .setTitle('Server swear statistics')
    .setFooter({ text: `${PERIOD_LABELS[period]} • counting only, never punishment` })
    .setTimestamp(new Date());

  if (summary.total === 0) {
    embed.setDescription('No occurrences recorded for this period yet.');
    return embed;
  }

  embed.addFields({
    name: 'Tracked occurrences',
    value: `**${humanNumber(summary.total)}** across **${humanNumber(summary.distinctTerms)}** distinct words`,
  });

  const categories = summary.categories
    .slice(0, 5)
    .map((entry) => `• ${categoryLabel(entry.category)} — **${humanNumber(entry.count)}**`);
  embed.addFields({ name: 'Top categories', value: categories.join('\n') || '—', inline: true });

  const terms = summary.terms
    .slice(0, 5)
    .map((entry) => `• ${entry.label} — **${humanNumber(entry.count)}**`);
  embed.addFields({ name: 'Top tracked words', value: terms.join('\n') || '—', inline: true });

  const users = summary.users
    .slice(0, 5)
    .map((entry, index) => `${medal(index)} ${resolveName(entry.userId)} — **${humanNumber(entry.count)}**`);
  embed.addFields({ name: 'Most active members', value: users.join('\n') || '—' });

  return embed;
}

export function userStatsEmbed(options: {
  displayName: string;
  stats: UserStats;
  period: StatsPeriod;
  categoryLabel: (category: string) => string;
}): EmbedBuilder {
  const { displayName, stats, period, categoryLabel } = options;
  const embed = new EmbedBuilder()
    .setColor(COLORS.warning)
    .setTitle(`${displayName} · swear statistics`)
    .setFooter({ text: `${PERIOD_LABELS[period]} • counting only, never punishment` })
    .setTimestamp(new Date());

  if (stats.total === 0) {
    embed.setDescription('Nothing counted for this period. Clean record!');
    return embed;
  }

  embed.addFields(
    { name: 'Occurrences', value: `**${humanNumber(stats.total)}**`, inline: true },
    { name: 'Server rank', value: `**#${stats.rank}**`, inline: true },
    {
      name: 'Favourite tracked word',
      value: stats.topTerm ? `${stats.topTerm.label} (${humanNumber(stats.topTerm.count)})` : '—',
      inline: true,
    },
  );

  const categories = stats.categories
    .slice(0, 6)
    .map((entry) => `• ${categoryLabel(entry.category)} — **${humanNumber(entry.count)}**`);
  embed.addFields({ name: 'By category', value: categories.join('\n') || '—' });
  return embed;
}

export function leaderboardEmbed(options: {
  title: string;
  subtitle: string;
  period: StatsPeriod;
  users: UserCount[];
  resolveName: NameResolver;
  championLabel: string;
}): EmbedBuilder {
  const { title, subtitle, period, users, resolveName, championLabel } = options;
  const embed = new EmbedBuilder()
    .setColor(COLORS.warning)
    .setTitle(title)
    .setFooter({ text: `${PERIOD_LABELS[period]} • ${subtitle}` })
    .setTimestamp(new Date());

  if (users.length === 0) {
    embed.setDescription('Nobody has triggered the counter this period. The leaderboard is empty.');
    return embed;
  }

  const champion = users[0]!;
  embed.setDescription(`👑 **${championLabel}:** ${resolveName(champion.userId)} with **${humanNumber(champion.count)}** occurrences.`);
  embed.addFields({
    name: 'Top members',
      value: users
      .slice(0, 10)
      .map((entry, index) => `${medal(index)} ${resolveName(entry.userId)} — **${humanNumber(entry.count)}**`)
      .join('\n'),
  });
  return embed;
}

export function wordLeaderboardEmbed(options: {
  title: string;
  period: StatsPeriod;
  terms: TermCount[];
  categoryLabel: (category: string) => string;
}): EmbedBuilder {
  const { title, period, terms, categoryLabel } = options;
  const embed = new EmbedBuilder()
    .setColor(COLORS.warning)
    .setTitle(title)
    .setFooter({ text: `${PERIOD_LABELS[period]} • sensitive words use safe labels` })
    .setTimestamp(new Date());
  if (terms.length === 0) {
    embed.setDescription('No tracked words for this period yet.');
    return embed;
  }
  embed.setDescription(
    terms
      .slice(0, 10)
      .map((entry, index) => `${medal(index)} **${entry.label}** — ${humanNumber(entry.count)} (${categoryLabel(entry.category)})`)
      .join('\n'),
  );
  return embed;
}
