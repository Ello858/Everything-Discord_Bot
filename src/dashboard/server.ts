/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { ConfigPatch } from '../config/store.js';
import type { Env } from '../config/env.js';
import { childLogger } from '../core/logger.js';
import { logBuffer } from '../core/log-buffer.js';
import type { BotSnapshot, ToolStatus } from '../bot/runtime.js';
import type { SelfTestReport } from '../services/self-test.service.js';
import { DASHBOARD_HTML } from './page.js';

const log = childLogger('dashboard');
const MAX_BODY = 64 * 1024;

export interface DashboardDeps {
  readonly: boolean;
  snapshot(): BotSnapshot;
  tools(): Promise<ToolStatus>;
  getConfig(): Env;
  isConfigured(): boolean;
  startBot(): Promise<void>;
  stopBot(): Promise<void>;
  restartBot(): Promise<void>;
  runSelfTest(): Promise<SelfTestReport>;
  saveConfig(patch: ConfigPatch): Promise<void>;
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const patchSchema = z.object({
  token: z.string().max(300).optional(),
  clientId: z.string().max(40).optional(),
  guildId: z.string().max(40).optional(),
  botName: z.string().max(40).optional(),
  botStatus: z.enum(['online', 'idle', 'dnd', 'invisible']).optional(),
  botActivityType: z.enum(['Playing', 'Watching', 'Listening', 'Competing']).optional(),
  botActivityText: z.string().max(140).optional(),
  geminiKey: z.string().max(300).optional(),
  geminiModel: z.string().max(80).optional(),
  databaseUrl: z.string().max(500).optional(),
  ytdlpPath: z.string().max(500).optional(),
  ffmpegPath: z.string().max(500).optional(),
  autoRegister: z.boolean().optional(),
});

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  response.end(payload);
}

function passwordOf(deps: DashboardDeps): string {
  return deps.getConfig().DASHBOARD_PASSWORD?.trim() ?? '';
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function authorized(request: IncomingMessage, deps: DashboardDeps): boolean {
  const password = passwordOf(deps);
  if (!password) return true;
  const header = request.headers.authorization ?? '';
  if (!header.startsWith('Basic ')) return false;
  let decoded = '';
  try {
    decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
  } catch {
    return false;
  }
  const supplied = decoded.includes(':') ? decoded.slice(decoded.indexOf(':') + 1) : decoded;
  return safeEqual(supplied, password);
}

async function readBody(request: IncomingMessage): Promise<unknown> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > MAX_BODY) throw new HttpError(413, 'Request body is too large.');
    chunks.push(buffer);
  }
  if (size === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  } catch {
    throw new HttpError(400, 'Request body must be valid JSON.');
  }
}

function validatePatch(raw: unknown): ConfigPatch {
  const parsed = patchSchema.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, 'Some form values are invalid.');
  const patch = parsed.data;

  if (patch.token !== undefined && patch.token !== '' && patch.token.trim().length < 10) {
    throw new HttpError(400, 'That bot token looks too short.');
  }
  if (patch.clientId !== undefined && patch.clientId !== '' && !/^\d{15,25}$/.test(patch.clientId.trim())) {
    throw new HttpError(400, 'The application (client) ID must be a number.');
  }
  if (patch.guildId !== undefined && patch.guildId !== '' && !/^\d{15,25}$/.test(patch.guildId.trim())) {
    throw new HttpError(400, 'The server ID must be a number (or blank).');
  }
  if (patch.geminiModel !== undefined && patch.geminiModel !== '' && !/^[a-zA-Z0-9._-]{2,80}$/.test(patch.geminiModel.trim())) {
    throw new HttpError(400, 'That Gemini model name looks invalid.');
  }
  if (patch.botName !== undefined && patch.botName !== '' && !/^[A-Za-z0-9._]{2,32}$/.test(patch.botName.trim())) {
    throw new HttpError(400, 'Bot usernames must be 2–32 letters, numbers, dots or underscores.');
  }
  if (patch.botActivityText !== undefined && patch.botActivityText.trim().length > 128) {
    throw new HttpError(400, 'Activity text must be 128 characters or fewer.');
  }

  return {
    token: patch.token?.trim() ? patch.token.trim() : undefined,
    clientId: patch.clientId?.trim() ? patch.clientId.trim() : undefined,
    guildId: patch.guildId === undefined ? undefined : patch.guildId.trim(),
    botName: patch.botName?.trim() ? patch.botName.trim() : undefined,
    botStatus: patch.botStatus,
    botActivityType: patch.botActivityType,
    botActivityText: patch.botActivityText?.trim() ? patch.botActivityText.trim() : undefined,
    geminiKey: patch.geminiKey?.trim() ? patch.geminiKey.trim() : undefined,
    geminiModel: patch.geminiModel?.trim() ? patch.geminiModel.trim() : undefined,
    databaseUrl: patch.databaseUrl?.trim() ? patch.databaseUrl.trim() : undefined,
    ytdlpPath: patch.ytdlpPath?.trim() ? patch.ytdlpPath.trim() : undefined,
    ffmpegPath: patch.ffmpegPath?.trim() ? patch.ffmpegPath.trim() : undefined,
    autoRegister: patch.autoRegister,
  };
}

