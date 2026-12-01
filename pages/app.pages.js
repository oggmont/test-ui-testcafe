/** S3 Home, S4 Songs, the add menu, S6 Discover, S7 Playlist, S8 Profile and not found. */
const { Selector, t } = require('testcafe');
const L = require('../support/locators');
const { open } = require('../support/session');
const { CardList, SongTable, States } = require('./components');

// ---- S3 Home -------------------------------------------------------------------------------------

class HomePage {
  constructor() {
    this.greeting = L.role('heading', { level: 1, name: /^Good (morning|afternoon|evening), / });
    this.sectionHeadings = L.role('heading', { level: 2 });

    this.favorites = L.testId('section-favorites');
    this.favoritesCount = this.favorites.find('[data-testid="section-count"]');
    this.favoritesNote = L.inside(this.favorites).text(/^Favorite up to 5 playlists\./);
    this.favoriteCards = new CardList('Your favorites', this.favorites);
    this.favoritesState = new States(this.favorites);

    this.songs = L.testId('section-songs');
    this.songTable = new SongTable('Songs for you');
    this.songsShuffle = L.inside(this.songs).role('button', { name: 'Shuffle' });
    this.songsSeeAll = L.inside(this.songs).role('link', { name: 'See all →' });
    this.songsState = new States(this.songs);

    this.discover = L.testId('section-discover');
    this.discoverCards = new CardList('Playlists to discover', this.discover);
    this.discoverSeeAll = L.inside(this.discover).role('link', { name: 'See all →' });
    this.discoverState = new States(this.discover);

    this.mine = L.testId('section-mine');
    this.mineCount = this.mine.find('[data-testid="section-count"]');
    this.mineNote = L.inside(this.mine).text(
      'Private unless someone has them as a favorite. Favorite one to make it public.',
    );
    this.mineCards = new CardList('Your other playlists', this.mine);
    this.mineState = new States(this.mine);
    this.mineNewPlaylist = L.inside(this.mine).role('button', { name: 'New playlist' });
  }

  async open() {
    await open(t, '/');
    await t.expect(this.greeting.exists).ok();
    return this;
  }
}

// ---- the add menu --------------------------------------------------------------------------------

class AddMenu {
  constructor() {
    this.root = L.role('menu');
    const q = L.inside(this.root);
    this.title = q.text(/^Add “.*” to$/);
    this.items = this.root.find('[data-testid="add-menu-item"]');
    this.names = this.root.find('[data-testid="add-menu-name"]');
    this.filter = q.role('textbox', { name: 'Filter playlists' });
    this.newPlaylist = q.role('menuitem', { name: 'New playlist' });
    this.message = this.root.find('[data-testid="add-menu-message"]');
    this.tryAgain = q.role('button', { name: 'Try again' });
    this.lastUsedLabel = q.text('Last used');
    this.azLabel = q.text('All playlists (A–Z)');
  }

  /** The menu items for a playlist (two when it's also under Last used). */
  item(name) {
    return this.items.filter((node) => node.querySelector('[data-testid="add-menu-name"]')?.textContent === name, {
      name,
    });
  }

  status(name) {
    return this.item(name).find('[data-testid="add-menu-status"]');
  }

  async nameList() {
    const n = await this.names.count;
    const out = [];
    for (let i = 0; i < n; i += 1) out.push(await this.names.nth(i).innerText);
    return out;
  }

  /** Pick a playlist (the A–Z entry, which is always the last one). */
  async pick(name) {
    await t.expect(this.item(name).exists).ok();
    const count = await this.item(name).count;
    await t.click(this.item(name).nth(count - 1));
  }
}

// ---- S4 Songs ------------------------------------------------------------------------------------

class SongsPage {
  constructor() {
    this.heading = L.heading('Songs', { level: 1 });
    this.intro = L.text('A random handful from the catalog. Search, or shuffle for more.');
    this.searchRegion = L.role('search');
    const q = L.inside(this.searchRegion);
    this.search = q.role('searchbox', { name: 'Search songs' });
    this.clear = q.role('button', { name: 'Clear search' });
    this.shuffle = q.role('button', { name: 'Shuffle' });
    this.status = Selector('p[role="status"]');
    this.random = new SongTable('Random songs');
    this.results = new SongTable('Search results');
    this.loadMore = L.button('Load 20 more');
    this.loadMoreResults = L.button('Load more results');
    this.state = new States();
    this.emptyClear = L.inside(this.state.empty).role('button', { name: 'Clear search' });
    this.menu = new AddMenu();
  }

