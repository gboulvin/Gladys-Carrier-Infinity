// -----------------------------------------------------------------------------
// Carrier service: the state of the account and everything that changes it.
//
//   - refresh(): ONE GraphQL query for the whole account, parsed into a
//     snapshot; the devices are re-published when their structure changed,
//     the states with publishChangedStates (only what changed, plus a
//     30-minute heartbeat), and the scene triggers fire on transitions;
//   - start()/stop(): the refresh timer, at the interval of the config
//     (Carrier is a cloud: one request per interval, not one per device);
//   - the commands (system mode, set points, presets, fan, vacation), shared
//     by the device features, the scene actions and the widgets. After a
//     command the snapshot is updated optimistically, then re-read once
//     Carrier has applied it.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { CarrierAuthError, CarrierClient } from './client.js';
import { nextActivityTime, parseSystem, roundSetpoint, setpointRange } from './model.js';
import { activityFromPreset, fanFromGladys, modeFromGladys } from './mapping.js';
import { HOLD_MODES } from '../config.js';
import {
  buildDiscoveredDevices,
  buildStates,
  devicesSignature,
  resolveTarget,
} from '../devices/index.js';
import { ZONE_FEATURE, zoneIds } from '../devices/zone.js';
import { SYSTEM_FEATURE, systemIds } from '../devices/system.js';

const logger = createLogger({ name: 'carrier' });

export const STATE_HEARTBEAT_MS = 30 * 60 * 1000;
// Carrier applies a change in its cloud, then the thermostat reports it back:
// re-read a little later instead of trusting the optimistic value forever.
export const CONFIRM_DELAY_MS = 20_000;
// The host API takes at most 100 states per request.
const STATES_PER_REQUEST = 100;

// Scene trigger keys, declared in the manifest `scene_triggers` field.
export const SCENE_TRIGGERS = {
  ZONE_CONDITIONING_CHANGED: 'zone_conditioning_changed',
  SYSTEM_CONNECTION_CHANGED: 'system_connection_changed',
  FILTER_LIFE_LOW: 'filter_life_low',
};

export const ACTIVITY_CHOICES = ['schedule', 'home', 'away', 'sleep', 'wake', 'manual'];

/** Multi-language message: en, fr, de, es. */
export const msg = (en, fr, de, es) => ({ en, fr, de, es });

export class CarrierService {
  /**
   * @param {object} options
   * @param {import('@gladysassistant/integration-sdk').GladysIntegration} options.gladys
   * @param {(config: object) => CarrierClient} [options.createClient]
   */
  constructor({ gladys, createClient } = {}) {
    this.gladys = gladys;
    this.createClient =
      createClient ??
      ((config) => new CarrierClient({ username: config.username, password: config.password }));
    this.config = null;
    this.client = null;
    this.systems = [];
    this.lastRefresh = null;
    this.lastError = null;
    this.devicesSignature = null;
    this.timer = null;
    this.confirmTimer = null;
    this.refreshing = null;
    this.onRefreshed = () => {};
  }

  /** (Re)configure: new credentials mean a new session. */
  configure(config) {
    const credentialsChanged =
      !this.config ||
      this.config.username !== config.username ||
      this.config.password !== config.password;
    this.config = config;
    if (credentialsChanged) {
      this.client = this.createClient(config);
      this.systems = [];
      this.devicesSignature = null;
    }
  }

  hasCredentials() {
    return Boolean(this.config?.username && this.config?.password);
  }

  // --- Refresh ------------------------------------------------------------------

  /** Read the account once. Concurrent callers share the same request. */
  refresh() {
    if (!this.refreshing) {
      this.refreshing = this.doRefresh().finally(() => {
        this.refreshing = null;
      });
    }
    return this.refreshing;
  }

  async doRefresh() {
    if (!this.hasCredentials()) {
      await this.gladys.setConnectionStatus(
        false,
        msg(
          'Enter the email and password of your Carrier account.',
          'Saisissez l’e-mail et le mot de passe de votre compte Carrier.',
          'Geben Sie die E-Mail-Adresse und das Passwort Ihres Carrier-Kontos ein.',
          'Introduzca el correo y la contraseña de su cuenta Carrier.',
        ),
      );
      return this.systems;
    }
    let systems;
    try {
      systems = (await this.client.getSystems()).map(parseSystem);
    } catch (err) {
      this.lastError = err;
      logger.error(`Carrier refresh failed: ${err.message}`);
      await this.gladys.setConnectionStatus(false, connectionErrorMessage(err));
      throw err;
    }
    const previous = this.systems;
    this.systems = systems;
    this.lastRefresh = new Date();
    this.lastError = null;
    logger.info(
      `Carrier refresh: ${systems.length} system(s), ` +
        `${systems.reduce((count, system) => count + system.zones.length, 0)} zone(s)`,
    );

    await this.publishDevicesIfChanged();
    await this.publishStates();
    if (previous.length > 0) {
      await this.fireSceneEvents(previous, systems);
    }
    await this.gladys.setConnectionStatus(true);
    this.onRefreshed(this);
    return systems;
  }

