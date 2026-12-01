/** UT-SONG-01 Random songs · UT-SONG-02 Search songs (UI-Test-Design.md §11.5). */
const { ClientFunction, Selector } = require('testcafe');
const { env } = require('../../support/env');
const { cases } = require('../../support/cases');
const { data, fresh, Q } = require('../../support/data');
const S = require('../../support/session');
const { block, unblock, pressEnter } = require('../../support/network');
const { SongsPage } = require('../../pages/app.pages');

const page = new SongsPage();
const FAIL = { timeout: 20_000 }; // the app retries a failed read twice before it shows the error
const back = ClientFunction(() => window.history.back());
const forward = ClientFunction(() => window.history.forward());

/** The numbers in the # column, in order. */
async function numbers(table) {
  const cells = table.rows.find('[data-testid="song-number"]');
  const out = [];
  for (let i = 0; i < (await cells.count); i += 1) out.push(Number(await cells.nth(i).innerText));
  return out;
}

const range = (n) => Array.from({ length: n }, (_, i) => i + 1);

fixture('UT-SONG-01 Random songs').page(`${env.UI_URL}/login`);
let it = cases();

it('UT-SONG-01-H1', 'Twenty random songs', async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await t.expect(page.heading.exists).ok();
  await t.expect(page.intro.exists).ok();
  const headers = [];
  // textContent: the headers are styled upper case; the text itself is what's asserted.
  for (let i = 0; i < 5; i += 1) headers.push((await page.random.headers.nth(i).textContent).trim());
  await t.expect(headers).eql(['#', 'Title', 'Artist', 'Album', 'Time']);
  await t.expect(page.random.rows.count).eql(20);
  await t.expect(await numbers(page.random)).eql(range(20));
  await t.expect(page.random.rows.find('button[aria-label^="Add "]').count).eql(20);
});

it('UT-SONG-01-H2', 'Load more', async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await t.expect(page.random.rows.count).eql(20);
  await t.click(page.loadMore);
  await t.expect(page.random.rows.count).eql(40);
  await t.expect(await numbers(page.random)).eql(range(40));
});

it('UT-SONG-01-H3', 'Shuffle', async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await t.expect(page.random.rows.count).eql(20);
  const before = await page.random.titleList();
  let after = before;
  for (let attempt = 0; attempt < 2 && after.join() === before.join(); attempt += 1) {
    await t.click(page.shuffle);
    await t.expect(page.random.rows.count).eql(20);
    after = await page.random.titleList();
  }
  await t.expect(after.join('|')).notEql(before.join('|'));
  await S.expectPath(t, '/songs');
});

it('UT-SONG-01-R1', 'Fails', { tags: ['intercept'] }, async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await t.expect(page.random.rows.count).eql(20);
  await block(t, '*/api/v1/tracks/random*');
  await S.reload();
  await t.expect(page.state.errorMessage.innerText).eql("Couldn't load songs.", FAIL);
  await unblock(t);
  await t.click(page.state.tryAgain);
  await t.expect(page.random.rows.count).eql(20);
});

// ---- UT-SONG-02 ----------------------------------------------------------------------------------

fixture('UT-SONG-02 Search songs').page(`${env.UI_URL}/login`);
it = cases();

/** H1: type {q_known} and wait for the results. */
async function searchKnown(t) {
  await page.type(Q.known);
  await S.expectPath(t, '/songs?q=come+together');
  await t.expect(page.results.row('Come Together', 'The Beatles').exists).ok();
}

it('UT-SONG-02-H1', 'Search as you type', async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await page.type(Q.known);
  await S.expectPath(t, '/songs?q=come+together', { timeout: 5_000 });
  await t.expect(page.status.innerText).match(/^(1 song matches|\d+ songs match) “come together”$/);
  const row = page.results.row('Come Together', 'The Beatles');
  await t.expect(row.exists).ok();
  await t.expect(page.results.cell(row, 'album').withExactText('Abbey Road').exists).ok();
});

it('UT-SONG-02-H2', "Accents and case don't matter", async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await page.type(Q.accent);
  await t.expect(page.results.rows.find('[data-testid="song-artist"]').withText('José José').exists).ok();
});

it('UT-SONG-02-H3', 'Enter searches at once', async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await t.typeText(page.search, Q.known, { paste: true });
  await t.pressKey('enter');
  await t.expect(page.results.row('Come Together', 'The Beatles').exists).ok();
  await S.expectPath(t, '/songs?q=come+together');
});

it('UT-SONG-02-H4', 'Clear with ✕', async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await searchKnown(t);
  await t.click(page.clear);
  await t.expect(page.search.value).eql('');
  await t.expect(page.search.focused).ok();
  await S.expectPath(t, '/songs');
  await t.expect(page.random.rows.count).eql(20);
});

