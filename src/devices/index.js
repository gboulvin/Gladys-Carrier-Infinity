// -----------------------------------------------------------------------------
// Device registry.
//
// Unlike a fixed catalog, the devices of this integration come from the
// Carrier account: one SYSTEM device per Carrier system (src/devices/system.js)
// and one ZONE device per enabled zone (src/devices/zone.js). This module turns
// the snapshot of the account (src/carrier/model.js) into the discovery
// payload and the states, and routes an external_id back to its system/zone.
// -----------------------------------------------------------------------------

import { buildSystemDevice, systemIds, systemStates } from './system.js';
import { buildZoneDevice, zoneIds, zoneStates } from './zone.js';

/** Discovery payload: every system and its zones. */
export function buildDiscoveredDevices(gladys, systems) {
  return systems.flatMap((system) => [
    buildSystemDevice(gladys, system),
    ...system.zones.map((zone) => buildZoneDevice(gladys, system, zone)),
  ]);
}

/** Every state of the account, for publishChangedStates. */
export function buildStates(gladys, systems) {
  return systems.flatMap((system) => [
    ...systemStates(gladys, system),
    ...system.zones.flatMap((zone) => zoneStates(gladys, system, zone)),
  ]);
}

/**
 * Find what a device external_id (or one of its features) designates.
 * @returns {{ kind: 'system' | 'zone', system: object, zone?: object, featureKey?: string } | null}
 */
export function resolveTarget(gladys, systems, externalId) {
  if (typeof externalId !== 'string') return null;
  for (const system of systems) {
    const sysIds = systemIds(gladys, system);
    const systemMatch = matchIds(sysIds.device, externalId);
    if (systemMatch) {
      return { kind: 'system', system, featureKey: systemMatch.featureKey };
    }
    for (const zone of system.zones) {
      const zoneMatch = matchIds(zoneIds(gladys, system, zone).device, externalId);
      if (zoneMatch) {
        return { kind: 'zone', system, zone, featureKey: zoneMatch.featureKey };
      }
    }
  }
  return null;
}

function matchIds(deviceId, externalId) {
  if (externalId === deviceId) return { featureKey: undefined };
  if (externalId.startsWith(`${deviceId}:`)) {
    return { featureKey: externalId.slice(deviceId.length + 1) };
  }
  return null;
}

/** Structure fingerprint: changes when a device or a feature appears or goes. */
export function devicesSignature(devices) {
  return JSON.stringify(
    devices.map((device) => [
      device.external_id,
      device.name,
      device.features.map((feature) => `${feature.external_id}|${feature.unit ?? ''}`),
    ]),
  );
}
