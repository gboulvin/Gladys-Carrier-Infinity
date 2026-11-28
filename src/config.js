// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the user in Gladys from the `config_schema` of
// `gladys-assistant-integration.json`. This module provides the defaults and
// normalizes the received object, so the rest of the code never deals with
// `undefined` or with numbers sent as strings.
// -----------------------------------------------------------------------------

export const HOLD_MODES = { INDEFINITE: 'indefinite', NEXT_ACTIVITY: 'next_activity' };

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (test/manifest.test.js checks it). The
// password is a `secret` field: secrets have no default.
export const DEFAULT_CONFIG = {
  username: '',
  password: '',
  // Seconds between two reads of the Carrier cloud (one request for the whole
  // account). Carrier itself refreshes its data about once a minute.
  poll_frequency: 120,
  // How long a change made from Gladys holds the zone: until the user resumes
  // the program, or until the next activity of the program.
  hold_mode: HOLD_MODES.INDEFINITE,
  // Remaining filter life (%) under which the `filter_life_low` scene
  // trigger fires.
  filter_threshold: 10,
};

const clamp = (value, min, max, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    username: String(raw.username ?? DEFAULT_CONFIG.username).trim(),
    password: String(raw.password ?? DEFAULT_CONFIG.password),
    poll_frequency: clamp(raw.poll_frequency, 60, 3600, DEFAULT_CONFIG.poll_frequency),
    hold_mode: Object.values(HOLD_MODES).includes(raw.hold_mode)
      ? raw.hold_mode
      : DEFAULT_CONFIG.hold_mode,
    filter_threshold: clamp(raw.filter_threshold, 0, 100, DEFAULT_CONFIG.filter_threshold),
  };
}
