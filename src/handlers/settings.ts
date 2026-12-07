/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  GuildMember,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ButtonInteraction,
  type ChannelSelectMenuInteraction,
  type MentionableSelectMenuInteraction,
  type ModalSubmitInteraction,
  type RoleSelectMenuInteraction,
  type StringSelectMenuInteraction,
  type UserSelectMenuInteraction,
} from 'discord.js';
import type { AppContext } from '../core/context.js';
import {
  CATEGORY_META,
  FEATURE_TOGGLES,
  MODERATION_CATEGORIES,
  getSetting,
  type GuildSettings,
  type ModerationCategory,
  type SettingsSectionId,
} from '../domain/settings.js';
import { isAdministrator } from '../services/permissions.service.js';
import { isValidTimeZone } from '../domain/time.js';
import {
  PANEL_PREFIX,
  buildFieldPanel,
  buildSettingsPanel,
  categoryConfidenceField,
  fieldFor,
  formatSettingValue,
  type PanelSection,
  type SettingsField,
} from '../ui/settings-panel.js';
import { errorEmbed } from '../ui/theme.js';

type PanelInteraction =
  | ButtonInteraction
  | StringSelectMenuInteraction
  | ChannelSelectMenuInteraction
  | RoleSelectMenuInteraction
  | UserSelectMenuInteraction
  | MentionableSelectMenuInteraction
  | ModalSubmitInteraction;

const CONFIDENCE_PATH = /^moderation\.ai\.categories\.([a-z_]+)\.confidence$/;

function memberOf(interaction: PanelInteraction): GuildMember | null {
  return interaction.member instanceof GuildMember ? interaction.member : null;
}

async function deny(interaction: PanelInteraction, reason: string): Promise<void> {
  const payload = { embeds: [errorEmbed(reason)], ephemeral: true } as const;
  try {
    if (interaction.deferred || interaction.replied) await interaction.followUp(payload);
    else await interaction.reply(payload);
  } catch {
    // Interaction already gone.
  }
}

/** All panel writes require server-administrator level access. */
async function guard(interaction: PanelInteraction, ctx: AppContext): Promise<{ settings: GuildSettings } | null> {
  if (!interaction.inGuild() || !interaction.guildId) {
    await deny(interaction, 'This panel only works inside a server.');
    return null;
  }
  const settings = ctx.settings.get(interaction.guildId);
  const member =
    memberOf(interaction) ?? (await interaction.guild?.members.fetch(interaction.user.id).catch(() => null)) ?? null;
  if (!isAdministrator(member, settings)) {
    await deny(interaction, 'Only server administrators (or configured settings roles) can change settings.');
    return null;
  }
  return { settings };
}

async function show(
  interaction: PanelInteraction,
  guildId: string,
  ctx: AppContext,
  section: PanelSection,
  extra?: { notice?: string; confirmAction?: string; focusCategory?: ModerationCategory },
): Promise<void> {
  const settings = ctx.settings.get(guildId);
  const view = buildSettingsPanel({ settings, section, ...extra });
  await edit(interaction, view.embeds, view.components);
}

async function edit(
  interaction: PanelInteraction,
  embeds: EmbedBuilder[],
  components: ActionRowBuilder<any>[],
): Promise<void> {
  const payload = { embeds, components };
  try {
    if (interaction.isModalSubmit()) {
      await interaction.deferUpdate();
      await interaction.editReply(payload);
      return;
    }
    if (interaction.deferred || interaction.replied) await interaction.editReply(payload);
    else await interaction.update(payload);
  } catch {
    try {
      await interaction.followUp({ ...payload, ephemeral: true });
    } catch {
      // Nothing left to answer to.
    }
  }
}

function parseColor(raw: string): number | null {
  const text = raw.trim().replace(/^#/, '');
  if (/^[0-9a-f]{6}$/i.test(text)) return parseInt(text, 16);
  const decimal = Number(text);
  if (Number.isInteger(decimal) && decimal >= 0 && decimal <= 0xffffff) return decimal;
  return null;
}

function parseMilestones(raw: string): number[] | null {
  const parts = raw.split(/[,\s]+/).map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) return [];
  const values = parts.map(Number);
  if (values.some((value) => !Number.isInteger(value) || value < 1 || value > 1_000_000)) return null;
  return [...new Set(values)].sort((a, b) => a - b).slice(0, 20);
}

