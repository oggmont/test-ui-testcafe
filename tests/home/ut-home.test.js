/** UT-HOME-01 … UT-HOME-05: greeting and the four sections of Home (UI-Test-Design.md §11.4). */
const { ClientFunction } = require('testcafe');
const { env } = require('../../support/env');
const { cases } = require('../../support/cases');
const { data, fresh, RUN } = require('../../support/data');
const S = require('../../support/session');
const { block, mockGet, EMPTY_PAGE } = require('../../support/network');
const { HomePage, PlaylistPage } = require('../../pages/app.pages');
const { PlaylistFormDialog } = require('../../pages/components');
const L = require('../../support/locators');

const home = new HomePage();
const FAIL = { timeout: 20_000 }; // the app retries a failed read twice before it shows the error

/** The greeting the browser should show: by its local hour (before 12, before 18, after). */
const expectedGreeting = ClientFunction(() => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
});

fixture('UT-HOME-01 Greeting and sections').page(`${env.UI_URL}/login`);
let it = cases();

it('UT-HOME-01-H1', 'Everything is there', async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.expect(home.greeting.innerText).eql(`${await expectedGreeting()}, Sofía`);
  const headings = [];
  for (let i = 0; i < (await home.sectionHeadings.count); i += 1) {
    headings.push(await home.sectionHeadings.nth(i).innerText);
  }
  await t.expect(headings).eql(['Your favorites', 'Songs for you', 'Playlists to discover', 'Your other playlists']);
});

// ---- UT-HOME-02 ----------------------------------------------------------------------------------

fixture('UT-HOME-02 Your favorites').page(`${env.UI_URL}/login`);
it = cases();
const fav = home.favoriteCards;

it('UT-HOME-02-H1', 'Favorites A–Z, then empty slots', async (t) => {
  const me = await fresh(t);
  const zulu = await me.playlist(`Zulu ${RUN}`);
  await me.favorite(zulu.id);
  await me.favorite(data().pl.public.id);
  await S.fastLogin(t, me, '/');
  await t.expect(home.favoritesCount.innerText).eql('2 of 5 · public, A–Z');
  await t.expect(fav.names.count).eql(2);
  await t.expect(await fav.nameList()).eql([`Shown ${RUN}`, `Zulu ${RUN}`]);
  await t.expect(fav.meta(`Shown ${RUN}`).innerText).eql('by Ana García · 3 songs');
  await t.expect(fav.meta(`Zulu ${RUN}`).innerText).eql('by you · 0 songs');
  await t.expect(fav.emptySlots.count).eql(3);
  await t.expect(fav.heart(`Shown ${RUN}`).getAttribute('aria-pressed')).eql('true');
  await t.expect(fav.heart(`Zulu ${RUN}`).getAttribute('aria-pressed')).eql('true');
});

it('UT-HOME-02-H2', 'An empty slot goes to Discover', async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.click(fav.emptySlots.nth(0));
  await S.expectPath(t, '/discover');
});

it('UT-HOME-02-H3', 'Unfavorite from the shelf', async (t) => {
  const me = await fresh(t);
  await me.favorite(data().pl.public.id);
  await S.fastLogin(t, me, '/');
  await t.click(L.button(`Remove Shown ${RUN} from favorites`));
  await t.expect(L.toastMessage.innerText).eql(`Removed Shown ${RUN} from favorites`);
  await t.expect(L.toast.find('button').withExactText('Undo').exists).ok();
  await t.expect(home.favoritesCount.innerText).contains('0 of 5');
  await t.expect(fav.emptySlots.count).eql(5);
});

it('UT-HOME-02-E1', 'New user', async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.expect(home.favoritesCount.innerText).eql('0 of 5 · public, A–Z');
  await t
    .expect(home.favoritesNote.innerText)
    .eql("Favorite up to 5 playlists. They're public and appear on your profile.");
  await t.expect(fav.emptySlots.count).eql(5);
});

it('UT-HOME-02-R1', 'Favorites fail', { tags: ['intercept'] }, async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.expect(home.greeting.exists).ok();
  await block(t, '*/api/v1/me/following/playlists*');
  await S.reload();
  await t.expect(home.favoritesState.errorMessage.withText("Couldn't load this.").exists).ok(FAIL);
  await t.expect(home.favoritesState.tryAgain.exists).ok();
  await t.expect(home.songTable.rows.count).eql(6);
});

// ---- UT-HOME-03 ----------------------------------------------------------------------------------

fixture('UT-HOME-03 Songs for you').page(`${env.UI_URL}/login`);
it = cases();
const table = home.songTable;

it('UT-HOME-03-H1', 'Six random songs', async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.expect(table.rows.count).eql(6);
  for (let i = 0; i < 6; i += 1) {
    const row = table.rows.nth(i);
    const title = await table.cell(row, 'title').innerText;
    await t.expect(title.length).gt(0);
    await t.expect(table.cell(row, 'artist').exists).ok();
    await t.expect(table.cell(row, 'album').exists).ok();
    await t.expect(table.cell(row, 'time').innerText).match(/^\d+:\d{2}$/);
    await t.expect(L.inside(row).role('button', { name: `Add ${title} to a playlist` }).exists).ok();
  }
});

it('UT-HOME-03-H2', 'Shuffle', async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.expect(table.rows.count).eql(6);
  const before = await table.titleList();
  let after = before;
  for (let attempt = 0; attempt < 2 && after.join() === before.join(); attempt += 1) {
    await t.click(home.songsShuffle);
    await t.expect(table.table.getAttribute('aria-busy')).eql('false');
    after = await table.titleList();
  }
  await t.expect(after.length).eql(6);
  await t.expect(after.join('|')).notEql(before.join('|'), 'a new random sample');
});

