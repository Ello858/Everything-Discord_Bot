/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { EmbedBuilder, SlashCommandBuilder, type GuildMember } from 'discord.js';
import { defineCommand, type BotCommand } from '../../core/command.js';
import type { AppContext } from '../../core/context.js';
import { isDj } from '../../services/permissions.service.js';
import { MusicError } from '../../services/music/manager.js';
import { COLORS, errorEmbed, successEmbed } from '../../ui/theme.js';

function voiceChannelOf(interaction: Parameters<BotCommand['execute']>[0]) {
  const member = interaction.member instanceof Object && 'voice' in interaction.member ? (interaction.member as GuildMember) : null;
  return member?.voice.channel ?? null;
}

function memberOf(interaction: Parameters<BotCommand['execute']>[0]): GuildMember | null {
  return interaction.member instanceof Object && 'voice' in interaction.member ? (interaction.member as GuildMember) : null;
}

async function guardVoice(interaction: Parameters<BotCommand['execute']>[0], ctx: AppContext): Promise<{ member: GuildMember; channel: NonNullable<ReturnType<typeof voiceChannelOf>> } | null> {
  const settings = ctx.settings.get(interaction.guildId!);
  if (!settings.music.enabled) {
    await interaction.reply({ embeds: [errorEmbed('Music is disabled on this server.')], ephemeral: true });
    return null;
  }
  const member = memberOf(interaction);
  if (!member) {
    await interaction.reply({ embeds: [errorEmbed('I could not read your member data.')], ephemeral: true });
    return null;
  }
  if (!isDj(member, settings)) {
    await interaction.reply({ embeds: [errorEmbed('You need a DJ role to control music.')], ephemeral: true });
    return null;
  }
  const channel = voiceChannelOf(interaction);
  if (!channel) {
    await interaction.reply({ embeds: [errorEmbed('Join a voice channel first.')], ephemeral: true });
    return null;
  }
  return { member, channel };
}

const play: BotCommand = defineCommand({
  data: new SlashCommandBuilder()
    .setName('play')
    .setDescription('Play music from a search, link or vague request')
    .addStringOption((option) => option.setName('query').setDescription('Song, artist, link or a request like “chill 2000s rock”').setRequired(true).setMaxLength(500))
    .addIntegerOption((option) => option.setName('count').setDescription('How many tracks to queue (1–25)').setRequired(false).setMinValue(1).setMaxValue(25)),
  category: 'Music',
  guildOnly: true,
  async execute(interaction, ctx) {
    const guard = await guardVoice(interaction, ctx);
    if (!guard) return;
    await interaction.deferReply();
    const settings = ctx.settings.get(interaction.guildId!);
    try {
      const result = await ctx.music.play({
        guild: interaction.guild!,
        member: guard.member,
        voiceChannel: guard.channel,
        textChannelId: interaction.channelId,
        query: interaction.options.getString('query', true),
        count: interaction.options.getInteger('count') ?? 1,
      });
      const embed = new EmbedBuilder()
        .setColor(COLORS.music)
        .setTitle(result.tracks.length === 1 ? 'Queued' : `Queued ${result.tracks.length} tracks`)
        .setDescription(
          result.tracks
            .map((track, index) => `**${index + 1}.** ${track.artist} — ${track.title} \`${Math.floor(track.durationSec / 60)}:${String(track.durationSec % 60).padStart(2, '0')}\``)
            .join('\n')
            .slice(0, 3800),
        )
        .addFields(
          { name: 'Request understood by', value: result.intentSource === 'ai' ? 'Gemini AI' : 'keyword parser', inline: true },
          { name: 'Volume', value: `${settings.music.defaultVolume}%`, inline: true },
        )
        .setFooter({ text: 'Controls appear on the now-playing message.' })
        .setTimestamp(new Date());
      if (result.tracks[0]?.thumbnail) embed.setThumbnail(result.tracks[0].thumbnail);
      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      const message = error instanceof MusicError ? error.message : 'Playback could not start.';
      await interaction.editReply({ embeds: [errorEmbed(message)] });
    }
  },
});

