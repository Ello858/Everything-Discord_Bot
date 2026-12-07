/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  type Client,
  type Guild,
  type GuildMember,
  type VoiceBasedChannel,
} from 'discord.js';
import {
  AudioPlayerStatus,
  NoSubscriberBehavior,
  StreamType,
  VoiceConnectionStatus,
  createAudioPlayer,
  createAudioResource,
  entersState,
  joinVoiceChannel,
  type AudioPlayer,
  type AudioResource,
  type VoiceConnection,
} from '@discordjs/voice';
import type { MusicIntent } from '../../domain/music/intent.js';
import { heuristicIntent, buildSearchQuery } from '../../domain/music/intent.js';
import { rankCandidates, type TrackCandidate } from '../../domain/music/ranking.js';
import type { MusicPreferences, MusicRepository } from '../../db/repositories/music.repo.js';
import type { SettingsService } from '../settings.service.js';
import type { LoggingService } from '../logging.service.js';
import type { MusicAi } from './ai.js';
import { MusicProviderError, type AudioHandle, type MusicProvider } from './provider.js';
import { childLogger } from '../../core/logger.js';

const log = childLogger('music');

export class MusicError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MusicError';
  }
}

export interface QueuedTrack extends TrackCandidate {
  requestedById: string;
  requestedByName: string;
  intent: MusicIntent;
}

type LoopMode = 'off' | 'track' | 'queue';

interface GuildState {
  guildId: string;
  player: AudioPlayer;
  connection: VoiceConnection | null;
  voiceChannelId: string | null;
  textChannelId: string | null;
  queue: QueuedTrack[];
  current: QueuedTrack | null;
  history: QueuedTrack[];
  loop: LoopMode;
  volume: number;
  autoplay: boolean;
  startedAt: number;
  resource: AudioResource | null;
  handle: AudioHandle | null;
  leaveTimer: NodeJS.Timeout | null;
  advancing: boolean;
  skipRequested: boolean;
  stopping: boolean;
}

export interface PlayResult {
  tracks: QueuedTrack[];
  intent: MusicIntent;
  intentSource: 'ai' | 'keywords';
  direct: boolean;
}

export interface MusicDeps {
  client: Client<true>;
  settings: SettingsService;
  provider: MusicProvider;
  ai: MusicAi;
  prefs: MusicRepository;
  logs: LoggingService;
}

const EMBED_COLOR = 0x1db954;

/**
 * Per-guild music state and playback. Music has no dependency on Gemini,
 * moderation or counting: if the AI enrichment is unavailable the keyword
 * parser and the raw provider search still play music.
 */
export class MusicManager {
  private readonly states = new Map<string, GuildState>();

  constructor(private readonly deps: MusicDeps) {}

