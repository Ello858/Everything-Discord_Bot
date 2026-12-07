import './env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { startOfPeriod } from '../src/domain/time.js';

test('all-time starts at zero', () => {
  assert.equal(startOfPeriod('alltime', 'UTC', new Date('2026-12-07T15:00:00Z')), 0);
});

test('daily starts at UTC midnight', () => {
  assert.equal(startOfPeriod('daily', 'UTC', new Date('2026-12-07T15:30:00Z')), Date.UTC(2026, 11, 7));
});

test('weekly starts on Monday', () => {
  // 2026-12-09 is a Wednesday; the week begins Monday 2026-12-07.
  assert.equal(startOfPeriod('weekly', 'UTC', new Date('2026-12-09T12:00:00Z')), Date.UTC(2026, 11, 7));
});

test('monthly starts on the first of the month', () => {
  assert.equal(startOfPeriod('monthly', 'UTC', new Date('2026-12-24T12:00:00Z')), Date.UTC(2026, 11, 1));
});

test('daily respects the server timezone', () => {
  // 2026-12-07T02:00Z is 2026-12-06 21:00 in New York (UTC-5).
  const start = startOfPeriod('daily', 'America/New_York', new Date('2026-12-07T02:00:00Z'));
  assert.equal(start, Date.UTC(2026, 11, 6, 5, 0, 0));
});

test('an invalid timezone falls back to UTC', () => {
  assert.equal(
    startOfPeriod('daily', 'Not/AZone', new Date('2026-12-07T15:30:00Z')),
    Date.UTC(2026, 11, 7),
  );
});
