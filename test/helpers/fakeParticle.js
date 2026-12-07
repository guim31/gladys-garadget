// -----------------------------------------------------------------------------
// A fake Particle cloud, faithful to the Cloud API reference
// (https://docs.particle.io/reference/cloud-apis/api/) and to the Garadget
// firmware (Garadget/firmware, src/nodes/node-particle.cpp):
//
//   POST /oauth/token            Basic particle:particle, form grant_type=password
//                                400 invalid_grant, 403 mfa_required
//   GET  /v1/devices             bare array: id, name, online, variables, functions
//   GET  /v1/devices/:id/:var    { name, result, coreInfo }; 404 offline,
//                                400 variable not exposed
//   POST /v1/devices/:id/:fn     form arg=...; { id, name, connected, return_value }
//   any                          401 invalid_token, 429 with Retry-After
//
// `handle(request)` answers a WHATWG Request: used as `fetch` in the tests,
// and served over HTTP by `serve()` for the Docker check (test/docker/).
// Device ids, names and readings are invented.
// -----------------------------------------------------------------------------

import { createServer } from 'node:http';

export const TOKEN = 'fake0token0000000000000000000000000000ab';
export const EMAIL = 'owner@example.com';
export const PASSWORD = 'correct horse';

/** Particle ids: 24 hex characters (invented). */
export const IDS = {
  garage: '3a0047000b51353432383931',
  barn: '3a0047000b51353432383932',
  photon: '3a0047000b51353432383933',
};

const GARADGET_VARIABLES = { doorStatus: 'string', doorConfig: 'string', netConfig: 'string' };

/** The firmware's compact time (c_config::f_formatTime): 0-119s, 2-119m, 2-47h, 2+d. */
export function formatTime(ms) {
  let n = Math.floor(ms / 1000);
  let unit = 's';
  if (n >= 120) {
    [n, unit] = [Math.floor(n / 60), 'm'];
    if (n >= 120) {
      [n, unit] = [Math.floor(n / 60), 'h'];
      if (n >= 48) [n, unit] = [Math.floor(n / 24), 'd'];
    }
  }
  return `${n}${unit}`;
}

/**
 * @param {object} [options]
 * @param {boolean} [options.mfa] the account uses two-step verification
 * @param {() => number} [options.now] the clock of the controllers
 */