  async open(query = '') {
    await open(t, query ? `/songs?q=${encodeURIComponent(query).replace(/%20/g, '+')}` : '/songs');
    await t.expect(this.heading.exists).ok();
    return this;
  }

  /** Type into the search box (the app searches 300 ms after the last keystroke). */
  async type(text) {
    await t.typeText(this.search, text, { replace: true });
  }

  /** Open the add menu on a row of the results (or random) table. */
  async openAddMenu(title, artist, table = this.results) {
    await t.click(table.addButton(title, artist));
    await t.expect(this.menu.root.exists).ok();
    return this.menu;
  }
}

// ---- S6 Discover ---------------------------------------------------------------------------------

class DiscoverPage {
  constructor() {
    this.heading = L.heading('Discover playlists', { level: 1 });
    this.intro = L.text(/^Public playlists from other people\. Your favorites:/);
    this.count = L.testId('discover-favorite-count');
    this.cards = new CardList('Playlists');
    this.shuffle = L.button('Shuffle');
    this.loadMore = L.button('Load more');
    this.state = new States();
  }

  async open() {
    await open(t, '/discover');
    await t.expect(this.heading.exists).ok();
    return this;
  }
}

// ---- S7 Playlist ---------------------------------------------------------------------------------

class PlaylistPage {
  constructor() {
    this.heading = L.role('heading', { level: 1 });
    this.badge = L.testId('playlist-badge');
    this.owner = L.testId('playlist-owner');
    this.description = L.testId('playlist-description');
    this.meta = L.testId('playlist-meta');
    this.favorite = L.role('button', { name: /^(Favorite|Favorited)$/ });
    this.copyLink = L.button('Copy link');
    this.editDetails = L.button('Edit details');
    this.privateHint = L.text("Private playlists can't be shared. Favorite it to make it public.");
    this.capacity = L.testId('playlist-capacity');
    this.full = L.testId('playlist-full');
    this.more = L.testId('playlist-more');
    this.state = new States();
    this.findSongs = L.link('Find songs');
    this.goHome = L.link('Go to Home');
    this.menu = new AddMenu();
  }

  /** The song table of this playlist. */
  songs(name) {
    return new SongTable(`Songs in ${name}`);
  }

  moreFor(name) {
    return L.button(`More for ${name}`);
  }

  async open(id) {
    await open(t, `/playlists/${id}`);
    // The page, its not-found state or its load error: whichever comes.
    await t.expect(Selector('main h1, [data-testid="empty-state"], [data-testid="error-state"]').exists).ok();
    return this;
  }

  /** Header ⋯ → Edit details / Delete playlist. */
  async headerMenu(name, item) {
    await t.click(this.moreFor(name));
    await t.click(L.menuItem(item));
  }

  /** Row ⋯ → Remove from playlist. */
  async removeSong(title) {
    await t.click(this.moreFor(title));
    await t.click(L.menuItem('Remove from playlist'));
  }

  async notFound() {
    await t.expect(this.state.emptyTitle.innerText).eql("We can't find this playlist");
    await t.expect(this.state.emptyText.innerText).eql('It may have been deleted or made private.');
  }
}

// ---- S8 Profile ----------------------------------------------------------------------------------

class ProfilePage {
  constructor() {
    this.main = L.role('main');
    this.heading = L.role('heading', { level: 1 });
    this.avatar = L.inside(this.main).testId('avatar');
    this.handle = L.testId('profile-handle');
    this.editProfile = L.button('Edit profile');
    this.hint = L.testId('profile-hint');
    this.logOut = L.inside(this.main).role('button', { name: 'Log out' });
    this.favorites = L.testId('section-profile-favorites');
    this.count = this.favorites.find('[data-testid="section-count"]');
    this.cards = new CardList('Favorite playlists', this.favorites);
    this.state = new States();
  }

  async open(username) {
    await open(t, `/u/${username}`);
    return this;
  }
}

// ---- not found -----------------------------------------------------------------------------------

class NotFoundPage {
  constructor() {
    this.state = new States();
    this.goHome = L.link('Go to Home');
  }
}

module.exports = { HomePage, AddMenu, SongsPage, DiscoverPage, PlaylistPage, ProfilePage, NotFoundPage };
