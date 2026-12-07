// -----------------------------------------------------------------------------
// Dashboard widget `garage_door`: one Garadget, its state and since when,
// reflection and signal, and Open / Close buttons (with a confirmation) when
// commands are allowed. The device name is the one given in Gladys.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { particleIdOf } from './devices.js';
import { STATES, WIDGET_TEXT, formatMinutes } from './i18n.js';
import { signalQuality } from './parse.js';

const COLORS = {
  closed: WIDGET_COLORS.SUCCESS,
  open: WIDGET_COLORS.WARNING,
  stopped: WIDGET_COLORS.WARNING,
  opening: WIDGET_COLORS.INFO,
  closing: WIDGET_COLORS.INFO,
  offline: WIDGET_COLORS.NEUTRAL,
};

const LANGS = Object.keys(WIDGET_TEXT);

const flag = (value, fallback) => (typeof value === 'boolean' ? value : fallback);

/** The content of the widget. */
export function widgetContent(app, { settings = {}, language }) {
  const lang = LANGS.includes(language) ? language : 'en';
  const text = WIDGET_TEXT[lang];
  const id = particleIdOf(app.gladys, settings.device);
  const name = id ? app.gladysName(id) : undefined;
  if (!id || !name) {
    return { ttl_seconds: 300, components: [{ type: 'text', variant: 'body', text: text.pick }] };
  }
  const door = app.doors.get(id);
  const components = [{ type: 'text', variant: 'heading', text: name.slice(0, 40) }];
  const items = [];
  if (!door || (!door.status && door.online !== false)) {
    items.push({ label: text.state, value: text.noData, color: WIDGET_COLORS.NEUTRAL });
  } else {
    const key = door.online ? door.status : 'offline';
    items.push({ label: text.state, value: STATES[lang][key] ?? '?', color: COLORS[key] });
    if (door.online && door.changedAt !== undefined) {
      const minutes = Math.max(0, Math.floor((app.now() - door.changedAt) / 60000));
      items.push({ label: text.since, value: formatMinutes(minutes, lang), icon: 'clock' });
    }
    if (flag(settings.show_details, true) && door.online) {
      if (door.sensor !== undefined) {
        items.push({ label: text.reflection, value: `${door.sensor} %`, icon: 'eye' });
      }
      const quality = signalQuality(door.signal);
      if (quality !== undefined) {
        items.push({ label: text.signal, value: `${quality}/5`, icon: 'wifi' });
      }
    }
  }
  components.push({ type: 'status', items });
  if (app.config.allowCommands && flag(settings.show_buttons, true)) {
    components.push(
      {
        type: 'button',
        label: text.open,
        icon: 'arrow-up',
        style: 'secondary',
        action: { key: 'open', confirm: true },
      },
      {
        type: 'button',
        label: text.close,
        icon: 'arrow-down',
        style: 'secondary',
        action: { key: 'close', confirm: true },
      },
    );
  }
  return { ttl_seconds: 60, components };
}

/** The widget handlers, keyed as in the manifest. */
export function createWidgets(app) {
  return {
    garage_door: {
      get: (request) => widgetContent(app, request),
      action: async (actionKey, _params, { settings = {} } = {}) => {
        const result = await app.command(settings.device, actionKey, 'widget');
        app.refreshWidget();
        return result;
      },
    },
  };
}

export const WIDGET_KEYS = ['garage_door'];
