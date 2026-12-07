/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { defineCommand } from '../../core/command.js';
import {
  CATEGORY_META,
  MODERATION_ACTIONS,
  MODERATION_CATEGORIES,
  type ModerationAction,
  type ModerationCategory,
} from '../../domain/settings.js';
import { normalizeTerm, type WordMatchMode } from '../../domain/words.js';
import { requireAdmin } from '../../services/permissions.service.js';
import { COLORS, errorEmbed, successEmbed } from '../../ui/theme.js';

const MODES: WordMatchMode[] = ['word', 'phrase', 'substring'];

function previewTerm(term: string): string {
  const clean = term.replace(/[`*_|]/g, '');
  return clean.length > 60 ? `${clean.slice(0, 57)}…` : clean;
}

export default defineCommand({
  data: new SlashCommandBuilder()
    .setName('word')
    .setDescription('Manage custom words and phrases for this server')
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Add a word or phrase')
        .addStringOption((option) => option.setName('term').setDescription('Word or phrase').setRequired(true).setMaxLength(100))
        .addStringOption((option) =>
          option
            .setName('category')
            .setDescription('Which moderation category it belongs to')
            .setRequired(false)
            .addChoices(
              { name: 'Custom (no category)', value: 'custom' },
              ...MODERATION_CATEGORIES.map((category) => ({ name: CATEGORY_META[category].label, value: category })),
            ),
        )
        .addStringOption((option) =>
          option
            .setName('mode')
            .setDescription('How it matches')
            .setRequired(false)
            .addChoices(
              { name: 'Whole word', value: 'word' },
              { name: 'Phrase (spaces flexible)', value: 'phrase' },
              { name: 'Substring (inside other words)', value: 'substring' },
            ),
        )
        .addStringOption((option) =>
          option
            .setName('action')
            .setDescription('What happens on a match')
            .setRequired(false)
            .addChoices(...MODERATION_ACTIONS.map((action) => ({ name: action, value: action }))),
        )
        .addBooleanOption((option) => option.setName('count').setDescription('Count it in statistics (default true)').setRequired(false))
        .addBooleanOption((option) => option.setName('moderate').setDescription('Moderate it (default true)').setRequired(false)),
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Remove a custom word')
        .addStringOption((option) => option.setName('term').setDescription('The exact word to remove').setRequired(true).setMaxLength(100)),
    )
    .addSubcommand((sub) => sub.setName('list').setDescription('List this server’s custom words and allowlist'))
    .addSubcommand((sub) =>
      sub
        .setName('allow')
        .setDescription('Allowlist a word so it is never detected or counted')
        .addStringOption((option) => option.setName('term').setDescription('Word to allow').setRequired(true).setMaxLength(100)),
    )
    .addSubcommand((sub) =>
      sub
        .setName('unallow')
        .setDescription('Remove a word from the allowlist')
        .addStringOption((option) => option.setName('term').setDescription('Word to unallow').setRequired(true).setMaxLength(100)),
    )
    .addSubcommand((sub) =>
      sub
        .setName('mode')
        .setDescription('Change how an existing word matches')
        .addStringOption((option) => option.setName('term').setDescription('The word').setRequired(true).setMaxLength(100))
        .addStringOption((option) =>
          option
            .setName('mode')
            .setDescription('New match mode')
            .setRequired(true)
            .addChoices(
              { name: 'Whole word', value: 'word' },
              { name: 'Phrase', value: 'phrase' },
              { name: 'Substring', value: 'substring' },
            ),
        ),
    ),
  category: 'Moderation',
  guildOnly: true,
  adminOnly: true,
  async execute(interaction, ctx) {
    const gate = await requireAdmin(interaction, () => ctx.settings.get(interaction.guildId!));
    if (!gate.ok || !gate.settings) return;
    const guildId = interaction.guildId!;
    const settings = gate.settings;
    const sub = interaction.options.getSubcommand(true);

    if (sub === 'add') {
      const term = interaction.options.getString('term', true).trim();
      if (!normalizeTerm(term)) {
        await interaction.reply({ embeds: [errorEmbed('That term is empty after normalisation.')], ephemeral: true });
        return;
      }
      const category = (interaction.options.getString('category') ?? 'custom') as ModerationCategory | 'custom';
      const mode = (interaction.options.getString('mode') ?? 'word') as WordMatchMode;
      const action = (interaction.options.getString('action') ?? settings.words.defaultAction) as ModerationAction;
      const doCount = interaction.options.getBoolean('count') ?? true;
      const doModerate = interaction.options.getBoolean('moderate') ?? true;
      if (!MODES.includes(mode)) {
        await interaction.reply({ embeds: [errorEmbed('Unknown match mode.')], ephemeral: true });
        return;
      }
      const existing = ctx.repos.words.find(guildId, term, category);
      if (existing.length > 0) {
        await interaction.reply({ embeds: [errorEmbed('That word already exists in that category.')], ephemeral: true });
        return;
      }
      const record = ctx.repos.words.add({
        guildId,
        term,
        category,
        matchMode: mode,
        caseSensitive: false,
        doCount,
        doModerate,
        doLog: true,
        action,
        createdBy: interaction.user.id,
      });
      await interaction.reply({
        embeds: [
          successEmbed(
            `Added **${previewTerm(term)}** as \`${mode}\` → category **${category}**, action \`${action}\`, count ${doCount ? 'on' : 'off'}, moderate ${doModerate ? 'on' : 'off'} (id ${record.id}).`,
          ),
        ],
        ephemeral: true,
      });
      return;
    }

    if (sub === 'remove') {
      const removed = ctx.repos.words.removeByTerm(guildId, interaction.options.getString('term', true));
      await interaction.reply({
        embeds: [removed > 0 ? successEmbed(`Removed ${removed} matching word(s).`) : errorEmbed('No matching custom word found.')],
        ephemeral: true,
      });
      return;
    }

    if (sub === 'allow') {
      const term = interaction.options.getString('term', true);
      ctx.repos.words.addAllow(guildId, term);
      await interaction.reply({
        embeds: [successEmbed(`Allowlisted **${previewTerm(term)}**. It is now ignored by detection and counting.`)],
        ephemeral: true,
      });
      return;
    }

    if (sub === 'unallow') {
      const removed = ctx.repos.words.removeAllow(guildId, interaction.options.getString('term', true));
      await interaction.reply({
        embeds: [removed ? successEmbed('Removed from the allowlist.') : errorEmbed('That word was not on the allowlist.')],
        ephemeral: true,
      });
      return;
    }

    if (sub === 'mode') {
      const term = interaction.options.getString('term', true);
      const mode = interaction.options.getString('mode', true) as WordMatchMode;
      const records = ctx.repos.words.find(guildId, term);
      if (records.length === 0) {
        await interaction.reply({ embeds: [errorEmbed('No custom word matches that term.')], ephemeral: true });
        return;
      }
      for (const record of records) ctx.repos.words.update(guildId, record.id, { matchMode: mode });
      await interaction.reply({
        embeds: [successEmbed(`Updated ${records.length} word(s) to \`${mode}\` matching.`)],
        ephemeral: true,
      });
      return;
    }

    // list
    const words = ctx.repos.words.list(guildId);
    const allowlist = ctx.repos.words.allowlist(guildId);
    const embed = new EmbedBuilder()
      .setColor(COLORS.primary)
      .setTitle('Custom words and allowlist')
      .setDescription(
        words.length === 0
          ? 'No custom words yet. Add one with `/word add`.'
          : words
              .slice(0, 40)
              .map((word) => {
                const flags = [word.enabled ? 'on' : 'off', word.doCount ? 'count' : '', word.doModerate ? word.action : 'no moderate']
                  .filter(Boolean)
                  .join(' · ');
                return `\`${word.id}\` **${previewTerm(word.term)}** — ${word.matchMode}, ${word.category}, ${flags}`;
              })
              .join('\n')
              .slice(0, 3800),
      )
      .addFields({
        name: 'Allowlist',
        value: allowlist.length > 0 ? allowlist.slice(0, 30).map((term) => `\`${previewTerm(term)}\``).join(', ') : 'empty',
      })
      .setFooter({ text: `${words.length} custom word(s) · detection ${settings.words.detectionEnabled ? 'on' : 'off'}` })
      .setTimestamp(new Date());
    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
});
