# Carrier Infinity for Gladys Assistant

External integration for [Gladys Assistant](https://gladysassistant.com) that
controls **Carrier Infinity**, **Bryant Evolution** and the other thermostats
of the Carrier "Infinity / Côr" cloud account, through the Carrier cloud.

Built on the official
[JavaScript integration template](https://github.com/GladysAssistant/integration-template-js)
and the [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js).
The Carrier protocol follows the reference implementation of the Home
Assistant integration [ha_carrier](https://github.com/dahlb/ha_carrier) and
its library [carrier_api](https://github.com/dahlb/carrier_api).

| Catalog   | Value                                                       |
| --------- | ----------------------------------------------------------- |
| Transport | **cloud** (Carrier exposes no local API)                    |
| Countries | United States (`US`), Canada (`CA`)                         |
| Category  | `climate`                                                   |
| Languages | English, French, German, Spanish (manifest, messages, docs) |
| Requires  | Gladys ≥ 5.3.0 (`keywords`, `countries`, scenes, widgets)   |

## Features

- **Devices** — one _system_ device per Carrier system (outdoor temperature,
  filter / humidifier pad / UV lamp life remaining, Vacation switch) and one
  _zone_ thermostat per enabled zone (temperature, humidity, heating and
  cooling set points, system mode, operating state, preset, fan speed).
- **Scene triggers** — a zone starts/stops heating or cooling, the system goes
  offline/online, the filter life drops under a threshold.
- **Scene actions** — set a zone activity (or resume its program), set the
  set points, set the fan, set the system mode, turn Vacation on/off, resume
  every program.
- **Dashboard widgets** — _Carrier overview_ (all zones, system state,
  refresh / resume buttons) and _Carrier zone_ (one zone with preset buttons).
- **Configuration actions** — test the connection, resume every program.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) ·
[Deutsch](docs/de.md) · [Español](docs/es.md).

## How it works

```
index.js                SDK wiring only (handlers registered before connect())
src/carrier/client.js   Carrier GraphQL client: login, token refresh, queries, mutations
src/carrier/model.js    Carrier payload -> plain snapshot (systems, zones, program)
src/carrier/mapping.js  Carrier values <-> Gladys enums (thermostat mode/preset, AC fan)
src/carrier/service.js  refresh timer, state publication, scene triggers, commands
src/devices/            system.js and zone.js: discovery payload + states
src/scenes.js           scene action handlers (manifest `scene_actions`)
src/widgets.js          dashboard widget handlers (manifest `widgets`)
src/actions.js          Configuration screen buttons (manifest `actions`)
src/config.js           DEFAULT_CONFIG (mirrors the manifest defaults) + normalization
docs/<lang>.md          user documentation, re-hosted by Gladys
test/                   node --test, against the SDK's fake Gladys and a fake Carrier
```

- One GraphQL request (`getInfinitySystems`) reads the whole account at the
  configured interval (2 minutes by default). Only the states that changed
  are published, plus a 30-minute heartbeat.
- A change made from Gladys is sent to Carrier, published optimistically, and
  confirmed by a re-read 20 seconds later.
- The password and the tokens stay in memory and are never logged. Nothing is
  written to disk.

## Development

```bash
npm install
npm test               # node --test
npm run lint           # ESLint
npm run format:check   # Prettier
npx github:GladysAssistant/integration-store .   # store admission checks
```

Run it against a Gladys instance:

```bash
GLADYS_HOST_API_URL="http://localhost:1443" \
GLADYS_INTEGRATION_TOKEN="<token>" \
GLADYS_INTEGRATION_SELECTOR="carrier-infinity" \
LOG_LEVEL=debug \
npm start
```

## Release

Describe the changes under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md),
then **Actions → Release → Run workflow** (`patch`, `minor` or `major`). The
workflow bumps `package.json` and the manifest, rolls the changelog, tags,
builds the multi-arch image to `ghcr.io/gboulvin/gladys-carrier-infinity` and
publishes the GitHub Release.

## Disclaimer

Not affiliated with, endorsed by or supported by Carrier or Bryant. "Carrier",
"Infinity", "Bryant" and "Evolution" are trademarks of their owners. Carrier's
API is not public and may change without notice.

## License

Apache-2.0
