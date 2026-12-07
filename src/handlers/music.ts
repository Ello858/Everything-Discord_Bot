/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { AudioPlayerStatus } from '@discordjs/voice';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  GuildMember,
  type ButtonInteraction,
} from 'discord.js';
import type { AppContext } from '../core/context.js';
import { isDj } from '../services/permissions.service.js';
import { errorEmbed } from '../ui/theme.js';

/**
 * Controls attached to the “now playing” message. Every action reuses the same
 * guild state that /play created, so buttons and slash commands stay in sync.
 */
export async function handleMusicButton(interaction: ButtonInteraction, ctx: AppContext): Promise<boolean> {
  if (!interaction.customId.startsWith('music:')) return false;

  if (!interaction.inGuild() || !interaction.guildId) {
    await interaction.reply({ embeds: [errorEmbed('Music controls only work in a server.')], ephemeral: true });
    return true;
  }

  const settings = ctx.settings.get(interaction.guildId);
  const member = interaction.member instanceof GuildMember ? interaction.member : null;
  if (!member) {
    await interaction.reply({ embeds: [errorEmbed('I could not read your member data.')], ephemeral: true });
    return true;
  }
  if (!isDj(member, settings)) {
    await interaction.reply({ embeds: [errorEmbed('You need a DJ role to control music.')], ephemeral: true });
    return true;
  }

  const action = interaction.customId.slice('music:'.length);
  const guildId = interaction.guildId;
  const state = ctx.music.state(guildId);

  try {
    switch (action) {
      case 'pause': {
        if (!state.current) {
          await interaction.reply({ embeds: [errorEmbed('Nothing is playing.')], ephemeral: true });
          return true;
        }
        if (state.player.state.status === AudioPlayerStatus.Paused) ctx.music.resume(guildId);
        else ctx.music.pause(guildId);
        break;
      }
      case 'skip': {
        if (!state.current) {
          await interaction.reply({ embeds: [errorEmbed('Nothing is playing.')], ephemeral: true });
          return true;
        }
        await ctx.music.skip(guildId);
        break;
      }
      case 'stop': {
        ctx.music.stop(guildId);
        await interaction.update({
          embeds: [errorEmbed('Playback stopped and the queue was cleared.').setColor(0x2b2d31)],
          components: [],
        });
        return true;
      }
      case 'loop': {
        ctx.music.cycleLoop(guildId);
        break;
      }
      case 'queue': {
        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId('music:now').setLabel('Now playing').setStyle(ButtonStyle.Secondary).setEmoji('🎵'),
          new ButtonBuilder().setCustomId('music:pause').setLabel('Pause / resume').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId('music:skip').setLabel('Skip').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId('music:stop').setLabel('Stop').setStyle(ButtonStyle.Danger),
        );
        await interaction.update({ embeds: [ctx.music.queueEmbed(guildId)], components: [row] });
        return true;
      }
      case 'now': {
        await interaction.update(ctx.music.nowPlayingMessage(state));
        return true;
      }
      default:
        return true;
    }

    await interaction.update(ctx.music.nowPlayingMessage(state));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'That control failed.';
    await interaction.reply({ embeds: [errorEmbed(message)], ephemeral: true }).catch(() => null);
  }
  return true;
}
