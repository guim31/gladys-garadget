// -----------------------------------------------------------------------------
// Garadget variables -> values (pure).
//
// `doorStatus` is a pipe-separated list of key=value pairs, built by the
// firmware (Garadget/firmware, src/nodes/node-particle.cpp) as
//   status=%s|time=%s|sensor=%u|base=%u|signal=%d
// (older firmware: without `base`). `time` is the time in the current status,
// in a compact unit: 0-119s, 2-119m, 2-47h, 2+d.
// -----------------------------------------------------------------------------

export const DOOR_STATUSES = ['open', 'closed', 'opening', 'closing', 'stopped'];

const UNIT_SECONDS = { s: 1, m: 60, h: 3600, d: 86400 };

/** `a=1|b=x` -> `{ a: '1', b: 'x' }`; malformed pairs are skipped. */
export function parsePairs(text) {
  const out = {};
  for (const pair of String(text ?? '').split('|')) {
    const index = pair.indexOf('=');
    if (index > 0) {
      out[pair.slice(0, index).trim()] = pair.slice(index + 1).trim();
    }
  }
  return out;
}

/** `'5m'` -> `{ seconds: 300, step: 60 }` (`step`: the precision of the unit), or undefined. */
export function parseDuration(text) {
  const match = /^(\d{1,6})([smhd])$/.exec(String(text ?? '').trim());
  if (!match) {
    return undefined;
  }
  const step = UNIT_SECONDS[match[2]];
  return { seconds: Number(match[1]) * step, step };
}

function integer(text, min, max) {
  if (text === undefined || !/^-?\d+$/.test(text)) {
    return undefined;
  }
  const value = Number(text);
  return value >= min && value <= max ? value : undefined;
}

/**
 * The reading of a `doorStatus` result:
 * `{ status, time: { seconds, step } | undefined, sensor, signal }`.
 * `status` is undefined when the firmware says something unknown.
 */
export function parseDoorStatus(text) {
  const pairs = parsePairs(text);
  const status = DOOR_STATUSES.includes(pairs.status) ? pairs.status : undefined;
  return {
    status,
    time: parseDuration(pairs.time),
    sensor: integer(pairs.sensor, 0, 100),
    signal: integer(pairs.signal, -127, 0),
  };
}

/** Wi-Fi RSSI (dBm) -> Gladys signal quality, 0 to 5. */
export function signalQuality(rssi) {
  if (rssi === undefined) {
    return undefined;
  }
  if (rssi >= -50) return 5;
  if (rssi >= -60) return 4;
  if (rssi >= -67) return 3;
  if (rssi >= -75) return 2;
  if (rssi >= -85) return 1;
  return 0;
}
