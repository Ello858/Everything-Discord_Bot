/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { SlashCommandBuilder } from 'discord.js';
import { defineCommand } from '../../core/command.js';
import { SETTINGS_SECTIONS, SECTION_LABELS, type SettingsSectionId } from '../../domain/settings.js';
import { requireAdmin } from '../../services/permissions.service.js';
import { buildSettingsPanel } from '../../ui/settings-panel.js';

export default defineCommand({
  data: new SlashCommandBuilder()
    .setName('settings')
    .setDescription('Open the interactive settings panel for this server')
    .addStringOption((option) =>
      option
        .setName('section')
        .setDescription('Jump straight to a section')
        .setRequired(false)
        .addChoices(...SETTINGS_SECTIONS.map((section) => ({ name: SECTION_LABELS[section], value: section }))),
    ),
  category: 'Configuration',
  guildOnly: true,
  adminOnly: true,
  async execute(interaction, ctx) {
    const gate = await requireAdmin(interaction, () => ctx.settings.get(interaction.guildId!));
    if (!gate.ok || !gate.settings) return;
    const section = (interaction.options.getString('section') ?? 'home') as SettingsSectionId;
    const view = buildSettingsPanel({ settings: gate.settings, section });
    await interaction.reply({ ...view, ephemeral: true });
  },
});
