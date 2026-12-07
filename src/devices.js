// -----------------------------------------------------------------------------
// Garadget doors -> Gladys devices and values (pure).
//
// One Gladys device per Garadget, its external ids built from the Particle
// device id (24 hex characters, stable for the life of the controller):
// `gladys.externalIds('garadget', particleId)`. Feature keys are frozen:
//
//   door           opening sensor (0 = open, 1 = closed: Gladys convention)
//   state          text: open, closed, opening, closing, stopped part way
//   open, close    BUTTONS (push), refused unless "Allow commands" is on
//   reflection     reflection of the laser on the reflector, % (light-sensor/
//                  decimal: the integer couple has no icon in the front)
//   time_in_state  minutes since the last change of state
//   signal         Wi-Fi signal, 0-5
//   online         connected to the Particle cloud
//
// The door is never a switch nor a commandable binary: a "turn everything
// off/on" (voice assistants, scenes on switches) must never reach a garage door.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as C,
  DEVICE_FEATURE_TYPES as T,
  DEVICE_FEATURE_UNITS as U,
} from '@gladysassistant/integration-sdk';
import { NAMES, STATES } from './i18n.js';
import { signalQuality } from './parse.js';

export const EXTERNAL_ID_TYPE = 'garadget';

/** Gladys `OPENING_SENSOR_STATE`: 0 is open, 1 is closed. */
export const OPENING_SENSOR_STATE = { OPEN: 0, CLOSE: 1 };

const sensor = (category, type, min, max, extra = {}) => ({
  category,
  type,
  min,
  max,
  read_only: true,
  has_feedback: false,
  keep_history: true,
  ...extra,
});
const button = () => ({
  category: C.BUTTON,
  type: T.BUTTON.PUSH,
  min: 0,
  max: 1,
  read_only: false,
  has_feedback: false,
  keep_history: false,
});

/** `[{ key, spec }]` in a stable order. */
export const FEATURES = [
  { key: 'door', spec: sensor(C.OPENING_SENSOR, T.SENSOR.BINARY, 0, 1) },
  { key: 'state', spec: sensor(C.TEXT, T.TEXT.TEXT, 0, 0) },
  { key: 'open', spec: button() },
  { key: 'close', spec: button() },
  {
    key: 'reflection',
    spec: sensor(C.LIGHT_SENSOR, T.SENSOR.DECIMAL, 0, 100, { unit: U.PERCENT }),
  },
  {
    key: 'time_in_state',
    spec: sensor(C.DURATION, T.DURATION.INTEGER, 0, 1000000, {
      unit: U.MINUTES,
      keep_history: false,
    }),
  },
  { key: 'signal', spec: sensor(C.SIGNAL, T.SIGNAL.QUALITY, 0, 5) },
  { key: 'online', spec: sensor(C.INPUT, T.SENSOR.BINARY, 0, 1) },
];

/** The Gladys device of a door `{ id, name }`. */
export function buildDevice(gladys, door, { language }) {
  const ids = gladys.externalIds(EXTERNAL_ID_TYPE, door.id);
  const names = NAMES[language] ?? NAMES.fr;
  return {
    name: String(door.name || `Garadget ${door.id.slice(-6)}`).slice(0, 100),
    external_id: ids.device,
    should_poll: false,
    features: FEATURES.map(({ key, spec }) => ({
      name: names[key],
      external_id: ids.feature(key),
      ...spec,
    })),
    params: [{ name: 'PARTICLE_DEVICE_ID', value: door.id }],
  };
}

/** The Particle id behind a device external id, or undefined. */
export function particleIdOf(gladys, externalId) {
  const prefix = gladys.externalIds(EXTERNAL_ID_TYPE, '').device;
  if (typeof externalId !== 'string' || !externalId.startsWith(prefix)) {
    return undefined;
  }
  const id = externalId.slice(prefix.length);
  return /^[0-9a-f]{24}$/.test(id) ? id : undefined;
}

/**
 * featureKey -> state (`number` or `{ text }`) of a door's tracked state
 * `{ online, status, sensor, signal, changedAt }` at `now`.
 * A value not known is skipped, never 0, never NaN.
 */
export function valuesOf(door, now, language) {
  const values = new Map();
  values.set('online', door.online ? 1 : 0);
  if (!door.online) {
    // The opening sensor keeps its last value (an offline controller says
    // nothing new about the door); the state text says it is offline.
    values.set('state', { text: (STATES[language] ?? STATES.fr).offline });
    return values;
  }
  if (door.status) {
    values.set(
      'door',
      door.status === 'closed' ? OPENING_SENSOR_STATE.CLOSE : OPENING_SENSOR_STATE.OPEN,
    );
    values.set('state', { text: (STATES[language] ?? STATES.fr)[door.status] });
  }
  if (door.sensor !== undefined) {
    values.set('reflection', door.sensor);
  }
  const quality = signalQuality(door.signal);
  if (quality !== undefined) {
    values.set('signal', quality);
  }
  if (door.changedAt !== undefined) {
    values.set('time_in_state', Math.max(0, Math.floor((now - door.changedAt) / 60000)));
  }
  return values;
}