function normalizeText(path: string, raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const text = raw.trim();
  if (path === 'general.timezone') {
    if (!isValidTimeZone(text)) return { ok: false, error: 'That is not a valid IANA timezone, e.g. `Europe/London`.' };
    return { ok: true, value: text };
  }
  if (path === 'welcome.message') {
    if (!text) return { ok: false, error: 'The welcome message cannot be empty.' };
    return { ok: true, value: text.slice(0, 1000) };
  }
  if (path === 'ai.systemPrompt') return { ok: true, value: text.slice(0, 1500) };
  if (path === 'ai.personality') return { ok: true, value: text.slice(0, 300) };
  return { ok: true, value: text.slice(0, 1000) };
}

function numberFieldFor(path: string): SettingsField | undefined {
  const direct = fieldFor(path);
  if (direct) return direct;
  const match = CONFIDENCE_PATH.exec(path);
  if (match && MODERATION_CATEGORIES.includes(match[1] as ModerationCategory)) {
    return categoryConfidenceField(match[1] as ModerationCategory);
  }
  return undefined;
}

function openModal(field: SettingsField, current: unknown): ModalBuilder {
  const modal = new ModalBuilder().setCustomId(`${PANEL_PREFIX}modal:${field.path}`).setTitle(field.label.slice(0, 45));
  const input = new TextInputBuilder()
    .setCustomId('value')
    .setLabel(field.label.slice(0, 45))
    .setRequired(field.kind === 'number' || field.path === 'general.timezone' || field.path === 'welcome.message')
    .setStyle(field.long ? TextInputStyle.Paragraph : TextInputStyle.Short)
    .setMaxLength(field.kind === 'number' ? 12 : field.long ? 1500 : 200);
  if (field.kind === 'number') {
    input.setValue(typeof current === 'number' ? String(current) : '0');
    if (field.description) input.setPlaceholder(field.description.slice(0, 100));
  } else if (field.path === 'general.embedColor') {
    input.setValue(typeof current === 'number' ? `#${current.toString(16).padStart(6, '0')}` : '');
    input.setPlaceholder('#5865f2');
  } else if (Array.isArray(current)) {
    input.setValue(current.join(', ').slice(0, 200));
  } else {
    input.setValue(String(current ?? '').slice(0, field.long ? 1500 : 200));
  }
  modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input));
  return modal;
}