it('UT-SONG-02-H5', 'Clear with Esc', async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await searchKnown(t);
  await t.click(page.search).pressKey('esc');
  await t.expect(page.search.value).eql('');
  await t.expect(page.search.focused).ok();
  await S.expectPath(t, '/songs');
  await t.expect(page.random.rows.count).eql(20);
});

it('UT-SONG-02-H6', 'Back and Forward', async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await t.expect(page.random.rows.count).eql(20);
  await searchKnown(t);
  await back();
  await S.expectPath(t, '/songs');
  await t.expect(page.search.value).eql('');
  await t.expect(page.random.table.exists).ok();
  await forward();
  await S.expectPath(t, '/songs?q=come+together');
  await t.expect(page.search.value).eql(Q.known);
  await t.expect(page.results.row('Come Together', 'The Beatles').exists).ok();
});

it('UT-SONG-02-H7', 'Deep link', async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs?q=daft+punk');
  await t.expect(page.search.value).eql('daft punk');
  await t.expect(page.results.rows.find('[data-testid="song-artist"]').withText('Daft Punk').exists).ok();
});

it('UT-SONG-02-H8', 'Load more results', async (t) => {
  const q = data().catalog.qMany;
  await S.fastLogin(t, await fresh(t), `/songs?q=${q}`);
  await t.expect(page.results.rows.count).eql(20);
  const total = Number((await page.status.innerText).match(/^(\d+)/)[1]);
  await t.click(page.loadMoreResults);
  await t.expect(page.results.rows.count).eql(Math.min(40, total));
  if (total > 40) await t.expect(page.loadMoreResults.exists).ok('more remain');
  else await t.expect(page.loadMoreResults.exists).notOk();
});

it('UT-SONG-02-H9', 'Shuffle ends a search', async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await searchKnown(t);
  await t.click(page.shuffle);
  await t.expect(page.search.value).eql('');
  await S.expectPath(t, '/songs');
  await t.expect(page.random.rows.count).eql(20);
});

it('UT-SONG-02-H10', 'Add from results', async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await searchKnown(t);
  await page.openAddMenu('Come Together', 'The Beatles');
  await t.expect(page.menu.title.innerText).eql('Add “Come Together” to');
});

it('UT-SONG-02-E1', 'One character', async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await t.expect(page.random.rows.count).eql(20);
  await page.type('a');
  await t.wait(800); // longer than the 300 ms pause: nothing may happen
  await S.expectPath(t, '/songs');
  await t.expect(page.random.rows.count).eql(20);
  await t.expect(page.status.exists).notOk();
});

it('UT-SONG-02-E2', 'Only spaces', async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await t.expect(page.random.rows.count).eql(20);
  await page.type('   ');
  await pressEnter(t);
  await t.wait(800);
  await S.expectPath(t, '/songs');
  await t.expect(page.random.rows.count).eql(20);
  await t.expect(page.status.exists).notOk();
});

it('UT-SONG-02-N1', 'No results', async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await page.type(Q.none);
  await t.expect(page.state.emptyTitle.innerText).eql(`No songs match “${Q.none}”`);
  await t.expect(page.state.emptyText.innerText).eql('Check the spelling, or try an artist or album name.');
  await t.click(page.emptyClear);
  await t.expect(page.random.rows.count).eql(20);
});

it('UT-SONG-02-I1', 'Special characters', async (t) => {
  const q = `%_'"<b>x</b>`;
  await t.setNativeDialogHandler(() => true);
  await S.fastLogin(t, await fresh(t), '/songs');
  await t.typeText(page.search, q, { paste: true });
  await pressEnter(t);
  // Either results or the no-results state: both are fine, a crash isn't.
  await t.expect(Selector('p[role="status"], [data-testid="empty-state"]').exists).ok();
  const shown = (await page.status.exists) ? await page.status.innerText : await page.state.emptyTitle.innerText;
  await t.expect(shown).contains(q, 'the query appears as literal text');
  await t.expect(page.heading.exists).ok('no crash');
});

it('UT-SONG-02-R1', 'Search fails', { tags: ['intercept'] }, async (t) => {
  await S.fastLogin(t, await fresh(t), '/songs');
  await t.expect(page.random.rows.count).eql(20);
  await block(t, '*/api/v1/tracks?q=*');
  await page.type(Q.known);
  await t.expect(page.state.errorMessage.innerText).eql("Search isn't working right now.", FAIL);
  await t.expect(page.state.tryAgain.exists).ok();
  await unblock(t);
});
