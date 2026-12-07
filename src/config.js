// -----------------------------------------------------------------------------
// Configuration: DEFAULT_CONFIG mirrors the manifest defaults
// (test/manifest.test.js keeps them in sync), normalizeConfig never throws.
// -----------------------------------------------------------------------------

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

export const POLL_INTERVAL = { min: 15, max: 3600 };

export const DEFAULT_CONFIG = {
  access_token: '',
  username: '',
  password: '',
  doors: '',
  poll_interval: 30,
  allow_commands: false,
  language: 'fr',
};

const text = (value) => (typeof value === 'string' ? value.trim() : '');

/**
 * @returns {{ accessToken: string, username: string, password: string,
 *   doors: string[], pollIntervalMs: number, allowCommands: boolean, language: string }}
 */
export function normalizeConfig(raw = {}) {
  const config = { ...DEFAULT_CONFIG, ...(raw ?? {}) };
  let seconds = Number(config.poll_interval);
  if (!Number.isFinite(seconds)) {
    seconds = DEFAULT_CONFIG.poll_interval;
  }
  seconds = Math.min(POLL_INTERVAL.max, Math.max(POLL_INTERVAL.min, Math.round(seconds)));
  return {
    accessToken: text(config.access_token),
    username: text(config.username),
    // A password may begin or end with a space: kept as typed.
    password: typeof config.password === 'string' ? config.password : '',
    doors: text(config.doors)
      .split(/[,;\n]/)
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean),
    pollIntervalMs: seconds * 1000,
    allowCommands: config.allow_commands === true || config.allow_commands === 'true',
    language: LANGUAGES.includes(config.language) ? config.language : DEFAULT_CONFIG.language,
  };
}

/** Which credentials the configuration holds: 'token', 'password' or undefined. */
export function credentialsOf(config) {
  if (config.accessToken) {
    return 'token';
  }
  if (config.username && config.password) {
    return 'password';
  }
  return undefined;
}