it('UT-HOME-03-H3', 'See all', async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.click(home.songsSeeAll);
  await S.expectPath(t, '/songs');
});

it('UT-HOME-03-R1', 'Random songs fail', { tags: ['intercept'] }, async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.expect(table.rows.count).eql(6);
  await block(t, '*/api/v1/tracks/random*');
  await S.reload();
  await t.expect(home.songsState.errorMessage.withText("Couldn't load this.").exists).ok(FAIL);
  await t.expect(home.songsState.tryAgain.exists).ok();
  await t.expect(home.favoriteCards.emptySlots.count).eql(5);
  await t.expect(home.mineState.emptyTitle.innerText).eql('No other playlists');
});

// ---- UT-HOME-04 ----------------------------------------------------------------------------------

fixture('UT-HOME-04 Playlists to discover').page(`${env.UI_URL}/login`);
it = cases();
const shelf = home.discoverCards;

it('UT-HOME-04-H1', "Other people's public playlists", async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.expect(shelf.cards.count).gte(1);
  const n = await shelf.cards.count;
  await t.expect(n).lte(4);
  for (let i = 0; i < n; i += 1) {
    await t.expect(shelf.metas.nth(i).innerText).notMatch(/^by you/);
    await t.expect(shelf.cards.nth(i).find('button').getAttribute('aria-pressed')).eql('false');
  }
});

it('UT-HOME-04-H2', 'See all', async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.click(home.discoverSeeAll);
  await S.expectPath(t, '/discover');
});

it('UT-HOME-04-H3', 'Open one', async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.expect(shelf.cards.count).gte(1);
  const name = await shelf.names.nth(0).innerText;
  await t.click(shelf.cards.nth(0).find('a'));
  await S.expectPath(t, /^\/playlists\/\d+$/);
  await t.expect(new PlaylistPage().heading.innerText).eql(name);
});

it(
  'UT-HOME-04-E1',
  'Nothing left to discover',
  { tags: ['mock'], hooks: [mockGet(/\/api\/v1\/playlists\/random/, EMPTY_PAGE(4))] },
  async (t) => {
    await S.fastLogin(t, await fresh(t), '/');
    await t.expect(home.discoverState.emptyTitle.innerText).eql("You've favorited everything we found");
    await t.expect(home.discoverState.emptyText.innerText).eql('Check back later.');
  },
);

it('UT-HOME-04-R1', 'Fails', { tags: ['intercept'] }, async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.expect(home.greeting.exists).ok();
  await block(t, '*/api/v1/playlists/random*');
  await S.reload();
  await t.expect(home.discoverState.errorMessage.withText("Couldn't load this.").exists).ok(FAIL);
  await t.expect(home.discoverState.tryAgain.exists).ok();
  await t.expect(home.songTable.rows.count).eql(6);
  await t.expect(home.favoritesState.error.exists).notOk();
});

// ---- UT-HOME-05 ----------------------------------------------------------------------------------

fixture('UT-HOME-05 Your other playlists').page(`${env.UI_URL}/login`);
it = cases();
const mine = home.mineCards;

it('UT-HOME-05-H1', 'Non-favorites, newest first', async (t) => {
  const me = await fresh(t);
  await me.playlist(`First ${RUN}`);
  await me.playlist(`Second ${RUN}`);
  const third = await me.playlist(`Third ${RUN}`);
  await me.favorite(third.id);
  await S.fastLogin(t, me, '/');
  await t.expect(home.mineCount.innerText).eql('3 of 20');
  await t.expect(mine.names.count).eql(2);
  await t.expect(await mine.nameList()).eql([`Second ${RUN}`, `First ${RUN}`]);
  await t.expect(home.favoriteCards.card(`Third ${RUN}`).exists).ok();
  await t.expect(home.mineNote.exists).ok();
});

it('UT-HOME-05-H2', 'Public because someone else has it', async (t) => {
  const me = await fresh(t);
  const other = await fresh(t, 'Diego Ramos');
  const { catalog } = data();
  const liked = await me.playlist(`Liked ${RUN}`, { tracks: [catalog.t1, catalog.t2] });
  // Only the other person keeps it: public through their favorite.
  await me.favorite(liked.id);
  await other.favorite(liked.id);
  await me.unfavorite(liked.id);
  await S.fastLogin(t, me, '/');
  await t.expect(mine.meta(`Liked ${RUN}`).innerText).eql('2 songs · Public · 1 favorite');
});

it('UT-HOME-05-H3', 'Open one', async (t) => {
  const me = await fresh(t);
  const first = await me.playlist(`First ${RUN}`);
  await S.fastLogin(t, me, '/');
  await t.click(mine.link(`First ${RUN}`));
  await S.expectPath(t, `/playlists/${first.id}`);
});

it('UT-HOME-05-E1', 'No other playlists', async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.expect(home.mineState.emptyTitle.innerText).eql('No other playlists');
  await t.expect(home.mineState.emptyText.innerText).eql('Make one with New playlist.');
  await t.click(home.mineNewPlaylist);
  await t.expect(new PlaylistFormDialog('New playlist').root.exists).ok();
});

it('UT-HOME-05-R1', 'Fails', { tags: ['intercept'] }, async (t) => {
  await S.fastLogin(t, await fresh(t), '/');
  await t.expect(home.greeting.exists).ok();
  await block(t, '*/api/v1/me/playlists*');
  await S.reload();
  await t.expect(home.mineState.errorMessage.withText("Couldn't load this.").exists).ok(FAIL);
  await t.expect(home.mineState.tryAgain.exists).ok();
  await t.expect(home.songTable.rows.count).eql(6);
});
