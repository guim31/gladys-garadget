// The Particle client against the fake cloud: answers and errors as documented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ParticleError, createParticleClient, retryAfterMs } from '../src/particle.js';
import { EMAIL, IDS, PASSWORD, TOKEN, createFakeParticle } from './helpers/fakeParticle.js';

const setup = (options) => {
  const cloud = createFakeParticle(options);
  return { cloud, client: createParticleClient({ fetch: cloud.fetch }) };
};

const rejectsWith = (promise, kind) =>
  assert.rejects(promise, (err) => err instanceof ParticleError && err.kind === kind);

test('signs in with the password grant (Basic particle:particle, form body)', async () => {
  const { client } = setup();
  assert.equal(await client.login(EMAIL, PASSWORD), TOKEN);
  await rejectsWith(client.login(EMAIL, 'wrong'), 'auth');
});

test('two-step verification is recognized', async () => {
  const { client } = setup({ mfa: true });
  await rejectsWith(client.login(EMAIL, PASSWORD), 'mfa');
});

test('lists the devices with online, variables and functions', async () => {
  const { client } = setup();
  const devices = await client.listDevices(TOKEN);
  assert.equal(devices.length, 3);
  assert.deepEqual(devices[0].functions, ['setState', 'setConfig']);
  assert.equal(devices[0].online, true);
});

test('reads a variable, and maps the documented errors', async () => {
  const { client, cloud } = setup();
  assert.match(await client.getVariable(TOKEN, IDS.garage, 'doorStatus'), /^status=closed/);
  await rejectsWith(client.getVariable('bad', IDS.garage, 'doorStatus'), 'auth');
  await rejectsWith(client.getVariable(TOKEN, IDS.photon, 'doorStatus'), 'not_garadget');
  cloud.device(IDS.garage).online = false;
  await rejectsWith(client.getVariable(TOKEN, IDS.garage, 'doorStatus'), 'offline');
  cloud.state.rateLimited = 1;
  await assert.rejects(
    client.getVariable(TOKEN, IDS.barn, 'doorStatus'),
    (err) => err.kind === 'rate_limited' && err.retryAfterMs === 60_000,
  );
});

test('calls a function with `arg`, a refusal is an error', async () => {
  const { client, cloud } = setup();
  assert.equal(await client.callFunction(TOKEN, IDS.garage, 'setState', 'close'), 1);
  assert.deepEqual(cloud.state.commands.at(-1), { id: IDS.garage, fn: 'setState', arg: 'close' });
  cloud.state.returnValue = -1;
  await rejectsWith(client.callFunction(TOKEN, IDS.garage, 'setState', 'open'), 'refused');
});

test('a network failure, a timeout (408) and a non-JSON answer are told apart', async () => {
  const down = createParticleClient({
    fetch: async () => {
      throw new TypeError('fetch failed');
    },
  });
  await rejectsWith(down.listDevices(TOKEN), 'network');
  const slow = createParticleClient({
    fetch: async () => new Response('{"ok":false,"error":"Timed out."}', { status: 408 }),
  });
  await rejectsWith(slow.getVariable(TOKEN, IDS.garage, 'doorStatus'), 'timeout');
  const html = createParticleClient({ fetch: async () => new Response('<html>', { status: 200 }) });
  await rejectsWith(html.listDevices(TOKEN), 'http');
  const broken = createParticleClient({ fetch: async () => new Response('', { status: 502 }) });
  await rejectsWith(broken.listDevices(TOKEN), 'http');
});

test('Retry-After in seconds or as a date', () => {
  assert.equal(retryAfterMs('30'), 30_000);
  assert.equal(
    retryAfterMs('Tue, 01 Dec 2026 10:01:00 GMT', Date.parse('2026-12-01T10:00:00Z')),
    60_000,
  );
  assert.equal(retryAfterMs(''), undefined);
  assert.equal(retryAfterMs('soon'), undefined);
});