  async publishDevicesIfChanged(force = false) {
    const devices = buildDiscoveredDevices(this.gladys, this.systems);
    const signature = devicesSignature(devices);
    if (force || signature !== this.devicesSignature) {
      await this.gladys.publishDiscoveredDevices(devices);
      this.devicesSignature = signature;
    }
  }

  async publishStates() {
    const states = buildStates(this.gladys, this.systems);
    for (let i = 0; i < states.length; i += STATES_PER_REQUEST) {
      await this.gladys.publishChangedStates(states.slice(i, i + STATES_PER_REQUEST), {
        heartbeat: STATE_HEARTBEAT_MS,
      });
    }
  }

  // --- Scene triggers ---------------------------------------------------------------

  async fireSceneEvents(previous, current) {
    const before = new Map(previous.map((system) => [system.serial, system]));
    for (const system of current) {
      const old = before.get(system.serial);
      if (!old) continue;
      const sysDevice = systemIds(this.gladys, system).device;

      if (old.online !== system.online) {
        await this.publishSceneEvent(SCENE_TRIGGERS.SYSTEM_CONNECTION_CHANGED, {
          device: sysDevice,
          status: system.online ? 'online' : 'offline',
          system: system.name,
        });
      }

      const threshold = this.config.filter_threshold;
      if (
        system.filterRemaining !== null &&
        old.filterRemaining !== null &&
        old.filterRemaining > threshold &&
        system.filterRemaining <= threshold
      ) {
        await this.publishSceneEvent(SCENE_TRIGGERS.FILTER_LIFE_LOW, {
          device: sysDevice,
          remaining: system.filterRemaining,
          system: system.name,
        });
      }

      const oldZones = new Map(old.zones.map((zone) => [zone.id, zone]));
      for (const zone of system.zones) {
        const oldZone = oldZones.get(zone.id);
        if (oldZone && oldZone.conditioning !== zone.conditioning) {
          await this.publishSceneEvent(SCENE_TRIGGERS.ZONE_CONDITIONING_CHANGED, {
            device: zoneIds(this.gladys, system, zone).device,
            state: zone.conditioning,
            zone: zone.name,
            temperature: zone.temperature,
          });
        }
      }
    }
  }

  async publishSceneEvent(key, data) {
    // A failed event must not abort the refresh: log it and go on.
    try {
      await this.gladys.publishSceneEvent(key, data);
    } catch (err) {
      logger.error(`Scene event ${key} failed: ${err.message}`);
    }
  }

  // --- Timer --------------------------------------------------------------------------

  start() {
    this.stop();
    const tick = () =>
      this.refresh().catch(() => {
        // Already logged and reported through the connection status.
      });
    this.timer = setInterval(tick, this.config.poll_frequency * 1000);
    this.timer.unref?.();
  }

  stop() {
    clearInterval(this.timer);
    clearTimeout(this.confirmTimer);
    this.timer = null;
    this.confirmTimer = null;
  }

  /** After a command: publish the optimistic values now, re-read later. */
  async afterCommand() {
    await this.publishStates();
    this.onRefreshed(this);
    clearTimeout(this.confirmTimer);
    this.confirmTimer = setTimeout(() => {
      this.refresh().catch(() => {});
    }, CONFIRM_DELAY_MS);
    this.confirmTimer.unref?.();
  }

  // --- Lookups ------------------------------------------------------------------------

  /** System/zone designated by a device or feature external_id, or null. */
  resolve(externalId) {
    return resolveTarget(this.gladys, this.systems, externalId);
  }

  holdUntil(system, zone) {
    return this.config.hold_mode === HOLD_MODES.NEXT_ACTIVITY
      ? nextActivityTime(zone, system.clock)
      : null;
  }

  // --- Commands -----------------------------------------------------------------------

  /** System mode: off, heat, cool, auto or fanonly. */
  async setSystemMode(system, mode) {
    await this.client.setSystemMode(system.serial, mode);
    system.mode = mode;
    await this.afterCommand();
  }

  async setVacation(system, enabled) {
    await this.client.setVacation(system.serial, enabled);
    system.vacation = enabled;
    await this.afterCommand();
  }

  /**
   * Hold a zone on an activity, or resume its program ('schedule').
   */
  async setZoneActivity(system, zone, activity) {
    if (!ACTIVITY_CHOICES.includes(activity)) {
      throw new Error(`Unknown activity: ${activity}`);
    }
    if (activity === 'schedule') {
      await this.client.resumeSchedule(system.serial, zone.id);
      Object.assign(zone, { hold: false, holdActivity: null, holdUntil: null });
    } else {
      const until = this.holdUntil(system, zone);
      await this.client.holdActivity(system.serial, zone.id, activity, until);
      Object.assign(zone, { hold: true, holdActivity: activity, holdUntil: until });
      const target = zone.activities[activity];
      if (target) {
        zone.heatSetpoint = target.heatSetpoint ?? zone.heatSetpoint;
        zone.coolSetpoint = target.coolSetpoint ?? zone.coolSetpoint;
      }
    }
    zone.activity = activity === 'schedule' ? zone.activity : activity;
    await this.afterCommand();
  }

