/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { defineCommand } from '../../core/command.js';
import { requireAdmin } from '../../services/permissions.service.js';
import { COLORS, ON, OFF } from '../../ui/theme.js';
import { PANEL_PREFIX } from '../../ui/settings-panel.js';

export default defineCommand({
  data: new SlashCommandBuilder()
    .setName('setup')
    .setDescription('Check that Everything Discord Bot has everything it needs in this server'),
  category: 'Configuration',
  guildOnly: true,
  adminOnly: true,
  async execute(interaction, ctx) {
    const gate = await requireAdmin(interaction, () => ctx.settings.get(interaction.guildId!));
    if (!gate.ok || !gate.settings) return;
    await interaction.deferReply({ ephemeral: true });

    const guild = interaction.guild!;
    const settings = gate.settings;
    const me = guild.members.me;
    const required = [
      { flag: PermissionFlagsBits.ViewChannel, label: 'View Channels' },
      { flag: PermissionFlagsBits.SendMessages, label: 'Send Messages' },
      { flag: PermissionFlagsBits.EmbedLinks, label: 'Embed Links' },
      { flag: PermissionFlagsBits.ReadMessageHistory, label: 'Read Message History' },
      { flag: PermissionFlagsBits.ManageMessages, label: 'Manage Messages (delete)' },
      { flag: PermissionFlagsBits.ModerateMembers, label: 'Moderate Members (timeout)' },
      { flag: PermissionFlagsBits.KickMembers, label: 'Kick Members' },
      { flag: PermissionFlagsBits.BanMembers, label: 'Ban Members' },
    ];
    const permissionLines = required.map(({ flag, label }) => {
      const has = me?.permissions.has(flag) ?? false;
      return `${has ? '✅' : '⚠️'} ${label}`;
    });

    const tools = await ctx.provider.checkTools();
    const musicLine = tools.ok ? '✅ yt-dlp and ffmpeg found' : `⚠️ missing ${tools.missing.join(', ')} (music will not play)`;

    const lines = [
      `**Gemini:** ${ctx.gemini.available ? `✅ configured (${ctx.gemini.statusLabel})` : '⚠️ not configured — AI moderation, chat and music discovery are off'}`,
      `**Music tools:** ${musicLine}`,
      `**Welcome channel:** ${settings.welcome.channelId ? `<#${settings.welcome.channelId}>` : 'not set'}`,
      `**AI moderation log:** ${settings.moderation.ai.logChannelId ? `<#${settings.moderation.ai.logChannelId}>` : 'not set (falls back to log channels)'}`,
      `**Default log channel:** ${settings.logging.defaultChannelId ? `<#${settings.logging.defaultChannelId}>` : 'not set'}`,
      `**AI moderation:** ${settings.moderation.ai.enabled ? ON : OFF} · **Counter:** ${settings.counter.enabled ? ON : OFF} · **Music:** ${settings.music.enabled ? ON : OFF}`,
    ];

    const embed = new EmbedBuilder()
      .setColor(COLORS.primary)
      .setTitle('Everything Discord Bot setup check')
      .setDescription('Fix anything marked ⚠️, then open the settings panel to switch features on or off.')
      .addFields(
        { name: 'Bot permissions', value: permissionLines.join('\n'), inline: true },
        { name: 'Services', value: lines.join('\n') },
        {
          name: 'Next step',
          value: 'Use the button below, or `/settings`. Nothing is enabled automatically beyond the defaults: every feature has its own switch.',
        },
      )
      .setTimestamp(new Date());

    ctx.settings.save(guild.id, { ...settings, setupCompleted: true });

    await interaction.editReply({
      embeds: [embed],
      components: [
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder()
            .setCustomId(`${PANEL_PREFIX}sec:home`)
            .setLabel('Open settings')
            .setEmoji('⚙️')
            .setStyle(ButtonStyle.Primary),
        ),
      ],
    });
  },
});
