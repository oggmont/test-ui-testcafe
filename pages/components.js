/**
 * Shared parts of every screen (UI-Test-Design.md §7): the headers, the tab bar, toasts, the
 * song list, playlist cards, the empty and error states, and the dialogs.
 *
 * Page objects expose Selectors (what a person sees) and actions (what a person does); assertions
 * stay in the tests. They use TestCafe's implicit test controller `t`, so they work unchanged
 * with concurrency.
 */
const { Selector, t } = require('testcafe');
const L = require('../support/locators');

// ---- headers and navigation --------------------------------------------------------------------

class Header {
  constructor() {
    this.banner = L.role('banner');
    this.home = L.link('Runlist, Home');
    this.nav = L.role('navigation', { name: 'Main' });
    this.newPlaylist = L.button('New playlist');
    // "Account menu, AG": the name also holds the initials it shows (UI-Design.md D-17).
    this.accountMenu = L.button(/^Account menu/);
    this.menu = L.role('menu');
    this.menuLabel = L.testId('account-menu-label');
    this.myProfile = L.menuItem('My profile');
    this.logOut = L.menuItem('Log out');
  }

  navLink(name) {
    return L.inside(this.nav).role('link', { name });
  }

  async openAccountMenu() {
    await t.click(this.accountMenu).expect(this.menu.exists).ok();
  }

  async logOutFromMenu() {
    await this.openAccountMenu();
    await t.click(this.logOut);
  }

  async goToMyProfile() {
    await this.openAccountMenu();
    await t.click(this.myProfile);
  }
}

class GuestHeader {
  constructor() {
    this.logo = L.link('Runlist');
    this.logIn = L.inside(L.role('banner')).role('link', { name: 'Log in' });
    this.signUp = L.inside(L.role('banner')).role('link', { name: 'Sign up' });
  }
}

class TabBar {
  constructor() {
    this.nav = L.role('navigation', { name: 'Tabs' });
  }

  tab(name) {
    return L.inside(this.nav).role('link', { name });
  }
}

// ---- toasts --------------------------------------------------------------------------------------

class Toast {
  constructor() {
    this.root = L.toast;
    this.message = L.toastMessage;
    this.undo = this.root.find('button').withExactText('Undo');
  }

  /** Waits for a toast with exactly this text (or matching a RegExp). */
  async expectMessage(text) {
    if (text instanceof RegExp) await t.expect(this.message.innerText).match(text);
    else await t.expect(this.message.innerText).eql(text);
  }

  async clickUndo() {
    await t.click(this.undo);
  }
}

// ---- states ----------------------------------------------------------------------------------------

class States {
  constructor(scope) {
    const q = scope ? L.inside(scope) : L;
    this.empty = q.testId('empty-state');
    this.emptyTitle = q.testId('empty-title');
    this.emptyText = q.testId('empty-text');
    this.error = q.testId('error-state');
    this.errorMessage = q.testId('error-message');
    this.tryAgain = q.role('button', { name: 'Try again' });
  }
}

// ---- song lists ------------------------------------------------------------------------------------

/** A table of songs (`Songs for you`, `Random songs`, `Search results`, `Songs in {playlist}`). */
class SongTable {
  constructor(name) {
    this.table = L.role('table', { name });
    this.rows = L.inside(this.table).testId('song-row');
    this.headers = L.inside(this.table).role('columnheader');
    this.titles = this.rows.find('[data-testid="song-title"]');
  }

  /** The first row with this title (and, if given, an artist that includes `artist`). */
  row(title, artist) {
    return this.rows.filter(
      (node) => {
        const name = node.querySelector('[data-testid="song-title"]')?.textContent;
        const by = node.querySelector('[data-testid="song-artist"]')?.textContent ?? '';
        return name === title && (!artist || by.includes(artist));
      },
      { title, artist },
    );
  }

  addButton(title, artist) {
    return L.inside(this.row(title, artist).nth(0)).role('button', { name: `Add ${title} to a playlist` });
  }

  /** The titles on screen, in order. */
  async titleList() {
    const n = await this.titles.count;
    const out = [];
    for (let i = 0; i < n; i += 1) out.push(await this.titles.nth(i).innerText);
    return out;
  }

  cell(row, field) {
    return row.find(`[data-testid="song-${field}"]`);
  }
}

// ---- playlist cards --------------------------------------------------------------------------------

/** A grid of playlist cards (a `list` named after its section). */
class CardList {
  constructor(name, scope) {
    this.list = scope ? L.inside(scope).role('list', { name }) : L.role('list', { name });
    this.items = L.inside(this.list).role('listitem');
    this.cards = this.list.find('[data-testid="playlist-card"]');
    this.names = this.list.find('[data-testid="card-name"]');
    this.metas = this.list.find('[data-testid="card-meta"]');
    this.emptySlots = L.inside(this.list).role('link', { name: 'Empty favorite slot: find a playlist' });
  }

