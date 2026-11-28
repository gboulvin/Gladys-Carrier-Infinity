// -----------------------------------------------------------------------------
// Device type: SYSTEM (the Carrier Infinity system itself).
//
// What belongs to the whole installation rather than to a zone: the outdoor
// temperature, the remaining life of the consumables (filter, and the
// humidifier pad and UV lamp when installed) and the system-wide Vacation
// switch.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';

export const DEVICE_TYPE = 'system';

// Feature keys: part of the external ids, never renamed.
export const SYSTEM_FEATURE = {
  OUTDOOR_TEMPERATURE: 'outdoor-temperature',
  FILTER: 'filter-life',
  HUMIDIFIER: 'humidifier-pad-life',
  UV_LAMP: 'uv-lamp-life',
  VACATION: 'vacation',
};

export const systemIds = (gladys, system) => gladys.externalIds(DEVICE_TYPE, system.serial);

const lifeRemaining = (ids, key, name) => ({
  name,
  external_id: ids.feature(key),
  category: DEVICE_FEATURE_CATEGORIES.MAINTENANCE,
  type: DEVICE_FEATURE_TYPES.MAINTENANCE.LIFE_REMAINING,
  unit: DEVICE_FEATURE_UNITS.PERCENT,
  min: 0,
  max: 100,
  read_only: true,
  has_feedback: false,
  keep_history: true,
});

export function buildSystemDevice(gladys, system) {
  const ids = systemIds(gladys, system);
  const features = [
    {
      name: 'Outdoor temperature',
      external_id: ids.feature(SYSTEM_FEATURE.OUTDOOR_TEMPERATURE),
      category: DEVICE_FEATURE_CATEGORIES.TEMPERATURE_SENSOR,
      type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
      unit: system.unit === 'C' ? DEVICE_FEATURE_UNITS.CELSIUS : DEVICE_FEATURE_UNITS.FAHRENHEIT,
      min: system.unit === 'C' ? -50 : -58,
      max: system.unit === 'C' ? 60 : 140,
      read_only: true,
      has_feedback: false,
      keep_history: true,
    },
    lifeRemaining(ids, SYSTEM_FEATURE.FILTER, 'Filter life remaining'),
  ];
  if (system.humidifierInstalled) {
    features.push(lifeRemaining(ids, SYSTEM_FEATURE.HUMIDIFIER, 'Humidifier pad life remaining'));
  }
  if (system.uvInstalled) {
    features.push(lifeRemaining(ids, SYSTEM_FEATURE.UV_LAMP, 'UV lamp life remaining'));
  }
  features.push({
    name: 'Vacation',
    external_id: ids.feature(SYSTEM_FEATURE.VACATION),
    category: DEVICE_FEATURE_CATEGORIES.SWITCH,
    type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
    min: 0,
    max: 1,
    read_only: false,
    has_feedback: true,
    keep_history: true,
  });
  return {
    name: `${system.name} - System`,
    external_id: ids.device,
    model: system.model ?? undefined,
    features,
  };
}

/** The states of a system, ready for publishChangedStates (unknown values skipped). */
export function systemStates(gladys, system) {
  const ids = systemIds(gladys, system);
  const values = {
    [SYSTEM_FEATURE.OUTDOOR_TEMPERATURE]: system.outdoorTemperature,
    [SYSTEM_FEATURE.FILTER]: system.filterRemaining,
    [SYSTEM_FEATURE.HUMIDIFIER]: system.humidifierRemaining,
    [SYSTEM_FEATURE.UV_LAMP]: system.uvRemaining,
    [SYSTEM_FEATURE.VACATION]: system.vacation ? 1 : 0,
  };
  return Object.entries(values)
    .filter(([, state]) => typeof state === 'number' && Number.isFinite(state))
    .map(([key, state]) => ({ device_feature_external_id: ids.feature(key), state }));
}
