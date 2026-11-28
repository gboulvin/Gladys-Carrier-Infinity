# CLAUDE.md

Project rules for coding assistants (Claude Code reads this file) and for human
contributors.

## What this is

A Gladys Assistant **external integration** for **Carrier Infinity / Bryant
Evolution** thermostats: a Node.js service (Node 22+, ESM, no build step)
running in its own sandboxed Docker container, talking to Gladys through
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js)
(its only runtime dependency) and to the **Carrier cloud** GraphQL API with the
native `fetch`. It started from the official JavaScript template. The Carrier
protocol mirrors the Python library
[carrier_api](https://github.com/dahlb/carrier_api) used by Home Assistant's
[ha_carrier](https://github.com/dahlb/ha_carrier): check there first when
Carrier changes something.

## Commands

```bash
npm install
npm test                                  # node --test, the built-in runner
node --test test/service.test.js          # one file
node --test --test-name-pattern "preset"  # tests whose name matches
npm run lint                              # ESLint
npm run format:check                      # Prettier, as the CI runs it
npm run format                            # Prettier, fix in place
npx github:GladysAssistant/integration-store .   # store admission checks
```

The CI (`.github/workflows/ci.yml`) runs `format:check`, `lint` and `test` on
Node 22 and 24, and builds the Docker image: run the three commands before
pushing.

## Architecture

```
index.js                          SDK wiring only: handlers registered before connect()
src/carrier/client.js             GraphQL client: assistedLogin, fetchAccessToken, queries, mutations
src/carrier/model.js              raw payload -> snapshot { serial, unit, mode, zones[] ... }
src/carrier/mapping.js            Carrier values <-> Gladys core enums (copied, append-only)
src/carrier/service.js            refresh timer, publishChangedStates, scene triggers, commands
src/devices/system.js, zone.js    discovery payload + states of each device type
src/devices/index.js              devices of the snapshot, external_id -> system/zone routing
src/scenes.js                     scene action handlers (manifest `scene_actions`)
src/widgets.js                    dashboard widget handlers (manifest `widgets`)
src/actions.js                    Configuration screen buttons (manifest `actions`)
src/config.js                     DEFAULT_CONFIG (mirrors the manifest defaults) + normalization
gladys-assistant-integration.json manifest
docs/{en,fr,de,es}.md             user documentation, re-hosted by Gladys (en + fr mandatory)
test/                             node --test, SDK fake Gladys + fake Carrier client (test/fixtures)
.github/scripts/release.mjs       release helpers (manifest bump, changelog), tested in test/
```

## Rules

- **External ids are forever.** `system:<serial>` and `zone:<serial>-<zoneId>`
  built with `gladys.externalIds()`, plus the feature keys of `SYSTEM_FEATURE`
  / `ZONE_FEATURE`. Changing one creates a new device and orphans the old one,
  its history, scenes and dashboards. The same goes for the manifest keys:
  `config_schema`, `actions`, scene trigger / action keys, their `fields`,
  `variables`, `outputs`, and widget keys.
- **Gladys enum values are copied from the core** (`src/carrier/mapping.js`:
  THERMOSTAT_MODE, THERMOSTAT_OPERATING_STATE, THERMOSTAT_PRESET,
  AC_FAN_SPEED). They are append-only in the core; never renumber them here.
- **Every feature carries `name`, `min`, `max`, `read_only` and
  `has_feedback`**: Gladys stores them NOT NULL (`test/devices.test.js`).
- **Cloud only, one request per refresh.** The devices carry no
  `poll_frequency`: the service reads the whole account on its own timer.
  Publish states with `publishChangedStates` (heartbeat 30 min), in chunks of 100. Never add per-device Carrier calls.
- **Secrets.** Never log the password, the tokens or the full GraphQL
  variables of the login. Tokens stay in memory; the rootfs is read-only and
  nothing needs `/data`.
- **Scene triggers fire on transitions only**, never on the first read after a
  (re)start. Event `data` keys must be declared in the trigger's `fields` or
  `variables`; scene action outputs in `outputs` (tests check both).
- **Widgets.** At most 8 components, 6 tiles, 1 status list (10 rows), 4
  buttons: `validateWidgetContent(content)` must return `[]` in the tests.
- **Versions belong to the Release workflow** (Actions → Release). Never edit
  `version` in `package.json` or in the manifest, nor the `docker_image` tag,
  by hand. `test/manifest.test.js` checks they agree.
- **Changelog.** Every user-visible change adds a line under `## [Unreleased]`
  in `CHANGELOG.md` (`### Added`, `Changed`, `Fixed`, `Removed`, `Security`).
  Never write a version heading.
- **Manifest.** Texts are multi-language objects in **English, French, German
  and Spanish** (`label`, `description`, `placeholder`, option labels);
  `test/manifest.test.js` fails on a missing language. Catalog `description`:
  10 to 100 characters per language. `keywords` / `countries` need
  `gladys_version >= 5.3.0`; `transports` stays `["cloud"]`; countries are
  `US` and `CA` (where Carrier sells Infinity / Evolution systems).
- **User-facing text** (connection status, action messages, widget texts,
  toasts) is a `msg(en, fr, de, es)` object. Keep `docs/*.md` in sync in the
  four languages.
- **Style.** Prettier formats, ESLint catches mistakes. Comments explain why,
  in English. Tests never touch the network: use `createFakeClient()` or a
  fake `fetchImpl`.
