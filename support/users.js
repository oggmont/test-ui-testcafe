/**
 * Test users and the §5.3 helpers that arrange state through the API.
 *
 * Every user this suite signs up is recorded in a process-wide registry, so it can be deleted at
 * the end of its test (fresh users) or of the run (fixture users), passed or failed. `DELETE /me`
 * cascades to the user's playlists, collaborations and favorites.
 */
const { env } = require('./env');
const { request, ApiError } = require('./api');

const MAX_TRACKS = 20;
const TOKEN_REUSE_MS = 10 * 60 * 1000; // access tokens live 15 minutes

/** username → TestUser, for everything this process created and hasn't deleted yet. */
const registry = (globalThis.__runlistUsers ??= new Map());

class TestUser {
  constructor({ username, displayName, email, password, countryCode = null }) {
    this.username = username;
    this.displayName = displayName;
    this.email = email ?? `${username}@example.com`;
    this.password = password;
    this.countryCode = countryCode;
    this._token = null;
    this._tokenAt = 0;
    this._spareRefresh = null; // the refresh token of our own session, never used by us
  }

  /** `POST /users`. The password is `Test-pass-{run}` unless given. */
  static async signUp({ username, displayName, countryCode, password = `Test-pass-${env.RUN}` }) {
    const user = new TestUser({ username, displayName, password, countryCode });
    await request('POST', '/users', {
      body: {
        username,
        display_name: displayName,
        email: user.email,
        password,
        ...(countryCode ? { country_code: countryCode } : {}),
      },
      expect: 201,
    });
    registry.set(username, user);
    return user;
  }

  /** An account that already exists (the seed's admin). Never registered, so never deleted. */
  static existing({ username, password, displayName }) {
    return new TestUser({ username, password, displayName, email: `${username}@example.com` });
  }

  get firstName() {
    return this.displayName.trim().split(/\s+/)[0];
  }

  /** A new session: `POST /auth/login` → `{ access_token, refresh_token, expires_in }`. */
  async login() {
    const { body } = await request('POST', '/auth/login', {
      body: { username: this.username, password: this.password },
      expect: 200,
    });
    return body;
  }

  /**
   * A refresh token nobody has used: what fast login hands to the browser (§5.4). The refresh
   * token of the session behind our own access token is used for that first (we never refresh
   * it ourselves), which saves one login, and so one bcrypt check on the API, per test.
   */
  async newRefreshToken() {
    if (this._spareRefresh) {
      const token = this._spareRefresh;
      this._spareRefresh = null;
      return token;
    }
    return (await this.login()).refresh_token;
  }

  async token() {
    if (!this._token || Date.now() - this._tokenAt > TOKEN_REUSE_MS) {
      const session = await this.login();
      this._token = session.access_token;
      this._spareRefresh = session.refresh_token;
      this._tokenAt = Date.now();
    }
    return this._token;
  }

  async call(method, path, options = {}) {
    return request(method, path, { ...options, token: await this.token() });
  }

  me() {
    return this.call('GET', '/me').then((r) => r.body);
  }

  // ---- playlists ------------------------------------------------------------------------------

  /** `playlist(user, name, songs)`: a private playlist. Returns the API's playlist (with `id`). */
  async playlist(name, { tracks = [], description } = {}) {
    const { body } = await this.call('POST', '/playlists', {
      body: {
        name,
        ...(description ? { description } : {}),
        ...(tracks.length ? { track_ids: tracks.map(trackId) } : {}),
      },
      expect: 201,
    });
    return { ...body, id: body.playlist_id };
  }

  async getPlaylist(id) {
    return (await this.call('GET', `/playlists/${id}`)).body;
  }

  async etag(id) {
    return (await this.call('GET', `/playlists/${id}`)).etag;
  }

  async tracksOf(id) {
    return (await this.call('GET', `/playlists/${id}/tracks`, { query: { limit: 100 } })).body.items;
  }

