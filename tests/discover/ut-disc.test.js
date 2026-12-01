/** UT-DISC-01 Discover playlists (UI-Test-Design.md §11.8). */
const { env } = require('../../support/env');
const { cases } = require('../../support/cases');
const { data, fresh, RUN } = require('../../support/data');
const S = require('../../support/session');
const { block, mockGet, EMPTY_PAGE } = require('../../support/network');
const { DiscoverPage } = require('../../pages/app.pages');
const { ReplaceDialog, Toast } = require('../../pages/components');

const page = new DiscoverPage();
const cards = page.cards;
const toast = new Toast();
const FAIL = { timeout: 20_000 };
const RANDOM = /\/api\/v1\/playlists\/random/;

/**
 * Favoriting changes a playlist's visibility and counts, so the cases that favorite a card get
 * their own public playlist (owned by a second fresh user) as the only "random" result, and
 * never touch the playlists other tests rely on. The favorite itself goes to the real API.
 */
async function onlyThisOnDiscover(t, owner, name) {
  const p = await owner.playlist(name, { tracks: [data().catalog.t1] });
  await owner.favorite(p.id);
  const item = await owner.getPlaylist(p.id);
  await t.addRequestHooks(mockGet(RANDOM, { items: [item], limit: 12, offset: 0, total: 1 }));
  return p;
}

async function cardIds() {
  const links = cards.cards.find('a');
  const ids = [];
  for (let i = 0; i < (await links.count); i += 1) ids.push(await links.nth(i).getAttribute('href'));
  return ids;
}

fixture('UT-DISC-01 Discover playlists').page(`${env.UI_URL}/login`);
const it = cases();

it('UT-DISC-01-H1', 'The grid', async (t) => {
  await S.fastLogin(t, await fresh(t), '/discover');
  await t.expect(page.heading.exists).ok();
  await t.expect(page.intro.innerText).eql('Public playlists from other people. Your favorites: 0 of 5');
  await t.expect(cards.cards.count).gte(1);
  await t.expect(cards.cards.count).lte(12);
  for (let i = 0; i < (await cards.metas.count); i += 1) {
    await t.expect(cards.metas.nth(i).innerText).notMatch(/^by you/);
  }
});

it('UT-DISC-01-H2', 'Open a card', async (t) => {
  await S.fastLogin(t, await fresh(t), '/discover');
  await t.click(cards.cards.nth(0).find('a'));
  await S.expectPath(t, /^\/playlists\/\d+$/);
});

it('UT-DISC-01-H3', 'Favorite from a card', async (t) => {
  const me = await fresh(t);
  const p = await onlyThisOnDiscover(t, await fresh(t, 'Diego Ramos'), `Pick ${RUN}`);
  await S.fastLogin(t, me, '/discover');
  await t.click(cards.heart(p.name));
  await t.expect(cards.heart(p.name).getAttribute('aria-pressed')).eql('true');
  await t.expect(toast.message.innerText).eql(`Added ${p.name} to favorites · 1 of 5`);
  await t.expect(page.count.innerText).eql('1 of 5');
  await t.expect(cards.card(p.name).exists).ok('the card stays');
});

it('UT-DISC-01-H4', 'Shuffle', async (t) => {
  await S.fastLogin(t, await fresh(t), '/discover');
  await t.expect(cards.cards.count).gte(1);
  await t.click(page.shuffle);
  await t.expect(cards.cards.count).gte(1);
  await t.expect(cards.cards.count).lte(12);
});

it('UT-DISC-01-H5', 'Load more', { priority: 'p3' }, async (t) => {
  for (const name of ['Helper One', 'Helper Two', 'Helper Three']) {
    const helper = await fresh(t, name);
    await helper.fiveFavorites(['A', 'B', 'C', 'D', 'E'].map((l) => `${name.split(' ')[1]} ${l} ${RUN}`));
  }
  await S.fastLogin(t, await fresh(t), '/discover');
  await t.expect(cards.cards.count).eql(12);
  await t.click(page.loadMore);
  await t.expect(cards.cards.count).gt(12);
  const ids = await cardIds();
  await t.expect(new Set(ids).size).eql(ids.length, 'no card appears twice');
});

it('UT-DISC-01-H6', 'Excludes what I favorited', async (t) => {
  const me = await fresh(t);
  await me.favorite(data().pl.public.id);
  await S.fastLogin(t, me, '/discover');
  for (let i = 0; i < 3; i += 1) {
    await t.click(page.shuffle);
    await t.expect(cards.cards.count).gte(0);
    await t.expect(cards.card(`Shown ${RUN}`).exists).notOk();
  }
});

it('UT-DISC-01-E1', 'Nothing to discover', { tags: ['mock'], hooks: [mockGet(RANDOM, EMPTY_PAGE(12))] }, async (t) => {
  await S.fastLogin(t, await fresh(t), '/discover');
  await t.expect(page.state.emptyTitle.innerText).eql("You've favorited everything we found");
  await t.expect(page.state.emptyText.innerText).eql('Check back later for new playlists.');
});

it('UT-DISC-01-N1', 'Became private before the click', { tags: ['mock'], priority: 'p3' }, async (t) => {
  const me = await fresh(t);
  const owner = await fresh(t, 'Diego Ramos');
  const p = await onlyThisOnDiscover(t, owner, `Fading ${RUN}`);
  await S.fastLogin(t, me, '/discover');
  await t.expect(cards.card(p.name).exists).ok();
  await owner.unfavorite(p.id);
  await t.click(cards.heart(p.name));
  await t.expect(toast.message.innerText).eql('That playlist is no longer public.');
  await t.expect(cards.card(p.name).exists).notOk('the card is gone');
});

it('UT-DISC-01-L1', 'At 5 favorites', async (t) => {
  const me = await fresh(t);
  await me.fiveFavorites();
  await S.fastLogin(t, me, '/discover');
  await t.expect(cards.cards.count).gte(1);
  await t.click(cards.cards.nth(0).find('button'));
  await t.expect(new ReplaceDialog().root.exists).ok();
});

it('UT-DISC-01-R1', 'Fails', { tags: ['intercept'] }, async (t) => {
  await S.fastLogin(t, await fresh(t), '/discover');
  await t.expect(page.heading.exists).ok();
  await block(t, '*/api/v1/playlists/random*');
  await S.reload();
  await t.expect(page.state.errorMessage.innerText).eql("Couldn't load playlists.", FAIL);
  await t.expect(page.state.tryAgain.exists).ok();
});
