/**
 * UT-PL-01 … UT-PL-06: the playlist page as its owner, a visitor and signed out; Copy link,
 * remove a song, delete a playlist (UI-Test-Design.md §11.9).
 */
const { ClientFunction } = require('testcafe');
const { env } = require('../../support/env');
const { cases } = require('../../support/cases');
const { data, fresh, RUN, MISSING_ID } = require('../../support/data');
const S = require('../../support/session');
const { block, grantClipboard } = require('../../support/network');
const { PlaylistPage, HomePage } = require('../../pages/app.pages');
const { GuestHeader, ConfirmDialog, LoginPromptDialog, Toast } = require('../../pages/components');
const { LoginPage } = require('../../pages/auth.pages');
const L = require('../../support/locators');

const page = new PlaylistPage();
const toast = new Toast();
const FAIL = { timeout: 20_000 };
const T123 = ['Come Together', 'Something', "Maxwell's Silver Hammer"];

/** Forget the session in this tab: the next page loads signed out. */
const signOutHere = ClientFunction(() => window.sessionStorage.clear());

fixture('UT-PL-01 Playlist page as its owner').page(`${env.UI_URL}/login`);
let it = cases();

it('UT-PL-01-H1', 'Private playlist', async (t) => {
  const { users, pl } = data();
  await S.fastLogin(t, users.owner, `/playlists/${pl.private.id}`);
  await t.expect(page.heading.innerText).eql(`Hidden ${RUN}`);
  await t.expect(page.badge.textContent).eql('Private playlist · only you');
  // The link's accessible name is the owner's display name (the avatar is aria-hidden).
  await t.expect(L.link('Ana García').getAttribute('href')).eql(`/u/${users.owner.username}`);
  await t.expect(page.description.innerText).eql('Not for sharing.');
  await t.expect(page.meta.innerText).match(/^3 songs · \d+ min · 0 favorites$/);
  await t.expect(page.favorite.innerText).eql('Favorite');
  await t.expect(page.favorite.getAttribute('aria-pressed')).eql('false');
  await t.expect(page.copyLink.getAttribute('aria-disabled')).eql('true');
  await t.expect(page.editDetails.exists).ok();
  await t.expect(page.moreFor(`Hidden ${RUN}`).exists).ok();
  await t.expect(page.privateHint.exists).ok();
  for (const song of T123) await t.expect(page.moreFor(song).exists).ok(`More for ${song}`);
  await t.expect(page.capacity.innerText).contains('3 / 20 songs');
});

it('UT-PL-01-H2', 'Public, on my profile', async (t) => {
  const { users, pl } = data();
  await S.fastLogin(t, users.owner, `/playlists/${pl.public.id}`);
  await t.expect(page.badge.textContent).eql('Public playlist · on your profile');
  await t.expect(page.favorite.innerText).eql('Favorited');
  await t.expect(page.favorite.getAttribute('aria-pressed')).eql('true');
  await t.expect(page.copyLink.hasAttribute('aria-disabled')).notOk();
  await t.expect(page.privateHint.exists).notOk();
  const n = Number((await page.meta.innerText).match(/· (\d+) favorites?$/)[1]);
  await t.expect(n).gte(2);
});

it('UT-PL-01-H3', 'Public through someone else', async (t) => {
  const { users, pl } = data();
  await S.fastLogin(t, users.owner, `/playlists/${pl.fanned.id}`);
  await t.expect(page.badge.textContent).eql("Public playlist · in 1 person's favorites");
  await t.expect(page.favorite.getAttribute('aria-pressed')).eql('false');
});

it('UT-PL-01-E1', 'No songs', async (t) => {
  const { users, pl } = data();
  await S.fastLogin(t, users.owner, `/playlists/${pl.empty.id}`);
  await t.expect(page.state.emptyTitle.innerText).eql('No songs yet');
  await t.expect(page.state.emptyText.innerText).eql('Add songs from Home or the Songs screen.');
  await t.expect(page.capacity.exists).notOk();
  await t.click(page.findSongs);
  await S.expectPath(t, '/songs');
});

