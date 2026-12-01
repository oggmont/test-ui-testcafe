/**
 * UT-FAV-01 … UT-FAV-06: favorites change visibility, so every case runs on fresh users
 * (UI-Test-Design.md §11.11). `fresh2` is a second fresh user named Diego Ramos.
 */
const { ClientFunction, RequestLogger } = require('testcafe');
const { env } = require('../../support/env');
const { cases } = require('../../support/cases');
const { data, fresh, RUN } = require('../../support/data');
const S = require('../../support/session');
const { PlaylistPage, HomePage, ProfilePage, DiscoverPage } = require('../../pages/app.pages');
const { ConfirmDialog, ReplaceDialog, Toast } = require('../../pages/components');
const L = require('../../support/locators');
const { realDoubleClick } = require('../../support/network');

const page = new PlaylistPage();
const home = new HomePage();
const toast = new Toast();
const mine = `Mine ${RUN}`;
const signOutHere = ClientFunction(() => window.sessionStorage.clear());

/** PUTs and DELETEs on favorites, to count the changes the UI sends. */
const favoriteWrites = () =>
  RequestLogger(
    (req) => /\/api\/v1\/me\/following\/playlists\/\d+/.test(req.url) && /^(put|delete)$/i.test(req.method),
    { logRequestBody: false },
  );

/** Count toasts as they appear (one at a time, each a new element). */
const countToasts = ClientFunction(() => {
  window.__toasts = 0;
  new MutationObserver((records) => {
    for (const r of records)
      for (const node of r.addedNodes)
        if (node.nodeType === 1 && node.matches?.('[data-testid="toast"]')) window.__toasts += 1;
  }).observe(document.body, { childList: true, subtree: true });
});
const toastsSeen = ClientFunction(() => window.__toasts);

fixture('UT-FAV-01 Favorite your own playlist').page(`${env.UI_URL}/login`);
let it = cases();

async function ownPrivate(t) {
  const me = await fresh(t);
  const p = await me.playlist(mine);
  await S.fastLogin(t, me, `/playlists/${p.id}`);
  await t.expect(page.heading.innerText).eql(mine);
  return { me, p };
}

it('UT-FAV-01-H1', 'Makes it public', async (t) => {
  await ownPrivate(t);
  await t.click(page.favorite);
  await t.expect(page.favorite.innerText).eql('Favorited');
  await t.expect(page.favorite.getAttribute('aria-pressed')).eql('true');
  await t.expect(toast.message.innerText).eql(`${mine} is now public and on your profile · 1 of 5`);
  await t.expect(page.badge.textContent).eql('Public playlist · on your profile');
  await t.expect(page.copyLink.hasAttribute('aria-disabled')).notOk();
});

it('UT-FAV-01-H2', 'Others can open it now', async (t) => {
  const { p } = await ownPrivate(t);
  await t.click(page.favorite);
  await t.expect(page.favorite.innerText).eql('Favorited');
  await signOutHere();
  await page.open(p.id);
  await t.expect(L.role('banner').find('a').withExactText('Log in').exists).ok('signed out');
  await t.expect(page.heading.innerText).eql(mine);
  await t.expect(page.badge.textContent).eql('Playlist');
});

it('UT-FAV-01-H3', 'On Home and my profile', async (t) => {
  const { me } = await ownPrivate(t);
  await t.click(page.favorite);
  await t.expect(page.favorite.innerText).eql('Favorited');
  await home.open();
  await t.expect(home.favoriteCards.meta(mine).innerText).eql('by you · 0 songs');
  await t.expect(home.favoritesCount.innerText).contains('1 of 5');
  const profile = await new ProfilePage().open(me.username);
  await t.expect(profile.cards.meta(mine).innerText).eql('by you · 0 songs');
  await t.expect(profile.count.innerText).contains('1 of 5');
});

it('UT-FAV-01-H4', 'Double click sends one change', { priority: 'p3' }, async (t) => {
  const writes = favoriteWrites();
  await t.addRequestHooks(writes);
  await ownPrivate(t);
  await countToasts();
  await t.expect(page.favorite.visible).ok();
  await realDoubleClick(t, page.favorite);
  await t.expect(page.favorite.innerText).eql('Favorited');
  await t.expect(toast.message.exists).ok();
  await t.wait(1_000); // a second change would show up within this time
  await t.expect(page.favorite.innerText).eql('Favorited');
  await t.expect(writes.requests.length).eql(1, 'one PUT');
  await t.expect(await toastsSeen()).eql(1, 'exactly one toast');
});

