/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import type { Readable } from 'node:stream';
import type { TrackCandidate } from '../../domain/music/ranking.js';
import { childLogger } from '../../core/logger.js';

const log = childLogger('music-provider');

export class MusicProviderError extends Error {
  constructor(
    message: string,
    readonly code: 'missing-tool' | 'timeout' | 'empty' | 'failed',
  ) {
    super(message);
    this.name = 'MusicProviderError';
  }
}

export interface ProviderConfig {
  ytdlpPath: string;
  ffmpegPath: string;
  ytdlpExtraArgs: string[];
  ffmpegExtraArgs: string[];
}

export interface AudioHandle {
  stream: Readable;
  stop: () => void;
}

interface YtEntry {
  id?: string;
  title?: string;
  duration?: number;
  uploader?: string;
  channel?: string;
  channel_is_verified?: boolean;
  webpage_url?: string;
  url?: string;
  view_count?: number;
  thumbnails?: { url?: string }[];
  thumbnails_override?: unknown;
  age_limit?: number;
  extractor_key?: string;
}

const MAX_STDOUT = 8 * 1024 * 1024;
const MAX_STDERR = 512 * 1024;

/**
 * Music provider based on yt-dlp + ffmpeg.
 *
 * Search and metadata come from yt-dlp's JSON output; playback is produced by
 * decoding the audio stream through ffmpeg into raw PCM that @discordjs/voice
 * can consume. No DRM or access control is circumvented: if a source protects
 * its stream, resolution fails and the user is told why.
 */
export class MusicProvider {
  constructor(private readonly config: ProviderConfig) {}