it('UT-PL-01-L1', 'Full', async (t) => {
  const me = await fresh(t);
  const p = await me.playlist(`Full ${RUN}`);
  await me.fill(p.id, 20, data().catalog);
  await S.fastLogin(t, me, `/playlists/${p.id}`);
  await t.expect(page.capacity.innerText).contains('20 / 20 songs');
  await t.expect(page.full.innerText).eql('Full');
});

it('UT-PL-01-L2', 'Seed playlist over the limit', { tags: ['seed'] }, async (t) => {
  await S.fastLogin(t, data().admin, '/');
  const home = new HomePage();
  await t.expect(home.mineCards.cards.count).gte(1);
  await t.click(home.mineCards.cards.nth(0).find('a'));
  await t.expect(page.capacity.exists).ok();
  const n = Number((await page.capacity.innerText).match(/(\d+) \/ 20 songs/)[1]);
  await t.expect(n).gt(20);
  await t.expect(page.full.exists).ok();
  if (n > 100) await t.expect(page.more.innerText).eql(`… and ${n - 100} more songs`);
});

// ---- UT-PL-02 ------------------------------------------------------------------------------------

fixture('UT-PL-02 Playlist page as a signed-in visitor').page(`${env.UI_URL}/login`);
it = cases();

it('UT-PL-02-H1', 'What a visitor sees', async (t) => {
  const { users, pl } = data();
  await S.fastLogin(t, users.stranger, `/playlists/${pl.public.id}`);
  await t.expect(page.badge.textContent).eql('Playlist');
  await t.expect(page.heading.innerText).eql(`Shown ${RUN}`);
  await t.expect(L.link('Ana García').exists).ok();
  await t.expect(page.description.innerText).eql('Songs for the drive.');
  const meta = (await page.meta.innerText).match(/^3 songs · \d+ min · (\d+) favorites$/);
  await t.expect(meta).ok();
  await t.expect(Number(meta[1])).gte(2);
  await t.expect(page.favorite.innerText).eql('Favorite');
  await t.expect(page.copyLink.hasAttribute('aria-disabled')).notOk();
});

it('UT-PL-02-H2', "Add a song from someone else's playlist", async (t) => {
  const { pl, users } = data();
  const me = await fresh(t);
  await me.playlist(`Mine ${RUN}`);
  await S.fastLogin(t, me, `/playlists/${pl.public.id}`);
  const songs = page.songs(`Shown ${RUN}`);
  await t.click(songs.addButton('Come Together'));
  await page.menu.pick(`Mine ${RUN}`);
  await t.expect(toast.message.innerText).eql(`Added “Come Together” to Mine ${RUN}`);
  await t.expect((await users.owner.tracksOf(pl.public.id)).length).eql(3);
});

it('UT-PL-02-H3', 'Owner link', async (t) => {
  const { users, pl } = data();
  await S.fastLogin(t, users.stranger, `/playlists/${pl.public.id}`);
  await t.click(page.owner);
  await S.expectPath(t, `/u/${users.owner.username}`);
});

it('UT-PL-02-F1', 'No owner controls', async (t) => {
  const { users, pl } = data();
  await S.fastLogin(t, users.stranger, `/playlists/${pl.public.id}`);
  await t.expect(page.songs(`Shown ${RUN}`).rows.count).eql(3);
  await t.expect(page.editDetails.exists).notOk();
  await t.expect(page.moreFor(`Shown ${RUN}`).exists).notOk();
  await t.expect(L.button(/^More for /).exists).notOk();
  await t.expect(page.capacity.exists).notOk();
});

it('UT-PL-02-N1', "Someone else's private playlist", async (t) => {
  const { users, pl } = data();
  await S.fastLogin(t, users.stranger, `/playlists/${pl.private.id}`);
  await page.notFound();
  await t.expect(page.goHome.exists).ok();
});

it('UT-PL-02-N2', "Doesn't exist", async (t) => {
  await S.fastLogin(t, data().users.stranger, `/playlists/${MISSING_ID}`);
  await page.notFound();
});

