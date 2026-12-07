// -----------------------------------------------------------------------------
// A complete test world: the SDK's fake Gladys, the fake Particle cloud, a
// clock the test moves, and the integration wired on top (no timer: the tests
// run the cycles the timer would run).
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { createFakeParticle, TOKEN } from './fakeParticle.js';

export const START = Date.parse('2026-12-01T10:00:00Z');

export function createLogger() {
  const lines = [];
  const at =
    (level) =>
    (...args) =>
      lines.push({ level, text: args.map(String).join(' ') });
  return {
    lines,
    debug: at('debug'),
    info: at('info'),
    warn: at('warn'),
    error: at('error'),
    child() {
      return this;
    },
  };
}

/**
 * @param {object} [options]
 * @param {object} [options.config] raw configuration (default: the access token)
 * @param {boolean} [options.connect]
 * @param {object} [options.particle] options of the fake cloud
 */
export async function createWorld({
  config = { access_token: TOKEN },
  connect = true,
  particle,
} = {}) {
  const clock = { t: START };
  const cloud = createFakeParticle({ now: () => clock.t, ...particle });
  const gladys = createFakeGladys({ config });
  const logger = createLogger();
  const app = registerHandlers(gladys, {
    fetch: cloud.fetch,
    now: () => clock.t,
    timers: false,
    logger,
  });
  if (connect) {
    await gladys.connect();
    await app.ready;
  }
  const advance = (ms) => {
    clock.t += ms;
  };
  return { gladys, cloud, clock, advance, logger, app };
}

/** Adds every discovered door to Gladys, as the user would. */
export async function createAll(world) {
  for (const device of world.gladys.fake.discoveredDevices) {
    await world.gladys.fake.deviceCreated(device);
  }
}

/** The external id of a door feature. */
export const featureId = (gladys, particleId, key) =>
  gladys.externalIds('garadget', particleId).feature(key);

export const deviceId = (gladys, particleId) => gladys.externalIds('garadget', particleId).device;
