// -----------------------------------------------------------------------------
// Dashboard widgets (Gladys 5.1+).
//
// Declared in the manifest `widgets` field, registered by index.js with
// `gladys.onWidgetGet` / `gladys.onWidgetAction`. The content is DECLARATIVE
// (`text`, `value`, `status`, `button`...), rendered by the core with its own
// theme, dark mode and translations.
//
//   - `carrier_overview`: every zone's live temperature, the outdoor
//     temperature, the state of the system(s) and two buttons (refresh now,
//     resume every program);
//   - `carrier_zone`: one zone, chosen in the widget settings — live
//     temperature and humidity, its set points and activity, and four preset
//     buttons bound straight to the zone's preset feature.
//
// Budget of a content: at most 8 components, 6 tiles, 1 status list of 10
// rows, 4 buttons (test/widgets.test.js checks it with validateWidgetContent).
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import {
  ACTIVITY_LABELS,
  CONDITIONING_LABELS,
  FAN_LABELS,
  MODE_LABELS,
  THERMOSTAT_PRESET,
} from './carrier/mapping.js';
import { msg } from './carrier/service.js';
import { ZONE_FEATURE, zoneIds } from './devices/zone.js';
import { SYSTEM_FEATURE, systemIds } from './devices/system.js';

const logger = createLogger({ name: 'widgets' });

export const OVERVIEW_WIDGET = 'carrier_overview';
export const ZONE_WIDGET = 'carrier_zone';

const OVERVIEW_ACTIONS = { REFRESH: 'refresh', RESUME_ALL: 'resume_all' };

// Computed rows only change with a refresh, which nudges the widgets: the TTL
// is a safety net.
const TTL_SECONDS = 300;

// Overview: heading + tiles + status + 2 buttons within the 8 components.
const OVERVIEW_MAX_TILES = 4;
const MAX_STATUS_ROWS = 10;

const degrees = (system, value) =>
  value === null || value === undefined ? '' : ` · ${value} °${system.unit}`;

/** Plain strings are cut to the bound of their slot. */
const cut = (text, max) => (text.length <= max ? text : `${text.slice(0, max - 1)}…`);

/** Prefix every language of a multi-language label. */
const prefixed = (prefix, label, max) =>
  Object.fromEntries(
    Object.entries(label).map(([lang, text]) => [lang, cut(`${prefix}${text}`, max)]),
  );

/** Append the same suffix to every language of a label. */
const withSuffix = (label, suffix) =>
  Object.fromEntries(Object.entries(label).map(([lang, text]) => [lang, `${text}${suffix}`]));

const CONDITIONING_COLORS = {
  heating: WIDGET_COLORS.WARNING,
  cooling: WIDGET_COLORS.INFO,
  idle: WIDGET_COLORS.NEUTRAL,
};

function connectionRow(system, multi) {
  return {
    label: prefixed(
      multi ? `${system.name} · ` : '',
      msg('Connection', 'Connexion', 'Verbindung', 'Conexión'),
      40,
    ),
    icon: 'wifi',
    value: system.online
      ? msg('Online', 'En ligne', 'Online', 'En línea')
      : msg('Offline', 'Hors ligne', 'Offline', 'Sin conexión'),
    color: system.online ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.DANGER,
  };
}

function systemRows(system, multi, threshold) {
  const rows = [
    connectionRow(system, multi),
    {
      label: prefixed(multi ? `${system.name} · ` : '', msg('Mode', 'Mode', 'Modus', 'Modo'), 40),
      icon: 'sliders',
      value: MODE_LABELS[system.mode] ?? system.mode,
      color: WIDGET_COLORS.PRIMARY,
    },
  ];
  if (system.vacation) {
    rows.push({
      label: msg('Vacation', 'Vacances', 'Urlaub', 'Vacaciones'),
      icon: 'briefcase',
      value: msg('On', 'Activé', 'An', 'Activado'),
      color: WIDGET_COLORS.INFO,
    });
  }
  if (system.filterRemaining !== null) {
    rows.push({
      label: msg('Filter life', 'Vie du filtre', 'Filterlebensdauer', 'Vida del filtro'),
      icon: 'filter',
      value: `${system.filterRemaining} %`,
      color: system.filterRemaining <= threshold ? WIDGET_COLORS.WARNING : WIDGET_COLORS.SUCCESS,
    });
  }
  return rows;
}

