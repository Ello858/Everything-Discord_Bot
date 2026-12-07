import './env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hasGeminiKey, isConfigured, loadEnv } from '../src/config/env.js';
import { patchToEnv, saveEnvFile } from '../src/config/store.js';
import { presenceFor } from '../src/bot/presence.js';

test('the dashboard can boot without Discord credentials', () => {
  const config = loadEnv({} as NodeJS.ProcessEnv);
  assert.equal(isConfigured(config), false);
  assert.equal(config.DISCORD_TOKEN, '');
  assert.equal(config.PORT, 3000);
  assert.equal(config.DASHBOARD_HOST, '127.0.0.1');
  assert.equal(config.DASHBOARD_READONLY, false);
  assert.equal(hasGeminiKey(config), false);
});

test('a token and client id make the bot configured', () => {
  const config = loadEnv({
    DISCORD_TOKEN: 'valid-looking-token-123',
    DISCORD_CLIENT_ID: '123456789012345678',
    GEMINI_API_KEY: 'gemini-key',
  } as NodeJS.ProcessEnv);
  assert.equal(isConfigured(config), true);
  assert.equal(hasGeminiKey(config), true);
});

test('a short token is rejected by the configured check', () => {
  const config = loadEnv({ DISCORD_TOKEN: 'short', DISCORD_CLIENT_ID: '123456789012345678' } as NodeJS.ProcessEnv);
  assert.equal(isConfigured(config), false);
});

test('saving config updates .env atomically and preserves unrelated lines', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'everything-discord-bot-config-'));
  const file = join(dir, '.env');
  try {
    await writeFile(
      file,
      ['# my own comment', 'DISCORD_TOKEN=old-token-value', 'LOG_LEVEL=debug', 'UNRELATED=keep-me', ''].join('\n'),
      'utf8',
    );
    const changed = await saveEnvFile(
      {
        token: 'new-token-value-123',
        clientId: '123456789012345678',
        guildId: '',
        geminiKey: 'new-gemini-key',
        autoRegister: true,
      },
      file,
    );
    const text = await readFile(file, 'utf8');
    const mode = (await stat(file)).mode & 0o777;

    assert.ok(text.includes('# my own comment'));
    assert.ok(text.includes('UNRELATED=keep-me'));
    assert.ok(text.includes('"new-token-value-123"'));
    assert.ok(text.includes('DISCORD_CLIENT_ID="123456789012345678"'));
    assert.ok(text.includes('DISCORD_GUILD_ID=""'));
    assert.ok(text.includes('AUTO_REGISTER_COMMANDS="true"'));
    assert.ok(!text.includes('old-token-value'));
    assert.equal(mode, 0o600);
    assert.deepEqual(changed.sort(), [
      'AUTO_REGISTER_COMMANDS',
      'DISCORD_CLIENT_ID',
      'DISCORD_GUILD_ID',
      'DISCORD_TOKEN',
      'GEMINI_API_KEY',
    ]);
    assert.equal(process.env.DISCORD_TOKEN, 'new-token-value-123');
  } finally {
    delete process.env.DISCORD_TOKEN;
    delete process.env.DISCORD_CLIENT_ID;
    delete process.env.DISCORD_GUILD_ID;
    delete process.env.GEMINI_API_KEY;
    delete process.env.AUTO_REGISTER_COMMANDS;
    await rm(dir, { recursive: true, force: true });
  }
});

test('identity settings map to env and drive the Discord presence', () => {
  const entries = patchToEnv({
    botName: 'EverythingBotTwo',
    botStatus: 'idle',
    botActivityType: 'Listening',
    botActivityText: 'to the community',
  });
  assert.deepEqual(
    entries.map((entry) => entry.key),
    ['BOT_NAME', 'BOT_STATUS', 'BOT_ACTIVITY_TYPE', 'BOT_ACTIVITY_TEXT'],
  );

  const config = loadEnv({
    BOT_STATUS: 'dnd',
    BOT_ACTIVITY_TYPE: 'Playing',
    BOT_ACTIVITY_TEXT: 'with fire',
  } as NodeJS.ProcessEnv);
  const presence = presenceFor(config);
  assert.equal(presence.status, 'dnd');
  assert.equal(presence.activities[0]?.name, 'with fire');
});


test('empty patches never write the env file', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'everything-discord-bot-config-'));
  try {
    const changed = await saveEnvFile({}, join(dir, '.env'));
    assert.deepEqual(changed, []);
    await assert.rejects(stat(join(dir, '.env')));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
