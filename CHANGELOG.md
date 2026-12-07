# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-07

### Added

- Garadget garage door controllers in Gladys, through the Particle cloud: one
  device per door with an opening sensor, the door state (open, closed,
  opening, closing, stopped part way), the sensor reflection, the time in the
  current state, the Wi-Fi signal and the online state.
- Open and Close buttons, refused until "Allow commands" is turned on (off by
  default).
- Sign-in with a Particle access token, or with the email and password of the
  Garadget app account; a doors filter; a refresh interval (30 s by default).
- "Test the connection" action listing the Garadget of the account.
- Scene trigger "Garage door open too long" (5 minutes to 4 hours, once per
  opening) and scene action "Open or close a garage door".
- Dashboard widget "Garage door": state and since when, reflection, signal,
  Open and Close buttons with a confirmation.
- Texts and documentation in English, French, German and Spanish.

[Unreleased]: https://github.com/guim31/gladys-garadget/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-garadget/releases/tag/v1.0.0