  /**
   * New set points: written to the Manual activity, then the zone is held on
   * it — what the thermostat itself does when its set point is changed.
   * A missing value keeps the current one; the cooling set point is kept at
   * least the dead band above the heating one, as Carrier requires.
   */
  async setZoneSetpoints(system, zone, { heat, cool } = {}) {
    const manual = zone.activities.manual ?? {};
    let heatSetpoint = roundSetpoint(
      heat ?? zone.heatSetpoint ?? manual.heatSetpoint ?? setpointRange(system.unit).min,
      system.unit,
    );
    let coolSetpoint = roundSetpoint(
      cool ?? zone.coolSetpoint ?? manual.coolSetpoint ?? setpointRange(system.unit).max,
      system.unit,
    );
    const deadBand = system.unit === 'C' ? 1 : 2;
    if (coolSetpoint - heatSetpoint < deadBand) {
      if (cool !== undefined && heat === undefined) {
        heatSetpoint = roundSetpoint(coolSetpoint - deadBand, system.unit);
      } else {
        coolSetpoint = roundSetpoint(heatSetpoint + deadBand, system.unit);
      }
    }
    await this.client.setActivity(system.serial, zone.id, 'manual', {
      heatSetpoint,
      coolSetpoint,
      fan: manual.fan ?? zone.fan,
    });
    const until = this.holdUntil(system, zone);
    await this.client.holdActivity(system.serial, zone.id, 'manual', until);
    zone.activities.manual = { ...manual, heatSetpoint, coolSetpoint };
    Object.assign(zone, {
      heatSetpoint,
      coolSetpoint,
      hold: true,
      holdActivity: 'manual',
      holdUntil: until,
      activity: 'manual',
    });
    await this.afterCommand();
    return { heatSetpoint, coolSetpoint };
  }

  /** Fan of the activity the zone currently runs: off (auto), low, med, high. */
  async setZoneFan(system, zone, fan) {
    const activity = zone.hold ? zone.holdActivity : zone.activity;
    if (!activity || !zone.activities[activity] || activity === 'vacation') {
      throw new Error(`The fan of zone ${zone.name} cannot be changed right now`);
    }
    await this.client.setActivity(system.serial, zone.id, activity, { fan });
    zone.activities[activity].fan = fan;
    zone.fan = fan;
    await this.afterCommand();
  }

  /** Resume the program of every zone of every system. */
  async resumeAll() {
    let count = 0;
    for (const system of this.systems) {
      for (const zone of system.zones) {
        if (zone.hold) {
          await this.client.resumeSchedule(system.serial, zone.id);
          Object.assign(zone, { hold: false, holdActivity: null, holdUntil: null });
          count += 1;
        }
      }
    }
    if (count > 0) {
      await this.afterCommand();
    }
    return count;
  }

  /**
   * A command from a device feature (onSetValue), routed by feature key.
   */
  async setValue(featureExternalId, value) {
    const target = this.resolve(featureExternalId);
    if (!target) {
      throw new Error(`Unknown Carrier device: ${featureExternalId}`);
    }
    const { system, zone, featureKey } = target;
    if (target.kind === 'system') {
      if (featureKey === SYSTEM_FEATURE.VACATION) {
        return this.setVacation(system, Number(value) === 1);
      }
      throw new Error(`Feature ${featureKey} is read-only`);
    }
    switch (featureKey) {
      case ZONE_FEATURE.HEAT_SETPOINT:
        return this.setZoneSetpoints(system, zone, { heat: Number(value) });
      case ZONE_FEATURE.COOL_SETPOINT:
        return this.setZoneSetpoints(system, zone, { cool: Number(value) });
      case ZONE_FEATURE.MODE:
        return this.setSystemMode(system, modeFromGladys(value));
      case ZONE_FEATURE.PRESET:
        return this.setZoneActivity(system, zone, activityFromPreset(value));
      case ZONE_FEATURE.FAN:
        return this.setZoneFan(system, zone, fanFromGladys(value));
      default:
        throw new Error(`Feature ${featureKey} is read-only`);
    }
  }

  /** Short summary for the connection test. */
  summary() {
    const zones = this.systems.reduce((count, system) => count + system.zones.length, 0);
    return { systems: this.systems.length, zones };
  }
}

/** Why the account cannot be read, in words the user can act on. */
export function connectionErrorMessage(err) {
  if (err instanceof CarrierAuthError) {
    return msg(
      'Carrier refused the email or password: check them in the configuration.',
      'Carrier a refusé l’e-mail ou le mot de passe : vérifiez-les dans la configuration.',
      'Carrier hat E-Mail oder Passwort abgelehnt: Prüfen Sie die Konfiguration.',
      'Carrier rechazó el correo o la contraseña: revíselos en la configuración.',
    );
  }
  return msg(
    'The Carrier cloud cannot be reached, new attempt at the next refresh.',
    'Le cloud Carrier est injoignable, nouvel essai au prochain rafraîchissement.',
    'Die Carrier-Cloud ist nicht erreichbar, neuer Versuch bei der nächsten Aktualisierung.',
    'No se puede acceder a la nube de Carrier, nuevo intento en la próxima actualización.',
  );
}