it('UT-PL-02-N3', 'Deleted', async (t) => {
  const me = await fresh(t);
  const gone = await me.playlist(`Gone ${RUN}`);
  await me.deletePlaylist(gone.id);
  await S.fastLogin(t, data().users.stranger, `/playlists/${gone.id}`);
  await page.notFound();
});

it('UT-PL-02-N4', 'Not a number', async (t) => {
  await S.fastLogin(t, data().users.stranger, '/playlists/abc');
  // Today's behavior (Q-UT-02): the API answers 400, shown as a load error.
  await t.expect(page.state.errorMessage.innerText).eql("Couldn't load this playlist.", FAIL);
  await t.expect(page.state.tryAgain.exists).ok();
});

it('UT-PL-02-R1', 'Songs fail', { tags: ['intercept'] }, async (t) => {
  const { users, pl } = data();
  await S.fastLogin(t, users.stranger, `/playlists/${pl.public.id}`);
  await t.expect(page.heading.exists).ok();
  await block(t, '*/api/v1/playlists/*/tracks*');
  await S.reload();
  await t.expect(page.heading.innerText).eql(`Shown ${RUN}`);
  await t.expect(page.state.errorMessage.innerText).eql("Couldn't load the songs.", FAIL);
  await t.expect(page.state.tryAgain.exists).ok();
});

// ---- UT-PL-03 ------------------------------------------------------------------------------------

fixture('UT-PL-03 Playlist page signed out').page(`${env.UI_URL}/login`);
it = cases();
const guest = new GuestHeader();
const prompt = new LoginPromptDialog();

it('UT-PL-03-H1', 'A shared link works', async (t) => {
  await page.open(data().pl.public.id);
  await t.expect(guest.logIn.exists).ok();
  await t.expect(page.badge.textContent).eql('Playlist');
  await t.expect(page.heading.innerText).eql(`Shown ${RUN}`);
  await t.expect(page.songs(`Shown ${RUN}`).rows.count).eql(3);
  await t.expect(page.favorite.exists).ok();
  await t.expect(page.copyLink.exists).ok();
});

it('UT-PL-03-F1', 'No signed-in actions', async (t) => {
  await page.open(data().pl.public.id);
  await t.expect(page.songs(`Shown ${RUN}`).rows.count).eql(3);
  await t.expect(L.button(/^Add .* to a playlist$/).exists).notOk();
  await t.expect(page.editDetails.exists).notOk();
  await t.expect(L.button(/^More for /).exists).notOk();
});

it('UT-PL-03-U1', 'Favorite asks to log in', async (t) => {
  await page.open(data().pl.public.id);
  await t.click(page.favorite);
  await t.expect(prompt.root.exists).ok();
  await t.expect(prompt.root.innerText).contains('Favorites appear on your profile. You can keep up to 5.');
  await t.expect(prompt.signUp.exists).ok();
  await t.expect(prompt.logIn.exists).ok();
});

it('UT-PL-03-U2', 'Log in comes back here', { knownIssue: 'F-02' }, async (t) => {
  const me = await fresh(t);
  const id = data().pl.public.id;
  await page.open(id);
  await t.click(page.favorite);
  await t.click(prompt.logIn);
  await S.expectPath(t, '/login');
  await new LoginPage().logIn(me.username, me.password);
  await S.expectPath(t, `/playlists/${id}`);
  await t.expect(page.favorite.innerText).eql('Favorite');
  await t.expect(page.favorite.getAttribute('aria-pressed')).eql('false', "logging in didn't favorite");
});

it('UT-PL-03-U3', 'Close the dialog', async (t) => {
  await page.open(data().pl.public.id);
  await t.click(page.favorite);
  await t.expect(prompt.root.exists).ok();
  await t.pressKey('esc');
  await t.expect(prompt.root.exists).notOk();
  await t.expect(page.favorite.getAttribute('aria-pressed')).eql('false');
});

it('UT-PL-03-N1', 'Private', async (t) => {
  await page.open(data().pl.private.id);
  await page.notFound();
  await t.expect(page.goHome.exists).notOk();
});

// ---- UT-PL-04 ------------------------------------------------------------------------------------

