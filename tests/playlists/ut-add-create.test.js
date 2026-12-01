/**
 * UT-ADD-01 Add a song to a playlist · UT-CRE-01 Create from the header · UT-CRE-02 Create from the
 * add menu (UI-Test-Design.md §11.6, §11.7).
 */
const { ClientFunction } = require('testcafe');
const { env } = require('../../support/env');
const { cases } = require('../../support/cases');
const { data, fresh, RUN } = require('../../support/data');
const S = require('../../support/session');
const { block } = require('../../support/network');
const { SongsPage, HomePage, PlaylistPage } = require('../../pages/app.pages');
const { Header, PlaylistFormDialog, ConfirmDialog, Toast } = require('../../pages/components');
const L = require('../../support/locators');
const { eventually } = require('../../support/wait');

const songs = new SongsPage();
const menu = songs.menu;
const toast = new Toast();
const header = new Header();
const FAIL = { timeout: 20_000 };
const SONG = 'Come Together';
const BAND = 'The Beatles';

/** A fresh user with these playlists (default Alpha and Beta, empty), signed in on the search. */
async function startOnSearch(t, names = ['Alpha', 'Beta']) {
  const me = await fresh(t);
  const pl = {};
  for (const name of names) pl[name] = await me.playlist(`${name} ${RUN}`);
  await S.fastLogin(t, me, '/songs?q=come+together');
  await t.expect(songs.results.row(SONG, BAND).exists).ok();
  return { me, pl };
}

const openMenu = () => songs.openAddMenu(SONG, BAND);

fixture('UT-ADD-01 Add a song to a playlist').page(`${env.UI_URL}/login`);
let it = cases();

it('UT-ADD-01-H1', 'Add to a playlist', async (t) => {
  const { pl } = await startOnSearch(t);
  await openMenu();
  await menu.pick(`Beta ${RUN}`);
  await t.expect(menu.root.exists).notOk('the menu closes');
  await t.expect(toast.message.innerText).eql(`Added “${SONG}” to Beta ${RUN}`);
  await t.expect(toast.undo.exists).ok();
  const page = await new PlaylistPage().open(pl.Beta.id);
  await t.expect(page.songs(`Beta ${RUN}`).row(SONG).exists).ok();
});

it('UT-ADD-01-H2', 'What the menu shows', async (t) => {
  await startOnSearch(t);
  await openMenu();
  await t.expect(menu.title.innerText).eql(`Add “${SONG}” to`);
  await t.expect(menu.azLabel.exists).ok();
  await t.expect(await menu.nameList()).eql([`Alpha ${RUN}`, `Beta ${RUN}`]);
  await t.expect(menu.status(`Alpha ${RUN}`).innerText).eql('0/20');
  await t.expect(menu.status(`Beta ${RUN}`).innerText).eql('0/20');
  await t.expect(menu.newPlaylist.exists).ok();
  await t.expect(menu.lastUsedLabel.exists).notOk();
});

it('UT-ADD-01-H3', 'Already added', async (t) => {
  await startOnSearch(t);
  await openMenu();
  await menu.pick(`Beta ${RUN}`);
  await t.expect(toast.message.innerText).contains('Added');
  await openMenu();
  await t.expect(menu.status(`Beta ${RUN}`).innerText).eql('✓ Added');
  await t.expect(menu.item(`Beta ${RUN}`).getAttribute('aria-disabled')).eql('true');
});

it('UT-ADD-01-H4', 'Last used first', async (t) => {
  const me = await fresh(t);
  await me.playlist(`Alpha ${RUN}`);
  const beta = await me.playlist(`Beta ${RUN}`);
  await me.addTracks(beta.id, [data().catalog.t2]);
  await S.fastLogin(t, me, '/songs?q=come+together');
  await openMenu();
  await t.expect(menu.lastUsedLabel.exists).ok();
  await t.expect(menu.item(`Beta ${RUN}`).count).eql(2, 'under Last used and in the A–Z group');
  await t.expect(menu.names.nth(0).innerText).eql(`Beta ${RUN}`);
});

it('UT-ADD-01-H5', 'A–Z ignores case and accents', async (t) => {
  await startOnSearch(t, ['zeta', 'Álbum', 'beta']);
  await openMenu();
  await t.expect(await menu.nameList()).eql([`Álbum ${RUN}`, `beta ${RUN}`, `zeta ${RUN}`]);
});

it('UT-ADD-01-H6', 'Undo', async (t) => {
  const { me, pl } = await startOnSearch(t);
  await openMenu();
  await menu.pick(`Beta ${RUN}`);
  await toast.clickUndo();
  await t.expect(toast.message.innerText).eql(`Removed “${SONG}” from Beta ${RUN}`);
  await t.expect((await me.tracksOf(pl.Beta.id)).length).eql(0);
});

