// -----------------------------------------------------------------------------
// Carrier payload -> plain snapshot.
//
// The GraphQL answer mixes a `status` (what the system measures and does now)
// and a `config` (what the user set: modes, holds, activities, program). This
// module merges both into one plain object per system, so the device modules
// never read the raw payload. Parsing is tolerant: Carrier sometimes wraps a
// scalar in `{ "_": value }`, sends "none" for a missing value, or omits a
// block on systems without the equipment.
// -----------------------------------------------------------------------------

/** Unwrap `{ "_": v }` / `{ key: v }`, and turn "none" / "" into null. */
export function unwrap(value) {
  let result = value;
  if (result && typeof result === 'object' && !Array.isArray(result)) {
    const keys = Object.keys(result);
    if (keys.length === 1) {
      result = result[keys[0]];
    }
  }
  if (typeof result === 'string' && (result.toLowerCase() === 'none' || result === '')) {
    return null;
  }
  return result ?? null;
}

export function toNumber(value) {
  const unwrapped = unwrap(value);
  if (unwrapped === null || typeof unwrapped === 'boolean') {
    return null;
  }
  const number = Number(unwrapped);
  return Number.isFinite(number) ? number : null;
}

const isOn = (value) => unwrap(value) === 'on';

/** Carrier zone conditioning -> 'heating' | 'cooling' | 'idle'. */
export function conditioningState(conditioning) {
  const value = String(unwrap(conditioning) ?? '');
  if (value.endsWith('_heat')) return 'heating';
  if (value.endsWith('_cool')) return 'cooling';
  return 'idle';
}

function parseActivities(rawActivities) {
  const activities = {};
  for (const activity of rawActivities ?? []) {
    const type = unwrap(activity.type);
    if (!type) continue;
    activities[type] = {
      heatSetpoint: toNumber(activity.htsp),
      coolSetpoint: toNumber(activity.clsp),
      fan: unwrap(activity.fan) ?? 'off',
    };
  }
  return activities;
}

function parseProgram(rawProgram) {
  // Seven days, Sunday = "0", each with its enabled periods in order.
  const days = {};
  for (const day of rawProgram?.day ?? []) {
    days[String(unwrap(day.id))] = (day.period ?? [])
      .filter((period) => isOn(period.enabled))
      .map((period) => ({ activity: unwrap(period.activity), time: unwrap(period.time) }))
      .filter((period) => /^\d{1,2}:\d{2}$/.test(period.time ?? ''));
  }
  return days;
}

/**
 * Wall clock of the system (its own time zone), from `status.localTime`:
 * the schedule is in that clock, not in the container's.
 * @returns {{ day: number, minutes: number } | null}
 */
export function systemClock(localTime) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(unwrap(localTime) ?? ''));
  if (!match) return null;
  const [, year, month, date, hours, minutes] = match.map(Number);
  const day = new Date(Date.UTC(year, month - 1, date)).getUTCDay();
  return { day, minutes: hours * 60 + minutes };
}

const minutesOf = (time) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

/**
 * Start time ("HH:MM") of the next program period of a zone, in the system's
 * clock: the end of a hold "until the next activity". Null without program.
 */
export function nextActivityTime(zone, clock) {
  if (!clock) return null;
  const today = zone.program[String(clock.day)] ?? [];
  const next = today.find((period) => minutesOf(period.time) > clock.minutes);
  if (next) return next.time;
  const tomorrow = zone.program[String((clock.day + 1) % 7)] ?? [];
  return tomorrow[0]?.time ?? null;
}

function parseZones(status, config) {
  const statusZones = new Map((status?.zones ?? []).map((zone) => [String(unwrap(zone.id)), zone]));
  const zones = [];
  for (const configZone of config?.zones ?? []) {
    const id = String(unwrap(configZone.id));
    const statusZone = statusZones.get(id);
    if (!isOn(configZone.enabled) || !statusZone || !isOn(statusZone.enabled)) {
      continue;
    }
    const hold = isOn(configZone.hold);
    zones.push({
      id,
      name: unwrap(configZone.name) || `Zone ${id}`,
      temperature: toNumber(statusZone.rt),
      humidity: toNumber(statusZone.rh),
      heatSetpoint: toNumber(statusZone.htsp),
      coolSetpoint: toNumber(statusZone.clsp),
      fan: unwrap(statusZone.fan) ?? 'off',
      activity: unwrap(statusZone.currentActivity),
      hold,
      holdActivity: hold ? unwrap(configZone.holdActivity) : null,
      holdUntil: hold ? unwrap(configZone.otmr) : null,
      conditioning: conditioningState(statusZone.zoneconditioning),
      activities: parseActivities(configZone.activities),
      program: parseProgram(configZone.program),
    });
  }
  return zones;
}

/**
 * One raw `infinitySystems` entry -> the snapshot the integration works on.
 */
export function parseSystem(raw) {
  const { profile = {}, status = {}, config = {} } = raw ?? {};
  const unit = unwrap(config.cfgem ?? status.cfgem) === 'C' ? 'C' : 'F';
  const filterUsed = toNumber(status.filtrlvl);
  const humidifierUsed = toNumber(status.humlvl);
  const uvUsed = toNumber(status.uvlvl);
  const humidifierInstalled = isOn(config.cfghumid);
  const uvInstalled = isOn(config.cfguv);
  return {
    serial: String(unwrap(profile.serial)),
    name: unwrap(profile.name) || 'Carrier',
    brand: unwrap(profile.brand),
    model: unwrap(profile.model),
    firmware: unwrap(profile.firmware),
    unit,
    online: unwrap(status.isDisconnected) !== true,
    mode: unwrap(config.mode) ?? 'off',
    vacation: isOn(config.vacat),
    outdoorTemperature: toNumber(status.oat),
    // Carrier reports how much of the consumable is USED.
    filterRemaining: filterUsed === null ? null : clampPercent(100 - filterUsed),
    humidifierRemaining:
      humidifierInstalled && humidifierUsed !== null ? clampPercent(100 - humidifierUsed) : null,
    uvRemaining: uvInstalled && uvUsed !== null ? clampPercent(100 - uvUsed) : null,
    humidifierInstalled,
    uvInstalled,
    indoorStatus: unwrap(status.idu?.opstat),
    outdoorStatus: unwrap(status.odu?.opstat),
    clock: systemClock(status.localTime),
    zones: parseZones(status, config),
  };
}

function clampPercent(value) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

/** Range of the set points in the system's unit. */
export function setpointRange(unit) {
  return unit === 'C' ? { min: 10, max: 32 } : { min: 50, max: 90 };
}

/** Round a requested set point to what Carrier accepts (0.5 °C or 1 °F). */
export function roundSetpoint(value, unit) {
  const { min, max } = setpointRange(unit);
  const step = unit === 'C' ? 0.5 : 1;
  const rounded = Math.round(Number(value) / step) * step;
  return Math.max(min, Math.min(max, rounded));
}
