// -----------------------------------------------------------------------------
// The integration end to end: fake Particle cloud -> app -> the SDK's fake Gladys.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OPEN_MILESTONES, TIMINGS } from '../src/app.js';
import { EMAIL, IDS, PASSWORD, TOKEN } from './helpers/fakeParticle.js';
import { createAll, createWorld, deviceId, featureId } from './helpers/world.js';

const state = (world, id, key) => world.gladys.fake.lastState(featureId(world.gladys, id, key));
const doorDevice = (world, id) =>
  world.gladys.fake.devices.find((d) => d.external_id === deviceId(world.gladys, id));
const feature = (device, key) => device.features.find((f) => f.external_id.endsWith(`:${key}`));

test('discovers the Garadget doors of the account, not the other Particle devices', async () => {
  const world = await createWorld();
  const names = world.gladys.fake.discoveredDevices.map((d) => d.name);
  assert.deepEqual(names, ['Garage', 'Barn']);
  assert.equal(world.gladys.fake.connectionStatus.connected, true);
  // The token travels in the Authorization header, never in the URL.
  assert.ok(world.cloud.state.calls.every((c) => c.auth === `Bearer ${TOKEN}` && c.query === ''));
});

test('the doors filter keeps the named doors (by name or Particle id)', async () => {
  const world = await createWorld({ config: { access_token: TOKEN, doors: `barn` } });
  assert.deepEqual(
    world.gladys.fake.discoveredDevices.map((d) => d.name),
    ['Barn'],
  );
  await world.gladys.fake.configUpdated({ access_token: TOKEN, doors: IDS.garage });
  assert.deepEqual(
    world.gladys.fake.discoveredDevices.map((d) => d.name),
    ['Garage'],
  );
});

test('only the doors added to Gladys are read, and everything is published on creation', async () => {
  const world = await createWorld();
  assert.equal(
    world.cloud.state.calls.filter((c) => c.path.endsWith('/doorStatus')).length,
    0,
    'no door read before it is added',
  );
  await createAll(world);
  // Closed door: the opening sensor says 1 (Gladys: 0 = open, 1 = closed).
  assert.equal(state(world, IDS.garage, 'door'), 1);
  assert.equal(state(world, IDS.garage, 'state'), 'Fermée');
  assert.equal(state(world, IDS.garage, 'reflection'), 95);
  assert.equal(state(world, IDS.garage, 'signal'), 3);
  assert.equal(
    state(world, IDS.garage, 'time_in_state'),
    180,
    'the firmware says 3h past 119 minutes',
  );
  assert.equal(state(world, IDS.garage, 'online'), 1);
  // Open door: 0.
  assert.equal(state(world, IDS.barn, 'door'), 0);
  assert.equal(state(world, IDS.barn, 'state'), 'Ouverte');
  assert.equal(state(world, IDS.barn, 'signal'), 1);
  assert.ok(world.gladys.fake.widgetRefreshes.includes('garage_door'));
});

test('the container reads the doors on its own timer, without onPoll', async () => {
  const world = await createWorld();
  await createAll(world);
  world.cloud.setDoor(IDS.garage, 'opening', { ago: 3000, sensor: 40 });
  world.advance(30_000);
  await world.app.runCycle();
  assert.equal(state(world, IDS.garage, 'door'), 0);
  assert.equal(state(world, IDS.garage, 'state'), 'En ouverture');
  assert.equal(state(world, IDS.garage, 'time_in_state'), 0);
  assert.equal(
    world.gladys.fake.requests.filter((r) => r.path.includes('poll')).length,
    0,
    'no core poll involved',
  );
});

test('only the changed states are sent', async () => {
  const world = await createWorld();
  await createAll(world);
  const before = world.gladys.fake.states.length;
  world.advance(30_000);
  await world.app.runCycle();
  assert.equal(world.gladys.fake.states.length, before, 'nothing changed within the minute');
});

test('a door going offline is said once, the last state stays', async () => {
  const world = await createWorld();
  await createAll(world);
  world.cloud.device(IDS.garage).online = false;
  for (let i = 0; i < 3; i += 1) {
    world.advance(30_000);
    await world.app.runCycle();
  }
  assert.equal(state(world, IDS.garage, 'online'), 0);
  assert.equal(state(world, IDS.garage, 'door'), 1);
  const offline = world.logger.lines.filter((l) => l.text.includes('Garage is offline'));
  assert.equal(offline.length, 1);
  world.cloud.device(IDS.garage).online = true;
  world.advance(30_000);
  await world.app.runCycle();
  assert.equal(state(world, IDS.garage, 'online'), 1);
  assert.ok(world.logger.lines.some((l) => l.text === 'Garage is online again'));
});