const EIGHT = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta'];

it('UT-ADD-01-H7', 'Filter with 8 or more playlists', async (t) => {
  const { me, pl } = await startOnSearch(t, EIGHT);
  await me.addTracks(pl.Gamma.id, [data().catalog.t2]); // a Last used group to hide
  await S.reload();
  await openMenu();
  await t.expect(menu.filter.focused).ok();
  await t.expect(menu.lastUsedLabel.exists).ok();
  await t.typeText(menu.filter, 'beta');
  await t.expect(menu.names.count).eql(1);
  await t.expect(menu.names.nth(0).innerText).eql(`Beta ${RUN}`);
  await t.expect(menu.lastUsedLabel.exists).notOk('Last used is hidden while filtering');
});

it('UT-ADD-01-H8', 'Keyboard', { priority: 'p3' }, async (t) => {
  await startOnSearch(t);
  const add = songs.results.addButton(SONG, BAND);
  await ClientFunction(() => add().focus(), { dependencies: { add } })();
  await t.pressKey('enter');
  await t.expect(menu.root.exists).ok();
  await t.expect(menu.items.count).eql(2);
  await t.pressKey('down').pressKey('enter');
  await t.expect(toast.message.innerText).match(new RegExp(`^Added “${SONG}” to (Alpha|Beta) ${RUN}$`));
  await ClientFunction(() => add().focus(), { dependencies: { add } })();
  await t.pressKey('enter');
  await t.expect(menu.root.exists).ok();
  await t.pressKey('esc');
  await t.expect(menu.root.exists).notOk();
  await t.expect(add.focused).ok('focus returns to the Add button');
});

it('UT-ADD-01-H9', 'From Home', async (t) => {
  const me = await fresh(t);
  await me.playlist(`Alpha ${RUN}`);
  await S.fastLogin(t, me, '/');
  const home = new HomePage();
  await t.expect(home.songTable.rows.count).eql(6);
  const row = home.songTable.rows.nth(0);
  const title = await home.songTable.cell(row, 'title').innerText;
  await t.click(L.inside(row).role('button', { name: `Add ${title} to a playlist` }));
  await menu.pick(`Alpha ${RUN}`);
  await t.expect(toast.message.innerText).eql(`Added “${title}” to Alpha ${RUN}`);
});

it('UT-ADD-01-E1', 'No playlists yet', async (t) => {
  await startOnSearch(t, []);
  await openMenu();
  await t.expect(menu.message.innerText).eql("You don't have a playlist yet.");
  await t.expect(menu.newPlaylist.exists).ok();
});

it('UT-ADD-01-E2', 'Filter matches nothing', async (t) => {
  await startOnSearch(t, EIGHT);
  await openMenu();
  await t.typeText(menu.filter, 'zzz');
  await t.expect(menu.message.innerText).eql('No playlists match “zzz”.');
});

it('UT-ADD-01-L1', 'Full playlist', async (t) => {
  const me = await fresh(t);
  const alpha = await me.playlist(`Alpha ${RUN}`);
  await me.fill(alpha.id, 20, data().catalog);
  await S.fastLogin(t, me, '/songs?q=come+together');
  await openMenu();
  await t.expect(menu.status(`Alpha ${RUN}`).innerText).eql('Full');
  await t.expect(menu.item(`Alpha ${RUN}`).getAttribute('aria-disabled')).eql('true');
});

it('UT-ADD-01-L2', 'Full behind the menu', { priority: 'p3' }, async (t) => {
  const me = await fresh(t);
  const { catalog } = data();
  const alpha = await me.playlist(`Alpha ${RUN}`);
  await me.fill(alpha.id, 19, catalog);
  await S.fastLogin(t, me, '/songs?q=come+together');
  await openMenu();
  await t.expect(menu.status(`Alpha ${RUN}`).innerText).eql('19/20');
  await me.addTracks(alpha.id, [catalog.tMany[19]]);
  await menu.pick(`Alpha ${RUN}`);
  await t
    .expect(toast.message.innerText)
    .eql(`Alpha ${RUN} is full (20 songs). Remove a song or pick another playlist.`);
  await t.expect((await me.tracksOf(alpha.id)).length).eql(20);
});

it('UT-ADD-01-P1', 'Playlist changed meanwhile', { priority: 'p3' }, async (t) => {
  const me = await fresh(t);
  const { catalog } = data();
  const alpha = await me.playlist(`Alpha ${RUN}`, { tracks: [catalog.t2] });
  await S.fastLogin(t, me, '/songs?q=come+together');
  await openMenu();
  await t.expect(menu.status(`Alpha ${RUN}`).innerText).eql('1/20');
  await me.touch(alpha.id, catalog);
  await menu.pick(`Alpha ${RUN}`);
  await t.expect(toast.message.innerText).eql(`Added “${SONG}” to Alpha ${RUN}`);
  const count = await eventually(
    async () => (await me.tracksOf(alpha.id)).length,
    (n) => n === 3,
  );
  await t.expect(count).eql(3, 'Alpha has its song, the touch and Come Together');
});

