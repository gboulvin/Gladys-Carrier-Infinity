import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices, buildStates, resolveTarget } from '../src/devices/index.js';
import { parseSystem } from '../src/carrier/model.js';
import { ZONE_FEATURE, zoneIds } from '../src/devices/zone.js';
import { SYSTEM_FEATURE, systemIds } from '../src/devices/system.js';
import { THERMOSTAT_MODE, THERMOSTAT_PRESET } from '../src/carrier/mapping.js';
import { rawSystem } from './fixtures/carrier.js';

const gladys = createFakeGladys();
const systems = [parseSystem(rawSystem())];

test('one system device plus one device per enabled zone', () => {
  const devices = buildDiscoveredDevices(gladys, systems);
  assert.equal(devices.length, 3);
  assert.deepEqual(
    devices.map((device) => device.name),
    ['Home - System', 'Home - Living room', 'Home - Bedrooms'],
  );
});

test('Gladys accepts the discovery payload', async () => {
  const fresh = createFakeGladys();
  await fresh.publishDiscoveredDevices(buildDiscoveredDevices(fresh, systems));
  assert.equal(fresh.fake.discoveredDevices.length, 3);
});

test('every feature carries the columns Gladys needs to create it', () => {
  for (const device of buildDiscoveredDevices(gladys, systems)) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name}`;
      assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min`);
      assert.ok(Number.isFinite(feature.max), `${where}: max`);
      assert.ok(feature.min <= feature.max, `${where}: min <= max`);
      assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
    }
  }
});

test('the devices are not polled by Gladys: the integration refreshes the account itself', () => {
  for (const device of buildDiscoveredDevices(gladys, systems)) {
    assert.equal(device.poll_frequency, undefined, device.name);
  }
});

test('external ids are unique and stable', () => {
  const devices = buildDiscoveredDevices(gladys, systems);
  const ids = devices.flatMap((device) => [
    device.external_id,
    ...device.features.map((feature) => feature.external_id),
  ]);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(devices[1].external_id, 'ext:test-integration:zone:SN1234-1');
});

test('the optional consumables only show up when installed', () => {
  const [system] = systems;
  const features = buildDiscoveredDevices(gladys, systems)[0].features.map((f) => f.external_id);
  const ids = systemIds(gladys, system);
  assert.ok(features.includes(ids.feature(SYSTEM_FEATURE.HUMIDIFIER)));
  assert.ok(!features.includes(ids.feature(SYSTEM_FEATURE.UV_LAMP)));
});

test('Celsius systems publish Celsius features', () => {
  const celsius = [parseSystem(rawSystem({ config: { cfgem: 'C' } }))];
  const zone = buildDiscoveredDevices(gladys, celsius)[1];
  const heat = zone.features.find((f) => f.external_id.endsWith(ZONE_FEATURE.HEAT_SETPOINT));
  assert.equal(heat.unit, 'celsius');
  assert.equal(heat.max, 32);
});

test('the states follow the snapshot', async () => {
  const fresh = createFakeGladys();
  await fresh.publishStates(buildStates(fresh, systems));
  const [system] = systems;
  const [living, bedrooms] = system.zones;
  const living_ = zoneIds(fresh, system, living);
  const bedrooms_ = zoneIds(fresh, system, bedrooms);
  assert.equal(fresh.fake.lastState(living_.feature(ZONE_FEATURE.TEMPERATURE)), 69);
  assert.equal(fresh.fake.lastState(living_.feature(ZONE_FEATURE.MODE)), THERMOSTAT_MODE.HEATING);
  assert.equal(fresh.fake.lastState(living_.feature(ZONE_FEATURE.OPERATING_STATE)), 1);
  assert.equal(
    fresh.fake.lastState(living_.feature(ZONE_FEATURE.PRESET)),
    THERMOSTAT_PRESET.SCHEDULE,
  );
  assert.equal(
    fresh.fake.lastState(bedrooms_.feature(ZONE_FEATURE.PRESET)),
    undefined,
    'a Manual hold has no Gladys preset',
  );
  const sys = systemIds(fresh, system);
  assert.equal(fresh.fake.lastState(sys.feature(SYSTEM_FEATURE.FILTER)), 75);
  assert.equal(fresh.fake.lastState(sys.feature(SYSTEM_FEATURE.VACATION)), 0);
});

test('resolveTarget routes a device or feature external id to its system and zone', () => {
  const [system] = systems;
  const zone = system.zones[1];
  const ids = zoneIds(gladys, system, zone);
  assert.deepEqual(resolveTarget(gladys, systems, ids.device), {
    kind: 'zone',
    system,
    zone,
    featureKey: undefined,
  });
  const feature = resolveTarget(gladys, systems, ids.feature(ZONE_FEATURE.FAN));
  assert.equal(feature.featureKey, ZONE_FEATURE.FAN);
  const sys = resolveTarget(gladys, systems, systemIds(gladys, system).device);
  assert.equal(sys.kind, 'system');
  assert.equal(resolveTarget(gladys, systems, 'ext:test-integration:zone:unknown'), null);
  assert.equal(resolveTarget(gladys, systems, undefined), null);
});
