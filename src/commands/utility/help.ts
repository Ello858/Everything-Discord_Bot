/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { SlashCommandBuilder } from 'discord.js';
import { defineCommand } from '../../core/command.js';
import { helpEmbed } from '../../ui/help.js';

export default defineCommand({
  data: new SlashCommandBuilder().setName('help').setDescription('List every command, permission and feature switch'),
  category: 'Utility',
  async execute(interaction, ctx) {
    // Acknowledge first: probing yt-dlp/ffmpeg can take longer than Discord's
    // three-second window, which otherwise expires the interaction.
    await interaction.deferReply({ ephemeral: !interaction.inGuild() });
    const settings = interaction.inGuild() && interaction.guildId ? ctx.settings.get(interaction.guildId) : null;
    const tools = await ctx.provider.checkTools();
    const embed = helpEmbed({
      commands: ctx.commands,
      settings,
      geminiAvailable: ctx.gemini.available,
      musicTools: tools,
      botName: ctx.client.user.username,
    });
    await interaction.editReply({ embeds: [embed] });
  },
});