// ---- UT-FAV-02 -----------------------------------------------------------------------------------

fixture('UT-FAV-02 Unfavorite your own playlist').page(`${env.UI_URL}/login`);
it = cases();

async function ownFavorited(t) {
  const me = await fresh(t);
  const p = await me.playlist(mine);
  await me.favorite(p.id);
  return { me, p };
}

it('UT-FAV-02-H1', 'Nobody else has it: private', async (t) => {
  const { me, p } = await ownFavorited(t);
  await S.fastLogin(t, me, `/playlists/${p.id}`);
  await t.click(page.favorite);
  await t.expect(L.role('alertdialog').exists).notOk('no confirmation');
  await t.expect(toast.message.innerText).eql(`${mine} is now private`);
  await t.expect(toast.undo.exists).ok();
  await t.expect(page.badge.textContent).eql('Private playlist · only you');
});

it('UT-FAV-02-H2', 'Undo', async (t) => {
  const { me, p } = await ownFavorited(t);
  await S.fastLogin(t, me, `/playlists/${p.id}`);
  await t.click(page.favorite);
  await t.expect(toast.message.innerText).eql(`${mine} is now private`);
  await toast.clickUndo();
  await t.expect(toast.message.innerText).eql(`${mine} is now public and on your profile · 1 of 5`);
  await t.expect(page.badge.textContent).eql('Public playlist · on your profile');
});

it('UT-FAV-02-H3', 'Private means not found for others', async (t) => {
  const { me, p } = await ownFavorited(t);
  await S.fastLogin(t, me, `/playlists/${p.id}`);
  await t.click(page.favorite);
  await t.expect(page.badge.textContent).eql('Private playlist · only you');
  await signOutHere();
  await page.open(p.id);
  await page.notFound();
});

it('UT-FAV-02-H4', 'Someone else has it: stays public', async (t) => {
  const { me, p } = await ownFavorited(t);
  const fan2 = await fresh(t, 'Diego Ramos');
  await fan2.favorite(p.id);
  await S.fastLogin(t, me, `/playlists/${p.id}`);
  await t.click(page.favorite);
  await t
    .expect(toast.message.innerText)
    .eql(`${mine} left your profile. It stays public while 1 person has it as a favorite.`);
  await t.expect(page.badge.textContent).eql("Public playlist · in 1 person's favorites");
  await t.expect(L.role('alertdialog').exists).notOk();
});

// ---- UT-FAV-03 -----------------------------------------------------------------------------------

fixture("UT-FAV-03 Favorite someone else's playlist").page(`${env.UI_URL}/login`);
it = cases();
const shown = `Shown ${RUN}`;

it('UT-FAV-03-H1', 'Favorite', async (t) => {
  await S.fastLogin(t, await fresh(t), `/playlists/${data().pl.public.id}`);
  await t.click(page.favorite);
  await t.expect(page.favorite.innerText).eql('Favorited');
  await t.expect(toast.message.innerText).eql(`Added ${shown} to favorites · 1 of 5`);
});

it('UT-FAV-03-H2', 'On my Home', async (t) => {
  await S.fastLogin(t, await fresh(t), `/playlists/${data().pl.public.id}`);
  await t.click(page.favorite);
  await t.expect(page.favorite.innerText).eql('Favorited');
  await home.open();
  await t.expect(home.favoriteCards.meta(shown).innerText).eql('by Ana García · 3 songs');
});

it('UT-FAV-03-H3', "From someone's profile", async (t) => {
  await S.fastLogin(t, await fresh(t), `/u/${data().users.fan.username}`);
  const heart = L.button(`Favorite ${shown}`);
  await t.click(heart);
  await t.expect(L.button(`Remove ${shown} from favorites`).getAttribute('aria-pressed')).eql('true');
  await t.expect(toast.message.innerText).eql(`Added ${shown} to favorites · 1 of 5`);
});

it('UT-FAV-03-N1', 'Became private before the click', async (t) => {
  const me = await fresh(t);
  const owner = await fresh(t, 'Diego Ramos');
  const p = await owner.playlist(`Brief ${RUN}`);
  await owner.favorite(p.id);
  await S.fastLogin(t, me, `/playlists/${p.id}`);
  await t.expect(page.heading.innerText).eql(`Brief ${RUN}`);
  await owner.unfavorite(p.id);
  await t.click(page.favorite);
  await t.expect(toast.message.innerText).eql('That playlist is no longer public.');
  await page.notFound();
});

// ---- UT-FAV-04 -----------------------------------------------------------------------------------

fixture("UT-FAV-04 Unfavorite someone else's playlist").page(`${env.UI_URL}/login`);
it = cases();