test('a normal cycle writes nothing at the info level', async () => {
  const world = await createWorld();
  await createAll(world);
  const before = world.logger.lines.length;
  world.cloud.setDoor(IDS.garage, 'open', { ago: 5000, sensor: 4, signal: -55 });
  world.advance(30_000);
  await world.app.runCycle();
  world.advance(30_000);
  await world.app.runCycle();
  const loud = world.logger.lines.slice(before).filter((l) => l.level !== 'debug');
  assert.deepEqual(loud, []);
});

test('a rejected token: status in four languages, no more requests', async () => {
  const world = await createWorld({ config: { access_token: 'wrong' } });
  const status = world.gladys.fake.connectionStatus;
  assert.equal(status.connected, false);
  assert.deepEqual(Object.keys(status.message).sort(), ['de', 'en', 'es', 'fr']);
  assert.match(status.message.fr, /jeton/);
  const calls = world.cloud.state.calls.length;
  world.advance(60_000);
  await world.app.runCycle();
  assert.equal(world.cloud.state.calls.length, calls, 'never retried before a new configuration');
  assert.equal(world.logger.lines.filter((l) => l.level === 'warn').length, 1);
});

test('email and password: one sign-in, then the session token', async () => {
  const world = await createWorld({ config: { username: EMAIL, password: PASSWORD } });
  await createAll(world);
  world.advance(30_000);
  await world.app.runCycle();
  assert.equal(world.cloud.state.logins, 1);
  assert.equal(state(world, IDS.garage, 'door'), 1);
  assert.ok(!world.logger.lines.some((l) => l.text.includes(PASSWORD)));
});

test('a wrong password is said, and never retried (Particle blocks the IP)', async () => {
  const world = await createWorld({ config: { username: EMAIL, password: 'nope' } });
  assert.equal(world.gladys.fake.connectionStatus.connected, false);
  world.advance(30 * 60_000);
  await world.app.runCycle();
  assert.equal(world.cloud.state.logins, 1);
});

test('an account with two-step verification asks for a token', async () => {
  const world = await createWorld({
    config: { username: EMAIL, password: PASSWORD },
    particle: { mfa: true },
  });
  const status = world.gladys.fake.connectionStatus;
  assert.equal(status.connected, false);
  assert.match(status.message.en, /two-step/);
});

test('no credentials: the status says what to enter, nothing is requested', async () => {
  const world = await createWorld({ config: {} });
  assert.equal(world.gladys.fake.connectionStatus.connected, false);
  assert.match(world.gladys.fake.connectionStatus.message.en, /access token/);
  assert.equal(world.cloud.state.calls.length, 0);
});

test('429: the integration pauses for Retry-After, then reads again', async () => {
  const world = await createWorld();
  await createAll(world);
  world.cloud.state.rateLimited = 1;
  world.cloud.state.retryAfter = '120';
  world.advance(30_000);
  await world.app.runCycle();
  assert.equal(world.gladys.fake.connectionStatus.connected, false);
  assert.match(world.gladys.fake.connectionStatus.message.en, /limits/);
  const calls = world.cloud.state.calls.length;
  world.advance(60_000);
  await world.app.runCycle();
  assert.equal(world.cloud.state.calls.length, calls, 'paused');
  world.advance(61_000);
  await world.app.runCycle();
  assert.ok(world.cloud.state.calls.length > calls);
  assert.equal(world.gladys.fake.connectionStatus.connected, true);
});

test('429 without Retry-After pauses five minutes', async () => {
  const world = await createWorld();
  await createAll(world);
  world.cloud.state.rateLimited = 1;
  world.cloud.state.retryAfter = '';
  world.advance(30_000);
  await world.app.runCycle();
  const calls = world.cloud.state.calls.length;
  world.advance(TIMINGS.rateLimitPauseMs - 1000);
  await world.app.runCycle();
  assert.equal(world.cloud.state.calls.length, calls);
});

test('commands are refused while "Allow commands" is off', async () => {
  const world = await createWorld();
  await createAll(world);
  const device = doorDevice(world, IDS.garage);
  const ack = await world.gladys.fake.setValue(device, feature(device, 'open'), 1);
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /Autoriser les commandes/);
  assert.equal(world.cloud.state.commands.length, 0);
});

test('with commands allowed, Open and Close call setState', async () => {
  const world = await createWorld({ config: { access_token: TOKEN, allow_commands: true } });
  await createAll(world);
  const device = doorDevice(world, IDS.garage);
  assert.equal(
    (await world.gladys.fake.setValue(device, feature(device, 'open'), 1)).success,
    true,
  );
  assert.equal(
    (await world.gladys.fake.setValue(device, feature(device, 'close'), 1)).success,
    true,
  );
  assert.deepEqual(world.cloud.state.commands, [
    { id: IDS.garage, fn: 'setState', arg: 'open' },
    { id: IDS.garage, fn: 'setState', arg: 'close' },
  ]);
  // Not a command feature.
  const ack = await world.gladys.fake.setValue(device, feature(device, 'door'), 1);
  assert.equal(ack.success, false);
});