fixture('UT-PL-04 Copy link').page(`${env.UI_URL}/login`);
it = cases();
const readClipboard = ClientFunction(() => navigator.clipboard.readText());

it('UT-PL-04-H1', "Copy a public playlist's link", async (t) => {
  const { users, pl } = data();
  const url = `${env.UI_URL}/playlists/${pl.public.id}`;
  const granted = await grantClipboard(t, env.UI_URL);
  await S.fastLogin(t, users.stranger, `/playlists/${pl.public.id}`);
  await t.click(page.copyLink);
  await t.expect(toast.message.exists).ok();
  const message = await toast.message.innerText;
  if (message === 'Link copied') {
    await t.expect(granted).ok();
    await t.expect(await readClipboard()).eql(url);
  } else {
    // Without clipboard access the app shows the link instead.
    await t.expect(message).eql(`Copy this link: ${url}`);
  }
});

it('UT-PL-04-H2', 'The link works signed out', async (t) => {
  const { users, pl } = data();
  await S.fastLogin(t, users.stranger, `/playlists/${pl.public.id}`);
  const url = `${env.UI_URL}/playlists/${pl.public.id}`;
  await signOutHere();
  await t.navigateTo(url);
  await t.expect(guest.logIn.exists).ok();
  await t.expect(page.heading.innerText).eql(`Shown ${RUN}`);
  await t.expect(page.songs(`Shown ${RUN}`).rows.count).eql(3);
});

it('UT-PL-04-F1', "Private can't be shared", async (t) => {
  const { users, pl } = data();
  await S.fastLogin(t, users.owner, `/playlists/${pl.private.id}`);
  await t.expect(page.copyLink.getAttribute('aria-disabled')).eql('true');
  await t.expect(page.copyLink.getAttribute('title')).eql("Private playlists can't be shared.");
  await t.click(page.copyLink);
  await t.expect(toast.root.exists).notOk({ timeout: 1_500 });
});

// ---- UT-PL-05 ------------------------------------------------------------------------------------

fixture('UT-PL-05 Remove a song').page(`${env.UI_URL}/login`);
it = cases();

async function withList(t, tracks) {
  const me = await fresh(t);
  const { catalog } = data();
  const p = await me.playlist(`List ${RUN}`, { tracks: tracks ?? [catalog.t1, catalog.t2, catalog.t3] });
  await S.fastLogin(t, me, `/playlists/${p.id}`);
  return { me, p, songs: page.songs(`List ${RUN}`) };
}

it('UT-PL-05-H1', 'Remove', async (t) => {
  const { songs } = await withList(t);
  await t.expect(songs.rows.count).eql(3);
  await page.removeSong('Something');
  await t.expect(songs.row('Something').exists).notOk();
  await t.expect(toast.message.innerText).eql('Removed “Something”');
  await t.expect(toast.undo.exists).ok();
  await t.expect(page.capacity.innerText).contains('2 / 20 songs');
});

it('UT-PL-05-H2', 'Undo', async (t) => {
  const { songs } = await withList(t);
  await page.removeSong('Something');
  await t.expect(songs.rows.count).eql(2);
  await toast.clickUndo();
  await t.expect(songs.rows.count).eql(3);
  await t.expect(songs.titles.nth(1).innerText).eql('Something');
  await t.expect(page.capacity.innerText).contains('3 / 20 songs');
});

it('UT-PL-05-H3', 'Remove the last song', async (t) => {
  await withList(t, [data().catalog.t1]);
  await page.removeSong('Come Together');
  await t.expect(page.state.emptyTitle.innerText).eql('No songs yet');
  await t.expect(page.findSongs.exists).ok();
});

it('UT-PL-05-P1', 'Changed meanwhile', async (t) => {
  const { me, p, songs } = await withList(t);
  await t.expect(songs.rows.count).eql(3);
  await me.touch(p.id, data().catalog);
  await page.removeSong('Something');
  await t.expect(toast.message.innerText).eql("This playlist changed. We've reloaded it.");
  await t.expect(songs.rows.count).eql(4);
  await t.expect(songs.row('Something').exists).ok();
});

