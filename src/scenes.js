// -----------------------------------------------------------------------------
// Scene actions (Gladys 5.1+).
//
// Each handler is keyed by the `key` of the manifest `scene_actions` field and
// registered by index.js with `gladys.onSceneAction(key, ...)`. The `fields`
// arrive RESOLVED (scene variables substituted, defaults applied); a
// `"source": "devices"` field is the external_id of one of the integration's
// devices.
//
// A target the action does not apply to (a system device where a zone is
// expected, a device removed from the Carrier account) is an OUTPUT
// (`applied: false`), not a failure: the scene author gates on it. A Carrier
// error throws: the scene logs it and goes on with the next action.
//
// The scene TRIGGERS are fired by the refresh (src/carrier/service.js).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { ACTIVITY_CHOICES } from './carrier/service.js';
import { SYSTEM_MODES, FAN_MODES } from './carrier/client.js';

const logger = createLogger({ name: 'scenes' });

const NOT_APPLIED = { applied: false };

/** The zone a scene points at, or null. */
function zoneOf(service, externalId) {
  const target = service.resolve(externalId);
  return target?.kind === 'zone' ? target : null;
}

/** The system a scene points at: a system device, or the system of a zone. */
function systemOf(service, externalId) {
  return service.resolve(externalId)?.system ?? null;
}

const toNumberOrUndefined = (value) => {
  if (value === undefined || value === null || value === '') return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
};

export function createSceneActions(service) {
  return {
    async set_zone_activity(gladys, { fields }) {
      logger.info(`Scene action set_zone_activity <- ${fields.device} ${fields.activity}`);
      const target = zoneOf(service, fields.device);
      if (!target || !ACTIVITY_CHOICES.includes(fields.activity)) {
        return NOT_APPLIED;
      }
      await service.setZoneActivity(target.system, target.zone, fields.activity);
      return { applied: true };
    },

    async set_zone_setpoints(gladys, { fields }) {
      logger.info(`Scene action set_zone_setpoints <- ${fields.device}`);
      const target = zoneOf(service, fields.device);
      const heat = toNumberOrUndefined(fields.heat_setpoint);
      const cool = toNumberOrUndefined(fields.cool_setpoint);
      if (!target || (heat === undefined && cool === undefined)) {
        return { ...NOT_APPLIED, heat_setpoint: 0, cool_setpoint: 0 };
      }
      const { heatSetpoint, coolSetpoint } = await service.setZoneSetpoints(
        target.system,
        target.zone,
        { heat, cool },
      );
      return { applied: true, heat_setpoint: heatSetpoint, cool_setpoint: coolSetpoint };
    },

    async set_zone_fan(gladys, { fields }) {
      logger.info(`Scene action set_zone_fan <- ${fields.device} ${fields.fan}`);
      const target = zoneOf(service, fields.device);
      if (!target || !FAN_MODES.includes(fields.fan)) {
        return NOT_APPLIED;
      }
      await service.setZoneFan(target.system, target.zone, fields.fan);
      return { applied: true };
    },

    async set_system_mode(gladys, { fields }) {
      logger.info(`Scene action set_system_mode <- ${fields.device} ${fields.mode}`);
      const system = systemOf(service, fields.device);
      if (!system || !SYSTEM_MODES.includes(fields.mode)) {
        return NOT_APPLIED;
      }
      await service.setSystemMode(system, fields.mode);
      return { applied: true };
    },

    async set_vacation(gladys, { fields }) {
      logger.info(`Scene action set_vacation <- ${fields.device} ${fields.enabled}`);
      const system = systemOf(service, fields.device);
      if (!system) {
        return NOT_APPLIED;
      }
      await service.setVacation(system, fields.enabled === true || fields.enabled === 'true');
      return { applied: true };
    },

    async resume_all_schedules() {
      logger.info('Scene action resume_all_schedules');
      const resumed = await service.resumeAll();
      return { resumed };
    },
  };
}
