# Garadget for Gladys Assistant

A [Gladys Assistant](https://gladysassistant.com) external integration for
[Garadget](https://www.garadget.com/) garage door controllers, through the
Particle cloud they connect to.

> Developed without the hardware: feedback welcome. The integration follows
> the Particle Cloud API reference and the Garadget firmware source, and is
> tested against a simulated Particle cloud.

## What it does

- One Gladys device per Garadget: door opening sensor, door state (open,
  closed, opening, closing, stopped part way), sensor reflection, time in the
  current state, Wi-Fi signal and online state.
- **Open** and **Close** buttons, refused until you turn on **Allow commands**
  (off by default: a garage door can hurt someone or let someone in).
- Scene trigger **Garage door open too long** (5 minutes to 4 hours, once per
  opening) and scene action **Open or close a garage door**.
- Dashboard widget **Garage door**: state and since when, reflection, signal,
  Open and Close buttons with a confirmation.
- Texts in English, French, German and Spanish.

## Requirements

- Gladys Assistant 5.1 or later.
- A Garadget set up with the Garadget app, and either a Particle access token
  (`particle token create --never-expires`, required with two-step verification) or the email
  and password of the Garadget app account.
- Internet access from Gladys: the integration only talks to
  `https://api.particle.io`.

## Installation

In Gladys: **Integrations → Install from GitHub**, then enter
`https://github.com/guim31/gladys-garadget`. Fill in the configuration, then add
your doors from the **Discovery** tab. The full guide is in
[docs/en.md](docs/en.md) (also in [French](docs/fr.md), [German](docs/de.md)
and [Spanish](docs/es.md)).

## Limits

- Cloud only (Particle). The local MQTT mode of recent Garadget firmware is not
  used; Gladys's MQTT integration can read its topics instead.
- One Particle request per door at each refresh (30 seconds by default).
  Particle allows 10,000 requests per 5 minutes per IP address and advises
  against frequent polling; on a 429 answer the integration waits.
- After 10 failed sign-ins Particle blocks the IP address for 30 minutes: a
  refused password is not retried until the configuration changes.
- The time in the current state is as precise as the Garadget reports it (to
  the hour past two hours).

## Development

```bash
npm ci
npm run format:check && npm run lint && npm test
npx -y github:GladysAssistant/integration-store --skip-image-check .
```

The tests run against the SDK's fake Gladys and a fake Particle cloud
(`test/helpers/fakeParticle.js`), faithful to the Particle documentation.
Project rules: [CLAUDE.md](CLAUDE.md). Versions are published by the Release
workflow.

## Credits

- [Garadget firmware](https://github.com/Garadget/firmware) (GPL-3.0): the
  `doorStatus` format and the `setState` function were read from its source; no
  code is copied.
- The Home Assistant
  [Garadget integration](https://github.com/home-assistant/core/tree/dev/homeassistant/components/garadget)
  (Apache-2.0), for the Particle calls it makes.
- Cover: the Garadget logo, from the official site
  ([garadget.com](https://www.garadget.com/)).
- Built from the official
  [Gladys integration template](https://github.com/GladysAssistant/integration-template-js).

Not affiliated with Garadget or Particle. Garadget is a trademark of its owner.

## License

[Apache-2.0](LICENSE)