export function createFakeParticle({ mfa = false, now = Date.now } = {}) {
  const state = {
    devices: [
      {
        id: IDS.garage,
        name: 'Garage',
        online: true,
        variables: GARADGET_VARIABLES,
        functions: ['setState', 'setConfig'],
        // Current firmware: doorStatus carries `base`.
        door: {
          status: 'closed',
          since: now() - 239 * 60_000,
          sensor: 95,
          base: 1214,
          signal: -61,
        },
      },
      {
        id: IDS.barn,
        name: 'Barn',
        online: true,
        variables: GARADGET_VARIABLES,
        functions: ['setState', 'setConfig'],
        // Older firmware, without `base`.
        door: { status: 'open', since: now() - 12_000, sensor: 3, signal: -78 },
      },
      {
        // Another Particle device of the account: not a Garadget.
        id: IDS.photon,
        name: 'weather-photon',
        online: true,
        variables: { temperature: 'double' },
        functions: [],
      },
    ],
    rateLimited: 0,
    retryAfter: '60',
    calls: [],
    commands: [],
    logins: 0,
    returnValue: 1,
    mfa,
  };

  const json = (status, body, headers = {}) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json', ...headers },
    });

  // status=%s|time=%s|sensor=%u|base=%u|signal=%d (src/nodes/node-particle.cpp)
  const doorStatus = (door) =>
    [
      `status=${door.status}`,
      `time=${formatTime(now() - door.since)}`,
      `sensor=${door.sensor}`,
      ...(door.base === undefined ? [] : [`base=${door.base}`]),
      `signal=${door.signal}`,
    ].join('|');

  async function handle(request) {
    const url = new URL(request.url);
    const method = request.method;
    const auth = request.headers.get('authorization') ?? '';
    state.calls.push({ method, path: url.pathname, auth, query: url.search });
    if (state.rateLimited > 0) {
      state.rateLimited -= 1;
      return json(429, { error: 'Too many requests' }, { 'retry-after': state.retryAfter });
    }

    if (url.pathname === '/oauth/token' && method === 'POST') {
      state.logins += 1;
      if (auth !== `Basic ${Buffer.from('particle:particle').toString('base64')}`) {
        return json(401, { error: 'invalid_client' });
      }
      if (request.headers.get('content-type') !== 'application/x-www-form-urlencoded') {
        return json(400, { error: 'invalid_request' });
      }
      const form = new URLSearchParams(await request.text());
      if (
        form.get('grant_type') !== 'password' ||
        form.get('username') !== EMAIL ||
        form.get('password') !== PASSWORD
      ) {
        return json(400, {
          error: 'invalid_grant',
          error_description: 'User credentials are invalid',
        });
      }
      if (state.mfa) {
        return json(403, {
          error: 'mfa_required',
          error_description: 'Multifactor authentication required',
          mfa_token: 'invented-mfa-token',
        });
      }
      return json(200, {
        token_type: 'bearer',
        access_token: TOKEN,
        expires_in: 7776000,
        refresh_token: 'invented-refresh-token',
      });
    }

    if (auth !== `Bearer ${TOKEN}` || url.searchParams.has('access_token')) {
      return json(401, {
        error: 'invalid_token',
        error_description: 'The access token provided is invalid.',
      });
    }

    if (url.pathname === '/v1/devices' && method === 'GET') {
      return json(
        200,
        state.devices.map((d) => ({
          id: d.id,
          name: d.name,
          last_ip_address: '198.51.100.7',
          last_heard: '2026-11-30T08:00:00.000Z',
          product_id: 6,
          online: d.online,
          platform_id: 6,
          cellular: false,
          notes: null,
          functions: d.online ? d.functions : null,
          variables: d.online ? d.variables : null,
          status: 'normal',
          serial_number: null,
          system_firmware_version: '1.5.2',
        })),
      );
    }

    const match = /^\/v1\/devices\/([0-9a-f]{24})\/([A-Za-z]+)$/.exec(url.pathname);
    const device = match && state.devices.find((d) => d.id === match[1]);
    if (!device) {
      return json(404, { ok: false, error: 'Permission Denied', info: 'Device not found' });
    }
    if (!device.online) {
      return json(404, { ok: false, error: 'Device is not connected' });
    }
    if (method === 'GET') {
      const value = match[2] === 'doorStatus' && device.door ? doorStatus(device.door) : undefined;
      if (!(match[2] in device.variables) || value === undefined) {
        return json(400, { ok: false, error: 'Variable not found' });
      }
      return json(200, {
        name: match[2],
        result: value,
        coreInfo: {
          name: device.name,
          deviceID: device.id,
          connected: true,
          last_handshake_at: '2026-11-30T08:00:00.000Z',
        },
      });
    }
    if (method === 'POST') {
      if (!device.functions.includes(match[2])) {
        return json(400, { ok: false, error: 'Function not found' });
      }
      const form = new URLSearchParams(await request.text());
      state.commands.push({ id: device.id, fn: match[2], arg: form.get('arg') });
      return json(200, {
        id: device.id,
        name: device.name,
        connected: true,
        return_value: state.returnValue,
      });
    }
    return json(405, { error: 'Method not allowed' });
  }

  return {
    state,
    handle,
    device: (id) => state.devices.find((d) => d.id === id),
    /** The door changes state now (or `ago` ms before), as the controller would see it. */
    setDoor(id, status, { ago = 0, ...rest } = {}) {
      const device = state.devices.find((d) => d.id === id);
      Object.assign(device.door, { status, since: now() - ago }, rest);
    },
    /** The raw `doorStatus` the controller sends, for one reading. */
    doorStatus: (id) => doorStatus(state.devices.find((d) => d.id === id).door),
    /** A `fetch` for the client: a Request through `handle`. */
    fetch: (url, init) => handle(new Request(url, init)),
  };
}

/** Serves a fake cloud over HTTP; resolves `{ server, url }`. */
export function serve(fake, port = 0, host = '127.0.0.1') {
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const response = await fake.handle(
      new Request(`http://${req.headers.host}${req.url}`, {
        method: req.method,
        headers: req.headers,
        body: req.method === 'GET' ? undefined : body,
      }),
    );
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  return new Promise((resolve) => {
    server.listen(port, host, () => {
      const { port: actual } = server.address();
      resolve({ server, url: `http://${host}:${actual}` });
    });
  });
}
