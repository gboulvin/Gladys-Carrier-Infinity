import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { CarrierService, SCENE_TRIGGERS, CONFIRM_DELAY_MS } from '../src/carrier/service.js';
import { CarrierAuthError, CarrierApiError } from '../src/carrier/client.js';
import { normalizeConfig } from '../src/config.js';
import { ZONE_FEATURE, zoneIds } from '../src/devices/zone.js';
import { SYSTEM_FEATURE, systemIds } from '../src/devices/system.js';
import { AC_FAN_SPEED, THERMOSTAT_MODE, THERMOSTAT_PRESET } from '../src/carrier/mapping.js';
import { createFakeClient, rawSystem } from './fixtures/carrier.js';

const CREDENTIALS = { username: 'me@example.com', password: 'pw' };

async function setup(config = {}, systems) {
  const gladys = createFakeGladys();
  const client = createFakeClient(systems);
  const service = new CarrierService({ gladys, createClient: () => client });
  service.configure(normalizeConfig({ ...CREDENTIALS, ...config }));
  await service.refresh();
  return { gladys, client, service };
}

const zoneFeature = (service, zoneIndex, key) => {
  const system = service.systems[0];
  return zoneIds(service.gladys, system, system.zones[zoneIndex]).feature(key);
};

test('a refresh publishes the devices, the states and a connected status', async (t) => {
  const { gladys, service } = await setup();
  t.after(() => service.stop());
  assert.equal(gladys.fake.discoveredDevices.length, 3);
  assert.ok(gladys.fake.states.length > 10);
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.deepEqual(service.summary(), { systems: 1, zones: 2 });
});

test('an unchanged account publishes neither the devices nor the states again', async () => {
  const { gladys, service } = await setup();
  const states = gladys.fake.states.length;
  const discoveries = gladys.fake.requests.filter((r) => r.path.includes('discover')).length;
  await service.refresh();
  assert.equal(gladys.fake.states.length, states, 'only the changes are sent');
  assert.equal(gladys.fake.requests.filter((r) => r.path.includes('discover')).length, discoveries);
});

test('without credentials the user is asked for them, nothing is requested', async () => {
  const gladys = createFakeGladys();
  const client = createFakeClient();
  const service = new CarrierService({ gladys, createClient: () => client });
  service.configure(normalizeConfig());
  assert.deepEqual(await service.refresh(), []);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /email and password/);
  assert.ok(gladys.fake.connectionStatus.message.de);
  assert.ok(gladys.fake.connectionStatus.message.es);
});

test('refused credentials and network errors are reported differently', async () => {
  const { gladys, client, service } = await setup();
  client.failWith = new CarrierAuthError('refused');
  await assert.rejects(service.refresh(), CarrierAuthError);
  assert.match(gladys.fake.connectionStatus.message.en, /refused the email or password/);
  client.failWith = new CarrierApiError('down');
  await assert.rejects(service.refresh(), CarrierApiError);
  assert.match(gladys.fake.connectionStatus.message.en, /cannot be reached/);
  assert.equal(service.systems.length, 1, 'the last snapshot is kept');
});

test('scene triggers fire on transitions only, never on the first read', async () => {
  const { gladys, client, service } = await setup({ filter_threshold: 10 });
  assert.equal(gladys.fake.sceneEvents.length, 0, 'nothing fires at startup');

  const next = rawSystem({
    status: { isDisconnected: true, filtrlvl: '95' },
  });
  next.status.zones[0].zoneconditioning = 'idle';
  client.systems = [next];
  await service.refresh();

  const byKey = Object.fromEntries(gladys.fake.sceneEvents.map((e) => [e.key, e.data]));
  const system = service.systems[0];
  assert.deepEqual(byKey[SCENE_TRIGGERS.SYSTEM_CONNECTION_CHANGED], {
    device: systemIds(gladys, system).device,
    status: 'offline',
    system: 'Home',
  });
  assert.deepEqual(byKey[SCENE_TRIGGERS.FILTER_LIFE_LOW], {
    device: systemIds(gladys, system).device,
    remaining: 5,
    system: 'Home',
  });
  assert.deepEqual(byKey[SCENE_TRIGGERS.ZONE_CONDITIONING_CHANGED], {
    device: zoneIds(gladys, system, system.zones[0]).device,
    state: 'idle',
    zone: 'Living room',
    temperature: 69,
  });

  await service.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 3, 'an unchanged state fires nothing');
});

test('a heating set point holds the zone on Manual, cooling kept above it', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { gladys, client, service } = await setup();
  await service.setValue(zoneFeature(service, 0, ZONE_FEATURE.HEAT_SETPOINT), 84.6);
  assert.deepEqual(client.calls, [
    ['setActivity', 'SN1234', '1', 'manual', { heatSetpoint: 85, coolSetpoint: 87, fan: 'low' }],
    ['holdActivity', 'SN1234', '1', 'manual', null],
  ]);
  assert.equal(gladys.fake.lastState(zoneFeature(service, 0, ZONE_FEATURE.HEAT_SETPOINT)), 85);
  assert.equal(gladys.fake.lastState(zoneFeature(service, 0, ZONE_FEATURE.COOL_SETPOINT)), 87);

  // The change is confirmed by a re-read once Carrier applied it.
  let refreshed = false;
  service.refresh = async () => {
    refreshed = true;
  };
  t.mock.timers.tick(CONFIRM_DELAY_MS);
  assert.ok(refreshed);
});