async function statePayload(deps: DashboardDeps): Promise<Record<string, unknown>> {
  const config = deps.getConfig();
  let tools: ToolStatus;
  try {
    tools = await deps.tools();
  } catch {
    tools = { ok: false, missing: ['could not check tools'] };
  }

  // Never include DISCORD_TOKEN, GEMINI_API_KEY or any other secret here.
  return {
    configured: deps.isConfigured(),
    readonly: deps.readonly,
    runtime: deps.snapshot(),
    tools,
    logs: logBuffer.list(200),
    config: {
      clientId: config.DISCORD_CLIENT_ID,
      guildId: config.DISCORD_GUILD_ID ?? '',
      botName: config.BOT_NAME,
      botStatus: config.BOT_STATUS,
      botActivityType: config.BOT_ACTIVITY_TYPE,
      botActivityText: config.BOT_ACTIVITY_TEXT,
      geminiModel: config.GEMINI_MODEL,
      databaseUrl: config.DATABASE_URL,
      ytdlpPath: config.YTDLP_PATH,
      ffmpegPath: config.FFMPEG_PATH,
      autoRegister: config.AUTO_REGISTER_COMMANDS,
      hasToken: config.DISCORD_TOKEN.trim().length > 0,
      hasGemini: Boolean(config.GEMINI_API_KEY && config.GEMINI_API_KEY.trim().length > 0),
      dashboardHost: config.DASHBOARD_HOST,
      port: config.PORT,
    },
  };
}

function streamLogs(request: IncomingMessage, response: ServerResponse): void {
  response.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
  });
  response.write('retry: 3000\n\n');

  const unsubscribe = logBuffer.subscribe((entry) => {
    try {
      response.write(`event: log\ndata: ${JSON.stringify(entry)}\n\n`);
    } catch {
      // Serialisation issue: skip this frame rather than closing the stream.
    }
  });

  const heartbeat = setInterval(() => {
    try {
      response.write(': ping\n\n');
    } catch {
      // Closed.
    }
  }, 20_000);
  heartbeat.unref();

  const cleanup = () => {
    clearInterval(heartbeat);
    unsubscribe();
  };
  request.on('close', cleanup);
  response.on('close', cleanup);
  response.on('error', cleanup);

  log.debug('Log stream connected');
}

