// -----------------------------------------------------------------------------
// Races and lockouts found in review: a reopening between two reads, a
// configuration saved during a cycle, two starts at once, a 403 on one door,
// commands while the credentials are refused or rate limited.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../src/app.js';
import { EMAIL, IDS, TOKEN, createFakeParticle } from './helpers/fakeParticle.js';
import { createAll, createLogger, createWorld, deviceId, featureId } from './helpers/world.js';

const events = (world) =>
  world.gladys.fake.sceneEvents
    .filter((e) => e.data.device === deviceId(world.gladys, IDS.barn))
    .map((e) => e.data.minutes);

test('a reopening between two reads restarts the milestones', async () => {
  const world = await createWorld();
  await createAll(world);
  world.advance(12 * 60_000);
  await world.app.runCycle();
  assert.deepEqual(events(world), [5, 10]);
  // Closed and opened again while nobody looked: open for 60 s.
  world.cloud.setDoor(IDS.barn, 'open', { ago: 60_000 });
  world.advance(30_000);
  await world.app.runCycle();
  world.advance(3 * 60_000);
  await world.app.runCycle();
  assert.deepEqual(events(world), [5, 10], 'no 15-minute event after 4 minutes');
  world.advance(60_000);
  await world.app.runCycle();
  assert.deepEqual(events(world), [5, 10, 5]);
});

test('a configuration saved during a cycle: the old refusal does not pause the new one', async () => {
  const cloud = createFakeParticle();
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  let hold = false;
  const fetch = async (url, init) => {
    if (hold) {
      hold = false;
      await gate;
    }
    return cloud.fetch(url, init);
  };
  const gladys = createFakeGladys({ config: { access_token: 'old-wrong' } });
  const app = registerHandlers(gladys, { fetch, timers: false, logger: createLogger() });
  app.config.accessToken = 'old-wrong';
  // A cycle with the wrong token, stuck in flight.
  app.accountReadAt = 0;
  app.account = [];
  hold = true;
  const stale = app.runCycle();
  const updated = gladys.fake.configUpdated({ access_token: TOKEN });
  release();
  await stale;
  await updated;
  assert.equal(app.problem, undefined);
  assert.equal(app.pausedUntil, 0);
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('two starts at once leave a single timer', async () => {
  const cloud = createFakeParticle();
  const live = new Set();
  let next = 0;
  const timers = {
    setInterval: () => {
      next += 1;
      live.add(next);
      return next;
    },
    clearInterval: (id) => live.delete(id),
  };
  const gladys = createFakeGladys({ config: { access_token: TOKEN } });
  const app = registerHandlers(gladys, { fetch: cloud.fetch, timers, logger: createLogger() });
  await Promise.all([gladys.connect(), gladys.fake.configUpdated({ access_token: TOKEN })]);
  await gladys.fake.configUpdated({ access_token: TOKEN, poll_interval: 60 });
  assert.equal(live.size, 1);
  app.stop();
  assert.equal(live.size, 0);
});

test('a 403 on one door leaves the other doors read', async () => {
  const world = await createWorld();
  await createAll(world);
  const original = world.cloud.fetch;
  world.app.particle = (await import('../src/particle.js')).createParticleClient({
    fetch: async (url, init) =>
      String(url).includes(`${IDS.garage}/doorStatus`)
        ? new Response('{"ok":false,"error":"Permission Denied"}', { status: 403 })
        : original(url, init),
    now: () => world.clock.t,
  });
  world.cloud.setDoor(IDS.barn, 'closed');
  world.advance(30_000);
  await world.app.runCycle();
  assert.equal(world.gladys.fake.lastState(featureId(world.gladys, IDS.garage, 'online')), 0);
  assert.equal(world.gladys.fake.lastState(featureId(world.gladys, IDS.barn, 'door')), 1);
  assert.equal(world.gladys.fake.connectionStatus.connected, true);
});

test('commands while the password is refused never sign in again', async () => {
  const world = await createWorld({
    config: { username: EMAIL, password: 'nope', allow_commands: true },
  });
  // No device could be discovered: create one by hand, as an older install would have.
  const device = {
    name: 'Garage',
    external_id: deviceId(world.gladys, IDS.garage),
    features: [{ external_id: featureId(world.gladys, IDS.garage, 'open') }],
  };
  for (let i = 0; i < 3; i += 1) {
    const ack = await world.gladys.fake.setValue(device, device.features[0], 1);
    assert.equal(ack.success, false);
    assert.match(ack.error.fr, /Particle refuse/);
  }
  assert.equal(world.cloud.state.logins, 1);
});

test('a 429 on a command pauses the integration and says so', async () => {
  const world = await createWorld({ config: { access_token: TOKEN, allow_commands: true } });
  await createAll(world);
  const fields = { device: deviceId(world.gladys, IDS.garage), command: 'close' };
  world.cloud.state.rateLimited = 1;
  let ack = await world.gladys.fake.sceneAction('door_command', fields);
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /limits/);
  const calls = world.cloud.state.calls.length;
  ack = await world.gladys.fake.sceneAction('door_command', fields);
  assert.equal(ack.success, false);
  assert.equal(world.cloud.state.calls.length, calls, 'no request during the pause');
});

test('an offline door: the state text says so, the opening sensor keeps its value', async () => {
  const world = await createWorld();
  await createAll(world);
  world.cloud.device(IDS.garage).online = false;
  world.advance(30_000);
  await world.app.runCycle();
  assert.equal(
    world.gladys.fake.lastState(featureId(world.gladys, IDS.garage, 'state')),
    'Hors ligne',
  );
  assert.equal(world.gladys.fake.lastState(featureId(world.gladys, IDS.garage, 'door')), 1);
});

test('an opening seen late (door offline meanwhile) fires no burst', async () => {
  const world = await createWorld();
  await createAll(world);
  const garage = () =>
    world.gladys.fake.sceneEvents
      .filter((e) => e.data.device === deviceId(world.gladys, IDS.garage))
      .map((e) => e.data.minutes);
  world.cloud.device(IDS.garage).online = false;
  for (let i = 0; i < 4; i += 1) {
    world.advance(15 * 60_000);
    await world.app.runCycle();
  }
  world.cloud.device(IDS.garage).online = true;
  world.cloud.setDoor(IDS.garage, 'open', { ago: 45 * 60_000 });
  await world.app.runCycle();
  assert.deepEqual(garage(), []);
  world.advance(16 * 60_000);
  await world.app.runCycle();
  assert.deepEqual(garage(), [60]);
});
