/** UT-NAV-01 … UT-NAV-05: header, routes, not found, a new build (UI-Test-Design.md §11.3). */
const { RequestMock, Selector, ClientFunction } = require('testcafe');
const { env } = require('../../support/env');
const { cases } = require('../../support/cases');
const { data, fresh } = require('../../support/data');
const S = require('../../support/session');
const { LoginPage } = require('../../pages/auth.pages');
const { SongsPage, DiscoverPage, HomePage, NotFoundPage } = require('../../pages/app.pages');
const { Header, GuestHeader, TabBar } = require('../../pages/components');
const L = require('../../support/locators');

const header = new Header();
const guest = new GuestHeader();
const home = new HomePage();
const songs = new SongsPage();
const discover = new DiscoverPage();
const back = ClientFunction(() => window.history.back());
const forward = ClientFunction(() => window.history.forward());

fixture('UT-NAV-01 Header navigation').page(`${env.UI_URL}/login`);
let it = cases();

it('UT-NAV-01-H1', 'Nav links', async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  for (const [name, path] of [
    ['Songs', '/songs'],
    ['Discover', '/discover'],
    ['Home', '/'],
  ]) {
    await t.click(header.navLink(name));
    await S.expectPath(t, path);
    await t.expect(header.navLink(name).getAttribute('aria-current')).eql('page');
    for (const other of ['Home', 'Songs', 'Discover'].filter((n) => n !== name)) {
      await t.expect(header.navLink(other).hasAttribute('aria-current')).notOk();
    }
  }
});

it('UT-NAV-01-H2', 'Logo goes Home', async (t) => {
  await S.fastLogin(t, await fresh(t), '/discover');
  await t.expect(discover.heading.exists).ok();
  await t.click(header.home);
  await S.expectPath(t, '/');
});

it('UT-NAV-01-H3', 'My profile', async (t) => {
  const me = await fresh(t);
  await S.fastLogin(t, me, '/');
  await header.goToMyProfile();
  await S.expectPath(t, `/u/${me.username}`);
});

it('UT-NAV-01-H4', '/me redirects', async (t) => {
  const me = await fresh(t);
  await S.fastLogin(t, me, '/me');
  await S.expectPath(t, `/u/${me.username}`);
});

it('UT-NAV-01-H5', 'Back and Forward', async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.expect(home.greeting.exists).ok();
  await t.click(header.navLink('Songs')).expect(songs.heading.exists).ok();
  await t.click(header.navLink('Discover')).expect(discover.heading.exists).ok();
  await back();
  await S.expectPath(t, '/songs');
  await t.expect(songs.heading.exists).ok();
  await back();
  await S.expectPath(t, '/');
  await t.expect(home.greeting.exists).ok();
  await forward();
  await S.expectPath(t, '/songs');
  await t.expect(songs.heading.exists).ok();
});

it('UT-NAV-01-H6', 'Skip link', { priority: 'p3' }, async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.expect(home.greeting.exists).ok();
  await t.eval(() => document.activeElement?.blur());
  await t.pressKey('tab');
  await t.expect(L.link('Skip to content').focused).ok();
  await t.pressKey('enter');
  await t.expect(Selector('main#main').focused).ok();
});

// ---- UT-NAV-02 -----------------------------------------------------------------------------------

fixture('UT-NAV-02 Signed-in routes when signed out').page(`${env.UI_URL}/login`);
it = cases();
const ROUTES = ['/', '/songs', '/discover', '/me'];

for (const route of ROUTES) {
  it('UT-NAV-02-U1', 'Redirect to Login', { suffix: route }, async (t) => {
    await S.open(t, route);
    await S.expectPath(t, '/login');
  });
}

for (const route of ROUTES) {
  it('UT-NAV-02-H1', 'Back to the route after login', { suffix: route }, async (t) => {
    const me = await fresh(t);
    await S.open(t, route);
    await S.expectPath(t, '/login');
    await new LoginPage().logIn(me.username, me.password);
    await S.expectPath(t, route === '/me' ? `/u/${me.username}` : route);
  });
}

// ---- UT-NAV-03 -----------------------------------------------------------------------------------

fixture('UT-NAV-03 Public routes when signed out').page(`${env.UI_URL}/login`);
it = cases();

