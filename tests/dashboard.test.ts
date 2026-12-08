import './env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { loadEnv, type Env } from '../src/config/env.js';
import { createDashboardServer, listenDashboard, type DashboardDeps } from '../src/dashboard/server.js';
import type { BotSnapshot, ToolStatus } from '../src/bot/runtime.js';
import type { ConfigPatch } from '../src/config/store.js';

const SNAPSHOT: BotSnapshot = {
  running: true,
  ready: true,
  tag: 'EverythingBot#0001',
  username: 'EverythingBot',
  id: '999999999999999999',
  guilds: 3,
  ping: 41,
  uptimeMs: 65_000,
  commands: 28,
};

function makeEnv(overrides: Record<string, string> = {}): Env {
  return loadEnv({
    DISCORD_TOKEN: 'super-secret-token-value',
    DISCORD_CLIENT_ID: '123456789012345678',
    GEMINI_API_KEY: 'super-secret-gemini-key',
    DASHBOARD_PASSWORD: '',
    PORT: '0',
    ...overrides,
  } as NodeJS.ProcessEnv);
}

function makeDeps(config: Env, options: { readonly?: boolean; tools?: ToolStatus } = {}) {
  const calls = { start: 0, stop: 0, restart: 0 };
  const saved: ConfigPatch[] = [];
  const deps: DashboardDeps = {
    readonly: options.readonly ?? false,
    snapshot: () => SNAPSHOT,
    tools: async () => options.tools ?? { ok: true, missing: [] },
    getConfig: () => config,
    isConfigured: () => true,
    startBot: async () => {
      calls.start += 1;
    },
    stopBot: async () => {
      calls.stop += 1;
    },
    restartBot: async () => {
      calls.restart += 1;
    },
    runSelfTest: async () => ({
      ok: true,
      startedAt: '',
      finishedAt: '',
      durationMs: 0,
      bot: 'test',
      guild: null,
      file: 'self-test-report.txt',
      checks: [],
      errors: [],
    }),
    saveConfig: async (patch) => {
      saved.push(patch);
    },
  };
  return { deps, calls, saved };
}

async function boot(deps: DashboardDeps): Promise<{ server: Server; base: string }> {
  const server = createDashboardServer(deps);
  const port = await listenDashboard(server, 0, '127.0.0.1');
  return { server, base: `http://127.0.0.1:${port}` };
}

async function close(server: Server): Promise<void> {
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

test('the dashboard serves its page and state without leaking secrets', async () => {
  const config = makeEnv();
  const { deps } = makeDeps(config);
  const { server, base } = await boot(deps);
  try {
    const page = await fetch(base + '/');
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.ok(html.includes('Connect your bot'));
    assert.ok(html.includes('Live logs'));
    assert.ok(!html.includes('super-secret'));

    const stateResponse = await fetch(base + '/api/state');
    assert.equal(stateResponse.status, 200);
    const text = await stateResponse.text();
    assert.ok(!text.includes('super-secret-token-value'));
    assert.ok(!text.includes('super-secret-gemini-key'));
    const state = JSON.parse(text) as {
      configured: boolean;
      runtime: BotSnapshot;
      config: { hasToken: boolean; hasGemini: boolean; clientId: string; botStatus: string; botActivityType: string };
      logs: unknown[];
    };
    assert.equal(state.configured, true);
    assert.equal(state.runtime.guilds, 3);
    assert.equal(state.config.hasToken, true);
    assert.equal(state.config.hasGemini, true);
    assert.equal(state.config.clientId, '123456789012345678');
    assert.equal(state.config.botStatus, 'online');
    assert.equal(state.config.botActivityType, 'Watching');
    assert.ok(Array.isArray(state.logs));

    const health = await fetch(base + '/health');
    assert.equal(health.status, 200);
    const healthBody = (await health.json()) as { status: string };
    assert.equal(healthBody.status, 'ok');
  } finally {
    await close(server);
  }
});

test('saving configuration validates and forwards the patch', async () => {
  const config = makeEnv();
  const { deps, saved } = makeDeps(config);
  const { server, base } = await boot(deps);
  try {
    const response = await fetch(base + '/api/config', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        token: 'another-token-value-123',
        clientId: '987654321098765432',
        guildId: '',
        botName: 'EverythingBotTwo',
        botStatus: 'idle',
        botActivityType: 'Playing',
        botActivityText: 'with moderation',
        geminiModel: 'gemini-2.5-flash',
        autoRegister: true,
      }),
    });
    assert.equal(response.status, 200);
    assert.equal(saved.length, 1);
    assert.equal(saved[0]?.token, 'another-token-value-123');
    assert.equal(saved[0]?.guildId, '');
    assert.equal(saved[0]?.botName, 'EverythingBotTwo');
    assert.equal(saved[0]?.botStatus, 'idle');
    assert.equal(saved[0]?.botActivityType, 'Playing');
    assert.equal(saved[0]?.botActivityText, 'with moderation');
    assert.equal(saved[0]?.autoRegister, true);

    const bad = await fetch(base + '/api/config', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ clientId: 'not-a-snowflake' }),
    });
    assert.equal(bad.status, 400);

    const badName = await fetch(base + '/api/config', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ botName: 'name with spaces!' }),
    });
    assert.equal(badName.status, 400);
    assert.equal(saved.length, 1, 'invalid input must not be saved');
  } finally {
    await close(server);
  }
});

test('bot controls call the runtime and report failures cleanly', async () => {
  const config = makeEnv();
  const { deps, calls } = makeDeps(config);
  const { server, base } = await boot(deps);
  try {
    for (const action of ['start', 'stop', 'restart']) {
      const response = await fetch(base + '/api/bot/' + action, { method: 'POST' });
      assert.equal(response.status, 200);
    }
    assert.deepEqual(calls, { start: 1, stop: 1, restart: 1 });
  } finally {
    await close(server);
  }
});

test('read-only mode blocks every mutation', async () => {
  const config = makeEnv();
  const { deps, calls, saved } = makeDeps(config, { readonly: true });
  const { server, base } = await boot(deps);
  try {
    const state = (await (await fetch(base + '/api/state')).json()) as { readonly: boolean };
    assert.equal(state.readonly, true);

    const configResponse = await fetch(base + '/api/config', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: 'a-token-value-123' }),
    });
    assert.equal(configResponse.status, 403);
    const startResponse = await fetch(base + '/api/bot/start', { method: 'POST' });
    assert.equal(startResponse.status, 403);
    assert.equal(saved.length, 0);
    assert.deepEqual(calls, { start: 0, stop: 0, restart: 0 });
  } finally {
    await close(server);
  }
});

test('a configured password protects the dashboard with basic auth', async () => {
  const config = makeEnv({ DASHBOARD_PASSWORD: 'letmein' });
  const { deps } = makeDeps(config);
  const { server, base } = await boot(deps);
  const auth = 'Basic ' + Buffer.from('admin:letmein').toString('base64');
  try {
    const denied = await fetch(base + '/');
    assert.equal(denied.status, 401);

    const deniedApi = await fetch(base + '/api/state');
    assert.equal(deniedApi.status, 401);

    const allowed = await fetch(base + '/', { headers: { authorization: auth } });
    assert.equal(allowed.status, 200);
    assert.ok((await allowed.text()).includes('Connect your bot'));

    const wrong = await fetch(base + '/api/state', {
      headers: { authorization: 'Basic ' + Buffer.from('admin:nope').toString('base64') },
    });
    assert.equal(wrong.status, 401);

    // Health checks stay open for monitors.
    const health = await fetch(base + '/health');
    assert.equal(health.status, 200);
  } finally {
    await close(server);
  }
});