it('UT-PL-05-R1', 'Fails', { tags: ['intercept'] }, async (t) => {
  const { songs } = await withList(t);
  await t.expect(songs.rows.count).eql(3);
  await block(t, '*/api/v1/playlists/*/tracks/*');
  await page.removeSong('Something');
  await t.expect(toast.message.innerText).match(/^Couldn't remove the song\./);
  await t.expect(songs.row('Something').exists).ok();
});

// ---- UT-PL-06 ------------------------------------------------------------------------------------

fixture('UT-PL-06 Delete a playlist').page(`${env.UI_URL}/login`);
it = cases();
const doomed = `Doomed ${RUN}`;

async function withDoomed(t, { fan = false } = {}) {
  const me = await fresh(t);
  const { catalog } = data();
  const p = await me.playlist(doomed, { tracks: [catalog.t1, catalog.t2, catalog.t3] });
  let other = null;
  if (fan) {
    other = await fresh(t, 'Diego Ramos');
    await me.favorite(p.id);
    await other.favorite(p.id);
    await me.unfavorite(p.id);
  }
  await S.fastLogin(t, me, `/playlists/${p.id}`);
  await t.expect(page.heading.innerText).eql(doomed);
  return { me, p, other };
}

const confirmDelete = new ConfirmDialog(`Delete ${doomed}?`);

it('UT-PL-06-H1', 'Delete', async (t) => {
  await withDoomed(t);
  await page.headerMenu(doomed, 'Delete playlist');
  await t.expect(confirmDelete.root.exists).ok();
  await t.expect(confirmDelete.root.innerText).contains("Its 3 songs are removed from it. This can't be undone.");
  await t.click(confirmDelete.button('Delete playlist'));
  await t.expect(toast.message.innerText).eql(`Deleted ${doomed}`);
  await S.expectPath(t, '/');
  const home = new HomePage();
  await t.expect(home.mineState.emptyTitle.innerText).eql('No other playlists');
  await t.expect(home.mineCards.card(doomed).exists).notOk();
});

it('UT-PL-06-H2', 'Cancel', async (t) => {
  const { me, p } = await withDoomed(t);
  await page.headerMenu(doomed, 'Delete playlist');
  await t.click(confirmDelete.button('Cancel'));
  await t.expect(confirmDelete.root.exists).notOk();
  await t.expect(page.heading.innerText).eql(doomed);
  await t.expect((await me.getPlaylist(p.id)).name).eql(doomed);
});

it('UT-PL-06-H3', 'Others will lose it', async (t) => {
  await withDoomed(t, { fan: true });
  await page.headerMenu(doomed, 'Delete playlist');
  await t.expect(confirmDelete.root.innerText).contains('1 other person has it in their favorites and will lose it.');
});

it('UT-PL-06-H4', 'The link is dead afterwards', async (t) => {
  const { p } = await withDoomed(t);
  await page.headerMenu(doomed, 'Delete playlist');
  await t.click(confirmDelete.button('Delete playlist'));
  await S.expectPath(t, '/');
  await page.open(p.id);
  await page.notFound();
});

it('UT-PL-06-H5', "Gone from a fan's favorites", { priority: 'p3' }, async (t) => {
  const { other } = await withDoomed(t, { fan: true });
  await page.headerMenu(doomed, 'Delete playlist');
  await t.click(confirmDelete.button('Delete playlist'));
  await S.expectPath(t, '/');
  await S.fastLogin(t, other, '/');
  const home = new HomePage();
  await t.expect(home.favoritesCount.innerText).contains('0 of 5');
  await t.expect(home.favoriteCards.card(doomed).exists).notOk();
});

it('UT-PL-06-R1', 'Fails', { tags: ['intercept'] }, async (t) => {
  const { p } = await withDoomed(t);
  await page.headerMenu(doomed, 'Delete playlist');
  await t.expect(confirmDelete.root.exists).ok();
  await block(t, `*/api/v1/playlists/${p.id}`);
  await t.click(confirmDelete.button('Delete playlist'));
  await t.expect(toast.message.innerText).match(new RegExp(`^Couldn't delete ${doomed}\\.`));
  await S.expectPath(t, `/playlists/${p.id}`);
});