it('UT-ADD-01-R1', 'Menu list fails', { tags: ['intercept'] }, async (t) => {
  await startOnSearch(t);
  await block(t, '*/api/v1/me/playlists*');
  await t.click(songs.results.addButton(SONG, BAND));
  await t.expect(menu.message.innerText).contains("Couldn't load your playlists.", FAIL);
  await t.expect(menu.tryAgain.exists).ok();
});

it('UT-ADD-01-R2', 'Add fails', { tags: ['intercept'] }, async (t) => {
  await startOnSearch(t);
  await openMenu();
  await t.expect(menu.items.count).eql(2);
  await block(t, '*/api/v1/playlists/*/tracks*');
  await menu.pick(`Alpha ${RUN}`);
  await t
    .expect(toast.message.innerText)
    .eql(`Couldn't add “${SONG}” to Alpha ${RUN}. Can't reach the server. Check your connection.`);
  await openMenu();
  await t.expect(menu.status(`Alpha ${RUN}`).innerText).eql('0/20');
});

// ---- UT-CRE-01 -----------------------------------------------------------------------------------

fixture('UT-CRE-01 Create a playlist from the header').page(`${env.UI_URL}/login`);
it = cases();
const create = new PlaylistFormDialog('New playlist');
const playlist = new PlaylistPage();

async function openCreate(t, me) {
  await S.fastLogin(t, me ?? (await fresh(t)), '/');
  await t.expect(new HomePage().greeting.exists).ok();
  await t.click(header.newPlaylist);
  await t.expect(create.root.exists).ok();
}

it('UT-CRE-01-H1', 'Create with name and description', async (t) => {
  await openCreate(t);
  await create.fill({ name: `Sunday ${RUN}`, description: 'Coffee and vinyl.' });
  await t.click(create.submit);
  await t.expect(toast.message.innerText).eql(`Created Sunday ${RUN}`);
  await S.expectPath(t, /^\/playlists\/\d+$/);
  await t.expect(playlist.heading.innerText).eql(`Sunday ${RUN}`);
  await t.expect(playlist.description.innerText).eql('Coffee and vinyl.');
  await t.expect(playlist.badge.textContent).eql('Private playlist · only you');
  await t.expect(playlist.state.emptyTitle.innerText).eql('No songs yet');
});

it('UT-CRE-01-H2', 'Name only', async (t) => {
  await openCreate(t);
  await create.fill({ name: `Bare ${RUN}` });
  await t.click(create.submit);
  await t.expect(playlist.heading.innerText).eql(`Bare ${RUN}`);
  await t.expect(playlist.description.exists).notOk();
});

it('UT-CRE-01-H3', 'The dialog on open', async (t) => {
  await openCreate(t);
  await t.expect(create.name.focused).ok();
  await t.expect(create.submit.hasAttribute('disabled')).ok();
  await t
    .expect(create.note.innerText)
    .eql('Private: only you can see it. Favorite it to make it public. You have 0 of 20 playlists.');
});

it('UT-CRE-01-H4', 'Counters', async (t) => {
  await openCreate(t);
  await t.typeText(create.name, 'Sunday Morning');
  await t.expect(create.nameCounter.innerText).eql('14/120');
  await t.expect(create.descriptionCounter.innerText).eql('0/2000');
});

it('UT-CRE-01-H5', 'Cancel an empty form', async (t) => {
  await openCreate(t);
  await t.click(create.cancel);
  await t.expect(create.root.exists).notOk();
  await t.expect(L.role('alertdialog').exists).notOk();
});

it('UT-CRE-01-H6', 'Keep editing', async (t) => {
  await openCreate(t);
  await t.typeText(create.name, `Keep ${RUN}`);
  await t.pressKey('esc');
  const discard = new ConfirmDialog('Discard this playlist?');
  await t.expect(discard.root.exists).ok();
  await t.expect(discard.root.innerText).contains('What you typed will be lost.');
  await t.click(discard.button('Keep editing'));
  await t.expect(create.root.exists).ok();
  await t.expect(create.name.value).eql(`Keep ${RUN}`);
});

it('UT-CRE-01-H7', 'Discard', async (t) => {
  await openCreate(t);
  await t.typeText(create.name, `Gone ${RUN}`);
  await t.click(create.close);
  await t.click(new ConfirmDialog('Discard this playlist?').button('Discard'));
  await t.expect(create.root.exists).notOk();
  await t.expect(new HomePage().mineCount.innerText).eql('0 of 20');
});

