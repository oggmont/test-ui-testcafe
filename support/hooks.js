/**
 * Global hooks (.testcaferc.js `hooks`): the run's setup and cleanup, and each test's cleanup.
 *
 *   testRun.before  dev guard, warm the dev server, create the run data (§5)
 *   test.before     wait for the run data; no request blocks; a 1280 × 800 window unless the
 *                   test's meta says phone or tablet (§3)
 *   test.after      clear request blocks; delete the users this test created (fresh users and
 *                   form sign-ups)
 *   testRun.after   delete the fixture users and anything left behind
 */
const fs = require('node:fs');
const path = require('node:path');
const { env, assertDev } = require('./env');
const { setUpRun, whenRunReady, tearDownRun, PW } = require('./data');
const { TestUser, deleteAll } = require('./users');
const { VIEWPORTS } = require('./viewports');
const { clearBlocks } = require('./network');

const log = (...args) => console.log('\x1b[34m[runlist]\x1b[0m', ...args);

/** Ask the Vite dev server for every screen's module once, so the first test doesn't wait for it. */
async function warmUp() {
  const started = Date.now();
  const modules = [
    '/',
    '/src/main.jsx',
    ...['Login', 'Signup', 'Home', 'Songs', 'Discover', 'Playlist', 'Profile'].map((p) => `/src/pages/${p}Page.jsx`),
  ];
  for (const m of modules) {
    try {
      await fetch(`${env.UI_URL}${m}`, { signal: AbortSignal.timeout(30_000) });
    } catch {
      // A prod-like build doesn't have /src: the page itself is enough.
    }
  }
  const res = await fetch(`${env.UI_URL}/login`, { signal: AbortSignal.timeout(30_000) }).catch((e) => e);
  if (!(res instanceof Response) || !res.ok) {
    throw new Error(`The UI doesn't answer at ${env.UI_URL} (${res.message ?? res.status}). Start it: make stack-up`);
  }
  log(`UI answers at ${env.UI_URL} (warm-up ${Date.now() - started} ms)`);
}

/**
 * Not `async` on purpose: the run data's promise must exist before this returns control, because
 * TestCafe starts the tests of the other browsers (concurrency) without waiting for this hook.
 */
function testRunBefore() {
  assertDev();
  log(`run ${env.RUN} · UI ${env.UI_URL} · API ${env.API_URL}`);
  const ready = warmUp().then(() => setUpRun());
  // Publish now; setUpRun() publishes its own promise too, once the warm-up is done.
  globalThis.__runlistData.ready ??= ready;
  return ready.then(describeRun);
}

function describeRun(data) {
  const summary = {
    run: data.run,
    users: Object.fromEntries(Object.entries(data.users).map(([k, u]) => [k, u.username])),
    playlists: Object.fromEntries(Object.entries(data.pl).map(([k, p]) => [k, { id: p.id, name: p.name }])),
    catalog: { ...data.catalog, tMany: data.catalog.tMany.length },
  };
  fs.mkdirSync(path.join(__dirname, '..', 'reports'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, '..', 'reports', 'run-data.json'), JSON.stringify(summary, null, 2));
  log(`run data ready: ${Object.values(summary.users).join(', ')}`);
}

async function testRunAfter() {
  const failures = await tearDownRun();
  if (failures.length) log(`cleanup left ${failures.length} user(s) behind (make sweep):\n  ${failures.join('\n  ')}`);
  else log('cleanup: every user this run created is deleted');
}

async function testBefore(t) {
  await whenRunReady();
  await clearBlocks(t); // a request block lives in the browser, not in the test: never inherit one
  const meta = t.testRun?.test?.meta ?? {};
  const size = VIEWPORTS[meta.viewport] ?? VIEWPORTS.desktop;
  await t.resizeWindow(size.width, size.height);
}

async function testAfter(t) {
  await clearBlocks(t);
  const users = t.ctx.users ?? [];
  // Sign-ups through the form: delete them if they were created (a login that fails means no).
  for (const username of t.ctx.signups ?? []) {
    users.push(TestUser.existing({ username, password: PW, displayName: username }));
  }
  const failures = [];
  for (const user of users) {
    try {
      await user.delete();
    } catch (error) {
      if (error.status !== 401) failures.push(`${user.username}: ${error.message}`);
    }
  }
  if (failures.length) log(`test cleanup failed:\n  ${failures.join('\n  ')}`);
}

module.exports = {
  testRun: { before: testRunBefore, after: testRunAfter },
  test: { before: testBefore, after: testAfter },
  deleteAll,
};