function emptyContent() {
  return {
    ttl_seconds: 60,
    components: [
      {
        type: 'text',
        variant: 'body',
        text: msg(
          'No Carrier system yet: check the account in the integration configuration.',
          'Aucun système Carrier : vérifiez le compte dans la configuration de l’intégration.',
          'Noch kein Carrier-System: Prüfen Sie das Konto in der Konfiguration der Integration.',
          'Ningún sistema Carrier: revise la cuenta en la configuración de la integración.',
        ),
      },
    ],
  };
}

function overviewContent(gladys, service) {
  const systems = service.systems;
  if (systems.length === 0) {
    return emptyContent();
  }
  const multi = systems.length > 1;
  const threshold = service.config?.filter_threshold ?? 10;

  // Tiles: the zones first (live temperatures), then the outdoor temperature.
  const tiles = [];
  for (const system of systems) {
    for (const zone of system.zones) {
      tiles.push({
        type: 'value',
        label: cut(zone.name, 24),
        icon: 'thermometer',
        device_feature: zoneIds(gladys, system, zone).feature(ZONE_FEATURE.TEMPERATURE),
      });
    }
  }
  const outdoor = {
    type: 'value',
    label: msg('Outdoor', 'Extérieur', 'Außen', 'Exterior'),
    icon: 'sun',
    device_feature: systemIds(gladys, systems[0]).feature(SYSTEM_FEATURE.OUTDOOR_TEMPERATURE),
  };
  const shownTiles = [...tiles.slice(0, OVERVIEW_MAX_TILES - 1), outdoor];

  const rows = [
    ...systems.flatMap((system) => systemRows(system, multi, threshold)),
    ...systems.flatMap((system) =>
      system.zones.map((zone) => ({
        label: cut(zone.name, 40),
        icon: 'activity',
        // The tiles only fit a few zones: every zone gets its temperature here.
        value: prefixed(
          '',
          withSuffix(CONDITIONING_LABELS[zone.conditioning], degrees(system, zone.temperature)),
          40,
        ),
        color: CONDITIONING_COLORS[zone.conditioning],
      })),
    ),
  ].slice(0, MAX_STATUS_ROWS);

  return {
    ttl_seconds: TTL_SECONDS,
    components: [
      {
        type: 'text',
        variant: 'heading',
        text: cut(multi ? 'Carrier Infinity' : systems[0].name, 40),
      },
      ...shownTiles,
      { type: 'status', items: rows },
      {
        type: 'button',
        label: msg('Refresh', 'Actualiser', 'Aktualisieren', 'Actualizar'),
        icon: 'refresh-cw',
        style: 'secondary',
        action: { key: OVERVIEW_ACTIONS.REFRESH },
      },
      {
        type: 'button',
        label: msg(
          'Resume programs',
          'Reprendre programmes',
          'Zeitpläne fortsetzen',
          'Reanudar programas',
        ),
        icon: 'calendar',
        style: 'primary',
        action: { key: OVERVIEW_ACTIONS.RESUME_ALL, confirm: true },
      },
    ],
  };
}

