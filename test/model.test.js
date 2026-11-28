import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  conditioningState,
  nextActivityTime,
  parseSystem,
  roundSetpoint,
  systemClock,
  unwrap,
} from '../src/carrier/model.js';
import { rawSystem } from './fixtures/carrier.js';

test('unwrap tolerates the wrappers and the "None" of the Carrier payload', () => {
  assert.equal(unwrap({ _: '12' }), '12');
  assert.equal(unwrap('None'), null);
  assert.equal(unwrap(undefined), null);
  assert.equal(unwrap('on'), 'on');
});

test('parseSystem merges status and config, enabled zones only', () => {
  const system = parseSystem(rawSystem());
  assert.equal(system.serial, 'SN1234');
  assert.equal(system.unit, 'F');
  assert.equal(system.mode, 'heat');
  assert.equal(system.online, true);
  assert.equal(system.outdoorTemperature, 30);
  assert.equal(system.filterRemaining, 75, 'Carrier reports the used part');
  assert.equal(system.humidifierRemaining, 81);
  assert.equal(system.uvRemaining, null, 'no UV lamp installed');
  assert.deepEqual(
    system.zones.map((zone) => zone.name),
    ['Living room', 'Bedrooms'],
  );
  const [living, bedrooms] = system.zones;
  assert.equal(living.temperature, 69);
  assert.equal(living.conditioning, 'heating');
  assert.equal(living.hold, false);
  assert.equal(bedrooms.temperature, 71.5, 'a wrapped value is unwrapped');
  assert.equal(bedrooms.hold, true);
  assert.equal(bedrooms.holdActivity, 'manual');
  assert.equal(bedrooms.activities.manual.heatSetpoint, 71);
});

test('a disconnected system is offline', () => {
  assert.equal(parseSystem(rawSystem({ status: { isDisconnected: true } })).online, false);
});

test('conditioningState maps the Carrier conditioning values', () => {
  assert.equal(conditioningState('active_heat'), 'heating');
  assert.equal(conditioningState('prep_cool'), 'cooling');
  assert.equal(conditioningState('idle'), 'idle');
  assert.equal(conditioningState(undefined), 'idle');
});

test('systemClock reads the wall clock of the system', () => {
  // 2025-03-03 is a Monday.
  assert.deepEqual(systemClock('2025-03-03T09:15:30.556'), { day: 1, minutes: 555 });
  assert.equal(systemClock('garbage'), null);
});

test('nextActivityTime finds the next program period, tomorrow included', () => {
  const zone = parseSystem(rawSystem()).zones[0];
  assert.equal(nextActivityTime(zone, { day: 1, minutes: 9 * 60 }), '17:00');
  assert.equal(nextActivityTime(zone, { day: 1, minutes: 23 * 60 }), '06:30');
  assert.equal(nextActivityTime(zone, null), null);
});

test('roundSetpoint rounds to the Carrier step and bounds the value', () => {
  assert.equal(roundSetpoint(70.4, 'F'), 70);
  assert.equal(roundSetpoint(21.3, 'C'), 21.5);
  assert.equal(roundSetpoint(120, 'F'), 90);
  assert.equal(roundSetpoint(2, 'C'), 10);
});
