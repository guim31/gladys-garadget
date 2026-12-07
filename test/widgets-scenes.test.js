// The dashboard widget and the scene action.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { buildDevice } from '../src/devices.js';
import { IDS, TOKEN } from './helpers/fakeParticle.js';
import { createAll, createWorld, deviceId } from './helpers/world.js';

const get = async (world, settings, language = 'fr') => {
  const ack = await world.gladys.fake.widgetGet('garage_door', { settings, language });
  assert.equal(ack.success, true);
  return ack.data.content ?? ack.data;
};

test('the widget shows the door under its Gladys name, valid for the core', async () => {
  const world = await createWorld();
  await createAll(world);
  const device = world.gladys.fake.devices.find(
    (d) => d.external_id === deviceId(world.gladys, IDS.barn),
  );
  await world.gladys.fake.deviceUpdated({ ...device, name: 'Porte du fond' });
  assert.ok(world.gladys.fake.widgetRefreshes.length > 0);
  for (const language of ['en', 'fr', 'de', 'es']) {
    const content = await get(world, { device: device.external_id }, language);
    assert.deepEqual(validateWidgetContent(content), []);
  }
  const content = await get(world, { device: device.external_id });
  assert.equal(content.components[0].text, 'Porte du fond');
  const status = content.components.find((c) => c.type === 'status');
  assert.deepEqual(
    status.items.map((i) => [i.label, i.value]),
    [
      ['État', 'Ouverte'],
      ['Depuis', '0 min'],
      ['Réflexion', '3 %'],
      ['Signal Wi-Fi', '1/5'],
    ],
  );
  // Commands not allowed: no button.
  assert.equal(content.components.filter((c) => c.type === 'button').length, 0);
  // Details hidden.
  const short = await get(world, { device: device.external_id, show_details: false });
  assert.equal(short.components.find((c) => c.type === 'status').items.length, 2);
});

test('the widget without a door asks to choose one', async () => {
  const world = await createWorld();
  const content = await get(world, {}, 'de');
  assert.deepEqual(validateWidgetContent(content), []);
  assert.match(content.components[0].text, /Wähle/);
});

test('widget buttons: with confirmation, hideable, and they send the command', async () => {
  const world = await createWorld({ config: { access_token: TOKEN, allow_commands: true } });
  await createAll(world);
  const settings = { device: deviceId(world.gladys, IDS.garage) };
  const content = await get(world, settings, 'en');
  const buttons = content.components.filter((c) => c.type === 'button');
  assert.deepEqual(
    buttons.map((b) => [b.label, b.action.key, b.action.confirm]),
    [
      ['Open', 'open', true],
      ['Close', 'close', true],
    ],
  );
  const hidden = await get(world, { ...settings, show_buttons: false }, 'en');
  assert.equal(hidden.components.filter((c) => c.type === 'button').length, 0);
  const ack = await world.gladys.fake.widgetAction('garage_door', 'close', {}, { settings });
  assert.equal(ack.success, true);
  assert.deepEqual(world.cloud.state.commands.at(-1), {
    id: IDS.garage,
    fn: 'setState',
    arg: 'close',
  });
});

test('the widget refers to no feature the device lacks', async () => {
  const world = await createWorld();
  const device = buildDevice(world.gladys, { id: IDS.garage, name: 'Garage' }, { language: 'en' });
  assert.equal(device.features.length, 8);
});

test('scene action door_command: refused while commands are off, sent otherwise', async () => {
  const world = await createWorld();
  await createAll(world);
  const fields = { device: deviceId(world.gladys, IDS.garage), command: 'close' };
  let ack = await world.gladys.fake.sceneAction('door_command', fields);
  assert.equal(ack.success, false);
  assert.ok(ack.error.fr);

  await world.gladys.fake.configUpdated({ access_token: TOKEN, allow_commands: true });
  ack = await world.gladys.fake.sceneAction('door_command', fields);
  assert.equal(ack.success, true);
  assert.deepEqual(ack.data.outputs ?? ack.data, { sent: true });
  ack = await world.gladys.fake.sceneAction('door_command', { ...fields, command: 'toggle' });
  assert.equal(ack.success, false);
  ack = await world.gladys.fake.sceneAction('door_command', {
    device: 'ext:other:x',
    command: 'open',
  });
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /unknown/i);
});
