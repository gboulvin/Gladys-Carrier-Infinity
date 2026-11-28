import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG, HOLD_MODES } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig keeps user values and trims the email', () => {
  const config = normalizeConfig({
    username: '  me@example.com ',
    password: 'secret',
    hold_mode: HOLD_MODES.NEXT_ACTIVITY,
  });
  assert.equal(config.username, 'me@example.com');
  assert.equal(config.password, 'secret');
  assert.equal(config.hold_mode, 'next_activity');
});

test('normalizeConfig coerces and bounds the numbers coming from a form', () => {
  const config = normalizeConfig({ poll_frequency: '600', filter_threshold: '15' });
  assert.equal(config.poll_frequency, 600);
  assert.equal(config.filter_threshold, 15);
  assert.equal(normalizeConfig({ poll_frequency: 5 }).poll_frequency, 60, 'one minute minimum');
  assert.equal(normalizeConfig({ poll_frequency: 'x' }).poll_frequency, 120);
});

test('an unknown hold mode falls back to the default', () => {
  assert.equal(normalizeConfig({ hold_mode: 'forever' }).hold_mode, HOLD_MODES.INDEFINITE);
});
