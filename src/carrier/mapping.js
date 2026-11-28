// -----------------------------------------------------------------------------
// Carrier values <-> Gladys values.
//
// Gladys features carry integers from the core enums (THERMOSTAT_MODE,
// THERMOSTAT_OPERATING_STATE, THERMOSTAT_PRESET, AC_FAN_SPEED). The SDK does
// not export those enums, so the values used here are copied from the Gladys
// core (server/utils/constants.js) — they are append-only there: an existing
// integer never changes meaning.
// -----------------------------------------------------------------------------

// THERMOSTAT_MODE of the Gladys core.
export const THERMOSTAT_MODE = { OFF: 0, HEATING: 1, COOLING: 2, AUTO: 3 };
// THERMOSTAT_OPERATING_STATE of the Gladys core.
export const THERMOSTAT_OPERATING_STATE = { IDLE: 0, HEATING: 1, COOLING: 2 };
// THERMOSTAT_PRESET of the Gladys core.
export const THERMOSTAT_PRESET = { SCHEDULE: 0, FROST: 1, AWAY: 2, ECO: 3, NIGHT: 4, COMFORT: 5 };
// AC_FAN_SPEED of the Gladys core.
export const AC_FAN_SPEED = {
  AUTO: 0,
  LOW: 1,
  LOW_MID: 2,
  MID: 3,
  MID_HIGH: 4,
  HIGH: 5,
  QUIET: 6,
  TURBO: 7,
};

// --- System mode --------------------------------------------------------------
// Carrier's fan-only mode neither heats nor cools: for a thermostat it is off.
const MODE_TO_GLADYS = {
  off: THERMOSTAT_MODE.OFF,
  fanonly: THERMOSTAT_MODE.OFF,
  heat: THERMOSTAT_MODE.HEATING,
  cool: THERMOSTAT_MODE.COOLING,
  auto: THERMOSTAT_MODE.AUTO,
};
const MODE_FROM_GLADYS = {
  [THERMOSTAT_MODE.OFF]: 'off',
  [THERMOSTAT_MODE.HEATING]: 'heat',
  [THERMOSTAT_MODE.COOLING]: 'cool',
  [THERMOSTAT_MODE.AUTO]: 'auto',
};

export const modeToGladys = (mode) => MODE_TO_GLADYS[mode] ?? THERMOSTAT_MODE.OFF;

export function modeFromGladys(value) {
  const mode = MODE_FROM_GLADYS[Number(value)];
  if (!mode) {
    throw new Error(`Unsupported thermostat mode: ${value}`);
  }
  return mode;
}

// --- Operating state ------------------------------------------------------------
const OPERATING_STATE = {
  idle: THERMOSTAT_OPERATING_STATE.IDLE,
  heating: THERMOSTAT_OPERATING_STATE.HEATING,
  cooling: THERMOSTAT_OPERATING_STATE.COOLING,
};
export const operatingStateToGladys = (state) =>
  OPERATING_STATE[state] ?? THERMOSTAT_OPERATING_STATE.IDLE;

// --- Preset <-> Carrier activity --------------------------------------------------
// A zone without hold follows its program: SCHEDULE. A hold on Home, Away or
// Sleep is the matching preset. Wake and Manual holds have no Gladys preset:
// the preset feature then keeps its value, the activity shows in the widget.
const PRESET_FROM_ACTIVITY = {
  home: THERMOSTAT_PRESET.COMFORT,
  away: THERMOSTAT_PRESET.AWAY,
  sleep: THERMOSTAT_PRESET.NIGHT,
};
const ACTIVITY_FROM_PRESET = {
  [THERMOSTAT_PRESET.SCHEDULE]: 'schedule',
  [THERMOSTAT_PRESET.FROST]: 'away',
  [THERMOSTAT_PRESET.AWAY]: 'away',
  [THERMOSTAT_PRESET.NIGHT]: 'sleep',
  [THERMOSTAT_PRESET.COMFORT]: 'home',
};
export const PRESET_OPTIONS = [
  { value: THERMOSTAT_PRESET.SCHEDULE, label: 'Schedule', sort_order: 0 },
  { value: THERMOSTAT_PRESET.COMFORT, label: 'Home', sort_order: 1 },
  { value: THERMOSTAT_PRESET.AWAY, label: 'Away', sort_order: 2 },
  { value: THERMOSTAT_PRESET.NIGHT, label: 'Sleep', sort_order: 3 },
];

/** Preset of a zone, or null when its activity has no Gladys equivalent. */
export function presetToGladys(zone) {
  if (!zone.hold) {
    return THERMOSTAT_PRESET.SCHEDULE;
  }
  return PRESET_FROM_ACTIVITY[zone.holdActivity] ?? null;
}

