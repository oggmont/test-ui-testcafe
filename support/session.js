/**
 * Fast login (UI-Test-Design.md §5.4) and browser-storage helpers.
 *
 * Only the Login and Sign up cases use the forms. Every other case asks the API for a new refresh
 * token and hands it to the app through sessionStorage. Never TestCafe `Role`: it restores saved
 * storage, which would replay a refresh token the API has already rotated, and the API then
 * revokes the whole session.
 */
const { ClientFunction } = require('testcafe');
const { env } = require('./env');

const REFRESH_KEY = 'runlist.refresh_token';

const getUrl = ClientFunction(() => window.location.href);
const setSessionItem = ClientFunction((key, value) => window.sessionStorage.setItem(key, value));
const getSessionItem = ClientFunction((key) => window.sessionStorage.getItem(key));
const sessionKeys = ClientFunction(() => Object.keys(window.sessionStorage));
const localKeys = ClientFunction(() => Object.keys(window.localStorage));

/** The path and query of the page, e.g. "/songs?q=come+together" ('' mid-navigation). */
async function currentPath() {
  try {
    const url = new URL(await getUrl());
    return `${url.pathname}${url.search}`;
  } catch {
    return '';
  }
}

/** Waits until the browser is at `path` (exact path + query, or a RegExp on it). */
async function expectPath(t, path, options = {}) {
  const matches = (value) => (path instanceof RegExp ? path.test(value) : value === path);
  const timeout = options.timeout ?? 15_000;
  const until = Date.now() + timeout;
  let last = '';
  while (Date.now() < until) {
    last = await currentPath();
    if (matches(last)) break;
    await t.wait(100);
  }
  await t.expect(matches(last)).ok(`Expected the URL path ${path}, got ${last}`);
}

/** Open a path of the app (relative to UI_URL). */
function open(t, path = '/') {
  return t.navigateTo(`${env.UI_URL}${path}`);
}

/**
 * Sign the browser in as `user` and open `path`. A new refresh token every time (§4.2).
 */
async function fastLogin(t, user, path = '/') {
  const token = await user.newRefreshToken();
  if (!(await getUrl()).startsWith(env.UI_URL)) await open(t, '/login');
  await setSessionItem(REFRESH_KEY, token);
  await open(t, path);
}

const refreshToken = () => getSessionItem(REFRESH_KEY);
const setRefreshToken = (value) => setSessionItem(REFRESH_KEY, value);

const reload = ClientFunction(() => window.location.reload());

module.exports = {
  REFRESH_KEY,
  fastLogin,
  open,
  getUrl,
  currentPath,
  expectPath,
  refreshToken,
  setRefreshToken,
  sessionKeys,
  localKeys,
  reload,
};
