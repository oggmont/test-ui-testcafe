/** UT-A11Y-01 Accessibility smoke (§11.15) · UT-X-01 … UT-X-06 Cross-cutting tests (§12). */
const { ClientFunction, Selector } = require('testcafe');
const { env } = require('../../support/env');
const { cases } = require('../../support/cases');
const { data, fresh, RUN } = require('../../support/data');
const S = require('../../support/session');
const { AXE_SCRIPT, seriousViolations, describe } = require('../../support/a11y');
const { LoginPage } = require('../../pages/auth.pages');
const { PlaylistPage, SongsPage, HomePage, ProfilePage } = require('../../pages/app.pages');
const {
  Header,
  PlaylistFormDialog,
  ReplaceDialog,
  LoginPromptDialog,
  hearts,
  Toast,
} = require('../../pages/components');
const L = require('../../support/locators');

const header = new Header();

/** The screens of UT-A11Y-01-H1 (and UT-X-01), each with who looks at it. */
const SCREENS = [
  { name: '/login', who: 'anon', path: () => '/login' },
  { name: '/signup', who: 'anon', path: () => '/signup' },
  { name: '/', who: 'fresh', path: () => '/' },
  { name: '/songs', who: 'fresh', path: () => '/songs' },
  { name: '/songs?q=come+together', who: 'fresh', path: () => '/songs?q=come+together' },
  { name: '/discover', who: 'fresh', path: () => '/discover' },
  { name: '/playlists/{pl_public} (owner)', who: 'owner', path: () => `/playlists/${data().pl.public.id}` },
  { name: '/playlists/{pl_public} (visitor)', who: 'fresh', path: () => `/playlists/${data().pl.public.id}` },
  { name: '/u/{me}', who: 'fresh', path: (me) => `/u/${me.username}` },
];

async function openScreen(t, screen) {
  let me = null;
  if (screen.who === 'anon') await S.open(t, screen.path());
  else {
    me = screen.who === 'owner' ? data().users.owner : await fresh(t);
    await S.fastLogin(t, me, screen.path(me));
  }
  await t.expect(L.role('heading', { level: 1 }).exists).ok();
  // Let the sections finish loading (no skeletons left).
  await t.expect(Selector('[aria-busy="true"], [role="status"] .visually-hidden').exists).notOk({ timeout: 15_000 });
  return me;
}

fixture('UT-A11Y-01 Accessibility smoke').page(`${env.UI_URL}/login`).clientScripts(AXE_SCRIPT);
let it = cases();

for (const screen of SCREENS) {
  // Signed in, the header's Account menu button fails axe's label-in-name rule (F-04), and avatar
  // colors fail contrast for some usernames (F-05).
  const knownIssue = screen.who === 'anon' ? undefined : 'F-04';
  it('UT-A11Y-01-H1', 'No serious violations', { suffix: screen.name, knownIssue }, async (t) => {
    await openScreen(t, screen);
    const violations = await seriousViolations(t, screen.name);
    await t.expect(violations).eql([], describe(violations));
  });
}

const DIALOGS = [
  {
    name: 'New playlist',
    open: async (t) => {
      await S.fastLogin(t, await fresh(t), '/');
      await t.click(header.newPlaylist);
      return new PlaylistFormDialog('New playlist').root;
    },
  },
  {
    name: 'Edit details',
    open: async (t) => {
      const me = await fresh(t);
      const p = await me.playlist(`Draft ${RUN}`);
      await S.fastLogin(t, me, `/playlists/${p.id}`);
      await t.click(new PlaylistPage().editDetails);
      return new PlaylistFormDialog('Edit details').root;
    },
  },
  {
    name: 'Replace',
    open: async (t) => {
      const me = await fresh(t);
      await me.fiveFavorites();
      const f = await me.playlist(`F ${RUN}`);
      await S.fastLogin(t, me, `/playlists/${f.id}`);
      await t.click(new PlaylistPage().favorite);
      return new ReplaceDialog().root;
    },
  },
  {
    name: 'Log in to favorite',
    open: async (t) => {
      await new PlaylistPage().open(data().pl.public.id);
      await t.click(new PlaylistPage().favorite);
      return new LoginPromptDialog().root;
    },
  },
];

for (const dialog of DIALOGS) {
  it('UT-A11Y-01-H1', 'No serious violations', { suffix: `dialog ${dialog.name}` }, async (t) => {
    const root = await dialog.open(t);
    await t.expect(root.exists).ok();
    await t.wait(300); // the open animation
    const violations = await seriousViolations(t, dialog.name);
    await t.expect(violations).eql([], describe(violations));
  });
}

it('UT-A11Y-01-H2', 'Hearts are named toggles', async (t) => {
  await S.fastLogin(t, await fresh(t), '/discover');
  await t.expect(hearts.count).gte(1);
  for (let i = 0; i < (await hearts.count); i += 1) {
    const heart = hearts.nth(i);
    const name = await heart.parent('[data-testid="playlist-card"]').find('[data-testid="card-name"]').innerText;
    await t.expect(heart.tagName).eql('button');
    await t.expect(heart.getAttribute('aria-pressed')).match(/^(true|false)$/);
    await t.expect(heart.getAttribute('aria-label')).contains(name);
  }
});

it('UT-A11Y-01-H3', 'Dialogs trap and return focus', { knownIssue: 'F-06' }, async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.expect(new HomePage().greeting.exists).ok();
  // A keyboard user: focus New playlist, open it with Enter.
  const opener = header.newPlaylist;
  await ClientFunction(() => opener().focus(), { dependencies: { opener } })();
  await t.expect(opener.focused).ok();
  await t.pressKey('enter');
  const dialog = new PlaylistFormDialog('New playlist');
  await t.expect(dialog.root.exists).ok();
  const focusInDialog = ClientFunction(() => Boolean(document.activeElement?.closest('[role="dialog"]')));
  for (let i = 0; i < 10; i += 1) {
    await t.pressKey('tab');
    await t.expect(await focusInDialog()).ok(`focus left the dialog after ${i + 1} Tab`);
  }
  await t.pressKey('esc');
  await t.expect(dialog.root.exists).notOk();
  await t.expect(header.newPlaylist.focused).ok('focus is back on New playlist');
});

