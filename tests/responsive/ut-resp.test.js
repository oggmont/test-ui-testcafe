/** UT-RESP-01 Phone (390 × 844) · UT-RESP-02 Tablet (700 × 1000) (UI-Test-Design.md §11.14). */
const { ClientFunction } = require('testcafe');
const { env } = require('../../support/env');
const { cases } = require('../../support/cases');
const { data, fresh, RUN } = require('../../support/data');
const S = require('../../support/session');
const { SongsPage, DiscoverPage, ProfilePage, HomePage } = require('../../pages/app.pages');
const { Header, TabBar, PlaylistFormDialog } = require('../../pages/components');
const L = require('../../support/locators');

const header = new Header();
const tabs = new TabBar();
const songs = new SongsPage();
const viewport = ClientFunction(() => ({ width: window.innerWidth, height: window.innerHeight }));
const overflow = ClientFunction(() => document.documentElement.scrollWidth - window.innerWidth);

fixture('UT-RESP-01 Phone').page(`${env.UI_URL}/login`);
let it = cases();
const PHONE = { viewport: 'phone' };

it('UT-RESP-01-H1', 'Tab bar', PHONE, async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.expect(tabs.nav.visible).ok();
  for (const name of ['Home', 'Songs', 'Discover', 'Me']) await t.expect(tabs.tab(name).visible).ok();
  await t.expect(header.nav.exists).notOk('the Main nav is not displayed');
  await t.expect(header.accountMenu.exists).notOk('the account menu is not displayed');
  await t.expect(header.newPlaylist.visible).ok();
});

it('UT-RESP-01-H2', 'Tabs navigate', PHONE, async (t) => {
  const me = await fresh(t);
  await S.fastLogin(t, me, '/');
  for (const [name, path] of [
    ['Songs', '/songs'],
    ['Discover', '/discover'],
    ['Me', `/u/${me.username}`],
  ]) {
    await t.click(tabs.tab(name));
    await S.expectPath(t, path);
    await t.expect(tabs.tab(name).getAttribute('aria-current')).eql('page');
  }
});

it('UT-RESP-01-H3', 'Two-line song rows', PHONE, async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await t.expect(songs.random.rows.count).eql(20);
  for (let i = 0; i < 5; i += 1) {
    const row = songs.random.rows.nth(i);
    await t.expect(songs.random.cell(row, 'title').visible).ok();
    await t.expect(songs.random.cell(row, 'sub').visible).ok();
    await t.expect(songs.random.cell(row, 'sub').innerText).match(/ · |^[^·]+$/);
    await t.expect(songs.random.cell(row, 'artist').visible).notOk();
  }
  await t.expect(L.role('columnheader', { name: 'Artist' }).exists).notOk();
  await t.expect(L.role('columnheader', { name: 'Album' }).exists).notOk();
});

it('UT-RESP-01-H4', 'Add menu as a bottom sheet', PHONE, async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await t.expect(songs.random.rows.count).eql(20);
  await t.click(songs.random.rows.nth(0).find('button[aria-label^="Add "]'));
  await t.expect(songs.menu.root.exists).ok();
  await t.wait(400); // the sheet slides in
  const box = await songs.menu.root.boundingClientRect;
  const view = await viewport();
  await t.expect(Math.abs(box.bottom - view.height)).lte(1, 'its bottom edge is the viewport bottom');
  await t.expect(Math.round(box.width)).eql(view.width, 'it spans the width');
  await t.click(L.css('body'), { offsetX: 20, offsetY: 20 });
  await t.expect(songs.menu.root.exists).notOk('a tap above closes it');
});

it('UT-RESP-01-H5', 'Full-screen dialog', PHONE, async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.click(header.newPlaylist);
  const dialog = new PlaylistFormDialog('New playlist');
  await t.expect(dialog.root.exists).ok();
  await t.wait(400);
  const box = await dialog.root.boundingClientRect;
  const view = await viewport();
  await t.expect(Math.round(box.width)).eql(view.width);
  await t.expect(Math.round(box.height)).eql(view.height);
});

it('UT-RESP-01-H6', 'Log out on my profile', PHONE, async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.click(tabs.tab('Me'));
  await t.expect(new ProfilePage().logOut.visible).ok();
});

const PAGES = (me) => ['/', '/songs', '/discover', `/u/${me.username}`, `/playlists/${data().pl.public.id}`];

for (const index of [0, 1, 2, 3, 4]) {
  it(
    'UT-RESP-01-H7',
    'No sideways scroll',
    { ...PHONE, suffix: ['/', '/songs', '/discover', '/u/{me}', '/playlists/{pl_public}'][index] },
    async (t) => {
      const me = await fresh(t);
      await S.fastLogin(t, me, PAGES(me)[index]);
      await t.expect(L.role('heading', { level: 1 }).exists).ok();
      await t.wait(500); // images and fonts settle
      await t.expect(await overflow()).lte(0, 'scrollWidth ≤ innerWidth');
    },
  );
}

it('UT-RESP-01-F1', 'No tab bar signed out', PHONE, async (t) => {
  await S.open(t, `/playlists/${data().pl.public.id}`);
  await t.expect(L.heading(`Shown ${RUN}`).exists).ok();
  await t.expect(tabs.nav.exists).notOk();
});

it('UT-RESP-01-F2', 'Log out only on phones', async (t) => {
  const me = await fresh(t);
  await S.fastLogin(t, me, `/u/${me.username}`);
  const profile = new ProfilePage();
  await t.expect(profile.heading.exists).ok();
  await t.expect(profile.logOut.exists).notOk('in the account menu at desktop size');
});

// ---- UT-RESP-02 ----------------------------------------------------------------------------------

fixture('UT-RESP-02 Tablet').page(`${env.UI_URL}/login`);
it = cases();
const TABLET = { viewport: 'tablet' };

it('UT-RESP-02-H1', 'Top bar, no tab bar', TABLET, async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.expect(new HomePage().greeting.exists).ok();
  await t.expect(header.nav.visible).ok();
  await t.expect(tabs.nav.exists).notOk();
});

it('UT-RESP-02-H2', 'Three columns', TABLET, async (t) => {
  const helper = await fresh(t, 'Diego Ramos');
  await helper.fiveFavorites(); // at least 4 public playlists by someone else
  await S.fastLogin(t, await fresh(t), '/discover');
  const cards = new DiscoverPage().cards.cards;
  await t.expect(cards.count).gte(4);
  const firstTop = (await cards.nth(0).boundingClientRect).top;
  const lefts = new Set();
  for (let i = 0; i < (await cards.count); i += 1) {
    const box = await cards.nth(i).boundingClientRect;
    if (Math.abs(box.top - firstTop) < 2) lefts.add(Math.round(box.left));
  }
  await t.expect(lefts.size).eql(3, 'the first row has 3 distinct x positions');
});

it('UT-RESP-02-H3', 'Compact header', { ...TABLET, priority: 'p3' }, async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.expect(header.nav.visible).ok();
  await t.expect(header.navLink('Songs').find('svg').visible).notOk('nav links show no icons');
  await t.expect(header.newPlaylist.visible).ok('its accessible name is still New playlist');
  const box = await header.newPlaylist.boundingClientRect;
  await t.expect(box.width).lt(64, 'New playlist is a +');
});
