/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { EmbedBuilder } from 'discord.js';
import type { BotCommand } from '../core/command.js';
import type { GuildSettings } from '../domain/settings.js';
import { COLORS, status } from './theme.js';
import { ATTRIBUTION_FOOTER } from '../core/attribution.js';

const CATEGORY_ORDER: BotCommand['category'][] = ['Configuration', 'Moderation', 'Counter', 'AI', 'Music', 'Utility'];

export function helpEmbed(options: {
  commands: BotCommand[];
  settings: GuildSettings | null;
  geminiAvailable: boolean;
  musicTools: { ok: boolean; missing: string[] };
  botName: string;
}): EmbedBuilder {
  const { commands, settings, geminiAvailable, musicTools, botName } = options;
  const embed = new EmbedBuilder()
    .setColor(settings?.general.embedColor ?? COLORS.primary)
    .setTitle(`${botName} · command help`)
    .setDescription(
      'Everything below is per-server and configurable. Open **/settings** to switch any feature on or off.\n' +
        'Counters only count — detection, counting and punishment are three separate systems.',
    )
    .setFooter({ text: ATTRIBUTION_FOOTER })
    .setTimestamp(new Date());

  for (const category of CATEGORY_ORDER) {
    const group = commands.filter((command) => command.category === category);
    if (group.length === 0) continue;
    const lines = group.map((command) => {
      const data = command.data.toJSON();
      const options = (data.options ?? [])
        .filter((option) => option.type === 1 || option.type === 3 || option.type === 4 || option.type === 6 || option.type === 8)
        .map((option) => ` \`${option.name}\``)
        .join('');
      const admin = command.adminOnly ? ' · admin' : '';
      return `**/${data.name}**${options} — ${data.description}${admin}`;
    });
    embed.addFields({ name: category, value: lines.join('\n').slice(0, 1024) });
  }

  const featureLines = settings
    ? [
        `AI moderation: ${status(settings.moderation.ai.enabled)} · AI chat: ${status(settings.ai.chatEnabled)}`,
        `Word filters: ${status(settings.words.detectionEnabled)} · counter: ${status(settings.counter.enabled)} · music: ${status(settings.music.enabled)}`,
        `Traditional moderation: ${status(settings.moderation.traditional.enabled)} · anti-spam: ${status(settings.moderation.antiSpam.enabled)}`,
      ]
    : ['Run this command inside a server to see its feature status.'];

  embed.addFields(
    {
      name: 'Feature status',
      value: featureLines.join('\n'),
    },
    {
      name: 'Requirements',
      value: [
        `Gemini: ${geminiAvailable ? 'configured' : 'not configured (AI features switch themselves off)'}`,
        `Music tools: ${musicTools.ok ? 'yt-dlp and ffmpeg found' : `missing ${musicTools.missing.join(', ')}`}`,
        'Counting needs no AI key. Music playback needs yt-dlp + ffmpeg on the host.',
      ].join('\n'),
    },
    {
      name: 'Permissions the bot needs',
      value: [
        '**Manage Messages** — delete rule-breaking messages',
        '**Moderate Members** — timeouts',
        '**Kick/Ban Members** — kicks and bans',
        '**View Channels, Send Messages, Embed Links, Read Message History**',
        '**Connect + Speak** — music voice channels',
        '**Manage Roles** (optional) — only below the bot’s own role',
      ].join('\n'),
    },
  );

  return embed;
}