async function route(request: IncomingMessage, response: ServerResponse, deps: DashboardDeps): Promise<void> {
  const method = request.method ?? 'GET';
  const url = new URL(request.url ?? '/', 'http://localhost');
  const path = url.pathname;

  // Health endpoints stay open so uptime monitors and container probes work.
  if (path === '/health') {
    const snapshot = deps.snapshot();
    sendJson(response, snapshot.ready ? 200 : 503, {
      status: snapshot.ready ? 'ok' : deps.isConfigured() ? 'starting' : 'setup',
      uptimeSeconds: Math.floor(process.uptime()),
      guilds: snapshot.guilds,
      ping: snapshot.ping,
      configured: deps.isConfigured(),
    });
    return;
  }

  if (path === '/status') {
    const snapshot = deps.snapshot();
    sendJson(response, 200, {
      configured: deps.isConfigured(),
      readonly: deps.readonly,
      ready: snapshot.ready,
      running: snapshot.running,
      bot: snapshot.tag,
      guilds: snapshot.guilds,
      commands: snapshot.commands,
      memoryMb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
      uptimeSeconds: Math.floor(process.uptime()),
    });
    return;
  }

  if (!authorized(request, deps)) {
    response.writeHead(401, {
      'www-authenticate': 'Basic realm="Everything Discord Bot dashboard", charset="UTF-8"',
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
    });
    response.end('Authentication required.');
    return;
  }

  if (path === '/' || path === '/index.html') {
    if (method !== 'GET' && method !== 'HEAD') throw new HttpError(405, 'Method not allowed.');
    response.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
    });
    response.end(method === 'HEAD' ? undefined : DASHBOARD_HTML);
    return;
  }

  if (path === '/favicon.ico') {
    response.writeHead(204).end();
    return;
  }

  if (path === '/api/state' && method === 'GET') {
    sendJson(response, 200, await statePayload(deps));
    return;
  }

  if (path === '/api/logs' && method === 'GET') {
    sendJson(response, 200, { logs: logBuffer.list(200) });
    return;
  }

  if (path === '/api/logs/stream' && method === 'GET') {
    streamLogs(request, response);
    return;
  }

  if (path === '/api/config' && method === 'POST') {
    if (deps.readonly) throw new HttpError(403, 'This dashboard is read-only.');
    const patch = validatePatch(await readBody(request));
    const current = deps.getConfig();
    const nextToken = patch.token ?? (current.DISCORD_TOKEN.trim() || undefined);
    const nextClientId = patch.clientId ?? (current.DISCORD_CLIENT_ID.trim() || undefined);
    if (nextToken && !nextClientId) {
      throw new HttpError(400, 'Add the application (client) ID as well as the token.');
    }
    if (!nextToken && nextClientId) {
      throw new HttpError(400, 'Add the bot token as well as the application ID.');
    }
    try {
      await deps.saveConfig(patch);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The bot could not connect with those details.';
      throw new HttpError(400, `Configuration saved, but the bot could not connect: ${message}`);
    }
    log.info({ changed: Object.keys(patch).filter((key) => patch[key as keyof ConfigPatch] !== undefined) }, 'Configuration saved');
    sendJson(response, 200, { ok: true });
    return;
  }

  // Allowed in read-only mode: it diagnoses the bot and writes a report, it
  // does not change configuration or bot state. Cloud deployments rely on it.
  if (path === '/api/self-test' && method === 'POST') {
    const report = await deps.runSelfTest();
    sendJson(response, 200, {
      ok: report.ok,
      file: report.file,
      errors: report.errors.length,
      checks: report.checks.length,
      message: report.ok
        ? `Every check passed (${report.checks.length} checks). Report saved to ${report.file}`
        : `${report.errors.length} problem(s) found. Report saved to ${report.file}`,
    });
    return;
  }

  if (path.startsWith('/api/bot/') && method === 'POST') {
    if (deps.readonly) throw new HttpError(403, 'This dashboard is read-only.');
    const action = path.slice('/api/bot/'.length);
    try {
      if (action === 'start') await deps.startBot();
      else if (action === 'stop') await deps.stopBot();
      else if (action === 'restart') await deps.restartBot();
      else throw new HttpError(404, 'Unknown bot action.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The bot action failed.';
      throw new HttpError(400, message);
    }
    log.info({ action }, 'Bot action from dashboard');
    sendJson(response, 200, { ok: true, runtime: deps.snapshot() });
    return;
  }

  throw new HttpError(404, 'Not found.');
}

export function createDashboardServer(deps: DashboardDeps): Server {
  return createServer((request, response) => {
    void route(request, response, deps).catch((error: unknown) => {
      if (response.headersSent) {
        response.end();
        return;
      }
      if (error instanceof HttpError) {
        sendJson(response, error.status, { error: error.message });
        return;
      }
      log.error({ err: error, path: request.url }, 'Dashboard request failed');
      sendJson(response, 500, { error: 'The dashboard hit an unexpected error. Check the logs.' });
    });
  });
}

export function listenDashboard(server: Server, port: number, host: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const onError = (error: Error) => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.off('error', onError);
      const address = server.address();
      resolve(typeof address === 'object' && address ? address.port : port);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}
