/**
 * The run's test data (UI-Test-Design.md §5): the catalog, the read-only fixture users and
 * playlists, and the `fresh` users a single test creates and owns.
 *
 * The run data is built once in the global `testRun.before` hook (.testcaferc.js) and shared
 * through `globalThis`: TestCafe runs every test of a run in this one Node process, also with
 * `concurrency` > 1 (that only adds browser windows).
 */
const { env } = require('./env');
const { get } = require('./api');
const { TestUser, deleteAll } = require('./users');

const RUN = env.RUN;

/** Placeholders of §5.1. */
const PW = `Test-pass-${RUN}`;
const MISSING_ID = 999999999;
const MISSING = `missing-${RUN}`;
const Q = {
  known: 'come together',
  accent: 'jose jose',
  none: `zzqx${RUN}`,
};

const state = (globalThis.__runlistData ??= { data: null, ready: null, fresh: 0 });

/** §5.5: songs by name, resolved once per run. */
async function resolveCatalog() {
  const album = await get('/artists/the-beatles/albums/abbey-road');
  const tracks = (await get(`/albums/${album.album_id}/tracks`, { query: { limit: 5 } })).items;
  const [t1, t2, t3, t4, t5] = tracks.map((t) => ({ id: t.track_id, name: t.name }));
  // {t_many}: distinct songs for full playlists, never one of {t1}…{t5} (the cases add those).
  const known = new Set(tracks.map((t) => t.track_id));
  const tMany = [];
  while (tMany.length < 21) {
    for (const item of (await get('/tracks/random', { query: { limit: 25 } })).items) {
      if (!known.has(item.track_id) && !tMany.includes(item.track_id)) tMany.push(item.track_id);
    }
  }
  let qMany = 'love';
  for (const q of ['love', 'you', 'the']) {
    if ((await get('/tracks', { query: { q, limit: 1 } })).total > 20) {
      qMany = q;
      break;
    }
  }
  if (t1.name !== 'Come Together' || t2.name !== 'Something') {
    throw new Error(`Unexpected catalog: Abbey Road starts with ${t1.name}, ${t2.name}`);
  }
  return { t1, t2, t3, t4, t5, tMany: tMany.slice(0, 21), qMany };
}

/** §5.2: the run's users and playlists. Read-only for every test. */
async function createRunData() {
  const catalog = await resolveCatalog();
  const t123 = [catalog.t1, catalog.t2, catalog.t3];
  const u = (role) => `t${RUN}.${role}`;

  const owner = await TestUser.signUp({ username: u('owner'), displayName: 'Ana García', countryCode: 'MX' });
  const fan = await TestUser.signUp({ username: u('fan'), displayName: 'Ben Carter' });
  const stranger = await TestUser.signUp({ username: u('stranger'), displayName: 'Kenji Watanabe' });
  const editor = await TestUser.signUp({ username: u('editor'), displayName: 'Diego Ramos' });
  const viewer = await TestUser.signUp({ username: u('viewer'), displayName: 'Sofía López' });

  const plPrivate = await owner.playlist(`Hidden ${RUN}`, { tracks: t123, description: 'Not for sharing.' });
  const plPublic = await owner.playlist(`Shown ${RUN}`, { tracks: t123, description: 'Songs for the drive.' });
  const plFanned = await owner.playlist(`Fanned ${RUN}`, { tracks: [catalog.t1, catalog.t2] });
  const plEmpty = await owner.playlist(`Empty ${RUN}`);
  const plShared = await owner.playlist(`Shared ${RUN}`, { tracks: [catalog.t1] });

  await owner.favorite(plPublic.id);
  await fan.favorite(plPublic.id);
  // Public only through fan: the owner opens it up, fan favorites it, the owner steps back.
  await owner.favorite(plFanned.id);
  await fan.favorite(plFanned.id);
  await owner.unfavorite(plFanned.id);
  await owner.addCollaborator(plShared.id, editor.username, 'editor');
  await owner.addCollaborator(plShared.id, viewer.username, 'viewer');

  const admin =
    env.ADMIN_USERNAME && env.ADMIN_PASSWORD
      ? TestUser.existing({ username: env.ADMIN_USERNAME, password: env.ADMIN_PASSWORD, displayName: 'admin' })
      : null;

  return {
    run: RUN,
    catalog,
    users: { owner, fan, stranger, editor, viewer },
    admin,
    pl: { private: plPrivate, public: plPublic, fanned: plFanned, empty: plEmpty, shared: plShared },
  };
}

/**
 * Called by the testRun.before hook. The promise is published before the first await: with
 * concurrency, TestCafe lets the other browsers start their tests while this hook still runs, so
 * the global test.before hook waits on it (whenRunReady).
 */
function setUpRun() {
  state.ready = createRunData().then((created) => {
    state.data = created;
    return created;
  });
  return state.ready;
}

/** Resolves once the run data exists (rejects if creating it failed). */
async function whenRunReady(timeout = 180_000) {
  const until = Date.now() + timeout;
  while (!state.ready && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 100));
  if (!state.ready) throw new Error('The run data was never created (testRun.before hook).');
  return state.ready;
}

/** Called by the testRun.after hook: the fixture users and anything a test left behind. */
async function tearDownRun() {
  const failures = await deleteAll();
  state.data = null;
  return failures;
}

/** The run data, for tests and page objects. */
function data() {
  if (!state.data) throw new Error('Run data is missing: the testRun.before hook (.testcaferc.js) did not run.');
  return state.data;
}

/**
 * `fresh`: a new user for one test, deleted after it (global test.after hook). Display name
 * Sofía López unless given; `fresh2` in the design is Diego Ramos.
 */
async function fresh(t, displayName = 'Sofía López', { countryCode } = {}) {
  state.fresh += 1;
  const user = await TestUser.signUp({ username: `t${RUN}.f${state.fresh}`, displayName, countryCode });
  (t.ctx.users ??= []).push(user);
  return user;
}

/** A fresh username that isn't signed up yet (sign-up cases). Registered for cleanup by the test. */
function newUsername(t, prefix = 's') {
  state.fresh += 1;
  const username = `t${RUN}.${prefix}${state.fresh}`;
  (t.ctx.signups ??= []).push(username);
  return username;
}

module.exports = { data, fresh, newUsername, setUpRun, whenRunReady, tearDownRun, RUN, PW, MISSING_ID, MISSING, Q };
