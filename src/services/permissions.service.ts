/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import {
  PermissionFlagsBits,
  type ChatInputCommandInteraction,
  type Guild,
  type GuildMember,
} from 'discord.js';
import type { GuildSettings } from '../domain/settings.js';

export interface PermissionResult {
  ok: boolean;
  /** Message to show when the check failed. */
  reason?: string;
}

export function isAdministrator(member: GuildMember | null, settings: GuildSettings): boolean {
  if (!member) return false;
  if (member.id === member.guild.ownerId) return true;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  if (member.permissions.has(PermissionFlagsBits.ManageGuild)) return true;
  return member.roles.cache.some((role) => settings.permissions.settingsRoleIds.includes(role.id));
}

export function isModerator(member: GuildMember | null, settings: GuildSettings): boolean {
  if (!member) return false;
  if (isAdministrator(member, settings)) return true;
  if (
    member.permissions.has(PermissionFlagsBits.KickMembers) ||
    member.permissions.has(PermissionFlagsBits.BanMembers) ||
    member.permissions.has(PermissionFlagsBits.ModerateMembers) ||
    member.permissions.has(PermissionFlagsBits.ManageMessages)
  ) {
    return true;
  }
  if (member.roles.cache.some((role) => settings.general.staffRoleIds.includes(role.id))) return true;
  if (member.roles.cache.some((role) => settings.permissions.settingsRoleIds.includes(role.id))) return true;
  return false;
}

export function isDj(member: GuildMember | null, settings: GuildSettings): boolean {
  if (!member) return false;
  if (isAdministrator(member, settings)) return true;
  if (settings.music.djRoleIds.length === 0) return true;
  if (member.roles.cache.some((role) => settings.music.djRoleIds.includes(role.id))) return true;
  return member.permissions.has(PermissionFlagsBits.ManageGuild);
}

/**
 * Whether an actor may act on a target. The bot itself must also outrank the
 * target, otherwise Discord would reject the action anyway.
 */
export function canModerate(
  guild: Guild,
  actor: GuildMember,
  target: GuildMember,
  bot: GuildMember | null,
): PermissionResult {
  if (target.id === guild.ownerId) {
    return { ok: false, reason: 'The server owner cannot be moderated.' };
  }
  if (target.id === bot?.id) {
    return { ok: false, reason: 'I cannot moderate myself.' };
  }
  if (target.id === actor.id) {
    return { ok: false, reason: 'You cannot moderate yourself.' };
  }
  if (actor.id !== guild.ownerId && target.roles.highest.position >= actor.roles.highest.position) {
    return { ok: false, reason: 'That member has an equal or higher role than you.' };
  }
  if (bot && target.roles.highest.position >= bot.roles.highest.position) {
    return { ok: false, reason: 'My role is not high enough to act on that member.' };
  }
  return { ok: true };
}

export function botHasPermissions(guild: Guild, permissions: bigint[]): PermissionResult {
  const me = guild.members.me;
  if (!me) return { ok: false, reason: 'I am not cached in this server yet. Try again in a moment.' };
  const missing = permissions.filter((permission) => !me.permissions.has(permission));
  if (missing.length > 0) {
    return {
      ok: false,
      reason: 'I am missing required permissions. Please give me the permissions listed in /help.',
    };
  }
  return { ok: true };
}

export interface AdminGate {
  ok: boolean;
  settings?: GuildSettings;
}

export async function requireAdmin(
  interaction: ChatInputCommandInteraction,
  settings: () => GuildSettings,
): Promise<AdminGate> {
  if (!interaction.inGuild() || !interaction.guild) {
    await interaction.reply({ content: 'This command only works inside a server.', ephemeral: true });
    return { ok: false };
  }
  const current = settings();
  const member = interaction.member instanceof Object && 'permissions' in interaction.member
    ? (interaction.member as GuildMember)
    : await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
  if (!isAdministrator(member, current)) {
    await interaction.reply({
      content: 'You need the **Manage Server** permission (or a configured admin role) to change settings.',
      ephemeral: true,
    });
    return { ok: false };
  }
  return { ok: true, settings: current };
}

export async function requireModerator(
  interaction: ChatInputCommandInteraction,
  settings: GuildSettings,
): Promise<boolean> {
  if (!interaction.inGuild() || !interaction.guild) {
    await interaction.reply({ content: 'This command only works inside a server.', ephemeral: true });
    return false;
  }
  const member = interaction.member instanceof Object && 'permissions' in interaction.member
    ? (interaction.member as GuildMember)
    : await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
  if (!isModerator(member, settings)) {
    await interaction.reply({
      content: 'You need moderator permissions (Kick/Ban/Timeout/Manage Messages) to use this command.',
      ephemeral: true,
    });
    return false;
  }
  return true;
}
