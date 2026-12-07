# Garadget

Follow and control your [Garadget](https://www.garadget.com/) garage door
controllers from Gladys, through the Particle cloud they connect to.

> Developed without the hardware: feedback welcome. The integration follows
> the Particle Cloud API documentation and the Garadget firmware source, and is
> tested against a simulated Particle cloud.

## What you get

One device per Garadget, with:

- **Door**: opening sensor, open or closed (stopped part way counts as open);
- **Door state**: open, closed, opening, closing, stopped part way, offline;
- **Open** and **Close** buttons, refused until you allow commands;
- **Sensor reflection** (%), **Time in this state** (minutes), **Wi-Fi
  signal** (0 to 5) and **Online**.

A scene trigger, a scene action and a dashboard widget come with it (Gladys
5.1 or later).

## Configuration

1. Install the integration: **Integrations → Install from GitHub**, address
   `https://github.com/guim31/gladys-garadget`.
2. Fill in **either** a Particle access token (recommended, required if your
   account uses two-step verification: create one with
   `particle token create --never-expires`), **or** the email and password of your Garadget
   app account (the Garadget app creates a Particle account).
3. Optional: **Doors to show**, names or Particle ids separated by commas
   (empty: every Garadget of the account). **Test the connection** lists them.
4. **Refresh interval**: 30 seconds by default (15 to 3600). Each read is one
   request per door to the Particle cloud.
5. **Allow commands**: off by default. A garage door can hurt someone or let
   someone in: turn it on only if you want Gladys to open and close it.
6. In **Discovery**, add your doors to Gladys. Only the doors added are read.

Feature names follow the **Language** setting (French by default) and are set
when a door is added.

## Actions

- **Test the connection**: signs in, lists the Garadget of the account with
  their Particle id and state, and refreshes the Discovery tab. A refused token,
  an account with two-step verification or an account without Garadget is
  shown in red.

## Scenes

- Trigger **Garage door open too long**: fires once per opening when the door
  has been open (or stopped part way) for 5, 10, 15, 30 minutes, 1, 2 or 4
  hours, the duration you choose. The scene can read the door name and the
  minutes. A door already open when the integration starts does not fire the
  durations already passed.
- Action **Open or close a garage door**: sends the command to the chosen door.
  It fails (and the scene goes on) while **Allow commands** is off.

The door state is a regular device state too: "Door is closed" scenes use the
**Door** opening sensor.

## Dashboard

Widget **Garage door**: the state of a door and since when, its reflection and
Wi-Fi signal, and **Open** / **Close** buttons with a confirmation when commands
are allowed. Settings hide the details or the buttons.

## Limits

- Cloud only: the doors are read through the Particle cloud, never on the local
  network. Without Internet, Gladys sees nothing.
- Particle counts the requests: 10,000 per 5 minutes per IP address, and
  Particle advises against polling too often. One door read every 30 seconds is
  2,880 requests a day. On a 429 answer the integration waits (the time
  Particle asks, five minutes otherwise).
- After 10 failed sign-ins, Particle blocks the IP address for 30 minutes: a
  refused password is never retried until you change the configuration.
- **Local MQTT**: recent Garadget firmware can also talk to an MQTT broker
  (topics `garadget/<name>/status`, `garadget/<name>/command`). This
  integration does not use it; Gladys's own MQTT integration can read those
  topics if you configured the broker on the Garadget.
- "Time in this state" comes from the Garadget, which counts in seconds, then
  minutes, hours and days: past two hours it is precise to the hour.

## Troubleshooting

- **Particle refused the credentials**: check the token, or the email and
  password, then save the configuration again.
- **Two-step verification**: create an access token and use it instead of the
  password.
- **A door stays offline**: the Garadget is not connected to the Particle cloud
  (Wi-Fi, power). The app shows the same.
- The integration logs say when a door goes offline or comes back, and why
  Particle refused a request.

Not affiliated with Garadget or Particle.
