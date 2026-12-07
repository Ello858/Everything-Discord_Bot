/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import type {
  AutocompleteInteraction,
  ChatInputCommandInteraction,
  SlashCommandBuilder,
  SlashCommandOptionsOnlyBuilder,
  SlashCommandSubcommandsOnlyBuilder,
} from 'discord.js';
import type { AppContext } from './context.js';

export type CommandBuilder = SlashCommandBuilder | SlashCommandOptionsOnlyBuilder | SlashCommandSubcommandsOnlyBuilder;

export interface BotCommand {
  data: CommandBuilder;
  /** Used by /help. */
  category: 'Configuration' | 'Moderation' | 'Counter' | 'AI' | 'Music' | 'Utility';
  guildOnly?: boolean;
  /** Requires server-administrator level permissions. */
  adminOnly?: boolean;
  execute(interaction: ChatInputCommandInteraction, ctx: AppContext): Promise<void>;
  autocomplete?(interaction: AutocompleteInteraction, ctx: AppContext): Promise<void>;
}

export type CommandModule = { commands: BotCommand[] };

export function defineCommand(command: BotCommand): BotCommand {
  return command;
}

export function defineCommands(...commands: BotCommand[]): BotCommand[] {
  return commands;
}
