/**
 * Network failures for the R cases (`intercept`) and canned answers for the `mock` cases
 * (UI-Test-Design.md §8, §17).
 *
 * - block(): a real network failure (status 0 in the app) through Chrome DevTools
 *   (`Network.setBlockedURLs`), on the CDP session TestCafe's native automation already holds.
 *   The block survives reloads until unblock(). It matches every method, so block a write's URL
 *   only after the page has loaded.
 * - RequestMock (TestCafe) answers matching requests with a status and body of our choosing.
 */
const { RequestMock } = require('testcafe');

async function cdp(t) {
  const client = await t.getCurrentCDPSession();
  if (!client) throw new Error('No Chrome DevTools session: the intercept cases need Chrome with native automation.');
  return client;
}

/** Block requests whose URL matches any of the patterns (`*` wildcards, as Chrome takes them). */
async function block(t, ...patterns) {
  const client = await cdp(t);
  await client.Network.enable();
  await client.Network.setBlockedURLs({ urls: patterns });
}

async function unblock(t) {
  const client = await cdp(t);
  await client.Network.setBlockedURLs({ urls: [] });
}

/** unblock() that never fails: the global hooks call it around every test. */
async function clearBlocks(t) {
  try {
    const client = await t.getCurrentCDPSession();
    await client?.Network.setBlockedURLs({ urls: [] });
  } catch {
    // No DevTools session (the browser is gone): nothing is blocked either.
  }
}

/** Clipboard access for Copy link (UT-PL-04). Returns false when Chrome refuses it. */
async function grantClipboard(t, origin) {
  try {
    const client = await cdp(t);
    await client.Browser.grantPermissions({
      origin,
      permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'],
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * A real Enter key press through DevTools. TestCafe emulates Enter in a form by calling
 * `form.submit()`, which skips the app's submit handler; a real key press triggers the
 * browser's implicit submission and the `submit` event, as a person's would.
 */
async function pressEnter(t) {
  const client = await cdp(t);
  const key = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 };
  await client.Input.dispatchKeyEvent({ type: 'keyDown', text: '\r', unmodifiedText: '\r', ...key });
  await client.Input.dispatchKeyEvent({ type: 'keyUp', ...key });
}

/**
 * A person's double click through DevTools: two presses back to back (clickCount 1, then 2).
 * TestCafe's doubleClick waits for the page's requests between its clicks, which hides
 * double-submit bugs.
 */
async function realDoubleClick(t, selector) {
  const client = await cdp(t);
  const box = await selector.with({ boundTestRun: t }).boundingClientRect;
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  for (const clickCount of [1, 2]) {
    await client.Input.dispatchMouseEvent({ type: 'mousePressed', x, y, button: 'left', clickCount });
    await client.Input.dispatchMouseEvent({ type: 'mouseReleased', x, y, button: 'left', clickCount });
  }
}

/**
 * Open `url` in a new tab of the same browser (a new top-level browsing context: its own
 * sessionStorage), wait until it settles, and return its path. The tab is closed afterwards.
 * Native automation drives one window only, so this goes through the DevTools Target domain.
 */
async function pathInNewTab(t, url, { settle = (path) => path !== '/', timeout = 20_000 } = {}) {
  const client = await cdp(t);
  const { targetId } = await client.Target.createTarget({ url, newWindow: false, background: true });
  try {
    const { sessionId } = await client.Target.attachToTarget({ targetId, flatten: true });
    const until = Date.now() + timeout;
    let path = '';
    while (Date.now() < until) {
      const { result } = await client.send(
        'Runtime.evaluate',
        { expression: 'location.pathname + location.search', returnByValue: true },
        sessionId,
      );
      path = result.value;
      if (settle(path)) break;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    return path;
  } finally {
    await client.Target.closeTarget({ targetId }).catch(() => {});
  }
}

const JSON_HEADERS = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };

/** A RequestMock answering GETs to `url` (RegExp) with `body` and `status`. */
function mockGet(url, body, status = 200) {
  return RequestMock().onRequestTo({ url, method: 'GET' }).respond(body, status, JSON_HEADERS);
}

/** Answer `url` with `status` (a server error) and the API's error envelope. */
function mockFailure(url, status = 503, method = 'GET') {
  return RequestMock()
    .onRequestTo({ url, method })
    .respond({ error: { code: 'unavailable', message: 'Service unavailable' } }, status, JSON_HEADERS);
}

const EMPTY_PAGE = (limit) => ({ items: [], limit, offset: 0, total: 0 });

module.exports = {
  block,
  unblock,
  clearBlocks,
  grantClipboard,
  pressEnter,
  realDoubleClick,
  pathInNewTab,
  mockGet,
  mockFailure,
  EMPTY_PAGE,
  cdp,
};