test('a cooling set point lowers the heating one when needed', async (t) => {
  const { client, service } = await setup();
  t.after(() => service.stop());
  await service.setValue(zoneFeature(service, 0, ZONE_FEATURE.COOL_SETPOINT), 61);
  assert.deepEqual(client.calls[0][4], { heatSetpoint: 59, coolSetpoint: 61, fan: 'low' });
  service.stop();
});

test('the hold lasts until the next activity when configured so', async (t) => {
  const { client, service } = await setup({ hold_mode: 'next_activity' });
  t.after(() => service.stop());
  // The fixture clock is Monday 09:15: the next period starts at 17:00.
  await service.setValue(zoneFeature(service, 0, ZONE_FEATURE.PRESET), THERMOSTAT_PRESET.COMFORT);
  assert.deepEqual(client.calls, [['holdActivity', 'SN1234', '1', 'home', '17:00']]);
});

test('the preset, mode, fan and vacation features drive Carrier', async (t) => {
  const { gladys, client, service } = await setup();
  t.after(() => service.stop());
  await service.setValue(zoneFeature(service, 1, ZONE_FEATURE.PRESET), THERMOSTAT_PRESET.SCHEDULE);
  await service.setValue(zoneFeature(service, 0, ZONE_FEATURE.PRESET), THERMOSTAT_PRESET.NIGHT);
  await service.setValue(zoneFeature(service, 0, ZONE_FEATURE.MODE), THERMOSTAT_MODE.COOLING);
  await service.setValue(zoneFeature(service, 0, ZONE_FEATURE.FAN), AC_FAN_SPEED.HIGH);
  const vacation = systemIds(gladys, service.systems[0]).feature(SYSTEM_FEATURE.VACATION);
  await service.setValue(vacation, 1);
  assert.deepEqual(client.calls, [
    ['resumeSchedule', 'SN1234', '2'],
    ['holdActivity', 'SN1234', '1', 'sleep', null],
    ['setSystemMode', 'SN1234', 'cool'],
    ['setActivity', 'SN1234', '1', 'sleep', { fan: 'high' }],
    ['setVacation', 'SN1234', true],
  ]);
  assert.equal(gladys.fake.lastState(zoneFeature(service, 0, ZONE_FEATURE.PRESET)), 4);
  assert.equal(gladys.fake.lastState(zoneFeature(service, 1, ZONE_FEATURE.MODE)), 2);
  assert.equal(gladys.fake.lastState(vacation), 1);
});

test('the fake Gladys command path reaches the service', async (t) => {
  const { gladys, client, service } = await setup();
  t.after(() => service.stop());
  gladys.onSetValue((device, feature, value) => service.setValue(feature.external_id, value));
  const device = gladys.fake.discoveredDevices[1];
  const feature = device.features.find((f) => f.external_id.endsWith(':mode'));
  const ack = await gladys.fake.setValue(device, feature, THERMOSTAT_MODE.AUTO);
  assert.equal(ack.success, true);
  assert.deepEqual(client.calls, [['setSystemMode', 'SN1234', 'auto']]);
});

test('read-only features and unknown values are refused', async (t) => {
  const { service } = await setup();
  t.after(() => service.stop());
  await assert.rejects(
    service.setValue(zoneFeature(service, 0, ZONE_FEATURE.TEMPERATURE), 1),
    /read-only/,
  );
  await assert.rejects(
    service.setValue(zoneFeature(service, 0, ZONE_FEATURE.PRESET), THERMOSTAT_PRESET.ECO),
    /Unsupported thermostat preset/,
  );
  await assert.rejects(service.setValue('ext:test-integration:zone:nope:mode', 1), /Unknown/);
});

test('resumeAll clears every hold', async (t) => {
  const { client, service } = await setup();
  t.after(() => service.stop());
  assert.equal(await service.resumeAll(), 1);
  assert.deepEqual(client.calls, [['resumeSchedule', 'SN1234', '2']]);
  assert.equal(await service.resumeAll(), 0);
});

test('new credentials start a new session', async () => {
  const gladys = createFakeGladys();
  let created = 0;
  const service = new CarrierService({
    gladys,
    createClient: () => {
      created += 1;
      return createFakeClient();
    },
  });
  service.configure(normalizeConfig(CREDENTIALS));
  service.configure(normalizeConfig({ ...CREDENTIALS, poll_frequency: 300 }));
  assert.equal(created, 1, 'same credentials, same session');
  service.configure(normalizeConfig({ ...CREDENTIALS, password: 'new' }));
  assert.equal(created, 2);
});

test('the timer refreshes at the configured interval', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const { service } = await setup({ poll_frequency: 300 });
  let refreshes = 0;
  service.refresh = async () => {
    refreshes += 1;
  };
  service.start();
  t.mock.timers.tick(299_000);
  assert.equal(refreshes, 0);
  t.mock.timers.tick(1_000);
  assert.equal(refreshes, 1);
  service.stop();
});