it('UT-CRE-01-E1', 'Name required', async (t) => {
  await openCreate(t);
  await t.typeText(create.description, 'Only a description.');
  await t.expect(create.submit.hasAttribute('disabled')).ok();
});

it('UT-CRE-01-E2', 'Name only spaces', async (t) => {
  await openCreate(t);
  await t.typeText(create.name, '   ');
  await t.expect(create.submit.hasAttribute('disabled')).ok();
});

it('UT-CRE-01-I1', 'Name max length', async (t) => {
  await openCreate(t);
  await t.typeText(create.name, 'n'.repeat(130), { paste: true });
  await t.expect(create.name.value).eql('n'.repeat(120));
  await t.expect(create.nameCounter.innerText).eql('120/120');
});

it('UT-CRE-01-I2', 'Markup in the name', async (t) => {
  const name = `<img src=x onerror=alert(1)> ${RUN}`;
  await t.setNativeDialogHandler(() => true);
  await openCreate(t);
  await create.fill({ name });
  await t.click(create.submit);
  await t.expect(playlist.heading.innerText).eql(name);
  await t.expect(await t.getNativeDialogHistory()).eql([]);
});

it('UT-CRE-01-L1', 'At 20 playlists', async (t) => {
  const me = await fresh(t);
  await me.playlistsUpTo(20);
  await S.fastLogin(t, me, '/');
  await t.expect(header.newPlaylist.getAttribute('aria-disabled')).eql('true');
  await t
    .expect(header.newPlaylist.getAttribute('title'))
    .eql('You have 20 playlists, the most allowed. Delete one to make a new one.');
  await t.click(header.newPlaylist);
  await t.expect(create.root.exists).notOk();
  await t.expect(new HomePage().mineCount.innerText).eql('20 of 20');
});

it('UT-CRE-01-L2', '20th made elsewhere', { priority: 'p3' }, async (t) => {
  const me = await fresh(t);
  await me.playlistsUpTo(19);
  await openCreate(t, me);
  await me.playlist(`Elsewhere ${RUN}`);
  await create.fill({ name: `Late ${RUN}` });
  await t.click(create.submit);
  await t
    .expect(create.formError.innerText)
    .eql('You have 20 playlists, the most allowed. Delete one to make a new one.');
  await t.expect((await me.ownedPlaylists()).some((p) => p.name === `Late ${RUN}`)).notOk();
});

it('UT-CRE-01-R1', 'Create fails', { tags: ['intercept'] }, async (t) => {
  await openCreate(t);
  await create.fill({ name: `X ${RUN}` });
  await block(t, '*/api/v1/playlists');
  await t.click(create.submit);
  await t.expect(create.formError.innerText).eql("Can't reach the server. Check your connection.");
  await t.expect(create.root.exists).ok();
  await t.expect(create.name.value).eql(`X ${RUN}`);
});

// ---- UT-CRE-02 -----------------------------------------------------------------------------------

fixture('UT-CRE-02 Create a playlist from the add menu').page(`${env.UI_URL}/login`);
it = cases();

it('UT-CRE-02-H1', 'Create with the song in it', async (t) => {
  const { me } = await startOnSearch(t, []);
  await openMenu();
  await t.click(menu.newPlaylist);
  await t.expect(create.root.exists).ok();
  await t.expect(create.firstSong.innerText).eql(`“${SONG}” will be the first song.`);
  await create.fill({ name: `Road ${RUN}` });
  await t.click(create.submit);
  await t.expect(toast.message.innerText).eql(`Created Road ${RUN} and added “${SONG}”`);
  await S.expectPath(t, '/songs?q=come+together');
  const road = (await me.ownedPlaylists()).find((p) => p.name === `Road ${RUN}`);
  const tracks = await me.tracksOf(road.playlist_id);
  await t.expect(tracks.map((e) => e.track.name)).eql([SONG]);
});

it('UT-CRE-02-H2', 'Cancel creates nothing', async (t) => {
  await startOnSearch(t, []);
  await openMenu();
  await t.click(menu.newPlaylist);
  await t.click(create.cancel);
  await t.expect(create.root.exists).notOk();
  await openMenu();
  await t.expect(menu.message.innerText).eql("You don't have a playlist yet.");
});

it('UT-CRE-02-L1', 'At 20 playlists', { priority: 'p3' }, async (t) => {
  const me = await fresh(t);
  await me.playlistsUpTo(20);
  await S.fastLogin(t, me, '/songs?q=come+together');
  await openMenu();
  await t.click(menu.newPlaylist);
  await t.expect(toast.message.innerText).eql('You have 20 playlists, the most allowed. Delete one to make a new one.');
  await t.expect(create.root.exists).notOk();
});
