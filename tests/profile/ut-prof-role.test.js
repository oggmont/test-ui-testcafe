/**
 * UT-PROF-01 My profile · UT-PROF-02 Someone else's profile (§11.12) · UT-ROLE-01 Collaborators and
 * account roles (§11.13).
 */
const { env } = require('../../support/env');
const { cases } = require('../../support/cases');
const { data, fresh, RUN, MISSING } = require('../../support/data');
const S = require('../../support/session');
const { block } = require('../../support/network');
const { ProfilePage, PlaylistPage, SongsPage } = require('../../pages/app.pages');
const { Header, GuestHeader, LoginPromptDialog, Toast } = require('../../pages/components');
const L = require('../../support/locators');

const profile = new ProfilePage();
const cards = profile.cards;
const toast = new Toast();
const FAIL = { timeout: 20_000 };

fixture('UT-PROF-01 My profile').page(`${env.UI_URL}/login`);
let it = cases();

it('UT-PROF-01-H1', 'My profile', async (t) => {
  const { owner } = data().users;
  await S.fastLogin(t, owner, `/u/${owner.username}`);
  await t.expect(profile.heading.innerText).eql('Ana García');
  await t.expect(profile.avatar.innerText).eql('AG');
  await t.expect(profile.handle.innerText).eql(`@${owner.username} · Mexico`);
  await t.expect(profile.editProfile.getAttribute('aria-disabled')).eql('true');
  await t.expect(profile.hint.innerText).eql('Coming after v1');
  await t.expect(profile.count.innerText).eql('1 of 5 · public, A–Z');
  await t.expect(cards.meta(`Shown ${RUN}`).innerText).eql('by you · 3 songs');
  await t.expect(cards.emptySlots.count).eql(4);
});

it('UT-PROF-01-H2', 'No country', async (t) => {
  const { stranger } = data().users;
  await S.fastLogin(t, stranger, `/u/${stranger.username}`);
  await t.expect(profile.handle.innerText).eql(`@${stranger.username}`);
});

it('UT-PROF-01-H3', 'Unfavorite from my profile', async (t) => {
  const me = await fresh(t);
  const p = await me.playlist(`Mine ${RUN}`);
  await me.favorite(p.id);
  await S.fastLogin(t, me, `/u/${me.username}`);
  await t.expect(cards.emptySlots.count).eql(4);
  await t.click(L.button(`Remove Mine ${RUN} from favorites`));
  await t.expect(toast.message.innerText).eql(`Mine ${RUN} is now private`);
  await t.expect(toast.undo.exists).ok();
  await t.expect(cards.emptySlots.count).eql(5);
});

it('UT-PROF-01-E1', 'No favorites', async (t) => {
  const me = await fresh(t);
  await S.fastLogin(t, me, `/u/${me.username}`);
  await t.expect(profile.count.innerText).eql('0 of 5 · public, A–Z');
  await t.expect(cards.emptySlots.count).eql(5);
});

it('UT-PROF-01-R1', 'Profile fails', { tags: ['intercept'] }, async (t) => {
  const me = await fresh(t);
  await S.fastLogin(t, me, `/u/${me.username}`);
  await t.expect(profile.heading.exists).ok();
  await block(t, '*/api/v1/users/*');
  await S.reload();
  await t.expect(profile.state.errorMessage.innerText).eql("Couldn't load this profile.", FAIL);
  await t.expect(profile.state.tryAgain.exists).ok();
});

// ---- UT-PROF-02 ----------------------------------------------------------------------------------

fixture("UT-PROF-02 Someone else's profile").page(`${env.UI_URL}/login`);
it = cases();
const fanFavorites = [`Fanned ${RUN}`, `Shown ${RUN}`];

it('UT-PROF-02-H1', 'Their favorites, A–Z', async (t) => {
  const { stranger, fan } = data().users;
  await S.fastLogin(t, stranger, `/u/${fan.username}`);
  await t.expect(profile.heading.innerText).eql('Ben Carter');
  await t.expect(profile.count.innerText).eql('public, A–Z');
  await t.expect(cards.names.count).eql(2);
  await t.expect(await cards.nameList()).eql(fanFavorites);
  for (const name of fanFavorites) await t.expect(cards.meta(name).innerText).match(/^by Ana García · /);
  await t.expect(cards.emptySlots.exists).notOk();
});

