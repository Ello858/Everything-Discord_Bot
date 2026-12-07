import './env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeReply } from '../src/services/ai/chat.service.js';
import { needsAiReview } from '../src/domain/lexicon.js';
import { isAdministrator, isDj, isModerator } from '../src/services/permissions.service.js';
import { resolveSettings } from '../src/domain/settings.js';

test('chat replies never ping @everyone or @here', () => {
  const reply = sanitizeReply('hello @everyone and @here, big news');
  assert.ok(!/@everyone/.test(reply));
  assert.ok(!/@here/.test(reply));
  assert.ok(reply.includes('everyone'));
});

test('chat replies are capped at Discord-safe length', () => {
  const reply = sanitizeReply('x'.repeat(5000));
  assert.ok(reply.length <= 1900);
});

test('the AI prefilter only escalates suspicious or rule-matched messages', () => {
  assert.equal(needsAiReview('hello, how are you?', false, false), false);
  assert.equal(needsAiReview('hello bot', false, true), true);
  assert.equal(needsAiReview('free nitro here', false, false), true);
  assert.equal(needsAiReview('anything at all', true, false), true);
});

function fakeMember(options: {
  id?: string;
  owner?: boolean;
  permissions?: bigint[];
  roles?: string[];
  guildOwnerId?: string;
}): never {
  return {
    id: options.id ?? 'u1',
    guild: { ownerId: options.guildOwnerId ?? 'owner' },
    permissions: { has: (flag: bigint) => (options.permissions ?? []).includes(flag) },
    roles: { cache: (options.roles ?? []).map((id) => ({ id })) },
  } as never;
}

const ADMINISTRATOR = 8n;
const MANAGE_GUILD = 32n;
const BAN_MEMBERS = 4n;

test('the owner and administrators always have admin access', () => {
  const settings = resolveSettings(null);
  assert.equal(isAdministrator(fakeMember({ id: 'owner', guildOwnerId: 'owner' }), settings), true);
  assert.equal(isAdministrator(fakeMember({ permissions: [ADMINISTRATOR] }), settings), true);
  assert.equal(isAdministrator(fakeMember({ permissions: [MANAGE_GUILD] }), settings), true);
  assert.equal(isAdministrator(fakeMember({}), settings), false);
});

test('configured settings roles grant admin access', () => {
  const settings = resolveSettings({ permissions: { settingsRoleIds: ['staff'] } });
  assert.equal(isAdministrator(fakeMember({ roles: ['staff'] }), settings), true);
});

test('moderator permissions are recognised, ordinary members are not', () => {
  const settings = resolveSettings(null);
  assert.equal(isModerator(fakeMember({ permissions: [BAN_MEMBERS] }), settings), true);
  assert.equal(isModerator(fakeMember({}), settings), false);
});

test('DJ access defaults to everyone, then to configured roles', () => {
  const open = resolveSettings(null);
  assert.equal(isDj(fakeMember({}), open), true);
  const restricted = resolveSettings({ music: { djRoleIds: ['dj'] } });
  assert.equal(isDj(fakeMember({}), restricted), false);
  assert.equal(isDj(fakeMember({ roles: ['dj'] }), restricted), true);
});