async function withShown(t) {
  const me = await fresh(t);
  await me.favorite(data().pl.public.id);
  await S.fastLogin(t, me, `/playlists/${data().pl.public.id}`);
  await t.expect(page.favorite.innerText).eql('Favorited');
}

it('UT-FAV-04-H1', 'Unfavorite', async (t) => {
  await withShown(t);
  await t.click(page.favorite);
  await t.expect(L.role('alertdialog').exists).notOk('no confirmation');
  await t.expect(toast.message.innerText).eql(`Removed ${shown} from favorites`);
  await t.expect(toast.undo.exists).ok();
  await t.expect(page.favorite.getAttribute('aria-pressed')).eql('false');
  await S.expectPath(t, `/playlists/${data().pl.public.id}`);
});

it('UT-FAV-04-H2', 'Undo', async (t) => {
  await withShown(t);
  await t.click(page.favorite);
  await t.expect(toast.message.innerText).eql(`Removed ${shown} from favorites`);
  await toast.clickUndo();
  await t.expect(page.favorite.innerText).eql('Favorited');
  await t.expect(toast.message.innerText).eql(`Added ${shown} to favorites · 1 of 5`);
});

// ---- UT-FAV-05 -----------------------------------------------------------------------------------

fixture('UT-FAV-05 Last favorite').page(`${env.UI_URL}/login`);
it = cases();
const solo = `Solo ${RUN}`;
const lastDialog = new ConfirmDialog(`Remove ${solo} from favorites?`);

/** fresh is the only one with Solo (owned by fresh2, Diego Ramos, who favorited and then left it). */
async function onlyOneWithSolo(t, start) {
  const me = await fresh(t);
  const owner = await fresh(t, 'Diego Ramos');
  const p = await owner.playlist(solo);
  await owner.favorite(p.id);
  await me.favorite(p.id);
  await owner.unfavorite(p.id);
  await S.fastLogin(t, me, start ?? `/playlists/${p.id}`);
  return { me, owner, p };
}

it('UT-FAV-05-H1', 'Asks first', async (t) => {
  await onlyOneWithSolo(t);
  await t.click(page.favorite);
  await t.expect(lastDialog.root.exists).ok();
  await t
    .expect(lastDialog.root.innerText)
    .contains("You're the only one who has it, so it becomes private and only Diego Ramos will be able to open it.");
  await t.expect(lastDialog.button('Cancel').exists).ok();
  await t.expect(lastDialog.button('Remove').exists).ok();
});

it('UT-FAV-05-H2', 'Remove', async (t) => {
  await onlyOneWithSolo(t);
  await t.click(page.favorite);
  await t.click(lastDialog.button('Remove'));
  await t.expect(toast.message.innerText).eql(`Removed ${solo} from favorites. It's now private.`);
  await t.expect(toast.undo.exists).notOk('no Undo');
  await S.expectPath(t, '/');
});

it('UT-FAV-05-H3', "Can't open it again", async (t) => {
  const { p } = await onlyOneWithSolo(t);
  await t.click(page.favorite);
  await t.click(lastDialog.button('Remove'));
  await S.expectPath(t, '/');
  await page.open(p.id);
  await page.notFound();
});

it('UT-FAV-05-H4', 'Cancel', async (t) => {
  await onlyOneWithSolo(t);
  await t.click(page.favorite);
  await t.click(lastDialog.button('Cancel'));
  await t.expect(lastDialog.root.exists).notOk();
  await t.expect(page.favorite.innerText).eql('Favorited');
  await t.expect(toast.root.exists).notOk({ timeout: 1_500 });
});

it('UT-FAV-05-H5', 'From the Home shelf', async (t) => {
  await onlyOneWithSolo(t, '/');
  await t.click(L.button(`Remove ${solo} from favorites`));
  await t.expect(lastDialog.root.exists).ok();
});

// ---- UT-FAV-06 -----------------------------------------------------------------------------------

fixture('UT-FAV-06 Replace a favorite').page(`${env.UI_URL}/login`);
it = cases();
const replace = new ReplaceDialog();
const letters = (...ls) => ls.map((l) => `${l} ${RUN}`);

/** fresh at 5 of 5 (own A … E) and a sixth own playlist F, open on F. */
async function atFive(t, { open = true } = {}) {
  const me = await fresh(t);
  await me.fiveFavorites();
  const f = await me.playlist(`F ${RUN}`);
  if (open) {
    await S.fastLogin(t, me, `/playlists/${f.id}`);
    await t.expect(page.heading.innerText).eql(`F ${RUN}`);
  }
  return { me, f };
}

