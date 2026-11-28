import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { CarrierService } from '../src/carrier/service.js';
import { buildDiscoveredDevices } from '../src/devices/index.js';
import { OVERVIEW_WIDGET, ZONE_WIDGET, createWidgets, refreshWidgets } from '../src/widgets.js';
import { normalizeConfig } from '../src/config.js';
import { zoneIds } from '../src/devices/zone.js';
import { createFakeClient, rawSystem } from './fixtures/carrier.js';

async function setup(t, systems) {
  const gladys = createFakeGladys();
  const client = createFakeClient(systems);
  const service = new CarrierService({ gladys, createClient: () => client });
  service.configure(normalizeConfig({ username: 'me', password: 'pw' }));
  await service.refresh();
  t.after(() => service.stop());
  return { gladys, client, service, widgets: createWidgets(service) };
}

const request = (settings = {}) => ({ settings, language: 'en', units: 'metric' });

function publishedFeatures(gladys, service) {
  return new Set(
    buildDiscoveredDevices(gladys, service.systems).flatMap((device) =>
      device.features.map((feature) => feature.external_id),
    ),
  );
}

test('the overview content is rendered exactly as sent', async (t) => {
  const { gladys, service, widgets } = await setup(t);
  const content = await widgets[OVERVIEW_WIDGET].get(gladys, request());
  assert.deepEqual(validateWidgetContent(content), []);
  const features = publishedFeatures(gladys, service);
  for (const component of content.components.filter((c) => c.device_feature)) {
    assert.ok(features.has(component.device_feature), component.device_feature);
  }
});

test('the overview stays within budget with many zones and two systems', async (t) => {
  const many = rawSystem({ serial: 'A' });
  for (let i = 4; i <= 8; i += 1) {
    many.status.zones.push({ ...many.status.zones[0], id: String(i) });
    many.config.zones.push({
      ...many.config.zones[0],
      id: String(i),
      name: `A very long zone name ${i}`,
    });
  }
  const { gladys, widgets } = await setup(t, [many, rawSystem({ serial: 'B' })]);
  const content = await widgets[OVERVIEW_WIDGET].get(gladys, request());
  assert.deepEqual(validateWidgetContent(content), []);
});

test('the overview explains an empty account', async (t) => {
  const { gladys, widgets } = await setup(t, []);
  const content = await widgets[OVERVIEW_WIDGET].get(gladys, request());
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components[0].type, 'text');
});

test('the overview buttons are handled and answer a short toast', async (t) => {
  const { gladys, client, widgets } = await setup(t);
  const content = await widgets[OVERVIEW_WIDGET].get(gladys, request());
  const buttons = content.components.filter((c) => c.type === 'button' && c.action);
  assert.equal(buttons.length, 2);
  for (const { action } of buttons) {
    const toast = await widgets[OVERVIEW_WIDGET].action(gladys, {
      actionKey: action.key,
      params: action.params ?? {},
      settings: {},
    });
    for (const lang of ['en', 'fr', 'de', 'es']) {
      assert.ok(toast[lang] && toast[lang].length <= 200, `${action.key}: ${lang}`);
    }
  }
  assert.deepEqual(client.calls, [['resumeSchedule', 'SN1234', '2']]);
  await assert.rejects(
    widgets[OVERVIEW_WIDGET].action(gladys, { actionKey: 'nope', params: {}, settings: {} }),
    /Unknown widget action/,
  );
});

test('the zone widget shows the chosen zone, its preset buttons bound to the zone', async (t) => {
  const { gladys, service, widgets } = await setup(t);
  const system = service.systems[0];
  const ids = zoneIds(gladys, system, system.zones[1]);
  const content = await widgets[ZONE_WIDGET].get(gladys, request({ zone: ids.device }));
  assert.deepEqual(validateWidgetContent(content), []);
  const features = publishedFeatures(gladys, service);
  for (const component of content.components.filter((c) => c.device_feature)) {
    assert.ok(features.has(component.device_feature), component.device_feature);
  }
  const buttons = content.components.filter((c) => c.type === 'button');
  assert.equal(buttons.length, 4);
  assert.ok(buttons.every((button) => button.device_feature === ids.feature('preset')));
});

test('the zone widget asks for a zone when none (or a system) is chosen', async (t) => {
  const { gladys, widgets } = await setup(t);
  for (const settings of [{}, { zone: 'ext:test-integration:system:SN1234' }]) {
    const content = await widgets[ZONE_WIDGET].get(gladys, request(settings));
    assert.deepEqual(validateWidgetContent(content), []);
    assert.equal(content.components[0].type, 'text');
  }
});

test('an offline system shows in the zone widget', async (t) => {
  const { gladys, service, widgets } = await setup(t, [
    rawSystem({ status: { isDisconnected: true } }),
  ]);
  const system = service.systems[0];
  const content = await widgets[ZONE_WIDGET].get(
    gladys,
    request({ zone: zoneIds(gladys, system, system.zones[0]).device }),
  );
  const status = content.components.find((c) => c.type === 'status');
  assert.equal(status.items[0].color, 'danger');
});

test('refreshWidgets nudges every widget', async (t) => {
  const { widgets } = await setup(t);
  const fresh = createFakeGladys();
  refreshWidgets(fresh, widgets);
  assert.deepEqual(fresh.fake.widgetRefreshes, Object.keys(widgets));
});