it('UT-A11Y-01-H4', 'Errors are linked', async (t) => {
  const login = await new LoginPage().open();
  await t.click(login.submit);
  for (const input of [login.username, login.password]) {
    await t.expect(input.getAttribute('aria-invalid')).eql('true');
    const ids = (await input.getAttribute('aria-describedby')) ?? '';
    await t.expect(ids.length).gt(0);
    const message = Selector((idList) => {
      for (const id of idList.split(/\s+/)) {
        const el = document.getElementById(id);
        if (el?.textContent) return el;
      }
      return null;
    });
    await t.expect(message(ids).exists).ok();
  }
});

it('UT-A11Y-01-H5', 'Search count is announced', async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  const songs = new SongsPage();
  await songs.type('come together');
  await t.expect(songs.status.innerText).match(/songs? match/);
  await t.expect(songs.status.getAttribute('role')).eql('status');
});

// ---- UT-X ----------------------------------------------------------------------------------------

fixture('UT-X Cross-cutting tests').page(`${env.UI_URL}/login`);
it = cases();

for (const screen of SCREENS.filter((s) => s.who !== 'anon')) {
  it('UT-X-01', 'No console errors', { suffix: screen.name, category: 'happy', priority: 'p2' }, async (t) => {
    await openScreen(t, screen);
    const { error } = await t.getBrowserConsoleMessages();
    await t.expect(error).eql([], `console errors on ${screen.name}`);
  });
}

it('UT-X-02', 'Reload on any route', { tags: ['prodimage'], category: 'happy' }, async (t) => {
  const me = await fresh(t);
  const token = await me.newRefreshToken();
  await t.navigateTo(`${env.PROD_IMAGE_URL}/login`);
  await S.setRefreshToken(token);
  for (const path of ['/songs?q=abc', '/discover', `/playlists/${data().pl.public.id}`, `/u/${me.username}`]) {
    await t.navigateTo(`${env.PROD_IMAGE_URL}${path}`);
    await t.eval(() => window.location.reload());
    await t.expect(L.role('heading', { level: 1 }).exists).ok(`${path} renders after a reload`);
    await t.expect(Selector('body').innerText).notContains('404 Not Found');
  }
});

it('UT-X-03', 'Markup never runs', { category: 'invalid' }, async (t) => {
  const name = `<img src=x onerror=alert(1)> ${RUN}`;
  const description = '<script>alert(2)</script>';
  await t.setNativeDialogHandler(() => true);
  const me = await fresh(t);
  const p = await me.playlist(name, { description });
  await me.favorite(p.id);
  await S.fastLogin(t, me, `/playlists/${p.id}`);
  const page = new PlaylistPage();
  await t.expect(page.heading.innerText).eql(name);
  await t.expect(page.description.innerText).eql(description);
  const home = await new HomePage().open();
  await t.expect(home.favoriteCards.card(name).exists).ok();
  await t.expect(home.songTable.rows.count).eql(6);
  await t.click(home.songTable.rows.nth(0).find('button[aria-label^="Add "]'));
  await t.expect(new SongsPage().menu.item(name).exists).ok();
  await t.pressKey('esc');
  await new ProfilePage().open(me.username);
  await t.expect(new ProfilePage().cards.card(name).exists).ok();
  await t.expect(Selector('img[src="x"]').exists).notOk('no markup was rendered');
  await t.expect(await t.getNativeDialogHistory()).eql([], 'no alert ran');
});

it('UT-X-04', 'Toast timing', { category: 'happy' }, async (t) => {
  const me = await fresh(t);
  const p = await me.playlist(`Timing ${RUN}`);
  await S.fastLogin(t, me, `/playlists/${p.id}`);
  const page = new PlaylistPage();
  const toast = new Toast();
  await t.click(page.favorite);
  await t.expect(toast.root.exists).ok();
  const shown = Date.now();
  await t.hover(page.heading); // the pointer away from the toast
  await t.expect(toast.root.exists).notOk({ timeout: 10_000 });
  const lasted = Date.now() - shown;
  await t.expect(lasted).within(4_000, 6_500, `the toast lasted ${lasted} ms`);
  // Hovered, it stays.
  await t.click(page.favorite);
  await t.expect(toast.root.exists).ok();
  await t.hover(toast.root);
  await t.wait(7_000);
  await t.expect(toast.root.exists).ok('stays while the pointer is over it');
});

it('UT-X-05', 'Cold start', { category: 'happy' }, async (t) => {
  const started = Date.now();
  await S.open(t, '/login');
  await t.expect(L.heading('Log in').exists).ok({ timeout: 30_000 });
  await t.expect(Date.now() - started).lt(30_000);
});

it('UT-X-06', 'Security headers', { tags: ['prodimage'], category: 'happy', priority: 'p3' }, async (t) => {
  const res = await fetch(`${env.PROD_IMAGE_URL}/`);
  await t.expect(res.headers.get('x-frame-options')).eql('DENY');
  await t.expect(res.headers.get('x-content-type-options')).eql('nosniff');
  await t.expect(res.headers.get('referrer-policy')).eql('strict-origin-when-cross-origin');
  const health = await fetch(`${env.PROD_IMAGE_URL}/healthz`);
  await t.expect(health.status).eql(200);
  await t.expect((await health.text()).trim()).eql('ok');
});
