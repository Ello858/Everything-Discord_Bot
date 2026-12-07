/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import type { Guild, GuildMember, SlashCommandStringOption } from 'discord.js';
import { STATS_PERIODS, PERIOD_LABELS, type StatsPeriod } from '../domain/time.js';

export function addPeriodOption(option: SlashCommandStringOption, description = 'Time window for the statistics'): SlashCommandStringOption {
  return option
    .setName('period')
    .setDescription(description)
    .setRequired(false)
    .addChoices(...STATS_PERIODS.map((period) => ({ name: PERIOD_LABELS[period], value: period })));
}

export function readPeriod(value: string | null): StatsPeriod {
  return (STATS_PERIODS as readonly string[]).includes(value ?? '') ? (value as StatsPeriod) : 'alltime';
}

export async function displayName(guild: Guild | null, userId: string): Promise<string> {
  if (!guild) return `<@${userId}>`;
  const cached = guild.members.cache.get(userId);
  if (cached) return cached.displayName;
  const fetched = await guild.members.fetch(userId).catch(() => null);
  return fetched?.displayName ?? `Member ${userId.slice(-4)}`;
}

export function memberOf(interaction: { member: unknown }): GuildMember | null {
  return interaction.member instanceof Object && 'permissions' in interaction.member
    ? (interaction.member as GuildMember)
    : null;
}

export function chunkText(text: string, size = 1900): string[] {
  const chunks: string[] = [];
  let rest = text;
  while (rest.length > size) {
    let cut = rest.lastIndexOf('\n', size);
    if (cut < size * 0.5) cut = rest.lastIndexOf(' ', size);
    if (cut < size * 0.5) cut = size;
    chunks.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) chunks.push(rest);
  return chunks;
}
