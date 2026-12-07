// -----------------------------------------------------------------------------
// The integration: Particle account -> doors -> Gladys.
//
// The container reads the doors itself, on its own timer (`should_poll: false`,
// see CLAUDE.md, "Polling"), and only the doors the user added to Gladys.
// `onPoll` stays as a fallback. One cloud call per door and per cycle
// (`doorStatus`); the account device list is read at start, on a scan, on the
// "Test the connection" action, and every ten minutes.
// -----------------------------------------------------------------------------

import { logger as defaultLogger } from '@gladysassistant/integration-sdk';
import { credentialsOf, normalizeConfig } from './config.js';
import { EXTERNAL_ID_TYPE, buildDevice, particleIdOf, valuesOf } from './devices.js';
import { ActionFailure, MESSAGES, REPORT, STATES, STATUS } from './i18n.js';
import { ParticleError, createParticleClient } from './particle.js';
import { parseDoorStatus } from './parse.js';
import { createSceneActions } from './scenes.js';
import { createWidgets } from './widgets.js';

export const TIMINGS = {
  accountRefreshMs: 10 * 60 * 1000,
  rateLimitPauseMs: 5 * 60 * 1000,
  heartbeatMs: 6 * 60 * 60 * 1000,
};

/** Minutes after which the `door_open_too_long` trigger fires, once per opening. */
export const OPEN_MILESTONES = [5, 10, 15, 30, 60, 120, 240];

export const SCENE_TRIGGER_KEYS = ['door_open_too_long'];

const COMMANDS = { open: 'open', close: 'close' };

export class GaradgetApp {
  /**
   * @param {object} gladys GladysIntegration (or the SDK's fake Gladys)
   * @param {object} [options]
   * @param {typeof fetch} [options.fetch]
   * @param {string} [options.baseUrl] Particle API (tests and the Docker check only)
   * @param {() => number} [options.now]
   * @param {object|false} [options.timers] false: no timer (tests drive `tick`)
   * @param {object} [options.logger]
   */
  constructor(gladys, { fetch, baseUrl, now = Date.now, timers = globalThis, logger } = {}) {
    this.gladys = gladys;
    this.particle = createParticleClient({ fetch, baseUrl, now });
    this.now = now;
    this.timers = timers;
    this.logger = logger ?? defaultLogger;
    this.config = normalizeConfig();
    this.token = undefined;
    /** Doors of the account, as listed by Particle: `[{ id, name, online }]`. */
    this.account = [];
    this.accountReadAt = undefined;
    /** Particle id -> tracked state of a door. */
    this.doors = new Map();
    this.pausedUntil = 0;
    this.problem = undefined;
    this.statusKey = undefined;
    this.timer = undefined;
    this.cycle = undefined;
    this.login = undefined;
    /** Bumped by every start: an answer of an older generation changes nothing. */
    this.generation = 0;
  }

  // --- lifecycle -------------------------------------------------------------

  async start(rawConfig) {
    this.stop();
    this.generation += 1;
    const generation = this.generation;
    // A cycle of the previous configuration finishes first: its errors
    // (an old token refused) must not pause the new one.
    await this.cycle?.catch(() => {});
    this.config = normalizeConfig(rawConfig ?? (await this.gladys.getConfig()));
    this.token = undefined;
    this.login = undefined;
    this.pausedUntil = 0;
    this.problem = undefined;
    await this.refreshAccount();
    await this.publishDiscovered();
    await this.runCycle();
    if (this.timers && generation === this.generation) {
      this.stop();
      this.timer = this.timers.setInterval(() => {
        this.runCycle().catch((err) =>
          this.logger.warn(`Reading the doors failed: ${err.message}`),
        );
      }, this.config.pollIntervalMs);
    }
  }

