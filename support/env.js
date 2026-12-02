/**
 * Settings and the dev-only guard (UI-Test-Design.md §3).
 *
 * Every setting comes from the environment, then `.env` (git-ignored), then the defaults below.
 * The suite refuses to start unless both the UI and the API are on this machine or on the local
 * Docker network: prod (GCP, free tier, real data) is never reachable from here.
 */
const crypto = require('node:crypto');
const path = require('node:path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

/** Hosts that can only be the local dev stack. host.docker.internal: `act` reaching the host machine. */
const DEV_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  '[::1]',
  'music-ui',
  'music-ui-prod',
  'music-api',
  'host.docker.internal',
]);

class NotDevError extends Error {
  constructor(name, url) {
    super(
      `${name}=${url} is not the local dev stack. This suite only runs against dev ` +
        `(${[...DEV_HOSTS].join(', ')}). Never point it at prod.`,
    );
    this.name = 'NotDevError';
  }
}

const trimSlash = (url) => String(url).replace(/\/+$/, '');

function assertDevUrl(name, url) {
  let host;
  try {
    host = new URL(url).hostname;
  } catch {
    throw new NotDevError(name, url);
  }
  if (!DEV_HOSTS.has(host)) throw new NotDevError(name, url);
  return url;
}

/**
 * The run ID ({run}): 6 hex characters, new for every run, shared by everything in this process
 * (the config, the hooks and the test files all read it from process.env).
 */
process.env.RUNLIST_RUN ||= crypto.randomBytes(3).toString('hex');

const flag = (value, fallback) => (value == null || value === '' ? fallback : /^(1|true|yes|on)$/i.test(value));

const env = {
  UI_URL: trimSlash(process.env.UI_URL || 'http://localhost:5173'),
  API_URL: trimSlash(process.env.API_URL || 'http://localhost:8081/api/v1'),
  PROD_IMAGE_URL: trimSlash(process.env.PROD_IMAGE_URL || 'http://localhost:8082'),
  RUN: process.env.RUNLIST_RUN,
  ADMIN_USERNAME: process.env.APP_ADMIN_USERNAME || '',
  ADMIN_PASSWORD: process.env.APP_ADMIN_PASSWORD || '',
  HEADLESS: flag(process.env.HEADLESS, true),
  // Browsers in parallel. The API's bcrypt (every sign-up and login) is the ceiling: 3 suits a laptop.
  CONCURRENCY: Number(process.env.CONCURRENCY || 3),
  /** Opt-in groups (UI-Test-Design.md §9): they need something more than the default stack. */
  PRODIMAGE: flag(process.env.PRODIMAGE, false),
  SEED: flag(process.env.SEED, false),
};

/** Throws NotDevError unless UI_URL, API_URL and PROD_IMAGE_URL are all dev. */
function assertDev() {
  assertDevUrl('UI_URL', env.UI_URL);
  assertDevUrl('API_URL', env.API_URL);
  assertDevUrl('PROD_IMAGE_URL', env.PROD_IMAGE_URL);
}

// Checked when this module loads: the config file requires it, so nothing starts on a bad URL.
assertDev();

module.exports = { env, assertDev, assertDevUrl, NotDevError, DEV_HOSTS };
