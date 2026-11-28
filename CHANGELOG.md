# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.1] - 2026-11-28

## [1.0.0] - 2026-11-28

### Added

- Carrier Infinity / Bryant Evolution integration through the Carrier cloud:
  sign-in with the Carrier account, automatic token refresh, one request per
  refresh interval for the whole account.
- A system device per Carrier system: outdoor temperature, filter life
  remaining (humidifier pad and UV lamp when installed) and the Vacation
  switch.
- A thermostat device per enabled zone: temperature, humidity, heating and
  cooling set points, system mode, operating state, preset (program, Home,
  Away, Sleep) and fan speed.
- Holds from Gladys last until the program is resumed, or until the next
  activity of the program (configuration).
- Scene triggers: zone starts or stops heating/cooling, system goes offline or
  online, filter life low.
- Scene actions: set a zone activity, set the zone set points, set the zone
  fan, set the system mode, turn Vacation on or off, resume every program.
- Dashboard widgets: Carrier overview and Carrier zone.
- Configuration actions: test the Carrier connection, resume every program.
- English, French, German and Spanish texts and documentation; catalog
  keywords and countries (United States, Canada); cloud transport.

[Unreleased]: https://github.com/gboulvin/Gladys-Carrier-Infinity/compare/v1.0.1...HEAD
[1.0.1]: https://github.com/gboulvin/Gladys-Carrier-Infinity/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/gboulvin/Gladys-Carrier-Infinity/releases/tag/v1.0.0
