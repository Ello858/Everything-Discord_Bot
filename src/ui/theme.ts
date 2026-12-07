/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { EmbedBuilder } from 'discord.js';
import type { GuildSettings } from '../domain/settings.js';

export const COLORS = {
  primary: 0x5865f2,
  success: 0x57f287,
  warning: 0xfee75c,
  danger: 0xed4245,
  neutral: 0x2b2d31,
  music: 0x1db954,
} as const;

export const ON = '🟢 ON';
export const OFF = '🔴 OFF';

export function status(value: boolean): string {
  return value ? ON : OFF;
}

export function baseEmbed(settings: GuildSettings, title?: string): EmbedBuilder {
  const embed = new EmbedBuilder().setColor(settings.general.embedColor || COLORS.primary).setTimestamp(new Date());
  if (title) embed.setTitle(title.slice(0, 250));
  return embed;
}

export function humanNumber(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

export function truncate(value: string | null | undefined, length = 100): string {
  if (!value) return '—';
  const text = value.replace(/\s+/g, ' ').trim();
  return text.length > length ? `${text.slice(0, Math.max(0, length - 1))}…` : text;
}

export function fieldValue(lines: (string | false | null | undefined)[], empty = '—'): string {
  const filtered = lines.filter((line): line is string => Boolean(line));
  return filtered.length ? filtered.join('\n').slice(0, 1024) : empty;
}

export function formatTimestamp(ms: number): string {
  return `<t:${Math.floor(ms / 1000)}:f>`;
}

export function errorEmbed(message: string): EmbedBuilder {
  return new EmbedBuilder().setColor(COLORS.danger).setDescription(`⚠️ ${message.slice(0, 1900)}`);
}

export function successEmbed(message: string): EmbedBuilder {
  return new EmbedBuilder().setColor(COLORS.success).setDescription(`✅ ${message.slice(0, 1900)}`);
}
