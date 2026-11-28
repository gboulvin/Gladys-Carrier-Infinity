// -----------------------------------------------------------------------------
// Device type: ZONE (one thermostat zone of a Carrier system).
//
// A Carrier Infinity system drives up to 8 zones; each one is a Gladys
// thermostat device: measured temperature and humidity, heating and cooling
// set points, system mode, what the equipment does right now (operating state),
// the preset (program, Home, Away, Sleep) and the fan speed.
//
// The system mode is system-wide in Carrier: every zone device carries it, so
// the thermostat card of each zone can show and change it.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { setpointRange } from '../carrier/model.js';
import {
  FAN_OPTIONS,
  MODE_OPTIONS,
  PRESET_OPTIONS,
  fanToGladys,
  modeToGladys,
  operatingStateToGladys,
  presetToGladys,
} from '../carrier/mapping.js';

export const DEVICE_TYPE = 'zone';

// Feature keys: part of the external ids, never renamed.
export const ZONE_FEATURE = {
  TEMPERATURE: 'temperature',
  HUMIDITY: 'humidity',
  HEAT_SETPOINT: 'heat-setpoint',
  COOL_SETPOINT: 'cool-setpoint',
  MODE: 'mode',
  OPERATING_STATE: 'operating-state',
  PRESET: 'preset',
  FAN: 'fan',
};

/** Platform id of a zone: the system serial plus the Carrier zone id. */
export const zonePlatformId = (system, zone) => `${system.serial}-${zone.id}`;

export const zoneIds = (gladys, system, zone) =>
  gladys.externalIds(DEVICE_TYPE, zonePlatformId(system, zone));

const temperatureUnit = (system) =>
  system.unit === 'C' ? DEVICE_FEATURE_UNITS.CELSIUS : DEVICE_FEATURE_UNITS.FAHRENHEIT;

export function buildZoneDevice(gladys, system, zone) {
  const ids = zoneIds(gladys, system, zone);
  const unit = temperatureUnit(system);
  const range = setpointRange(system.unit);
  const roomRange = system.unit === 'C' ? { min: -10, max: 50 } : { min: 14, max: 122 };
  const setpoint = (key, name) => ({
    name,
    external_id: ids.feature(key),
    category: DEVICE_FEATURE_CATEGORIES.THERMOSTAT,
    type: DEVICE_FEATURE_TYPES.THERMOSTAT.TARGET_TEMPERATURE,
    unit,
    min: range.min,
    max: range.max,
    read_only: false,
    has_feedback: true,
    keep_history: true,
  });
  return {
    name: `${system.name} - ${zone.name}`,
    external_id: ids.device,
    model: system.model ?? undefined,
    features: [
      {
        name: 'Temperature',
        external_id: ids.feature(ZONE_FEATURE.TEMPERATURE),
        category: DEVICE_FEATURE_CATEGORIES.TEMPERATURE_SENSOR,
        type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
        unit,
        min: roomRange.min,
        max: roomRange.max,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
      {
        name: 'Humidity',
        external_id: ids.feature(ZONE_FEATURE.HUMIDITY),
        category: DEVICE_FEATURE_CATEGORIES.HUMIDITY_SENSOR,
        type: DEVICE_FEATURE_TYPES.SENSOR.INTEGER,
        unit: DEVICE_FEATURE_UNITS.PERCENT,
        min: 0,
        max: 100,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
      setpoint(ZONE_FEATURE.HEAT_SETPOINT, 'Heating set point'),
      setpoint(ZONE_FEATURE.COOL_SETPOINT, 'Cooling set point'),
      {
        name: 'System mode',
        external_id: ids.feature(ZONE_FEATURE.MODE),
        category: DEVICE_FEATURE_CATEGORIES.THERMOSTAT,
        type: DEVICE_FEATURE_TYPES.THERMOSTAT.MODE,
        min: 0,
        max: 3,
        read_only: false,
        has_feedback: true,
        keep_history: true,
        supported_options: MODE_OPTIONS,
      },
      {
        name: 'Operating state',
        external_id: ids.feature(ZONE_FEATURE.OPERATING_STATE),
        category: DEVICE_FEATURE_CATEGORIES.THERMOSTAT,
        type: DEVICE_FEATURE_TYPES.THERMOSTAT.OPERATING_STATE,
        min: 0,
        max: 2,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
      {
        name: 'Preset',
        external_id: ids.feature(ZONE_FEATURE.PRESET),
        category: DEVICE_FEATURE_CATEGORIES.THERMOSTAT,
        type: DEVICE_FEATURE_TYPES.THERMOSTAT.PRESET,
        min: 0,
        max: 5,
        read_only: false,
        has_feedback: true,
        keep_history: true,
        supported_options: PRESET_OPTIONS,
      },
      {
        name: 'Fan speed',
        external_id: ids.feature(ZONE_FEATURE.FAN),
        category: DEVICE_FEATURE_CATEGORIES.AIR_CONDITIONING,
        type: DEVICE_FEATURE_TYPES.AIR_CONDITIONING.FAN_SPEED,
        min: 0,
        max: 7,
        read_only: false,
        has_feedback: true,
        keep_history: false,
        supported_options: FAN_OPTIONS,
      },
    ],
  };
}

/** The states of a zone, ready for publishChangedStates (unknown values skipped). */
export function zoneStates(gladys, system, zone) {
  const ids = zoneIds(gladys, system, zone);
  const values = {
    [ZONE_FEATURE.TEMPERATURE]: zone.temperature,
    [ZONE_FEATURE.HUMIDITY]: zone.humidity,
    [ZONE_FEATURE.HEAT_SETPOINT]: zone.heatSetpoint,
    [ZONE_FEATURE.COOL_SETPOINT]: zone.coolSetpoint,
    [ZONE_FEATURE.MODE]: modeToGladys(system.mode),
    [ZONE_FEATURE.OPERATING_STATE]: operatingStateToGladys(zone.conditioning),
    [ZONE_FEATURE.PRESET]: presetToGladys(zone),
    [ZONE_FEATURE.FAN]: fanToGladys(zone.fan),
  };
  return Object.entries(values)
    .filter(([, state]) => typeof state === 'number' && Number.isFinite(state))
    .map(([key, state]) => ({ device_feature_external_id: ids.feature(key), state }));
}