  card(name) {
    return this.cards.filter((node) => node.querySelector('[data-testid="card-name"]')?.textContent === name, {
      name,
    });
  }

  link(name) {
    return this.card(name).find('a');
  }

  meta(name) {
    return this.card(name).find('[data-testid="card-meta"]');
  }

  heart(name) {
    return this.card(name).find('button');
  }

  async nameList() {
    const n = await this.names.count;
    const out = [];
    for (let i = 0; i < n; i += 1) out.push(await this.names.nth(i).innerText);
    return out;
  }
}

/** Every heart button on the page (cards), whatever its state. */
const hearts = Selector('[data-testid="playlist-card"] button[aria-pressed]');

// ---- fields ----------------------------------------------------------------------------------------

/**
 * The error of a field: the element its `aria-describedby` points at that is an error message
 * (UI-Test-Design.md §7, "Field error").
 */
function fieldError(input) {
  return Selector(
    () => {
      const el = input();
      if (!el) return null;
      const ids = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
      for (const id of ids) {
        const target = document.getElementById(id);
        if (target?.dataset.testid === 'field-error') return target;
      }
      return null;
    },
    { dependencies: { input } },
  );
}

/** The counter shown under a field ("14/120"). */
function fieldCounter(input) {
  return Selector(input).parent('div').find('[data-testid="field-counter"]');
}

// ---- dialogs -------------------------------------------------------------------------------------

/** New playlist and Edit details (S5): one form. */
class PlaylistFormDialog {
  constructor(title) {
    this.root = L.dialog(title);
    const q = L.inside(this.root);
    this.name = q.role('textbox', { name: 'Name' });
    // "Description (optional)": the label's two text nodes are joined differently by DTL.
    this.description = q.role('textbox', { name: /^Description/ });
    this.nameCounter = fieldCounter(this.name);
    this.descriptionCounter = fieldCounter(this.description);
    this.submit = q.role('button', { name: title === 'Edit details' ? 'Save' : 'Create' });
    this.cancel = q.role('button', { name: 'Cancel' });
    this.close = q.role('button', { name: 'Close' });
    this.note = q.testId('form-note');
    this.formError = q.role('alert');
    /** "“{song}” will be the first song." when opened from the add menu. */
    this.firstSong = q.text(/will be the first song\.$/);
  }

  async fill({ name, description } = {}) {
    if (name != null) await t.typeText(this.name, name, { replace: true, paste: true });
    if (description != null) await t.typeText(this.description, description, { replace: true, paste: true });
  }

  async clearName() {
    await t.selectText(this.name).pressKey('delete');
  }

  async clearDescription() {
    await t.selectTextAreaContent(this.description).pressKey('delete');
  }
}

/** A confirmation (`alertdialog`): delete, discard, last favorite. */
class ConfirmDialog {
  constructor(title) {
    this.root = L.alertDialog(title);
    this.body = this.root;
  }

  button(name) {
    return L.inside(this.root).role('button', { name });
  }
}

/** Favoriting a sixth playlist (D-07). */
class ReplaceDialog {
  constructor() {
    this.root = L.dialog('Your favorites are full');
    const q = L.inside(this.root);
    this.group = q.role('radiogroup', { name: 'Favorite to replace' });
    this.radios = q.role('radio');
    this.options = q.testId('replace-option');
    this.replace = q.role('button', { name: 'Replace' });
    this.cancel = q.role('button', { name: 'Cancel' });
  }

  option(name) {
    return this.options.filter((node) => node.querySelector('b')?.textContent === name, { name });
  }

  meta(name) {
    return this.option(name).find('[data-testid="replace-meta"]');
  }

  async pick(name) {
    await t.click(this.option(name).find('input[type="radio"]'));
  }
}

/** Signed out, an action that needs an account (U2). */
class LoginPromptDialog {
  constructor() {
    this.root = L.dialog('Log in to favorite playlists');
    const q = L.inside(this.root);
    this.signUp = q.role('link', { name: 'Sign up' });
    this.logIn = q.role('link', { name: 'Log in' });
  }
}

module.exports = {
  Header,
  GuestHeader,
  TabBar,
  Toast,
  States,
  SongTable,
  CardList,
  hearts,
  fieldError,
  fieldCounter,
  PlaylistFormDialog,
  ConfirmDialog,
  ReplaceDialog,
  LoginPromptDialog,
};
