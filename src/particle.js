// -----------------------------------------------------------------------------
// Particle cloud client: the official Garadget API.
//
// Garadget controllers are Particle Photons. Their state is a cloud variable
// (`doorStatus`) and their commands a cloud function (`setState`), both reached
// through https://api.particle.io with an access token sent as a Bearer header
// (never in the URL, so it can never reach a log line).
//
// Status codes, as documented by Particle (Cloud API reference, "Errors"):
//   400 variable or function not exposed (not a Garadget)
//   401 token invalid or expired         403 token not allowed for the device
//   404 device not connected to the cloud
//   408 the cloud could not reach the device in time
//   429 too many requests (10,000 per 5 minutes per IP; 100 for /oauth/token)
// -----------------------------------------------------------------------------

export const PARTICLE_API_URL = 'https://api.particle.io';

/** What went wrong, in terms the integration acts on. */
export class ParticleError extends Error {
  /**
   * @param {'auth'|'mfa'|'forbidden'|'offline'|'not_garadget'|'timeout'|'rate_limited'|'network'|'http'|'refused'} kind
   * @param {string} message
   * @param {{ status?: number, retryAfterMs?: number }} [details]
   */
  constructor(kind, message, { status, retryAfterMs } = {}) {
    super(message);
    this.name = 'ParticleError';
    this.kind = kind;
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

const TIMEOUT_MS = 15_000;

/** Seconds of a `Retry-After` header (a number of seconds or an HTTP date), in ms. */
export function retryAfterMs(header, now = Date.now()) {
  if (!header) {
    return undefined;
  }
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000;
  }
  const date = Date.parse(header);
  return Number.isNaN(date) ? undefined : Math.max(0, date - now);
}

function errorOf(status, body, headers, now) {
  const text = typeof body?.error === 'string' ? body.error : '';
  switch (status) {
    case 400:
      if (text === 'invalid_grant') {
        return new ParticleError('auth', 'Particle refused the username or password', { status });
      }
      return new ParticleError('not_garadget', 'The device does not expose the Garadget API', {
        status,
      });
    case 401:
      return new ParticleError('auth', 'Particle refused the access token', { status });
    case 403:
      if (text === 'mfa_required') {
        return new ParticleError('mfa', 'The Particle account uses two-step verification', {
          status,
        });
      }
      return new ParticleError('forbidden', 'The token is not allowed to reach this device', {
        status,
      });
    case 404:
      return new ParticleError('offline', 'The device is not connected to the Particle cloud', {
        status,
      });
    case 408:
      return new ParticleError('timeout', 'The Particle cloud could not reach the device', {
        status,
      });
    case 429:
      return new ParticleError('rate_limited', 'Particle rate limit reached', {
        status,
        retryAfterMs: retryAfterMs(headers?.get?.('retry-after'), now),
      });
    default:
      return new ParticleError('http', `Particle answered HTTP ${status}`, { status });
  }
}

/**
 * @param {object} options
 * @param {typeof fetch} [options.fetch]
 * @param {string} [options.baseUrl]
 * @param {() => number} [options.now]
 */
export function createParticleClient({
  fetch = globalThis.fetch,
  baseUrl = PARTICLE_API_URL,
  now = Date.now,
} = {}) {
  async function request(path, { method = 'GET', token, form, basic } = {}) {
    const headers = { accept: 'application/json' };
    if (token) {
      headers.authorization = `Bearer ${token}`;
    }
    if (basic) {
      headers.authorization = `Basic ${Buffer.from(basic).toString('base64')}`;
    }
    let body;
    if (form) {
      headers['content-type'] = 'application/x-www-form-urlencoded';
      body = new URLSearchParams(form).toString();
    }
    let response;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      const kind = err?.name === 'TimeoutError' ? 'timeout' : 'network';
      throw new ParticleError(kind, `Particle cloud unreachable (${err?.name ?? 'error'})`);
    }
    let json;
    try {
      json = await response.json();
    } catch {
      json = undefined;
    }
    if (!response.ok) {
      throw errorOf(response.status, json, response.headers, now());
    }
    if (json === undefined) {
      throw new ParticleError('http', 'Particle answered something that is not JSON', {
        status: response.status,
      });
    }
    return json;
  }

  return {
    /**
     * Password grant, as the Particle CLI and the Garadget app do. Particle
     * blocks an IP for 30 minutes after 10 failed attempts: never retried here.
     */
    async login(username, password) {
      const json = await request('/oauth/token', {
        method: 'POST',
        basic: 'particle:particle',
        form: { grant_type: 'password', username, password },
      });
      if (typeof json.access_token !== 'string' || json.access_token === '') {
        throw new ParticleError('auth', 'Particle answered without an access token');
      }
      return json.access_token;
    },

    /** The devices of the account: `[{ id, name, online, variables, functions }]`. */
    async listDevices(token) {
      const json = await request('/v1/devices', { token });
      if (!Array.isArray(json)) {
        throw new ParticleError('http', 'Particle answered an unexpected device list');
      }
      return json
        .filter((device) => typeof device?.id === 'string' && /^[0-9a-f]{24}$/i.test(device.id))
        .map((device) => ({
          id: device.id.toLowerCase(),
          name: typeof device.name === 'string' && device.name ? device.name : device.id,
          // `connected` is the deprecated name of `online`.
          online: Boolean(device.online ?? device.connected),
          variables:
            device.variables && typeof device.variables === 'object' ? device.variables : null,
          functions: Array.isArray(device.functions) ? device.functions : null,
        }));
    },

    /** The raw `result` string of a cloud variable. */
    async getVariable(token, deviceId, name) {
      const json = await request(
        `/v1/devices/${encodeURIComponent(deviceId)}/${encodeURIComponent(name)}`,
        { token },
      );
      if (typeof json.result !== 'string') {
        throw new ParticleError('not_garadget', `The variable ${name} is not a string`);
      }
      return json.result;
    },

    /** Calls a cloud function; resolves its `return_value`. */
    async callFunction(token, deviceId, name, arg) {
      const json = await request(
        `/v1/devices/${encodeURIComponent(deviceId)}/${encodeURIComponent(name)}`,
        { method: 'POST', token, form: { arg } },
      );
      if (json.connected === false) {
        throw new ParticleError('offline', 'The device is not connected to the Particle cloud');
      }
      const value = Number(json.return_value);
      // The current firmware answers 1 (TRUE), and 0 only for a state it does
      // not know, which is never sent; older firmware -1 on a refusal. 0 is
      // taken as delivered so an old firmware answering 0 on success is not
      // shown a false failure.
      if (!Number.isFinite(value) || value < 0) {
        throw new ParticleError('refused', `The device refused the command (${json.return_value})`);
      }
      return value;
    },
  };
}