const music: BotCommand = defineCommand({
  data: new SlashCommandBuilder()
    .setName('music')
    .setDescription('Music playback controls')
    .addSubcommand((sub) => sub.setName('pause').setDescription('Pause playback'))
    .addSubcommand((sub) => sub.setName('resume').setDescription('Resume playback'))
    .addSubcommand((sub) =>
      sub
        .setName('skip')
        .setDescription('Skip the current track')
        .addIntegerOption((option) => option.setName('amount').setDescription('How many tracks to skip').setRequired(false).setMinValue(1).setMaxValue(25)),
    )
    .addSubcommand((sub) => sub.setName('stop').setDescription('Stop and clear the queue'))
    .addSubcommand((sub) => sub.setName('queue').setDescription('Show the queue'))
    .addSubcommand((sub) => sub.setName('nowplaying').setDescription('Show the current track'))
    .addSubcommand((sub) =>
      sub
        .setName('volume')
        .setDescription('Set or show the volume')
        .addIntegerOption((option) => option.setName('level').setDescription('1–100').setRequired(false).setMinValue(1).setMaxValue(100)),
    )
    .addSubcommand((sub) =>
      sub
        .setName('loop')
        .setDescription('Set loop mode')
        .addStringOption((option) =>
          option
            .setName('mode')
            .setDescription('off, track or queue')
            .setRequired(false)
            .addChoices({ name: 'Off', value: 'off' }, { name: 'Track', value: 'track' }, { name: 'Queue', value: 'queue' }),
        ),
    )
    .addSubcommand((sub) => sub.setName('shuffle').setDescription('Shuffle the queue'))
    .addSubcommand((sub) =>
      sub
        .setName('seek')
        .setDescription('Jump to a position in the current track')
        .addIntegerOption((option) => option.setName('seconds').setDescription('Position in seconds').setRequired(true).setMinValue(0)),
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Remove a track from the queue')
        .addIntegerOption((option) => option.setName('position').setDescription('Queue position (1 = next)').setRequired(true).setMinValue(1)),
    )
    .addSubcommand((sub) => sub.setName('leave').setDescription('Disconnect and clear everything'))
    .addSubcommand((sub) => sub.setName('autoplay').setDescription('Toggle autoplay')),
  category: 'Music',
  guildOnly: true,
  async execute(interaction, ctx) {
    const settings = ctx.settings.get(interaction.guildId!);
    if (!settings.music.enabled) {
      await interaction.reply({ embeds: [errorEmbed('Music is disabled on this server.')], ephemeral: true });
      return;
    }
    const member = memberOf(interaction);
    if (!member || !isDj(member, settings)) {
      await interaction.reply({ embeds: [errorEmbed('You need a DJ role to control music.')], ephemeral: true });
      return;
    }
    const guildId = interaction.guildId!;
    const state = ctx.music.state(guildId);
    const sub = interaction.options.getSubcommand(true);

    if (sub === 'queue') {
      await interaction.reply({ embeds: [ctx.music.queueEmbed(guildId)] });
      return;
    }
    if (sub === 'nowplaying') {
      await interaction.reply(ctx.music.nowPlayingMessage(state));
      return;
    }
    if (sub === 'volume' && interaction.options.getInteger('level') === null) {
      await interaction.reply({ embeds: [successEmbed(`Volume is **${state.volume}%**.`)], ephemeral: true });
      return;
    }

    await interaction.deferReply({ ephemeral: true });
    try {
      switch (sub) {
        case 'pause':
          ctx.music.pause(guildId);
          await interaction.editReply({ embeds: [successEmbed('Paused.')] });
          break;
        case 'resume':
          ctx.music.resume(guildId);
          await interaction.editReply({ embeds: [successEmbed('Resumed.')] });
          break;
        case 'skip': {
          const skipped = await ctx.music.skip(guildId, interaction.options.getInteger('amount') ?? 1);
          await interaction.editReply({ embeds: [successEmbed(skipped > 0 ? `Skipped ${skipped} track(s).` : 'Skipped.')] });
          break;
        }
        case 'stop':
          ctx.music.stop(guildId);
          await interaction.editReply({ embeds: [successEmbed('Stopped and cleared the queue.')] });
          break;
        case 'volume': {
          const level = ctx.music.setVolume(guildId, interaction.options.getInteger('level', true));
          await interaction.editReply({ embeds: [successEmbed(`Volume set to **${level}%**.`)] });
          break;
        }
        case 'loop': {
          const mode = interaction.options.getString('mode') as 'off' | 'track' | 'queue' | null;
          const applied = mode ? ctx.music.setLoop(guildId, mode) : ctx.music.cycleLoop(guildId);
          await interaction.editReply({ embeds: [successEmbed(`Loop mode: **${applied}**.`)] });
          break;
        }
        case 'shuffle': {
          const count = ctx.music.shuffle(guildId);
          await interaction.editReply({ embeds: [successEmbed(`Shuffled **${count}** upcoming track(s).`)] });
          break;
        }
        case 'seek': {
          await ctx.music.seek(guildId, interaction.options.getInteger('seconds', true));
          await interaction.editReply({ embeds: [successEmbed('Jumped to that position.')] });
          break;
        }
        case 'remove': {
          const removed = ctx.music.remove(guildId, interaction.options.getInteger('position', true));
          await interaction.editReply({
            embeds: [removed ? successEmbed(`Removed **${removed.artist} — ${removed.title}**.`) : errorEmbed('No track at that queue position.')],
          });
          break;
        }
        case 'leave':
          ctx.music.leave(guildId);
          await interaction.editReply({ embeds: [successEmbed('Disconnected from voice.')] });
          break;
        case 'autoplay': {
          const enabled = ctx.music.toggleAutoplay(guildId);
          await interaction.editReply({ embeds: [successEmbed(`Autoplay is now **${enabled ? 'on' : 'off'}**.`)] });
          break;
        }
        default:
          await interaction.editReply({ embeds: [errorEmbed('Unknown music control.')] });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'That control failed.';
      await interaction.editReply({ embeds: [errorEmbed(message)] });
    }
  },
});

export const musicCommands: BotCommand[] = [play, music];