function zoneContent(gladys, service, settings) {
  const target = service.resolve(settings?.zone);
  if (target?.kind !== 'zone') {
    return {
      ttl_seconds: 60,
      components: [
        {
          type: 'text',
          variant: 'body',
          text: msg(
            'Pick a Carrier zone in the settings of this widget.',
            'Choisissez une zone Carrier dans les réglages de ce widget.',
            'Wählen Sie eine Carrier-Zone in den Einstellungen dieses Widgets.',
            'Elija una zona Carrier en los ajustes de este widget.',
          ),
        },
      ],
    };
  }
  const { system, zone } = target;
  const ids = zoneIds(gladys, system, zone);
  const activity = zone.hold ? zone.holdActivity : 'schedule';
  const presetButton = (label, icon, value, style = 'secondary') => ({
    type: 'button',
    label,
    icon,
    style,
    device_feature: ids.feature(ZONE_FEATURE.PRESET),
    value,
  });
  // Budget: heading + 2 tiles + status + 4 buttons = the 8 components.
  const setpoint = (value) => (value === null ? '-' : `${value} °${system.unit}`);
  const rows = [
    {
      label: msg('Heat to', 'Chauffer à', 'Heizen auf', 'Calentar a'),
      icon: 'sun',
      value: setpoint(zone.heatSetpoint),
      color: WIDGET_COLORS.WARNING,
    },
    {
      label: msg('Cool to', 'Refroidir à', 'Kühlen auf', 'Enfriar a'),
      icon: 'wind',
      value: setpoint(zone.coolSetpoint),
      color: WIDGET_COLORS.INFO,
    },
    {
      label: msg('Activity', 'Activité', 'Aktivität', 'Actividad'),
      icon: 'calendar',
      value: ACTIVITY_LABELS[activity] ?? activity,
      color: zone.hold ? WIDGET_COLORS.WARNING : WIDGET_COLORS.SUCCESS,
    },
    {
      label: msg('Equipment', 'Équipement', 'Anlage', 'Equipo'),
      icon: 'activity',
      value: CONDITIONING_LABELS[zone.conditioning],
      color: CONDITIONING_COLORS[zone.conditioning],
    },
    {
      label: msg('System mode', 'Mode du système', 'Systemmodus', 'Modo del sistema'),
      icon: 'sliders',
      value: MODE_LABELS[system.mode] ?? system.mode,
      color: WIDGET_COLORS.PRIMARY,
    },
    {
      label: msg('Fan', 'Ventilation', 'Lüfter', 'Ventilador'),
      icon: 'wind',
      value: FAN_LABELS[zone.fan] ?? zone.fan,
      color: WIDGET_COLORS.NEUTRAL,
    },
  ];
  if (zone.hold && zone.holdUntil) {
    rows.push({
      label: msg('Hold until', 'Maintien jusqu’à', 'Halten bis', 'Mantener hasta'),
      icon: 'clock',
      value: zone.holdUntil,
      color: WIDGET_COLORS.NEUTRAL,
    });
  }
  if (!system.online) {
    rows.unshift(connectionRow(system, false));
  }
  return {
    ttl_seconds: TTL_SECONDS,
    components: [
      { type: 'text', variant: 'heading', text: cut(zone.name, 40) },
      {
        type: 'value',
        label: msg('Temperature', 'Température', 'Temperatur', 'Temperatura'),
        icon: 'thermometer',
        device_feature: ids.feature(ZONE_FEATURE.TEMPERATURE),
      },
      {
        type: 'value',
        label: msg('Humidity', 'Humidité', 'Feuchtigkeit', 'Humedad'),
        icon: 'droplet',
        device_feature: ids.feature(ZONE_FEATURE.HUMIDITY),
      },
      { type: 'status', items: rows },
      presetButton(ACTIVITY_LABELS.home, 'home', THERMOSTAT_PRESET.COMFORT),
      presetButton(ACTIVITY_LABELS.away, 'log-out', THERMOSTAT_PRESET.AWAY),
      presetButton(ACTIVITY_LABELS.sleep, 'moon', THERMOSTAT_PRESET.NIGHT),
      presetButton(ACTIVITY_LABELS.schedule, 'calendar', THERMOSTAT_PRESET.SCHEDULE, 'primary'),
    ],
  };
}

export function createWidgets(service) {
  return {
    [OVERVIEW_WIDGET]: {
      async get(gladys) {
        logger.debug(`onWidgetGet <- ${OVERVIEW_WIDGET}`);
        return overviewContent(gladys, service);
      },

      // Resolves a toast (≤ 200 characters). A successful action makes the
      // core refetch the content: no nudge needed.
      async action(gladys, { actionKey }) {
        logger.info(`onWidgetAction <- ${OVERVIEW_WIDGET}.${actionKey}`);
        if (actionKey === OVERVIEW_ACTIONS.REFRESH) {
          await service.refresh();
          return msg(
            'Carrier data refreshed.',
            'Données Carrier actualisées.',
            'Carrier-Daten aktualisiert.',
            'Datos de Carrier actualizados.',
          );
        }
        if (actionKey === OVERVIEW_ACTIONS.RESUME_ALL) {
          const count = await service.resumeAll();
          return msg(
            `${count} zone(s) back on their program.`,
            `${count} zone(s) de retour sur leur programme.`,
            `${count} Zone(n) folgen wieder ihrem Zeitplan.`,
            `${count} zona(s) de nuevo en su programa.`,
          );
        }
        // Throwing acks the action as failed: the message reaches the user.
        throw new Error(`Unknown widget action: ${actionKey}`);
      },
    },

    [ZONE_WIDGET]: {
      async get(gladys, { settings }) {
        logger.debug(`onWidgetGet <- ${ZONE_WIDGET}`);
        return zoneContent(gladys, service, settings);
      },
    },
  };
}

/**
 * Freshness nudge: ask the core to re-pull every widget now. Fire-and-forget,
 * rate-limited core-side to 1 per 10 s per widget, dropped while disconnected.
 */
export function refreshWidgets(gladys, widgets) {
  for (const key of Object.keys(widgets)) {
    gladys.requestWidgetRefresh(key);
  }
}
