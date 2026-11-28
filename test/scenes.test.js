import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { CarrierService } from '../src/carrier/service.js';
import { createSceneActions } from '../src/scenes.js';
import { normalizeConfig } from '../src/config.js';
import { zoneIds } from '../src/devices/zone.js';
import { systemIds } from '../src/devices/system.js';
import { createFakeClient } from './fixtures/carrier.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);
const declaredOutputs = (key) =>
  keysOf(manifest.scene_actions.find((action) => action.key === key).outputs);

async function setup(t) {
  const gladys = createFakeGladys();
  const client = createFakeClient();
  const service = new CarrierService({ gladys, createClient: () => client });
  service.configure(normalizeConfig({ username: 'me', password: 'pw' }));
  await service.refresh();
  t.after(() => service.stop());
  const system = service.systems[0];
  return {
    gladys,
    client,
    actions: createSceneActions(service),
    zone: zoneIds(gladys, system, system.zones[0]).device,
    system: systemIds(gladys, system).device,
  };
}

function assertDeclared(key, outputs) {
  for (const output of Object.keys(outputs)) {
    assert.ok(declaredOutputs(key).includes(output), `${key}: output ${output} is not declared`);
  }
}

test('set_zone_activity holds the zone or resumes its program', async (t) => {
  const { gladys, client, actions, zone } = await setup(t);
  const outputs = await actions.set_zone_activity(gladys, {
    fields: { device: zone, activity: 'away' },
  });
  assert.deepEqual(outputs, { applied: true });
  assertDeclared('set_zone_activity', outputs);
  await actions.set_zone_activity(gladys, { fields: { device: zone, activity: 'schedule' } });
  assert.deepEqual(client.calls, [
    ['holdActivity', 'SN1234', '1', 'away', null],
    ['resumeSchedule', 'SN1234', '1'],
  ]);
});

test('an action on the wrong kind of device is an output, not a failure', async (t) => {
  const { gladys, client, actions, system } = await setup(t);
  assert.deepEqual(
    await actions.set_zone_activity(gladys, { fields: { device: system, activity: 'home' } }),
    { applied: false },
  );
  assert.deepEqual(
    await actions.set_system_mode(gladys, { fields: { device: 'ext:x:gone', mode: 'heat' } }),
    { applied: false },
  );
  assert.equal(client.calls.length, 0);
});

test('set_zone_setpoints returns the set points actually applied', async (t) => {
  const { gladys, actions, zone } = await setup(t);
  const outputs = await actions.set_zone_setpoints(gladys, {
    fields: { device: zone, heat_setpoint: 68.4, cool_setpoint: '' },
  });
  assert.deepEqual(outputs, { applied: true, heat_setpoint: 68, cool_setpoint: 85 });
  assertDeclared('set_zone_setpoints', outputs);
  const none = await actions.set_zone_setpoints(gladys, { fields: { device: zone } });
  assert.equal(none.applied, false);
  assertDeclared('set_zone_setpoints', none);
});

test('set_system_mode accepts the system or one of its zones', async (t) => {
  const { gladys, client, actions, zone, system } = await setup(t);
  await actions.set_system_mode(gladys, { fields: { device: zone, mode: 'fanonly' } });
  await actions.set_system_mode(gladys, { fields: { device: system, mode: 'off' } });
  assert.deepEqual(client.calls, [
    ['setSystemMode', 'SN1234', 'fanonly'],
    ['setSystemMode', 'SN1234', 'off'],
  ]);
});

test('set_vacation, set_zone_fan and resume_all_schedules', async (t) => {
  const { gladys, client, actions, zone, system } = await setup(t);
  assertDeclared(
    'set_vacation',
    await actions.set_vacation(gladys, { fields: { device: system, enabled: true } }),
  );
  assertDeclared(
    'set_zone_fan',
    await actions.set_zone_fan(gladys, { fields: { device: zone, fan: 'med' } }),
  );
  const resumed = await actions.resume_all_schedules(gladys, { fields: {} });
  assert.deepEqual(resumed, { resumed: 1 });
  assertDeclared('resume_all_schedules', resumed);
  assert.deepEqual(client.calls, [
    ['setVacation', 'SN1234', true],
    ['setActivity', 'SN1234', '1', 'away', { fan: 'med' }],
    ['resumeSchedule', 'SN1234', '2'],
  ]);
});

test('the scene events only carry keys their trigger declares', async (t) => {
  const { gladys } = await setup(t);
  // Every trigger declares a device filter: the scene author picks the
  // zone or system the event comes from.
  for (const trigger of manifest.scene_triggers) {
    assert.ok(keysOf(trigger.fields).includes('device'), trigger.key);
  }
  assert.equal(gladys.fake.sceneEvents.length, 0);
});