  /** `POST /playlists/{id}/tracks` with the current ETag. */
  async addTracks(id, tracks, position) {
    const ifMatch = await this.etag(id);
    const { body } = await this.call('POST', `/playlists/${id}/tracks`, {
      body: { track_ids: tracks.map(trackId), ...(position != null ? { position } : {}) },
      headers: { 'If-Match': ifMatch },
      expect: 201,
    });
    return body;
  }

  /** `fill(user, P, n)`: tops the playlist up to `n` songs from the catalog's `{t_many}`. */
  async fill(id, n, catalog) {
    const have = (await this.getPlaylist(id)).track_count ?? 0;
    const want = Math.min(n, MAX_TRACKS) - have;
    if (want > 0) await this.addTracks(id, catalog.tMany.slice(0, want));
  }

  /** `touch(user, P)`: a new version under an open page (stale cases). Adds `{t5}`. */
  touch(id, catalog) {
    return this.addTracks(id, [catalog.t5]);
  }

  /** `rename(user, P, name)`: `PATCH /playlists/{P}` with `If-Match`. */
  async rename(id, name) {
    const ifMatch = await this.etag(id);
    await this.call('PATCH', `/playlists/${id}`, { body: { name }, headers: { 'If-Match': ifMatch } });
  }

  deletePlaylist(id) {
    return this.call('DELETE', `/playlists/${id}`, { expect: [204, 404] });
  }

  async ownedPlaylists() {
    const { body } = await this.call('GET', '/me/playlists', { query: { role: 'owner', limit: 100 } });
    return body.items;
  }

  /** Collaborators exist only in the API (`collab` cases). */
  addCollaborator(id, username, role) {
    return this.call('PUT', `/playlists/${id}/collaborators/${encodeURIComponent(username)}`, {
      body: { role },
      expect: [200, 201],
    });
  }

  // ---- favorites (the API's playlist follows) -------------------------------------------------

  async favorite(id) {
    return (await this.call('PUT', `/me/following/playlists/${id}`, { expect: 200 })).body;
  }

  async unfavorite(id) {
    return (await this.call('DELETE', `/me/following/playlists/${id}`, { expect: 200 })).body;
  }

  /** `five_favorites(user)`: own playlists `A {run}` … `E {run}`, each favorited. */
  async fiveFavorites(names = ['A', 'B', 'C', 'D', 'E'].map((l) => `${l} ${env.RUN}`)) {
    const made = [];
    for (const name of names) {
      const p = await this.playlist(name);
      await this.favorite(p.id);
      made.push(p);
    }
    return made;
  }

  /** `twenty_playlists(user)`: tops the user up to `n` owned playlists (slow: p3). */
  async playlistsUpTo(n, prefix = 'Bulk') {
    const have = (await this.me()).owned_playlist_count ?? 0;
    for (let i = have; i < n; i += 1) await this.playlist(`${prefix} ${i + 1} ${env.RUN}`);
  }

  // ---- session --------------------------------------------------------------------------------

  /** `POST /auth/logout`: revokes the session of that refresh token. */
  static revoke(refreshToken) {
    return request('POST', '/auth/logout', { body: { refresh_token: refreshToken }, expect: [200, 204] });
  }

  /** `DELETE /me`. True when the account is gone (a 401 means it was already gone). */
  async delete() {
    try {
      await this.call('DELETE', '/me', { expect: [204, 200] });
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error;
    }
    registry.delete(this.username);
    return true;
  }
}

const trackId = (t) => (typeof t === 'object' ? t.id : t);

/** Delete every user this process created and still has. Errors are collected, never thrown. */
async function deleteAll(users = [...registry.values()]) {
  const failures = [];
  for (const user of users) {
    try {
      await user.delete();
    } catch (error) {
      failures.push(`${user.username}: ${error.message}`);
    }
  }
  return failures;
}

module.exports = { TestUser, registry, deleteAll, MAX_TRACKS };
