import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDoorStatus, parseDuration, parsePairs, signalQuality } from '../src/parse.js';

test('doorStatus of the current firmware (with base)', () => {
  assert.deepEqual(parseDoorStatus('status=closed|time=239m|sensor=95|base=1214|signal=-61'), {
    status: 'closed',
    time: { seconds: 239 * 60, step: 60 },
    sensor: 95,
    signal: -61,
  });
});

test('doorStatus of an older firmware, every status and unit', () => {
  for (const status of ['open', 'closed', 'opening', 'closing', 'stopped']) {
    assert.equal(parseDoorStatus(`status=${status}|time=5s|sensor=1|signal=-40`).status, status);
  }
  assert.deepEqual(parseDuration('3d'), { seconds: 3 * 86400, step: 86400 });
  assert.deepEqual(parseDuration('47h'), { seconds: 47 * 3600, step: 3600 });
  assert.deepEqual(parseDuration('0s'), { seconds: 0, step: 1 });
});

test('garbage never gives a value', () => {
  const reading = parseDoorStatus('status=unknown|time=soon|sensor=250|signal=abc|oops');
  assert.deepEqual(reading, {
    status: undefined,
    time: undefined,
    sensor: undefined,
    signal: undefined,
  });
  assert.deepEqual(parseDoorStatus(undefined).status, undefined);
  assert.deepEqual(parsePairs('a=1|=x|b=c=d'), { a: '1', b: 'c=d' });
});

test('Wi-Fi signal quality, 0 to 5', () => {
  assert.equal(signalQuality(-45), 5);
  assert.equal(signalQuality(-61), 3);
  assert.equal(signalQuality(-78), 1);
  assert.equal(signalQuality(-95), 0);
  assert.equal(signalQuality(undefined), undefined);
});