  stop() {
    // A start still running when Gladys disconnects must not arm its timer.
    this.generation += 1;
    if (this.timer) {
      this.timers.clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  // --- credentials -----------------------------------------------------------

  async getToken() {
    if (this.config.accessToken) {
      return this.config.accessToken;
    }
    if (!this.token) {
      // One sign-in at a time: a cycle and a command never sign in twice.
      this.login ??= this.particle.login(this.config.username, this.config.password).finally(() => {
        this.login = undefined;
      });
      const generation = this.generation;
      const token = await this.login;
      if (generation === this.generation) {
        if (!this.token) this.logger.info('Signed in to the Particle cloud');
        this.token = token;
      }
      return token;
    }
    return this.token;
  }

  /** Runs `call(token)`; signs in again once when a session token expired. */
  async withToken(call) {
    const token = await this.getToken();
    try {
      return await call(token);
    } catch (err) {
      if (
        err instanceof ParticleError &&
        err.kind === 'auth' &&
        credentialsOf(this.config) === 'password' &&
        token === this.token
      ) {
        this.token = undefined;
        return call(await this.getToken());
      }
      throw err;
    }
  }

  // --- problems and status ---------------------------------------------------

  /** Records a service-level problem; one log line when it starts. */
  noteProblem(key, detail) {
    if (this.problem !== key) {
      this.logger.warn(`Particle cloud: ${detail}`);
    }
    this.problem = key;
  }

  noteRecovered() {
    if (this.problem) {
      this.logger.info('Particle cloud reachable again');
    }
    this.problem = undefined;
  }

  /**
   * Handles an error that stops the whole cycle; true when it did. An error
   * of an older generation (configuration changed meanwhile) changes nothing.
   */
  handleServiceError(err, generation = this.generation) {
    if (!(err instanceof ParticleError)) {
      throw err;
    }
    if (generation !== this.generation) {
      return true;
    }
    switch (err.kind) {
      case 'auth':
      case 'forbidden':
        // Never retried before the configuration changes: Particle blocks an
        // IP for 30 minutes after 10 failed sign-ins.
        this.pausedUntil = Infinity;
        this.noteProblem('auth', err.message);
        return true;
      case 'mfa':
        this.pausedUntil = Infinity;
        this.noteProblem('mfa', err.message);
        return true;
      case 'rate_limited':
        this.pausedUntil = this.now() + (err.retryAfterMs ?? TIMINGS.rateLimitPauseMs);
        this.noteProblem('rateLimited', err.message);
        return true;
      case 'network':
      case 'http':
        this.noteProblem('unreachable', err.message);
        return true;
      default:
        return false;
    }
  }

  async publishStatus() {
    let connected;
    let message;
    if (!credentialsOf(this.config)) {
      [connected, message] = [false, STATUS.noCredentials];
    } else if (this.problem) {
      [connected, message] = [false, STATUS[this.problem]];
    } else if (this.accountReadAt !== undefined && this.account.length === 0) {
      [connected, message] = [true, STATUS.noDoor];
    } else {
      [connected, message] = [true, undefined];
    }
    const key = JSON.stringify([connected, message?.en ?? null]);
    if (key === this.statusKey) {
      return;
    }
    try {
      await this.gladys.setConnectionStatus(connected, message);
      this.statusKey = key;
    } catch (err) {
      this.logger.warn(`Publishing the connection status failed: ${err.message}`);
    }
  }

  // --- account and discovery -------------------------------------------------

  /** Reads the Particle device list; keeps the previous one on failure. */
  async refreshAccount() {
    if (!credentialsOf(this.config) || this.now() < this.pausedUntil) {
      await this.publishStatus();
      return false;
    }
    const generation = this.generation;
    try {
      const devices = await this.withToken((token) => this.particle.listDevices(token));
      if (generation !== this.generation) {
        return false;
      }
      // A device whose variables are listed and lack `doorStatus` is not a
      // Garadget; an offline one may list none: kept.
      const wanted = this.config.doors;
      this.account = devices
        .filter((device) => !device.variables || 'doorStatus' in device.variables)
        .filter(
          (device) =>
            wanted.length === 0 ||
            wanted.includes(device.id) ||
            wanted.includes(device.name.toLowerCase()),
        );
      this.accountReadAt = this.now();
      this.noteRecovered();
      for (const device of this.account) {
        const door = this.doors.get(device.id);
        if (door) {
          door.name = device.name;
        }
      }
      return true;
    } catch (err) {
      this.handleServiceError(err, generation);
      return false;
    } finally {
      await this.publishStatus();
    }
  }

  async publishDiscovered() {
    const devices = this.account.map((door) =>
      buildDevice(this.gladys, door, { language: this.config.language }),
    );
    await this.gladys.publishDiscoveredDevices(devices);
  }

  /** Particle ids of the doors added to Gladys. */
  createdDoorIds() {
    // A door the doors filter or the account no longer lists is not read.
    const listed = new Set(this.account.map((device) => device.id));
    return (this.gladys.devices ?? [])
      .map((device) => particleIdOf(this.gladys, device.external_id))
      .filter((id) => id && (this.accountReadAt === undefined || listed.has(id)));
  }

  // --- reading the doors -----------------------------------------------------

  /** One cycle: every created door, one after the other. Never two at once. */
  runCycle() {
    if (!this.cycle) {
      this.cycle = this.doCycle().finally(() => {
        this.cycle = undefined;
      });
    }
    return this.cycle;
  }

  async doCycle() {
    if (!credentialsOf(this.config) || this.now() < this.pausedUntil) {
      await this.publishStatus();
      return;
    }
    if (
      this.accountReadAt === undefined ||
      this.now() - this.accountReadAt >= TIMINGS.accountRefreshMs
    ) {
      if (!(await this.refreshAccount())) {
        return;
      }
    }
    for (const id of this.createdDoorIds()) {
      if (!(await this.readDoor(id))) {
        break;
      }
    }
    await this.publishStatus();
  }

  doorOf(id) {
    let door = this.doors.get(id);
    if (!door) {
      const listed = this.account.find((device) => device.id === id);
      door = {
        id,
        name: listed?.name ?? `Garadget ${id.slice(-6)}`,
        online: false,
        status: undefined,
        changedAt: undefined,
        precision: undefined,
        openSince: undefined,
        fired: new Set(),
        readAt: undefined,
        notGaradget: false,
        seen: false,
      };
      this.doors.set(id, door);
    }
    return door;
  }

  /** Reads one door and publishes what changed; false stops the cycle. */
  async readDoor(id) {
    const door = this.doorOf(id);
    const now = this.now();
    const before = `${door.online}:${door.status}`;
    const previousRead = door.readAt;
    door.readAt = now;
    const generation = this.generation;
    try {
      const result = await this.withToken((token) =>
        this.particle.getVariable(token, id, 'doorStatus'),
      );
      if (generation !== this.generation) {
        return false;
      }
      this.noteRecovered();
      const reading = parseDoorStatus(result);
      if (door.seen && !door.online) {
        this.logger.info(`${door.name} is online again`);
      }
      door.online = true;
      door.notGaradget = false;
      this.track(door, reading, now, previousRead);
    } catch (err) {
      // 403 on one door (a controller moved to another account): that door
      // only, never the whole integration.
      if (err?.kind !== 'forbidden' && this.handleServiceError(err, generation)) {
        return false;
      }
      if (err.kind === 'not_garadget') {
        if (!door.notGaradget) {
          this.logger.warn(`${door.name} does not expose the Garadget API (doorStatus)`);
        }
        door.notGaradget = true;
      } else if (door.online || !door.seen) {
        // offline, timeout: one line when it goes away.
        this.logger.info(`${door.name} is offline (${err.message})`);
      }
      door.online = false;
    }
    door.seen = true;
    await this.publishDoor(door, now);
    if (`${door.online}:${door.status}` !== before) {
      this.refreshWidget();
    }
    return true;
  }

  /** Updates the tracked state from a reading; fires the scene triggers. */
  track(door, reading, now, previousRead) {
    if (reading.sensor !== undefined) door.sensor = reading.sensor;
    if (reading.signal !== undefined) door.signal = reading.signal;
    if (!reading.status) {
      return;
    }
    const first = door.status === undefined;
    const estimate = reading.time ? now - reading.time.seconds * 1000 : now;
    const step = reading.time?.step ?? 1;
    let missed = false;
    if (reading.status !== door.status) {
      if (!first) {
        this.logger.debug(`${door.name}: ${door.status} -> ${reading.status}`);
      }
      door.status = reading.status;
      [door.changedAt, door.precision] = [estimate, step];
      // Changed before the previous attempt (the door was offline, or the
      // integration paused): seen late, like at start.
      missed = previousRead !== undefined && estimate < previousRead;
    } else if (estimate - door.changedAt > 2 * step * 1000 + 60_000) {
      // The same status, but a later change: a round trip happened between two
      // reads (open, closed, open again). A new opening for the trigger.
      [door.changedAt, door.precision] = [estimate, step];
      missed = true;
    } else if (step < door.precision) {
      // A finer unit: a better estimate of the same change.
      [door.changedAt, door.precision] = [estimate, step];
    }

    if (door.status === 'closed') {
      door.openSince = undefined;
      door.fired.clear();
      return;
    }
    if (missed) {
      door.openSince = undefined;
      door.fired.clear();
    }
    if (door.openSince === undefined) {
      door.openSince = door.changedAt;
      if (first || missed) {
        // Open before the integration saw it: no burst of past milestones.
        for (const minutes of OPEN_MILESTONES) {
          if (now - door.openSince >= minutes * 60_000) door.fired.add(minutes);
        }
      }
    }
    for (const minutes of OPEN_MILESTONES) {
      if (now - door.openSince >= minutes * 60_000 && !door.fired.has(minutes)) {
        door.fired.add(minutes);
        this.fireOpenTooLong(door, minutes);
      }
    }
  }

  fireOpenTooLong(door, minutes) {
    const device = this.gladys.externalIds(EXTERNAL_ID_TYPE, door.id).device;
    this.logger.info(`${door.name} open for ${minutes} minutes`);
    this.gladys
      .publishSceneEvent('door_open_too_long', {
        device,
        minutes,
        name: this.gladysName(door.id) ?? door.name,
      })
      .catch((err) => this.logger.warn(`Firing the scene trigger failed: ${err.message}`));
  }

  /** The name the user gave the door in Gladys. */
  gladysName(id) {
    const externalId = this.gladys.externalIds(EXTERNAL_ID_TYPE, id).device;
    return (this.gladys.devices ?? []).find((device) => device.external_id === externalId)?.name;
  }

  async publishDoor(door, now) {
    const ids = this.gladys.externalIds(EXTERNAL_ID_TYPE, door.id);
    const states = [...valuesOf(door, now, this.config.language)].map(([key, value]) => ({
      device_feature_external_id: ids.feature(key),
      ...(typeof value === 'number' ? { state: value } : value),
    }));
    try {
      await this.gladys.publishChangedStates(states, { heartbeat: TIMINGS.heartbeatMs });
    } catch (err) {
      this.logger.warn(`Publishing the states of ${door.name} failed: ${err.message}`);
    }
  }

  refreshWidget() {
    try {
      this.gladys.requestWidgetRefresh('garage_door');
    } catch {
      // Fire-and-forget nudge: nothing to do when it is dropped.
    }
  }

  // --- handlers --------------------------------------------------------------

  /** A door just added in Gladys: read it now and publish everything. */
  async onDeviceCreated(device) {
    const id = particleIdOf(this.gladys, device.external_id);
    if (!id) {
      return;
    }
    this.gladys.forgetPublishedStates(device.external_id);
    if (credentialsOf(this.config) && this.now() >= this.pausedUntil) {
      await this.readDoor(id);
    } else if (this.doors.has(id)) {
      await this.publishDoor(this.doors.get(id), this.now());
    }
    this.refreshWidget();
  }

  /** Fallback of the core scheduler: reads a door not read for half a period. */
  async onPoll(device) {
    const id = particleIdOf(this.gladys, device.external_id);
    const door = id ? this.doors.get(id) : undefined;
    if (!id || !credentialsOf(this.config) || this.now() < this.pausedUntil) {
      return;
    }
    if (door?.readAt !== undefined && this.now() - door.readAt < this.config.pollIntervalMs / 2) {
      return;
    }
    await this.readDoor(id);
  }

  /** Sends `open` or `close` to a door; throws an ActionFailure otherwise. */
  async command(externalId, command, origin) {
    if (!this.config.allowCommands) {
      this.logger.info(`Command ${command} refused (${origin}): commands are disabled`);
      throw new ActionFailure(MESSAGES.commandsDisabled);
    }
    if (!Object.hasOwn(COMMANDS, command)) {
      throw new ActionFailure(MESSAGES.unknownCommand);
    }
    const id = particleIdOf(this.gladys, externalId);
    if (!id) {
      throw new ActionFailure(MESSAGES.unknownDoor);
    }
    if (!credentialsOf(this.config)) {
      throw new ActionFailure(STATUS.noCredentials);
    }
    if (this.now() < this.pausedUntil) {
      // Credentials refused or rate limited: no request (a refused password
      // retried at each click would get the IP blocked by Particle).
      throw new ActionFailure(STATUS[this.problem] ?? STATUS.unreachable);
    }
    const door = this.doorOf(id);
    this.logger.info(`Command ${command} for ${door.name} (${origin})`);
    const generation = this.generation;
    try {
      await this.withToken((token) =>
        this.particle.callFunction(token, id, 'setState', COMMANDS[command]),
      );
    } catch (err) {
      this.logger.warn(`Command ${command} for ${door.name} failed: ${err.message}`);
      if (err instanceof ParticleError && err.kind === 'offline') {
        throw new ActionFailure(MESSAGES.offline);
      }
      if (err instanceof ParticleError && err.kind === 'refused') {
        throw new ActionFailure(MESSAGES.refused);
      }
      if (
        err instanceof ParticleError &&
        ['auth', 'mfa', 'rate_limited'].includes(err.kind) &&
        generation === this.generation
      ) {
        this.handleServiceError(err, generation);
        await this.publishStatus();
        throw new ActionFailure(STATUS[this.problem]);
      }
      throw new ActionFailure(MESSAGES.failed);
    }
    return command === 'open' ? MESSAGES.opening : MESSAGES.closing;
  }

  async onSetValue(device, feature) {
    const key = String(feature.external_id).split(':').pop();
    if (key !== 'open' && key !== 'close') {
      throw new ActionFailure(MESSAGES.unknownCommand);
    }
    await this.command(device.external_id, key, 'device button');
  }

  /** "Test the connection": the doors of the account, with their state. */
  async testConnection() {
    if (!credentialsOf(this.config)) {
      throw new ActionFailure(STATUS.noCredentials);
    }
    if (this.problem === 'rateLimited' && this.now() < this.pausedUntil) {
      throw new ActionFailure(STATUS.rateLimited);
    }
    // The user asks for a new try: a refused sign-in is tried once more.
    this.pausedUntil = 0;
    this.problem = undefined;
    const ok = await this.refreshAccount();
    if (!ok) {
      throw new ActionFailure(STATUS[this.problem] ?? STATUS.unreachable);
    }
    if (this.account.length === 0) {
      throw new ActionFailure(STATUS.noDoor);
    }
    await this.publishDiscovered();
    const out = {};
    for (const [language, report] of Object.entries(REPORT)) {
      const lines = this.account.map((device) => {
        const door = this.doors.get(device.id);
        const state = device.online
          ? door?.status
            ? STATES[language][door.status]
            : ''
          : report.offline;
        return `${device.name} (${device.id})${state ? `${report.colon}${state}` : ''}`;
      });
      out[language] = [report.found(this.account.length), ...lines].join('\n').slice(0, 1000);
    }
    return out;
  }
}

/**
 * Wires the SDK to the app. Returns the app, `ready` resolving once the first
 * start after a connection is over.
 */
export function registerHandlers(gladys, options = {}) {
  const app = new GaradgetApp(gladys, options);
  const log = app.logger;

  // Starts run one after the other: a reconnection and a configuration
  // update arriving together never leave two timers.
  let chain = Promise.resolve();
  const restart = (rawConfig) => {
    chain = chain
      .then(() => app.start(rawConfig))
      .catch((err) => log.error(`Start failed: ${err.message}`));
    return chain;
  };

  gladys.on('connected', async () => {
    app.ready = restart();
    await app.ready;
  });
  gladys.on('disconnected', () => app.stop());

  gladys.onConfigUpdated(async (config) => {
    log.info('Configuration updated');
    app.statusKey = undefined;
    await restart(config);
  });
  gladys.onScanRequest(async () => {
    await app.refreshAccount();
    await app.publishDiscovered();
  });
  gladys.onDeviceCreated((device) => app.onDeviceCreated(device));
  gladys.onDeviceUpdated(async () => app.refreshWidget());
  gladys.onDeviceDeleted(async (device) => {
    const id = particleIdOf(gladys, device.external_id);
    if (id) app.doors.delete(id);
    app.refreshWidget();
  });
  gladys.onPoll((device) => app.onPoll(device));
  gladys.onSetValue((device, feature) => app.onSetValue(device, feature));
  gladys.onAction('test_connection', () => app.testConnection());
  for (const [key, handler] of Object.entries(createSceneActions(app))) {
    gladys.onSceneAction(key, handler);
  }
  for (const [key, widget] of Object.entries(createWidgets(app))) {
    gladys.onWidgetGet(key, widget.get);
    gladys.onWidgetAction(key, widget.action);
  }
  return app;
}
