/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { EmbedBuilder, SlashCommandBuilder, version as djsVersion } from 'discord.js';
import { defineCommand } from '../../core/command.js';
import { COLORS, humanNumber, ON, OFF } from '../../ui/theme.js';

function formatUptime(ms: number): string {
  const total = Math.floor(ms / 1000);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return [days ? `${days}d` : '', hours ? `${hours}h` : '', `${minutes}m`].filter(Boolean).join(' ');
}

export default defineCommand({
  data: new SlashCommandBuilder().setName('status').setDescription('Show Everything Discord Bot’s health and this server’s active features'),
  category: 'Utility',
  guildOnly: true,
  async execute(interaction, ctx) {
    await interaction.deferReply();
    const settings = ctx.settings.get(interaction.guildId!);
    const guild = interaction.guild!;
    const tools = await ctx.provider.checkTools();

    const words = ctx.repos.words.countAll(guild.id);
    const recorded = ctx.repos.counter.total(guild.id);
    const pending = ctx.repos.cases.countActiveWarnings(guild.id, interaction.user.id);

    const embed = new EmbedBuilder()
      .setColor(settings.general.embedColor || COLORS.primary)
      .setTitle('Everything Discord Bot status')
      .setThumbnail(ctx.client.user.displayAvatarURL())
      .addFields(
        {
          name: 'Runtime',
          value: [
            `Uptime: **${formatUptime(Date.now() - ctx.startedAt)}**`,
            `Gateway ping: **${ctx.client.ws.ping}ms**`,
            `Servers: **${ctx.client.guilds.cache.size}**`,
            `discord.js: ${djsVersion}`,
          ].join('\n'),
          inline: true,
        },
        {
          name: 'Services',
          value: [
            `Gemini: **${ctx.gemini.statusLabel}**`,
            `Music tools: **${tools.ok ? 'ready' : `missing ${tools.missing.join(', ')}`}**`,
            `Database: **SQLite**`,
          ].join('\n'),
          inline: true,
        },
        {
          name: 'This server',
          value: [
            `AI moderation: ${settings.moderation.ai.enabled ? ON : OFF}`,
            `Traditional: ${settings.moderation.traditional.enabled ? ON : OFF}`,
            `Word filters: ${settings.words.detectionEnabled ? ON : OFF} (${words} custom)`,
            `Counter: ${settings.counter.enabled ? ON : OFF} (${humanNumber(recorded)} recorded)`,
            `AI chat: ${settings.ai.chatEnabled ? ON : OFF}`,
            `Music: ${settings.music.enabled ? ON : OFF}`,
            `Your active warnings: **${pending}**`,
          ].join('\n'),
        },
      )
      .setFooter({ text: 'Counting never punishes. AI features switch themselves off without a Gemini key.' })
      .setTimestamp(new Date());

    await interaction.editReply({ embeds: [embed] });
    void guild.name;
  },
});
