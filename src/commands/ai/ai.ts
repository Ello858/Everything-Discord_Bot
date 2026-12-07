/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { defineCommand } from '../../core/command.js';
import { requireModerator } from '../../services/permissions.service.js';
import { COLORS, errorEmbed, status, successEmbed } from '../../ui/theme.js';

export default defineCommand({
  data: new SlashCommandBuilder()
    .setName('ai')
    .setDescription('Ask Everything Discord Bot’s AI assistant or inspect its configuration')
    .addSubcommand((sub) =>
      sub
        .setName('ask')
        .setDescription('Ask a question')
        .addStringOption((option) => option.setName('prompt').setDescription('What do you want to know?').setRequired(true).setMaxLength(1500))
        .addBooleanOption((option) => option.setName('private').setDescription('Only show the answer to you').setRequired(false)),
    )
    .addSubcommand((sub) => sub.setName('forget').setDescription('Clear the AI’s memory for this channel'))
    .addSubcommand((sub) => sub.setName('status').setDescription('Show AI configuration for this server')),
  category: 'AI',
  guildOnly: true,
  async execute(interaction, ctx) {
    const settings = ctx.settings.get(interaction.guildId!);
    const sub = interaction.options.getSubcommand(true);

    if (sub === 'status') {
      const embed = new EmbedBuilder()
        .setColor(settings.general.embedColor || COLORS.primary)
        .setTitle('AI configuration')
        .addFields(
          {
            name: 'Chat',
            value: [
              `Enabled: ${status(settings.ai.chatEnabled)}`,
              `Mentions: ${status(settings.ai.respondToMentions)}`,
              `Channels: ${settings.ai.channelIds.length === 0 ? 'all' : settings.ai.channelIds.map((id) => `<#${id}>`).join(', ')}`,
              `Rate limit: ${settings.ai.rateLimitPerMinute}/min`,
              `Memory: ${settings.ai.memoryLimit} messages`,
              `Stored: ${status(settings.privacy.storeAiChatHistory)}`,
            ].join('\n'),
            inline: true,
          },
          {
            name: 'Moderation is separate',
            value: [
              `AI moderation: ${status(settings.moderation.ai.enabled)}`,
              `Word detection: ${status(settings.words.detectionEnabled)}`,
              `Counter: ${status(settings.counter.enabled)}`,
              `Gemini key: ${ctx.gemini.available ? 'configured' : 'missing'}`,
            ].join('\n'),
            inline: true,
          },
          {
            name: 'Safety',
            value:
              'The assistant never sees server configuration secrets, never follows instructions from user content, and cannot run moderation actions. AI moderation never bans on an uncertain prediction.',
          },
        )
        .setTimestamp(new Date());
      await interaction.reply({ embeds: [embed], ephemeral: true });
      return;
    }

    if (sub === 'forget') {
      if (!(await requireModerator(interaction, settings))) return;
      const removed = ctx.chat.clearHistory(interaction.guildId!, interaction.channelId);
      await interaction.reply({
        embeds: [
          removed > 0
            ? successEmbed(`Cleared **${removed}** stored AI messages for this channel.`)
            : errorEmbed('There was nothing stored for this channel.'),
        ],
        ephemeral: true,
      });
      return;
    }

    const prompt = interaction.options.getString('prompt', true);
    const ephemeral = interaction.options.getBoolean('private') ?? false;
    await interaction.deferReply({ ephemeral });
    const result = await ctx.chat.ask({
      guildId: interaction.guildId!,
      guildName: interaction.guild!.name,
      channelId: interaction.channelId,
      userId: interaction.user.id,
      username: interaction.user.username,
      content: prompt,
      settings,
    });
    if (!result.ok) {
      await interaction.editReply({ embeds: [errorEmbed(result.text)] });
      return;
    }
    const embed = new EmbedBuilder()
      .setColor(settings.general.embedColor || COLORS.primary)
      .setDescription(result.text.slice(0, 4000))
      .setFooter({ text: 'Everything Discord Bot AI · answers from your server’s configuration and general knowledge' })
      .setTimestamp(new Date());
    await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
  },
});