test('a command to an offline door or refused by the firmware fails in red', async () => {
  const world = await createWorld({ config: { access_token: TOKEN, allow_commands: true } });
  await createAll(world);
  const device = doorDevice(world, IDS.garage);
  world.cloud.state.returnValue = -1;
  let ack = await world.gladys.fake.setValue(device, feature(device, 'close'), 1);
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /refused/);
  world.cloud.device(IDS.garage).online = false;
  ack = await world.gladys.fake.setValue(device, feature(device, 'close'), 1);
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /hors ligne/);
});

test('the action "Test the connection" lists the doors, and fails in red on a bad token', async () => {
  const world = await createWorld();
  await createAll(world);
  const ack = await world.gladys.fake.action('test_connection', {});
  assert.equal(ack.success, true);
  assert.match(ack.data.message.fr, /^2 Garadget trouvé\(s\) :\nGarage \(\w+\) : Fermée/);
  assert.match(ack.data.message.en, /Barn \(\w+\): Open/);
  assert.match(JSON.stringify(ack.data), new RegExp(IDS.barn));

  const bad = await createWorld({ config: { access_token: 'wrong' } });
  const failed = await bad.gladys.fake.action('test_connection', {});
  assert.equal(failed.success, false);
  assert.match(failed.error.fr, /Particle refuse/);

  const empty = await createWorld({ config: {} });
  const none = await empty.gladys.fake.action('test_connection', {});
  assert.equal(none.success, false);
  assert.ok(none.error.de);
});

test('door_open_too_long fires once per milestone and opening, not for a past opening', async () => {
  const world = await createWorld();
  await createAll(world);
  // The barn was open for 12 s when first read: 5 min later, the 5-minute milestone.
  const events = () => world.gladys.fake.sceneEvents.filter((e) => e.key === 'door_open_too_long');
  assert.equal(events().length, 0);
  for (let i = 0; i < 10; i += 1) {
    world.advance(30_000);
    await world.app.runCycle();
  }
  assert.deepEqual(
    events().map((e) => e.data.minutes),
    [5],
  );
  assert.equal(events()[0].data.device, deviceId(world.gladys, IDS.barn));
  assert.equal(events()[0].data.name, 'Barn');
  world.advance(6 * 60_000);
  await world.app.runCycle();
  assert.deepEqual(
    events().map((e) => e.data.minutes),
    [5, 10],
  );
  // Closed, then open again: the milestones start over.
  world.cloud.setDoor(IDS.barn, 'closed', { ago: 2000, sensor: 90 });
  world.advance(30_000);
  await world.app.runCycle();
  world.cloud.setDoor(IDS.barn, 'open', { ago: 1000, sensor: 3 });
  world.advance(30_000);
  await world.app.runCycle();
  world.advance(5 * 60_000);
  await world.app.runCycle();
  assert.deepEqual(
    events().map((e) => e.data.minutes),
    [5, 10, 5],
  );
  assert.deepEqual(OPEN_MILESTONES.slice(0, 3), [5, 10, 15]);
});

test('a door already open for hours at start fires no burst', async () => {
  const world = await createWorld();
  world.cloud.setDoor(IDS.garage, 'open', { ago: 3 * 3600_000, sensor: 2 });
  await createAll(world);
  world.advance(30_000);
  await world.app.runCycle();
  const events = world.gladys.fake.sceneEvents.filter(
    (e) => e.data.device === deviceId(world.gladys, IDS.garage),
  );
  assert.deepEqual(events, []);
  world.advance(60 * 60_000);
  await world.app.runCycle();
  assert.deepEqual(
    world.gladys.fake.sceneEvents
      .filter((e) => e.data.device === deviceId(world.gladys, IDS.garage))
      .map((e) => e.data.minutes),
    [240],
  );
});

test('onPoll is a fallback: skipped when the timer read the door recently', async () => {
  const world = await createWorld();
  await createAll(world);
  const reads = () => world.cloud.state.calls.filter((c) => c.path.endsWith('/doorStatus')).length;
  const before = reads();
  await world.gladys.fake.poll(doorDevice(world, IDS.garage));
  assert.equal(reads(), before);
  world.advance(20_000);
  await world.gladys.fake.poll(doorDevice(world, IDS.garage));
  assert.equal(reads(), before + 1);
});

test('the account list is read again every ten minutes', async () => {
  const world = await createWorld();
  await createAll(world);
  const lists = () => world.cloud.state.calls.filter((c) => c.path === '/v1/devices').length;
  const before = lists();
  world.advance(TIMINGS.accountRefreshMs);
  await world.app.runCycle();
  assert.equal(lists(), before + 1);
});
