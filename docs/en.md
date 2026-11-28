# Carrier Infinity

Control your **Carrier Infinity**, **Bryant Evolution** and other thermostats
of the Carrier "Infinity / Côr" cloud account from Gladys: temperatures,
set points, system mode, presets, fan, Vacation and the remaining life of the
filter.

The integration talks to the **Carrier cloud** (the service behind the
Carrier and Bryant mobile apps): it needs an internet connection and your
Carrier account. Carrier sells these systems in the **United States and
Canada**; they have no local API.

## Before you start

- Your thermostat (for example the SYSTXCCWIC01-B) works in the Carrier or
  Bryant mobile app.
- You know the email and password of that account. A dedicated account
  shared from the app works too.
- Gladys 5.3 or later.

## Configuration

1. Open the **Configuration** tab of the integration.
2. Enter the **email** and **password** of your Carrier account.
3. Optionally adjust:
   - **Refresh interval** — how often the Carrier cloud is read (2 minutes
     by default, 1 minute minimum). One request reads the whole account.
   - **Changes made from Gladys** — a set point or preset changed from
     Gladys holds the zone either **until you resume the program** (default)
     or **until the next activity of the program**, like the thermostat.
   - **Filter alert threshold** — remaining filter life (%) under which the
     _Filter life low_ scene trigger fires (10 % by default).
4. Save, then press **Test the Carrier connection**: it shows how many
   systems and zones were found.
5. Open the **Discovery** tab and add the devices.

## Devices

For each Carrier system you get:

- a **system** device: outdoor temperature, filter life remaining (and the
  humidifier pad and UV lamp when installed), and the **Vacation** switch;
- one **zone** device per enabled zone, shown as a thermostat:
  - temperature and humidity of the zone;
  - **heating** and **cooling set points** — changing one writes the
    _Manual_ activity and holds the zone on it, as the thermostat does. The
    cooling set point is kept above the heating one;
  - **system mode** (off, heat, cool, auto) — system-wide: it changes every
    zone. Fan-only mode reads as off;
  - **operating state** — idle, heating or cooling right now;
  - **preset** — _Schedule_ (follow the program), _Home_, _Away_ or _Sleep_.
    The _Wake_ and _Manual_ holds have no Gladys preset: the widget shows them;
  - **fan speed** — auto, low, medium or high, for the current activity.

Set points are in the unit of your thermostat (°F or °C).

## Actions

- **Test the Carrier connection** — reads the account and shows what was
  found, or why the connection failed.
- **Resume the program of every zone** — clears every hold.

## Scenes

The integration adds its own cards to the scene editor, under the
**Integrations** category.

Triggers:

- **Zone starts or stops heating/cooling** — optionally filtered on a zone
  and on the new state (heating, cooling, idle). Variables: `state`, `zone`,
  `temperature`.
- **Carrier system goes offline or online** — the thermostat lost or
  recovered its connection to the Carrier cloud. Variables: `status`,
  `system`.
- **Filter life low** — the remaining filter life dropped under the threshold
  of the configuration. Variables: `remaining`, `system`.

Actions:

- **Set a zone activity** — hold Home, Away, Sleep, Wake or Manual, or resume
  the program.
- **Set zone set points** — heating and/or cooling set point, then a Manual
  hold. Returns the set points actually applied.
- **Set the fan of a zone** — auto, low, medium, high.
- **Set the system mode** — off, heat, cool, auto or fan only.
- **Turn Vacation on or off** — with the dates and set points stored in the
  thermostat.
- **Resume every program** — returns the number of zones resumed.

Each action returns `applied`: false when the chosen device does not fit
(a system where a zone is expected, a device removed from the account).

## Dashboard

- **Carrier overview** — live temperatures of the first zones and outdoors,
  connection, mode, Vacation, filter life and what each zone does, with
  **Refresh** and **Resume programs** buttons.
- **Carrier zone** — pick a zone in the widget settings: live temperature and
  humidity, set points, activity, equipment, mode, fan, and **Home**,
  **Away**, **Sleep** and **Schedule** buttons.

## Limits

- Cloud only: when the Carrier cloud or your internet connection is down,
  Gladys cannot read or control the thermostat.
- Changes go through the Carrier cloud and reach the thermostat after a few
  seconds; the integration re-reads the account 20 seconds after a command.
- The energy reports and the weekly program editor of the Carrier app are not
  available in Gladys.
- Carrier's API is not public: Carrier may change it without notice.

## Troubleshooting

- **"Carrier refused the email or password"** — check them in the Carrier
  app, then in the configuration.
- **"The Carrier cloud cannot be reached"** — temporary: the integration
  retries at every refresh interval.
- The integration logs everything it does (never your password): read the
  integration logs from Gladys, with `LOG_LEVEL=debug` for the details.

Thanks to the [ha_carrier](https://github.com/dahlb/ha_carrier) and
[carrier_api](https://github.com/dahlb/carrier_api) projects, which
documented the Carrier cloud protocol.
