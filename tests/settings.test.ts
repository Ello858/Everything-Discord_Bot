import './env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  FEATURE_TOGGLES,
  getSetting,
  resolveSettings,
  setSetting,
} from '../src/domain/settings.js';

test('defaults are a fresh object every time', () => {
  const first = DEFAULT_SETTINGS();
  const second = DEFAULT_SETTINGS();
  first.counter.enabled = false;
  assert.equal(second.counter.enabled, true);
});

test('stored settings deep-merge over defaults, keeping new keys', () => {
  const merged = resolveSettings({ counter: { enabled: false } });
  assert.equal(merged.counter.enabled, false);
  assert.equal(merged.counter.leaderboards, true);
  assert.equal(merged.moderation.traditional.enabled, true);
  assert.equal(merged.ai.chatEnabled, true);
});

test('switching one feature never changes another', () => {
  const base = DEFAULT_SETTINGS();
  const off = setSetting(base, 'counter.enabled', false);
  assert.equal(off.counter.enabled, false);
  assert.equal(off.moderation.ai.enabled, true);
  assert.equal(off.words.detectionEnabled, true);
  assert.equal(off.ai.chatEnabled, true);
  assert.equal(off.music.enabled, true);
  assert.equal(base.counter.enabled, true, 'the original object must not mutate');
});

test('moderation category switches are independent', () => {
  const settings = setSetting(DEFAULT_SETTINGS(), 'moderation.ai.categories.racism.enabled', false);
  assert.equal(settings.moderation.ai.categories.racism.enabled, false);
  assert.equal(settings.moderation.ai.categories.general_profanity.enabled, true);
  assert.equal(settings.moderation.ai.enabled, true);
});

test('counter category switches do not touch moderation categories', () => {
  const settings = setSetting(DEFAULT_SETTINGS(), 'counter.categories.slurs.enabled', false);
  assert.equal(settings.counter.categories.slurs.enabled, false);
  assert.equal(settings.moderation.ai.categories.racial_slurs.enabled, true);
});

test('dot paths read and write nested values', () => {
  const settings = setSetting(DEFAULT_SETTINGS(), 'ai.personality', 'dry and sarcastic');
  assert.equal(getSetting(settings, 'ai.personality'), 'dry and sarcastic');
  assert.equal(getSetting(settings, 'ai.memoryLimit'), 20);
});

test('every advertised toggle points at a real boolean setting', () => {
  const settings = DEFAULT_SETTINGS();
  for (const toggle of FEATURE_TOGGLES) {
    const value = getSetting(settings, toggle.path);
    assert.equal(typeof value, 'boolean', `${toggle.path} should be a boolean`);
  }
});

test('invalid stored values fall back to safe defaults', () => {
  const merged = resolveSettings({
    counter: { enabled: 'not-a-boolean' },
    moderation: { ai: { minConfidence: 'abc' } },
  });
  assert.equal(merged.counter.enabled, true);
  assert.equal(merged.moderation.ai.minConfidence, 0.7);
});