  state(guildId: string): GuildState {
    let state = this.states.get(guildId);
    if (!state) {
      const player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Pause } });
      state = {
        guildId,
        player,
        connection: null,
        voiceChannelId: null,
        textChannelId: null,
        queue: [],
        current: null,
        history: [],
        loop: 'off',
        volume: 70,
        autoplay: this.deps.settings.get(guildId).music.autoplay,
        startedAt: 0,
        resource: null,
        handle: null,
        leaveTimer: null,
        advancing: false,
        skipRequested: false,
        stopping: false,
      };
      player.on(AudioPlayerStatus.Idle, () => {
        void this.handleIdle(state!);
      });
      player.on('error', (error) => {
        log.warn({ err: error, guildId }, 'Audio player error');
        void this.handleIdle(state!);
      });
      this.states.set(guildId, state);
    }
    return state;
  }

  private async handleIdle(state: GuildState): Promise<void> {
    if (state.stopping) return;
    if (state.skipRequested) {
      state.skipRequested = false;
      state.current = null;
      await this.startNext(state);
      return;
    }
    if (state.loop === 'track' && state.current) {
      await this.playCurrent(state, 0);
      return;
    }
    const finished = state.current;
    if (state.loop === 'queue' && finished) {
      state.queue.push(finished);
    }
    if (finished) {
      state.history.push(finished);
      if (state.history.length > 50) state.history.shift();
    }
    state.current = null;
    await this.startNext(state, finished);
  }

  private async startNext(state: GuildState, seed: QueuedTrack | null = null): Promise<void> {
    if (state.advancing) return;
    state.advancing = true;
    try {
      if (state.handle) {
        state.handle.stop();
        state.handle = null;
      }
      let next = state.queue.shift();
      if (!next) {
        next = await this.autoplayNext(state, seed);
      }
      if (!next) {
        state.current = null;
        await this.disconnectIfAlone(state);
        return;
      }
      state.current = next;
      state.startedAt = Date.now();
      await this.playCurrent(state, 0);
    } finally {
      state.advancing = false;
    }
  }

  private async playCurrent(state: GuildState, startSec: number): Promise<void> {
    const track = state.current;
    if (!track) return;
    try {
      const handle = this.deps.provider.createAudio(track, startSec);
      state.handle = handle;
      const resource = createAudioResource(handle.stream, {
        inputType: StreamType.Raw,
        inlineVolume: true,
      });
      state.resource = resource;
      resource.volume?.setVolume(Math.max(0.01, Math.min(state.volume, 100)) / 100);
      state.startedAt = Date.now() - startSec * 1000;
      state.player.play(resource);
      await this.announceNowPlaying(state, track);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Playback failed.';
      log.warn({ err: error, guildId: state.guildId }, 'Could not start playback');
      await this.sendError(state, message);
      state.current = null;
      await this.startNext(state);
    }
  }

  private async announceNowPlaying(state: GuildState, track: QueuedTrack): Promise<void> {
    if (!state.textChannelId) return;
    const channel = await this.deps.client.channels.fetch(state.textChannelId).catch(() => null);
    if (!channel?.isTextBased() || !('send' in channel)) return;
    const payload = this.nowPlayingMessage(state);
    await channel.send(payload).catch(() => null);
  }

  private async sendError(state: GuildState, message: string): Promise<void> {
    if (!state.textChannelId) return;
    const channel = await this.deps.client.channels.fetch(state.textChannelId).catch(() => null);
    if (!channel?.isTextBased() || !('send' in channel)) return;
    await channel
      .send({
        embeds: [new EmbedBuilder().setColor(0xed4245).setDescription(message.slice(0, 1500))],
      })
      .catch(() => null);
  }

  async ensureConnection(guild: Guild, member: GuildMember, channel: VoiceBasedChannel, textChannelId: string): Promise<VoiceConnection> {
    const state = this.state(guild.id);
    state.textChannelId = textChannelId;
    const me = guild.members.me;
    if (!me) throw new MusicError('I am not ready in this server yet.');

    const permissions = channel.permissionsFor(me);
    if (!permissions?.has(['Connect', 'Speak'])) {
      throw new MusicError(`I need **Connect** and **Speak** in ${channel.name}.`);
    }
    const memberPermissions = channel.permissionsFor(member);
    if (!memberPermissions?.has('Connect')) {
      throw new MusicError('You need the Connect permission for that voice channel.');
    }
    if (state.voiceChannelId && state.voiceChannelId !== channel.id && state.queue.length > 0) {
      throw new MusicError('I am already playing in another voice channel. Join me there or stop the queue.');
    }

    if (state.connection && state.voiceChannelId === channel.id) {
      if (state.connection.state.status !== VoiceConnectionStatus.Ready) {
        await entersState(state.connection, VoiceConnectionStatus.Ready, 15_000).catch(() => null);
      }
      state.connection.subscribe(state.player);
      return state.connection;
    }

    if (state.connection) {
      state.connection.destroy();
      state.connection = null;
    }

    const connection = joinVoiceChannel({
      channelId: channel.id,
      guildId: guild.id,
      adapterCreator: guild.voiceAdapterCreator,
      selfDeaf: true,
    });
    state.connection = connection;
    state.voiceChannelId = channel.id;
    connection.subscribe(state.player);

    connection.on(VoiceConnectionStatus.Disconnected, async () => {
      try {
        await Promise.race([
          entersState(connection, VoiceConnectionStatus.Signalling, 5_000),
          entersState(connection, VoiceConnectionStatus.Connecting, 5_000),
        ]);
        // Reconnecting - keep the queue.
      } catch {
        connection.destroy();
        state.connection = null;
        state.voiceChannelId = null;
      }
    });
    connection.on(VoiceConnectionStatus.Destroyed, () => {
      if (state.connection === connection) {
        state.connection = null;
        state.voiceChannelId = null;
      }
    });

    try {
      await entersState(connection, VoiceConnectionStatus.Ready, 20_000);
    } catch {
      connection.destroy();
      state.connection = null;
      state.voiceChannelId = null;
      throw new MusicError('I could not join that voice channel (Discord did not respond in time).');
    }
    return connection;
  }

  async play(input: {
    guild: Guild;
    member: GuildMember;
    voiceChannel: VoiceBasedChannel;
    textChannelId: string;
    query: string;
    count?: number;
  }): Promise<PlayResult> {
    const settings = this.deps.settings.get(input.guild.id);
    if (!settings.music.enabled) throw new MusicError('Music playback is disabled on this server.');
    const state = this.state(input.guild.id);
    state.volume = state.volume || settings.music.defaultVolume;

    const query = input.query.trim().slice(0, 500);
    if (!query) throw new MusicError('Give me something to play.');

    const userPrefs = this.deps.prefs.get(input.guild.id, input.member.id);
    const desiredCount = Math.max(1, Math.min(input.count ?? 1, 25));
    const useAi = settings.music.aiDiscovery && this.deps.ai.available;
    let intent: MusicIntent;
    let intentSource: 'ai' | 'keywords';
    if (useAi) {
      const result = await this.deps.ai.interpret(query, {
        allowExplicit: settings.music.allowExplicit,
        count: desiredCount,
      });
      intent = result.intent;
      intentSource = result.source;
    } else {
      intent = heuristicIntent(query);
      intent.count = desiredCount;
      intentSource = 'keywords';
    }
    intent.count = Math.max(1, Math.min(intent.count, 25));

    const direct = /^https?:\/\//i.test(query);
    let candidates: TrackCandidate[];
    try {
      candidates = direct
        ? [await this.deps.provider.resolveDirect(query)].filter((track): track is TrackCandidate => Boolean(track))
        : await this.deps.provider.search(this.searchQuery(intent, settings.music.aiDiscovery && this.deps.ai.available) || query, 10);
    } catch (error) {
      if (error instanceof MusicProviderError) throw new MusicError(error.message);
      throw new MusicError('The music search failed.');
    }
    if (candidates.length === 0) throw new MusicError('No tracks matched that request.');

    const ranked = rankCandidates(candidates, {
      prioritizeOriginals: settings.music.prioritizeOriginals,
      wantsRemix: intent.wantsRemix,
      wantsLive: intent.wantsLive,
      wantsCover: intent.wantsCover,
      wantsInstrumental: intent.wantsInstrumental,
      wantsSlowed: intent.wantsSlowed,
      artist: intent.artist ?? userPrefs.artists[0],
      title: intent.title,
      maxDurationSec: settings.music.maxTrackSeconds,
      allowExplicit: settings.music.allowExplicit && intent.explicitOk && !userPrefs.excludeExplicit,
    });

    if (state.queue.length + ranked.length > settings.music.maxQueueSize) {
      throw new MusicError(`The queue is full (${settings.music.maxQueueSize} tracks).`);
    }

    await this.ensureConnection(input.guild, input.member, input.voiceChannel, input.textChannelId);

    const picked = ranked.slice(0, Math.min(intent.count, ranked.length));
    const queued: QueuedTrack[] = picked.map((track) => ({
      ...track,
      requestedById: input.member.id,
      requestedByName: input.member.displayName,
      intent,
    }));

    state.queue.push(...queued);
    if (!state.current) {
      state.stopping = false;
      await this.startNext(state);
    }
    void this.deps.logs.log(input.guild, 'music', {
      title: 'Tracks queued',
      description: queued.map((track) => `${track.artist} — ${track.title}`).join('\n').slice(0, 1500),
      color: EMBED_COLOR,
      fields: [{ name: 'Requested by', value: `<@${input.member.id}>`, inline: true }],
    });
    return { tracks: queued, intent, intentSource, direct };
  }

  private searchQuery(intent: MusicIntent, aiAvailable: boolean): string {
    if (aiAvailable) return this.deps.ai.searchQuery(intent);
    return buildSearchQuery(intent);
  }

  private async autoplayNext(state: GuildState, seed: QueuedTrack | null): Promise<QueuedTrack | undefined> {
    if (!state.autoplay || !seed) return undefined;
    const settings = this.deps.settings.get(state.guildId);
    const queries = await this.deps.ai.recommendations(seed, 3);
    for (const query of queries) {
      try {
        const results = await this.deps.provider.search(query, 6);
        const ranked = rankCandidates(results, {
          prioritizeOriginals: settings.music.prioritizeOriginals,
          wantsRemix: seed.intent.wantsRemix,
          wantsLive: seed.intent.wantsLive,
          wantsCover: seed.intent.wantsCover,
          wantsInstrumental: seed.intent.wantsInstrumental,
          wantsSlowed: seed.intent.wantsSlowed,
          artist: seed.intent.artist,
          maxDurationSec: settings.music.maxTrackSeconds,
          allowExplicit: settings.music.allowExplicit,
        });
        const fresh = ranked.filter(
          (track) => !state.history.some((played) => played.url === track.url || played.id === track.id),
        );
        if (fresh.length > 0) {
          const track = fresh[0]!;
          return {
            ...track,
            requestedById: this.deps.client.user.id,
            requestedByName: 'Autoplay',
            intent: seed.intent,
          };
        }
      } catch (error) {
        log.debug({ err: error, guildId: state.guildId }, 'Autoplay search failed');
      }
    }
    return undefined;
  }

  // ── Controls ──────────────────────────────────────────────────────────────

  pause(guildId: string): boolean {
    const state = this.state(guildId);
    return state.player.pause(true);
  }

  resume(guildId: string): boolean {
    const state = this.state(guildId);
    return state.player.unpause();
  }

  async skip(guildId: string, amount = 1): Promise<number> {
    const state = this.state(guildId);
    const skipped = Math.max(1, Math.min(amount, 25));
    for (let index = 1; index < skipped; index += 1) {
      state.queue.shift();
    }
    if (!state.current) {
      await this.startNext(state);
      return 0;
    }
    state.skipRequested = true;
    state.player.stop(true);
    return skipped;
  }

  stop(guildId: string): void {
    const state = this.state(guildId);
    state.stopping = true;
    state.queue = [];
    state.current = null;
    state.skipRequested = false;
    state.handle?.stop();
    state.handle = null;
    state.player.stop(true);
    state.stopping = false;
  }

  leave(guildId: string): void {
    const state = this.state(guildId);
    state.stopping = true;
    state.queue = [];
    state.current = null;
    state.handle?.stop();
    state.handle = null;
    state.player.stop(true);
    state.connection?.destroy();
    state.connection = null;
    state.voiceChannelId = null;
    state.stopping = false;
    if (state.leaveTimer) clearTimeout(state.leaveTimer);
    state.leaveTimer = null;
  }

  setLoop(guildId: string, mode: LoopMode): LoopMode {
    const state = this.state(guildId);
    state.loop = mode;
    return mode;
  }

  cycleLoop(guildId: string): LoopMode {
    const state = this.state(guildId);
    state.loop = state.loop === 'off' ? 'track' : state.loop === 'track' ? 'queue' : 'off';
    return state.loop;
  }

  shuffle(guildId: string): number {
    const state = this.state(guildId);
    for (let index = state.queue.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      const temp = state.queue[index]!;
      state.queue[index] = state.queue[swap]!;
      state.queue[swap] = temp;
    }
    return state.queue.length;
  }

  remove(guildId: string, position: number): QueuedTrack | null {
    const state = this.state(guildId);
    const index = position - 1;
    if (index < 0 || index >= state.queue.length) return null;
    const [removed] = state.queue.splice(index, 1);
    return removed ?? null;
  }

  clear(guildId: string): number {
    const state = this.state(guildId);
    const count = state.queue.length;
    state.queue = [];
    return count;
  }

  setVolume(guildId: string, volume: number): number {
    const state = this.state(guildId);
    const clamped = Math.max(1, Math.min(volume, 100));
    state.volume = clamped;
    if (state.resource?.volume) state.resource.volume.setVolume(clamped / 100);
    return clamped;
  }

  async seek(guildId: string, seconds: number): Promise<void> {
    const state = this.state(guildId);
    if (!state.current) throw new MusicError('Nothing is playing.');
    const max = state.current.durationSec || Number.MAX_SAFE_INTEGER;
    const target = Math.max(0, Math.min(seconds, max - 1));
    state.handle?.stop();
    await this.playCurrent(state, target);
  }

  toggleAutoplay(guildId: string): boolean {
    const state = this.state(guildId);
    state.autoplay = !state.autoplay;
    return state.autoplay;
  }

  positionMs(guildId: string): { elapsed: number; total: number } {
    const state = this.state(guildId);
    const total = (state.current?.durationSec ?? 0) * 1000;
    let elapsed = state.current ? Date.now() - state.startedAt : 0;
    if (total > 0) elapsed = Math.min(elapsed, total);
    return { elapsed: Math.max(0, elapsed), total };
  }

  // ── Presentation ──────────────────────────────────────────────────────────

  nowPlayingMessage(state: GuildState): { embeds: EmbedBuilder[]; components: ActionRowBuilder<ButtonBuilder>[] } {
    const track = state.current;
    if (!track) {
      return {
        embeds: [new EmbedBuilder().setColor(EMBED_COLOR).setDescription('Nothing is playing right now.')],
        components: [],
      };
    }
    const { elapsed, total } = this.positionMs(state.guildId);
    const paused = state.player.state.status === AudioPlayerStatus.Paused;
    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setAuthor({ name: paused ? 'Paused' : 'Now playing' })
      .setTitle(track.title.slice(0, 250))
      .setURL(track.url)
      .setDescription(`**${track.artist.slice(0, 200)}**`)
      .addFields(
        { name: 'Duration', value: `${formatTime(elapsed / 1000)} / ${formatTime(track.durationSec)}`, inline: true },
        { name: 'Requester', value: `<@${track.requestedById}>`, inline: true },
        { name: 'Queue', value: `${state.queue.length} upcoming`, inline: true },
        { name: 'Loop', value: state.loop, inline: true },
        { name: 'Volume', value: `${state.volume}%`, inline: true },
        { name: 'Progress', value: progressBar(elapsed, total) || '—', inline: false },
      )
      .setTimestamp(new Date());
    if (track.thumbnail) embed.setThumbnail(track.thumbnail);

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId('music:pause')
        .setEmoji(paused ? '▶️' : '⏸️')
        .setStyle(paused ? ButtonStyle.Success : ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('music:skip').setEmoji('⏭️').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('music:stop').setEmoji('⏹️').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('music:loop').setEmoji('🔁').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('music:queue').setEmoji('📜').setStyle(ButtonStyle.Secondary),
    );
    return { embeds: [embed], components: [row] };
  }

  queueEmbed(guildId: string): EmbedBuilder {
    const state = this.state(guildId);
    const lines = state.queue.slice(0, 20).map((track, index) => {
      return `**${index + 1}.** ${track.artist.slice(0, 60)} — ${track.title.slice(0, 80)} \`${formatTime(track.durationSec)}\``;
    });
    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setTitle('Music queue')
      .setDescription(lines.length ? lines.join('\n').slice(0, 3800) : 'The queue is empty.')
      .setFooter({ text: `${state.queue.length} upcoming • Loop: ${state.loop} • Autoplay: ${state.autoplay ? 'on' : 'off'}` });
    if (state.current) {
      embed.addFields({ name: 'Now playing', value: `${state.current.artist} — ${state.current.title}`.slice(0, 1000) });
    }
    return embed;
  }

  async onVoiceStateUpdate(oldState: { channelId: string | null; guild: { id: string }; id: string }, newState: { channelId: string | null; guild: { id: string }; id: string }): Promise<void> {
    const state = this.states.get(newState.guild.id);
    if (!state || !state.voiceChannelId) return;
    const botId = this.deps.client.user?.id;
    if (!botId) return;

    // The bot itself was moved or disconnected.
    if (newState.id === botId) {
      if (!newState.channelId) this.leave(newState.guild.id);
      else state.voiceChannelId = newState.channelId;
      return;
    }

    const channel = await this.deps.client.channels.fetch(state.voiceChannelId).catch(() => null);
    if (!channel || !channel.isVoiceBased()) return;
    const humans = channel.members.filter((member) => !member.user.bot).size;
    if (humans === 0 && !state.leaveTimer) {
      const settings = this.deps.settings.get(newState.guild.id);
      state.leaveTimer = setTimeout(() => {
        state.leaveTimer = null;
        const stillEmpty = channel.members.filter((member) => !member.user.bot).size === 0;
        if (stillEmpty) this.leave(newState.guild.id);
      }, Math.max(10, settings.music.leaveOnEmptySeconds) * 1000);
    } else if (humans > 0 && state.leaveTimer) {
      clearTimeout(state.leaveTimer);
      state.leaveTimer = null;
    }
  }

  private async disconnectIfAlone(state: GuildState): Promise<void> {
    if (!state.connection) return;
    const channel = state.voiceChannelId
      ? await this.deps.client.channels.fetch(state.voiceChannelId).catch(() => null)
      : null;
    if (channel?.isVoiceBased() && channel.members.filter((member) => !member.user.bot).size === 0) {
      const settings = this.deps.settings.get(state.guildId);
      if (settings.music.leaveOnEmptySeconds > 0) {
        if (state.leaveTimer) clearTimeout(state.leaveTimer);
        state.leaveTimer = setTimeout(() => {
          state.leaveTimer = null;
          const stillEmpty = channel.members.filter((member) => !member.user.bot).size === 0;
          if (stillEmpty) this.leave(state.guildId);
        }, settings.music.leaveOnEmptySeconds * 1000);
      }
    }
  }

  shutdown(): void {
    for (const guildId of this.states.keys()) {
      try {
        this.leave(guildId);
      } catch {
        // best effort
      }
    }
    this.states.clear();
  }

  playlistFor(guildId: string): MusicPreferences {
    return this.deps.prefs.get(guildId, this.deps.client.user.id);
  }
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

export function progressBar(elapsedMs: number, totalMs: number, width = 16): string {
  if (totalMs <= 0) return '';
  const ratio = Math.max(0, Math.min(1, elapsedMs / totalMs));
  const filled = Math.round(ratio * width);
  return `${'▬'.repeat(filled)}🔘${'▬'.repeat(Math.max(0, width - filled))}`;
}