export async function handleSettingsInteraction(interaction: PanelInteraction, ctx: AppContext): Promise<boolean> {
  const customId = interaction.customId;
  if (!customId.startsWith(PANEL_PREFIX)) return false;

  const gate = await guard(interaction, ctx);
  if (!gate) return true;
  const guildId = interaction.guildId!;
  const body = customId.slice(PANEL_PREFIX.length);
  const [kind, ...rest] = body.split(':');

  // ── Navigation ────────────────────────────────────────────────────────────
  if (kind === 'close') {
    await edit(interaction, [errorEmbed('Settings panel closed. Use `/settings` any time.').setColor(0x2b2d31)], []);
    return true;
  }

  if (kind === 'sec') {
    if (interaction.isStringSelectMenu()) {
      const value = interaction.values[0] as PanelSection | undefined;
      if (value) await show(interaction, guildId, ctx, value);
      return true;
    }
    const section = (rest[0] ?? 'home') as PanelSection;
    await show(interaction, guildId, ctx, section);
    return true;
  }

  // ── Feature toggles ───────────────────────────────────────────────────────
  if (kind === 't') {
    if (!interaction.isButton()) return true;
    const section = (rest[0] ?? 'home') as SettingsSectionId;
    const path = rest.slice(1).join(':');
    const known =
      FEATURE_TOGGLES.some((toggle) => toggle.path === path) ||
      path.startsWith('counter.categories.') ||
      path.startsWith('logging.categories.') ||
      path === 'general.staffCommandsModOnly' ||
      path === 'welcome.dmEnabled';
    if (!known) {
      await deny(interaction, 'Unknown setting.');
      return true;
    }
    const current = Boolean(getSetting(ctx.settings.get(guildId), path));
    ctx.settings.set(guildId, path, !current);
    await show(interaction, guildId, ctx, section, {
      notice: `${path.split('.').slice(-2).join(' ')} turned ${!current ? 'on' : 'off'}.`,
    });
    return true;
  }

  // ── Field picker opens the focused field view ──────────────────────────────
  if (kind === 'edit') {
    if (!interaction.isStringSelectMenu()) return true;
    const section = (rest[0] ?? 'home') as SettingsSectionId;
    const field = fieldFor(interaction.values[0] ?? '');
    if (!field) {
      await deny(interaction, 'Unknown field.');
      return true;
    }
    const view = buildFieldPanel(ctx.settings.get(guildId), field, section);
    await edit(interaction, view.embeds, view.components);
    return true;
  }

  if (kind === 'field') {
    if (!interaction.isButton()) return true;
    const path = rest.join(':');
    const field = numberFieldFor(path);
    if (!field) {
      await deny(interaction, 'Unknown field.');
      return true;
    }
    await interaction.showModal(openModal(field, getSetting(ctx.settings.get(guildId), path)));
    return true;
  }

  if (kind === 'modal') {
    if (!interaction.isModalSubmit()) return true;
    const path = rest.join(':');
    const field = numberFieldFor(path);
    if (!field) {
      await deny(interaction, 'Unknown field.');
      return true;
    }
    const raw = interaction.fields.getTextInputValue('value').trim();
    const section = field.section;

    if (field.kind === 'number') {
      const value = Number(raw.replace(',', '.'));
      if (!Number.isFinite(value)) {
        await edit(interaction, [errorEmbed('That is not a number.')], []);
        return true;
      }
      const min = field.min ?? -Infinity;
      const max = field.max ?? Infinity;
      if (value < min || value > max) {
        await edit(interaction, [errorEmbed(`Enter a number between ${min} and ${max}.`)], []);
        return true;
      }
      const next = field.step && field.step < 1 ? Math.round(value * 1000) / 1000 : Math.round(value);
      ctx.settings.set(guildId, path, next);
      await show(interaction, guildId, ctx, section, { notice: `${field.label} set to ${next}.` });
      return true;
    }

    if (path === 'counter.milestones') {
      const milestones = parseMilestones(raw);
      if (!milestones) {
        await edit(interaction, [errorEmbed('Use whole numbers separated by commas.')], []);
        return true;
      }
      ctx.settings.set(guildId, path, milestones);
      await show(interaction, guildId, ctx, section, { notice: `Milestones set to ${milestones.join(', ') || 'none'}.` });
      return true;
    }

    if (path === 'general.embedColor') {
      const color = parseColor(raw);
      if (color === null) {
        await edit(interaction, [errorEmbed('Use a hex colour like `#5865f2`.')], []);
        return true;
      }
      ctx.settings.set(guildId, path, color);
      await show(interaction, guildId, ctx, section, { notice: `Embed colour set to #${color.toString(16).padStart(6, '0')}.` });
      return true;
    }

    const normalized = normalizeText(path, raw);
    if (!normalized.ok) {
      await edit(interaction, [errorEmbed(normalized.error)], []);
      return true;
    }
    ctx.settings.set(guildId, path, normalized.value);
    await show(interaction, guildId, ctx, section, { notice: `${field.label} saved.` });
    return true;
  }

  // ── Friendly select menus (channel / role / user / choice) ────────────────
  if (kind === 'set') {
    const section = (rest[0] ?? 'home') as SettingsSectionId;
    const path = rest.slice(1).join(':');
    const field = fieldFor(path);
    if (!field || !('values' in interaction)) {
      await deny(interaction, 'Unknown field.');
      return true;
    }
    const values = interaction.values;
    let stored: unknown;
    if (field.kind === 'channel') stored = values[0] ?? null;
    else if (field.kind === 'channels') stored = values;
    else if (field.kind === 'role') stored = values[0] ?? null;
    else if (field.kind === 'roles') stored = values;
    else if (field.kind === 'user') stored = values[0] ?? null;
    else if (field.kind === 'users') stored = values;
    else stored = values[0] ?? '';
    ctx.settings.set(guildId, path, stored);
    const readable =
      field.kind === 'channel'
        ? stored
          ? `<#${String(stored)}>`
          : 'none'
        : field.kind === 'role'
          ? stored
            ? `<@&${String(stored)}>`
            : 'none'
          : formatSettingValue(ctx.settings.get(guildId), path);
    await show(interaction, guildId, ctx, section, { notice: `${field.label}: ${readable}` });
    return true;
  }

  if (kind === 'clear') {
    const section = (rest[0] ?? 'home') as SettingsSectionId;
    const path = rest.slice(1).join(':');
    const field = fieldFor(path);
    if (!field) {
      await deny(interaction, 'Unknown field.');
      return true;
    }
    ctx.settings.set(guildId, path, null);
    await show(interaction, guildId, ctx, section, { notice: `${field.label} cleared.` });
    return true;
  }

  // ── Moderation category editor ────────────────────────────────────────────
  if (kind === 'catsel') {
    if (!interaction.isStringSelectMenu()) return true;
    const category = interaction.values[0] as ModerationCategory | undefined;
    if (!category || !MODERATION_CATEGORIES.includes(category)) return true;
    await show(interaction, guildId, ctx, 'categories', { focusCategory: category });
    return true;
  }

  if (kind === 'catsback') {
    await show(interaction, guildId, ctx, 'categories');
    return true;
  }

  if (kind === 'cattoggle') {
    const category = rest[0] as ModerationCategory | undefined;
    if (!category || !MODERATION_CATEGORIES.includes(category)) return true;
    const current = Boolean(getSetting(ctx.settings.get(guildId), `moderation.ai.categories.${category}.enabled`));
    ctx.settings.set(guildId, `moderation.ai.categories.${category}.enabled`, !current);
    await show(interaction, guildId, ctx, 'categories', {
      focusCategory: category,
      notice: `${CATEGORY_META[category].label} turned ${!current ? 'on' : 'off'}.`,
    });
    return true;
  }

  if (kind === 'cataction') {
    if (!interaction.isStringSelectMenu()) return true;
    const category = rest[0] as ModerationCategory | undefined;
    if (!category || !MODERATION_CATEGORIES.includes(category)) return true;
    const action = interaction.values[0];
    if (!action) return true;
    ctx.settings.set(guildId, `moderation.ai.categories.${category}.action`, action);
    await show(interaction, guildId, ctx, 'categories', {
      focusCategory: category,
      notice: `${CATEGORY_META[category].label} now uses \`${action}\`.`,
    });
    return true;
  }

  // ── Data management ───────────────────────────────────────────────────────
  if (kind === 'purgeuser') {
    if (!interaction.isUserSelectMenu()) return true;
    const userId = interaction.values[0];
    if (!userId) return true;
    const settings = ctx.settings.get(guildId);
    const view = buildSettingsPanel({ settings, section: 'data', confirmAction: `purgeuser:${userId}` });
    await edit(interaction, view.embeds, view.components);
    return true;
  }

  if (kind === 'confirm') {
    const action = rest.join(':');
    await show(interaction, guildId, ctx, 'data', { confirmAction: action });
    return true;
  }

  if (kind === 'do') {
    const action = rest.join(':');
    const [name, target] = action.split(':');
    let notice = 'Nothing was changed.';
    switch (name) {
      case 'resetcounter': {
        const removed = ctx.counter.reset(guildId);
        notice = `Deleted **${removed.toLocaleString()}** counted occurrences.`;
        break;
      }
      case 'clearwarnings': {
        const removed = ctx.repos.cases.clearWarnings(guildId, null);
        notice = `Cleared **${removed.toLocaleString()}** warnings.`;
        break;
      }
      case 'clearwords': {
        ctx.repos.words.deleteGuildData(guildId);
        notice = 'Deleted every custom word and allowlist entry.';
        break;
      }
      case 'purgeuser': {
        if (!target) break;
        const records = ctx.repos.cases.listCases(guildId, target, 1000).length;
        const counter = ctx.repos.counter.deleteUserData(guildId, target);
        ctx.repos.cases.deleteUserData(guildId, target);
        const chat = ctx.chat.clearUserData(guildId, target);
        ctx.repos.music.delete(guildId, target);
        notice = `Removed ${counter} counter entries, ${records} moderation records and ${chat} chat messages for <@${target}>.`;
        break;
      }
      case 'resetsettings': {
        ctx.repos.settings.delete(guildId);
        ctx.settings.invalidate(guildId);
        notice = 'All settings were reset to defaults.';
        break;
      }
      default:
        return true;
    }
    await show(interaction, guildId, ctx, name === 'resetsettings' ? 'home' : 'data', { notice });
    return true;
  }

  return true;
}