  private spawnTool(bin: string, args: string[]): ChildProcessWithoutNullStreams {
    const child = spawn(bin, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    child.on('error', (error) => {
      log.debug({ err: error, bin }, 'Failed to spawn music tool');
    });
    return child;
  }

  private runDump(args: string[], timeoutMs = 25_000): Promise<string> {
    return new Promise((resolve, reject) => {
      let child: ChildProcessWithoutNullStreams;
      try {
        child = this.spawnTool(this.config.ytdlpPath, args);
      } catch (error) {
        reject(new MusicProviderError('yt-dlp could not be started.', 'missing-tool'));
        return;
      }

      let stdout = '';
      let stderr = '';
      let settled = false;

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        child.kill('SIGKILL');
        reject(new MusicProviderError('The music search timed out.', 'timeout'));
      }, timeoutMs);

      child.stdout.on('data', (chunk: Buffer) => {
        if (stdout.length < MAX_STDOUT) stdout += chunk.toString('utf8');
      });
      child.stderr.on('data', (chunk: Buffer) => {
        if (stderr.length < MAX_STDERR) stderr += chunk.toString('utf8');
      });
      child.on('error', (error: NodeJS.ErrnoException) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error.code === 'ENOENT') {
          reject(new MusicProviderError('yt-dlp is not installed on the bot host.', 'missing-tool'));
        } else {
          reject(new MusicProviderError('Could not run yt-dlp.', 'failed'));
        }
      });
      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (code !== 0) {
          reject(new MusicProviderError(friendlyToolError(stderr), 'failed'));
          return;
        }
        resolve(stdout);
      });
    });
  }

  /**
   * Tool detection spawns two child processes, so the answer is cached briefly:
   * /help asks for it on every use and must stay inside Discord's reply window.
   */
  private cachedTools: { at: number; result: { ok: boolean; missing: string[] } } | null = null;

  async checkTools(): Promise<{ ok: boolean; missing: string[] }> {
    if (this.cachedTools && Date.now() - this.cachedTools.at < 60_000) return this.cachedTools.result;

    const [hasYtdlp, hasFfmpeg] = await Promise.all([
      this.hasTool(this.config.ytdlpPath, ['--version']),
      this.hasTool(this.config.ffmpegPath, ['-version']),
    ]);
    const missing: string[] = [];
    if (!hasYtdlp) missing.push('yt-dlp');
    if (!hasFfmpeg) missing.push('ffmpeg');
    const result = { ok: missing.length === 0, missing };
    this.cachedTools = { at: Date.now(), result };
    return result;
  }

  private hasTool(bin: string, args: string[]): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const child = spawn(bin, args, { stdio: 'ignore' });
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        resolve(false);
      }, 6000);
      child.on('error', () => {
        clearTimeout(timer);
        resolve(false);
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        resolve(code === 0);
      });
    });
  }

  async search(query: string, limit = 10): Promise<TrackCandidate[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];
    const args = [
      ...this.config.ytdlpExtraArgs,
      '--dump-single-json',
      '--flat-playlist',
      '--no-warnings',
      '--no-playlist',
      '--socket-timeout',
      '10',
      `ytsearch${Math.max(1, Math.min(limit, 25))}:${trimmed}`,
    ];
    const output = await this.runDump(args);
    let parsed: { entries?: YtEntry[] } & YtEntry;
    try {
      parsed = JSON.parse(output) as { entries?: YtEntry[] } & YtEntry;
    } catch {
      throw new MusicProviderError('Could not read search results.', 'failed');
    }
    const entries = Array.isArray(parsed.entries) ? parsed.entries : [parsed];
    return entries.map((entry) => this.toCandidate(entry)).filter((track): track is TrackCandidate => Boolean(track));
  }

  async resolveDirect(url: string): Promise<TrackCandidate | null> {
    const args = [
      ...this.config.ytdlpExtraArgs,
      '--dump-single-json',
      '--no-playlist',
      '--no-warnings',
      '--socket-timeout',
      '10',
      url,
    ];
    const output = await this.runDump(args);
    try {
      const parsed = JSON.parse(output) as YtEntry;
      if (Array.isArray((parsed as { entries?: YtEntry[] }).entries)) {
        const first = (parsed as { entries?: YtEntry[] }).entries?.[0];
        return first ? this.toCandidate(first) : null;
      }
      return this.toCandidate(parsed);
    } catch {
      throw new MusicProviderError('Could not resolve that link.', 'failed');
    }
  }

  private toCandidate(entry: YtEntry): TrackCandidate | null {
    const id = entry.id ?? '';
    const url = entry.webpage_url ?? (entry.url?.startsWith('http') ? entry.url : id ? `https://www.youtube.com/watch?v=${id}` : '');
    if (!url) return null;
    const title = entry.title ?? 'Unknown track';
    const uploader = entry.uploader ?? entry.channel ?? 'Unknown artist';
    const parsed = parseArtistTitle(title, uploader);
    const thumbnails = entry.thumbnails ?? [];
    const thumbnail =
      thumbnails[thumbnails.length - 1]?.url ??
      (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : undefined);
    const official = /-\s*topic$/i.test(uploader) || entry.channel_is_verified === true;
    return {
      id: id || url,
      title: parsed.title,
      artist: parsed.artist,
      uploader,
      durationSec: Math.max(0, Math.round(entry.duration ?? 0)),
      url,
      thumbnail,
      viewCount: entry.view_count,
      source: /soundcloud/i.test(url) || /soundcloud/i.test(entry.extractor_key ?? '') ? 'soundcloud' : 'youtube',
      official,
      explicit: typeof entry.age_limit === 'number' ? entry.age_limit >= 18 : undefined,
    };
  }

  /**
   * Start an audio pipeline: yt-dlp downloads/streams the source, ffmpeg
   * decodes it to 48kHz stereo PCM. Both processes are killed by stop().
   */
  createAudio(track: TrackCandidate, startSec = 0): AudioHandle {
    const ytdlpArgs = [
      ...this.config.ytdlpExtraArgs,
      '-f',
      'bestaudio/best',
      '--no-playlist',
      '--quiet',
      '--no-warnings',
      '--socket-timeout',
      '10',
      '-o',
      '-',
      track.url,
    ];
    const ffmpegArgs = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      'pipe:0',
      ...(startSec > 0 ? ['-ss', String(Math.floor(startSec))] : []),
      '-vn',
      ...this.config.ffmpegExtraArgs,
      '-f',
      's16le',
      '-ar',
      '48000',
      '-ac',
      '2',
      'pipe:1',
    ];

    const downloader = this.spawnTool(this.config.ytdlpPath, ytdlpArgs);
    const transcoder = this.spawnTool(this.config.ffmpegPath, ffmpegArgs);
    downloader.stdout.pipe(transcoder.stdin);

    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      downloader.kill('SIGKILL');
      transcoder.kill('SIGKILL');
    };

    downloader.on('error', () => stop());
    transcoder.on('error', () => stop());
    downloader.stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8').trim();
      if (text) log.debug({ track: track.title, stderr: text.slice(0, 400) }, 'yt-dlp stream message');
    });
    transcoder.stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8').trim();
      if (text) log.debug({ track: track.title, stderr: text.slice(0, 400) }, 'ffmpeg message');
    });
    downloader.on('close', (code) => {
      if (code !== 0 && !stopped) {
        log.warn({ code, track: track.url }, 'yt-dlp stream ended with a non-zero code');
        transcoder.stdin.end();
      }
    });
    transcoder.on('close', () => {
      stop();
    });

    return { stream: transcoder.stdout, stop };
  }
}

export function parseArtistTitle(title: string, uploader: string): { artist: string; title: string } {
  const cleanUploader = uploader.replace(/\s*-\s*Topic$/i, '').trim();
  const separators = [' - ', ' – ', ' — '];
  for (const separator of separators) {
    const index = title.indexOf(separator);
    if (index > 0) {
      const artist = title.slice(0, index).trim();
      const rest = title
        .slice(index + separator.length)
        .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (artist && rest) return { artist, title: rest };
    }
  }
  return { artist: cleanUploader || 'Unknown artist', title: title.trim() };
}

function friendlyToolError(stderr: string): string {
  const text = stderr.toLowerCase();
  if (text.includes('sign in to confirm') || text.includes('cookies')) {
    return 'The source is asking for sign-in verification. The bot host may need a yt-dlp cookies file.';
  }
  if (text.includes('private video') || text.includes('unavailable')) {
    return 'That track is unavailable (private or removed).';
  }
  if (text.includes('live event')) return 'Live streams cannot be played.';
  if (text.includes('not installed') || text.includes('command not found')) return 'The music tools are not installed on the bot host.';
  return 'The music source could not be loaded.';
}
