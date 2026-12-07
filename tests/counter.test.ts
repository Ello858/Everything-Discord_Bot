import './env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../src/db/index.js';
import { CounterRepository } from '../src/db/repositories/counter.repo.js';
import { WordsRepository } from '../src/db/repositories/words.repo.js';
import { ChatRepository } from '../src/db/repositories/chat.repo.js';
import { SettingsRepository } from '../src/db/repositories/settings.repo.js';
import { SettingsService } from '../src/services/settings.service.js';
import { LoggingService } from '../src/services/logging.service.js';
import { CounterService } from '../src/services/counter/counter.service.js';
import { resolveSettings } from '../src/domain/settings.js';

function harness() {
  const db = openDatabase(':memory:');
  const settingsRepo = new SettingsRepository(db);
  const settings = new SettingsService(settingsRepo);
  const words = new WordsRepository(db);
  const counterRepo = new CounterRepository(db);
  const chat = new ChatRepository(db);
  const logs = new LoggingService({ channels: { fetch: async () => null } } as never, settings);
  const service = new CounterService({
    client: {} as never,
    settings,
    words,
    counter: counterRepo,
    chat,
    logs,
  });
  settings.save('g1', resolveSettings({ counter: { milestoneAnnouncements: false } }));
  return { db, settings, words, counterRepo, service };
}

let messageId = 0;
function fakeMessage(content: string, userId = 'u1') {
  const guild = { id: 'g1', channels: { cache: new Map(), fetch: async () => null } };
  const member = { id: userId, roles: { cache: [] } };
  return {
    inGuild: () => true,
    guild,
    member,
    content,
    id: `m${++messageId}`,
    channelId: 'c1',
    createdTimestamp: Date.now(),
    author: { id: userId, bot: false },
  } as never;
}

test('counts every occurrence of a tracked word', async () => {
  const { service, counterRepo } = harness();
  const added = await service.handleMessage(fakeMessage('fuck shit'));
  assert.equal(added, 2);
  assert.equal(counterRepo.total('g1'), 2);
});

test('the same message is never double counted', async () => {
  const { service, counterRepo } = harness();
  const message = fakeMessage('fuck');
  assert.equal(await service.handleMessage(message), 1);
  assert.equal(await service.handleMessage(message), 0);
  assert.equal(counterRepo.total('g1'), 1);
});

test('repeated words in one message are counted separately', async () => {
  const { service, counterRepo } = harness();
  assert.equal(await service.handleMessage(fakeMessage('fuck fuck fuck')), 3);
  assert.equal(counterRepo.total('g1'), 3);
});

test('quoted text is ignored when the option is on', async () => {
  const { service, counterRepo } = harness();
  assert.equal(await service.handleMessage(fakeMessage('"fuck" is a bad word')), 0);
  assert.equal(counterRepo.total('g1'), 0);
});

test('quoted text is counted when the option is off', async () => {
  const { service, settings } = harness();
  settings.set('g1', 'counter.ignoreQuotedText', false);
  assert.equal(await service.handleMessage(fakeMessage('"fuck" is a bad word')), 1);
});

test('counting is independent of moderation and word detection', async () => {
  const { service, settings, counterRepo } = harness();
  settings.set('g1', 'moderation.ai.enabled', false);
  settings.set('g1', 'moderation.traditional.enabled', false);
  settings.set('g1', 'words.detectionEnabled', false);
  assert.equal(await service.handleMessage(fakeMessage('fuck')), 1);
  assert.equal(counterRepo.total('g1'), 1);
});

test('turning the counter off stops all counting', async () => {
  const { service, settings } = harness();
  settings.set('g1', 'counter.enabled', false);
  assert.equal(await service.handleMessage(fakeMessage('fuck fuck')), 0);
});

test('counter categories are independently switchable', async () => {
  const { service, settings } = harness();
  settings.set('g1', 'counter.categories.general.enabled', false);
  assert.equal(await service.handleMessage(fakeMessage('fuck')), 0);
  assert.equal(await service.handleMessage(fakeMessage('motherfucker')), 1);
});

test('the allowlist suppresses counting', async () => {
  const { service, words } = harness();
  words.addAllow('g1', 'fuck');
  assert.equal(await service.handleMessage(fakeMessage('fuck')), 0);
  assert.equal(await service.handleMessage(fakeMessage('shit')), 1);
});

test('per-user and server statistics reflect real data', async () => {
  const { service, counterRepo } = harness();
  await service.handleMessage(fakeMessage('fuck shit', 'u1'));
  await service.handleMessage(fakeMessage('fuck', 'u2'));
  const leaderboard = service.leaderboard('g1', 'alltime', 'UTC');
  assert.equal(leaderboard[0]?.userId, 'u1');
  assert.equal(leaderboard[0]?.count, 2);
  assert.equal(counterRepo.total('g1'), 3);
});

test('edits replace the previous count instead of adding to it', async () => {
  const { service, counterRepo } = harness();
  const message = fakeMessage('fuck fuck');
  await service.handleMessage(message);
  (message as unknown as { content: string }).content = 'shit';
  const added = await service.handleMessageUpdate(message);
  assert.equal(added, 1);
  assert.equal(counterRepo.total('g1'), 1);
});