it('UT-FAV-06-H1', 'The dialog', async (t) => {
  await atFive(t);
  await t.click(page.favorite);
  await t.expect(replace.root.exists).ok();
  await t.expect(replace.root.innerText).contains(`You can have 5. Pick one to replace with F ${RUN}.`);
  await t.expect(replace.group.exists).ok();
  await t.expect(replace.radios.count).eql(5);
  for (const [i, name] of letters('A', 'B', 'C', 'D', 'E').entries()) {
    await t.expect(replace.options.nth(i).find('b').innerText).eql(name);
    await t.expect(replace.meta(name).innerText).eql('by you · becomes private');
  }
  await t.expect(replace.replace.hasAttribute('disabled')).ok();
});

it('UT-FAV-06-H2', 'Replace', async (t) => {
  await atFive(t);
  await t.click(page.favorite);
  await replace.pick(`A ${RUN}`);
  await t.click(replace.replace);
  await t.expect(toast.message.innerText).eql(`Replaced A ${RUN} with F ${RUN} · A ${RUN} is now private`);
  await t.expect(page.favorite.innerText).eql('Favorited');
  await home.open();
  await t.expect(await home.favoriteCards.nameList()).eql(letters('B', 'C', 'D', 'E', 'F'));
});

it('UT-FAV-06-H3', 'What each row says', async (t) => {
  const me = await fresh(t);
  const fresh2 = await fresh(t, 'Diego Ramos');
  const own = {};
  for (const l of ['A', 'B', 'C', 'D']) {
    own[l] = await me.playlist(`${l} ${RUN}`);
    await me.favorite(own[l].id);
  }
  await fresh2.favorite(own.B.id);
  // Z: fresh2's, and only fresh keeps it (as in UT-FAV-05).
  const z = await fresh2.playlist(`Z ${RUN}`);
  await fresh2.favorite(z.id);
  await me.favorite(z.id);
  await fresh2.unfavorite(z.id);
  const f = await me.playlist(`F ${RUN}`);
  await S.fastLogin(t, me, `/playlists/${f.id}`);
  await t.click(page.favorite);
  await t.expect(replace.meta(`B ${RUN}`).innerText).eql('by you · stays public · 1 other has it');
  await t.expect(replace.meta(`Z ${RUN}`).innerText).eql("by Diego Ramos · becomes private · you can't open it again");
});

it('UT-FAV-06-H4', 'From a Discover card', async (t) => {
  const { me } = await atFive(t, { open: false });
  await S.fastLogin(t, me, '/discover');
  const cards = new DiscoverPage().cards;
  await t.expect(cards.cards.count).gte(1);
  const name = await cards.names.nth(0).innerText;
  await t.click(cards.cards.nth(0).find('button'));
  await t.expect(replace.root.innerText).contains(`Pick one to replace with ${name}.`);
});

for (const [id, title, close] of [
  ['UT-FAV-06-E1', 'Cancel', (t) => t.click(replace.cancel)],
  ['UT-FAV-06-E2', 'Esc', (t) => t.pressKey('esc')],
]) {
  it(id, title, async (t) => {
    const writes = favoriteWrites();
    await t.addRequestHooks(writes);
    const { me, f } = await atFive(t);
    await t.click(page.favorite);
    await t.expect(replace.root.exists).ok();
    await close(t);
    await t.expect(replace.root.exists).notOk();
    await t.expect(page.favorite.innerText).eql('Favorite');
    await t.expect(writes.requests.length).eql(0, 'no request made');
    const favorites = (await me.call('GET', '/me/following/playlists', { query: { sort: 'name' } })).body.items;
    await t.expect(favorites.map((i) => i.playlist.name)).eql(letters('A', 'B', 'C', 'D', 'E'));
    await t.expect(favorites.some((i) => i.playlist.playlist_id === f.id)).notOk();
  });
}

it('UT-FAV-06-L1', 'Fifth made elsewhere', { priority: 'p3' }, async (t) => {
  const me = await fresh(t);
  await me.fiveFavorites(letters('A', 'B', 'C', 'D'));
  const fifth = await me.playlist(`E ${RUN}`);
  const f = await me.playlist(`F ${RUN}`);
  await S.fastLogin(t, me, `/playlists/${f.id}`);
  await t.expect(page.heading.innerText).eql(`F ${RUN}`);
  await me.favorite(fifth.id);
  await t.click(page.favorite);
  await t.expect(replace.root.exists).ok('from the API: favorite_limit_reached');
});