it('UT-NAV-03-H1', 'Guest header on a public page', async (t) => {
  await S.open(t, `/playlists/${data().pl.public.id}`);
  await t.expect(L.heading(data().pl.public.name).exists).ok();
  await t.expect(guest.logo.exists).ok();
  await t.expect(guest.logIn.exists).ok();
  await t.expect(guest.signUp.exists).ok();
  await t.expect(header.nav.exists).notOk();
  await t.expect(header.newPlaylist.exists).notOk();
  await t.expect(new TabBar().nav.exists).notOk();
  await t.resizeWindow(390, 844);
  await t.expect(guest.logIn.visible).ok();
  await t.expect(new TabBar().nav.exists).notOk('no tab bar at phone width either');
});

it('UT-NAV-03-H2', 'Guest header links', async (t) => {
  await S.open(t, `/playlists/${data().pl.public.id}`);
  await t.click(guest.signUp);
  await S.expectPath(t, '/signup');
});

it('UT-NAV-03-H3', 'Logo goes to Login', async (t) => {
  await S.open(t, `/playlists/${data().pl.public.id}`);
  await t.click(guest.logo);
  await S.expectPath(t, '/login');
});

// ---- UT-NAV-04 -----------------------------------------------------------------------------------

fixture('UT-NAV-04 Unknown route').page(`${env.UI_URL}/login`);
it = cases();
const notFound = new NotFoundPage();

async function expectNotFoundPage(t) {
  await t.expect(notFound.state.emptyTitle.innerText).eql("This page doesn't exist");
  await t.expect(notFound.state.emptyText.innerText).eql('Check the address, or start from Home.');
}

it('UT-NAV-04-N1', 'Signed in', async (t) => {
  await S.fastLogin(t, await fresh(t), '/nothing-here');
  await expectNotFoundPage(t);
  await t.click(notFound.goHome);
  await S.expectPath(t, '/');
});

it('UT-NAV-04-N2', 'Signed out', async (t) => {
  await S.open(t, '/nothing-here');
  await expectNotFoundPage(t);
  await t.expect(guest.logIn.exists).ok();
  await t.click(notFound.goHome);
  await S.expectPath(t, '/login');
});

it('UT-NAV-04-N3', 'Deep unknown path', async (t) => {
  await S.fastLogin(t, await fresh(t), '/playlists/1/extra');
  await expectNotFoundPage(t);
});

// ---- UT-NAV-05 (production image) ----------------------------------------------------------------

fixture('UT-NAV-05 A new build under an open tab').page(`${env.PROD_IMAGE_URL}/login`);
it = cases();

/** The Songs chunk answers 404: the first request only (`once`), or every one. */
function missingSongsChunk({ once }) {
  let served = 0;
  return RequestMock()
    .onRequestTo((request) => {
      const hit = /\/assets\/SongsPage-[^/]*\.js/.test(request.url) && (!once || served === 0);
      if (hit) served += 1;
      return hit;
    })
    .respond('Not found', 404, { 'content-type': 'text/plain' });
}

/** fastLogin for the production image (it lives on another origin than UI_URL). */
async function fastLoginProd(t, user, path) {
  const token = await user.newRefreshToken();
  await t.navigateTo(`${env.PROD_IMAGE_URL}/login`);
  await S.setRefreshToken(token);
  await t.navigateTo(`${env.PROD_IMAGE_URL}${path}`);
}

it(
  'UT-NAV-05-H1',
  'Reload once and continue',
  { tags: ['prodimage', 'mock'], hooks: [missingSongsChunk({ once: true })] },
  async (t) => {
    await fastLoginProd(t, await fresh(t), '/');
    await t.expect(home.greeting.exists).ok();
    await t.click(header.navLink('Songs'));
    await t.expect(songs.heading.exists).ok();
    await S.expectPath(t, '/songs');
    await t.expect(header.accountMenu.exists).ok();
  },
);

it(
  'UT-NAV-05-N1',
  'No reload loop',
  { tags: ['prodimage', 'mock'], hooks: [missingSongsChunk({ once: false })] },
  async (t) => {
    await fastLoginProd(t, await fresh(t), '/');
    await t.expect(home.greeting.exists).ok();
    await t.click(header.navLink('Songs'));
    await t.expect(notFound.state.emptyTitle.innerText).eql('Something went wrong');
    await t.expect(notFound.state.emptyText.innerText).eql('Reload the page, or start from Home.');
    await t.expect(notFound.goHome.exists).ok();
    // A marker on this document: a reload would drop it.
    await t.eval(() => {
      window.__noReload = true;
    });
    await t.wait(10_000);
    await t.expect(await t.eval(() => window.__noReload === true)).ok('the page reloaded again');
  },
);