/** Gladys preset -> 'schedule' (resume) or a Carrier activity to hold. */
export function activityFromPreset(value) {
  const activity = ACTIVITY_FROM_PRESET[Number(value)];
  if (!activity) {
    throw new Error(`Unsupported thermostat preset: ${value}`);
  }
  return activity;
}

// --- Fan --------------------------------------------------------------------------
// Carrier's "off" fan setting means automatic: the fan runs with the equipment.
const FAN_TO_GLADYS = {
  off: AC_FAN_SPEED.AUTO,
  low: AC_FAN_SPEED.LOW,
  med: AC_FAN_SPEED.MID,
  high: AC_FAN_SPEED.HIGH,
};
const FAN_FROM_GLADYS = {
  [AC_FAN_SPEED.AUTO]: 'off',
  [AC_FAN_SPEED.QUIET]: 'low',
  [AC_FAN_SPEED.LOW]: 'low',
  [AC_FAN_SPEED.LOW_MID]: 'low',
  [AC_FAN_SPEED.MID]: 'med',
  [AC_FAN_SPEED.MID_HIGH]: 'high',
  [AC_FAN_SPEED.HIGH]: 'high',
  [AC_FAN_SPEED.TURBO]: 'high',
};
export const FAN_OPTIONS = [
  { value: AC_FAN_SPEED.AUTO, label: 'Auto', sort_order: 0 },
  { value: AC_FAN_SPEED.LOW, label: 'Low', sort_order: 1 },
  { value: AC_FAN_SPEED.MID, label: 'Medium', sort_order: 2 },
  { value: AC_FAN_SPEED.HIGH, label: 'High', sort_order: 3 },
];
export const MODE_OPTIONS = [
  { value: THERMOSTAT_MODE.OFF, label: 'Off', sort_order: 0 },
  { value: THERMOSTAT_MODE.HEATING, label: 'Heat', sort_order: 1 },
  { value: THERMOSTAT_MODE.COOLING, label: 'Cool', sort_order: 2 },
  { value: THERMOSTAT_MODE.AUTO, label: 'Auto', sort_order: 3 },
];

export const fanToGladys = (fan) => FAN_TO_GLADYS[fan] ?? AC_FAN_SPEED.AUTO;

export function fanFromGladys(value) {
  const fan = FAN_FROM_GLADYS[Number(value)];
  if (!fan) {
    throw new Error(`Unsupported fan speed: ${value}`);
  }
  return fan;
}

// --- User-facing labels (widgets, action messages) ---------------------------------
export const MODE_LABELS = {
  off: { en: 'Off', fr: 'Arrêt', de: 'Aus', es: 'Apagado' },
  heat: { en: 'Heat', fr: 'Chauffage', de: 'Heizen', es: 'Calor' },
  cool: { en: 'Cool', fr: 'Climatisation', de: 'Kühlen', es: 'Frío' },
  auto: { en: 'Auto', fr: 'Auto', de: 'Auto', es: 'Auto' },
  fanonly: { en: 'Fan only', fr: 'Ventilation', de: 'Nur Lüfter', es: 'Solo ventilador' },
};

export const ACTIVITY_LABELS = {
  schedule: { en: 'Schedule', fr: 'Programme', de: 'Zeitplan', es: 'Programa' },
  home: { en: 'Home', fr: 'Maison', de: 'Zuhause', es: 'En casa' },
  away: { en: 'Away', fr: 'Absent', de: 'Abwesend', es: 'Ausente' },
  sleep: { en: 'Sleep', fr: 'Nuit', de: 'Schlafen', es: 'Dormir' },
  wake: { en: 'Wake', fr: 'Réveil', de: 'Aufwachen', es: 'Despertar' },
  manual: { en: 'Manual', fr: 'Manuel', de: 'Manuell', es: 'Manual' },
  vacation: { en: 'Vacation', fr: 'Vacances', de: 'Urlaub', es: 'Vacaciones' },
};

export const CONDITIONING_LABELS = {
  idle: { en: 'Idle', fr: 'Au repos', de: 'Ruhend', es: 'En reposo' },
  heating: { en: 'Heating', fr: 'Chauffe', de: 'Heizt', es: 'Calentando' },
  cooling: { en: 'Cooling', fr: 'Refroidit', de: 'Kühlt', es: 'Enfriando' },
};

export const FAN_LABELS = {
  off: { en: 'Auto', fr: 'Auto', de: 'Auto', es: 'Auto' },
  low: { en: 'Low', fr: 'Faible', de: 'Niedrig', es: 'Baja' },
  med: { en: 'Medium', fr: 'Moyenne', de: 'Mittel', es: 'Media' },
  high: { en: 'High', fr: 'Forte', de: 'Hoch', es: 'Alta' },
};