it('UT-PROF-02-H2', 'Favorites are public to everyone', async (t) => {
  const { stranger, fan } = data().users;
  await S.fastLogin(t, fan, `/u/${fan.username}`);
  await t.expect(cards.names.count).eql(2);
  const own = await cards.nameList();
  await S.fastLogin(t, stranger, `/u/${fan.username}`);
  await t.expect(cards.names.count).eql(2);
  await t.expect(await cards.nameList()).eql(own);
  await t.expect(own).eql(fanFavorites);
});

it('UT-PROF-02-H3', 'Open a favorite', async (t) => {
  const { stranger, fan } = data().users;
  await S.fastLogin(t, stranger, `/u/${fan.username}`);
  await t.click(cards.link(`Fanned ${RUN}`));
  await S.expectPath(t, `/playlists/${data().pl.fanned.id}`);
});

it('UT-PROF-02-H4', 'Signed out', async (t) => {
  await profile.open(data().users.fan.username);
  await t.expect(profile.heading.innerText).eql('Ben Carter');
  await t.expect(new GuestHeader().logIn.exists).ok();
  await t.expect(await cards.nameList()).eql(fanFavorites);
  await t.click(cards.heart(`Shown ${RUN}`));
  await t.expect(new LoginPromptDialog().root.exists).ok();
});

it('UT-PROF-02-F1', 'No owner controls', async (t) => {
  const { stranger, fan } = data().users;
  await S.fastLogin(t, stranger, `/u/${fan.username}`);
  await t.expect(profile.heading.innerText).eql('Ben Carter');
  await t.expect(profile.editProfile.exists).notOk();
  await t.expect(profile.logOut.exists).notOk();
  await t.expect(cards.emptySlots.exists).notOk();
});

it('UT-PROF-02-E1', 'No favorites', async (t) => {
  const { stranger, fan } = data().users;
  await S.fastLogin(t, fan, `/u/${stranger.username}`);
  await t.expect(profile.state.emptyTitle.innerText).eql("Kenji hasn't picked any favorites yet");
});

it('UT-PROF-02-N1', 'No such person', async (t) => {
  await S.fastLogin(t, data().users.stranger, `/u/${MISSING}`);
  await t.expect(profile.state.emptyTitle.innerText).eql(`There's no one called @${MISSING} here.`);
});

// ---- UT-ROLE-01 ----------------------------------------------------------------------------------

fixture('UT-ROLE-01 Collaborators and account roles').page(`${env.UI_URL}/login`);
it = cases();
const playlist = new PlaylistPage();

for (const [id, who] of [
  ['UT-ROLE-01-H1', 'editor'],
  ['UT-ROLE-01-H2', 'viewer'],
]) {
  it(
    id,
    `${who === 'editor' ? 'Editor' : 'Viewer'} opens a private shared playlist`,
    { tags: ['collab'] },
    async (t) => {
      const { users, pl } = data();
      await S.fastLogin(t, users[who], `/playlists/${pl.shared.id}`);
      await t.expect(playlist.heading.innerText).eql(`Shared ${RUN}`);
      await t.expect(playlist.badge.textContent).eql('Playlist');
      await t.expect(L.button('Add Come Together to a playlist').exists).ok();
      await t.expect(L.button(/^More for /).exists).notOk();
      await t.expect(playlist.editDetails.exists).notOk();
      await t.expect(playlist.copyLink.getAttribute('aria-disabled')).eql('true');
    },
  );
}

it('UT-ROLE-01-H3', "Not in the editor's add menu", { tags: ['collab'] }, async (t) => {
  await S.fastLogin(t, data().users.editor, '/songs?q=come+together');
  const songs = new SongsPage();
  await songs.openAddMenu('Come Together', 'The Beatles');
  await t.expect(songs.menu.message.innerText).eql("You don't have a playlist yet.");
  await t.expect(songs.menu.item(`Shared ${RUN}`).exists).notOk();
});

it('UT-ROLE-01-H4', 'Admin sees a normal app', { tags: ['seed'] }, async (t) => {
  await S.fastLogin(t, data().admin, '/');
  const header = new Header();
  await t.expect(header.accountMenu.exists).ok();
  await t.expect(L.inside(header.nav).role('link').count).eql(3);
  for (const name of ['Home', 'Songs', 'Discover']) await t.expect(header.navLink(name).exists).ok();
  await t.expect(header.newPlaylist.exists).ok();
  await t.expect(L.inside(header.banner).role('link').count).eql(4, 'the logo and the three nav links');
});

it('UT-ROLE-01-N1', "Admin can't open someone else's private playlist", { tags: ['seed'] }, async (t) => {
  await S.fastLogin(t, data().admin, `/playlists/${data().pl.private.id}`);
  await playlist.notFound();
});
