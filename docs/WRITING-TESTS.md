# Writing tests

Every test is a row of [UI-Test-Design.md](https://github.com/oggmont/design-system-runlist/blob/main/UI-Test-Design.md). Add a case there first (design change), then here.

## Where a test goes

One file per area in `tests/<area>/`, one fixture per flow, one test per case:

```js
const { env } = require('../../support/env');
const { cases } = require('../../support/cases');
const { data, fresh, RUN } = require('../../support/data');
const S = require('../../support/session');
const { PlaylistPage } = require('../../pages/app.pages');
const { Toast } = require('../../pages/components');

const page = new PlaylistPage();
const toast = new Toast();

fixture("UT-FAV-03 Favorite someone else's playlist").page(`${env.UI_URL}/login`);
const it = cases();

it('UT-FAV-03-H1', 'Favorite', async (t) => {
  await S.fastLogin(t, await fresh(t), `/playlists/${data().pl.public.id}`);
  await t.click(page.favorite);
  await t.expect(page.favorite.innerText).eql('Favorited');
  await t.expect(toast.message.innerText).eql(`Added Shown ${RUN} to favorites · 1 of 5`);
});
```

- The fixture name starts with the flow ID; `it()` takes the case ID and the case's title from the design. `make coverage` checks that every design ID has a test (and that no test has an ID the design doesn't).
- After `fixture(...)` in the same file, get a new `it = cases()` (it reads TestCafe's global `test`).
- Every fixture opens `${env.UI_URL}/login`, so each test starts on the app's origin, signed out.

## Options of `it()`

| Option       | Example                                                                          | Effect                                                                                                   |
| ------------ | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `tags`       | `['intercept']`, `['mock']`, `['prodimage', 'serial']`, `['collab']`, `['seed']` | selection (`TAGS=`); `prodimage` and `seed` are opt-in; `mock`, `prodimage`, `collab`, `seed` make it p3 |
| `viewport`   | `'phone'`, `'tablet'`                                                            | the window size, set by the global hook; also a tag                                                      |
| `priority`   | `'p3'`                                                                           | overrides the priority from the ID (the design's "(P3)")                                                 |
| `hooks`      | `[mockGet(/…\/playlists\/random/, EMPTY_PAGE(4))]`                               | TestCafe request hooks for this test                                                                     |
| `knownIssue` | `'F-01'`                                                                         | the UI differs from the design; see below                                                                |
| `suffix`     | `'/songs'`                                                                       | a data-driven variant of one case: `UT-NAV-02-U1 Redirect to Login [/songs]`                             |
| `category`   | `'invalid'`                                                                      | for IDs without a letter (`UT-X-03`)                                                                     |
| `timeouts`   | `{ pageLoadTimeout: 30_000 }`                                                    | TestCafe's per-test timeouts                                                                             |
| `skip`       | `'reason'`                                                                       | listed but not run (avoid; prefer an opt-in tag)                                                         |

## Arranging state

Through the API, never by clicking through other screens (§4):

| Need                                        | Code                                                                                                                                                           |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A new user for this test (deleted after it) | `const me = await fresh(t)`; a second one: `await fresh(t, 'Diego Ramos')`                                                                                     |
| Signed in on a page                         | `await S.fastLogin(t, me, '/songs?q=come+together')`                                                                                                           |
| Signed out                                  | the fixture's page is already signed out; after signing in, `ClientFunction(() => sessionStorage.clear())()` then open the page                                |
| A playlist                                  | `const p = await me.playlist(\`Name ${RUN}\`, { tracks: [data().catalog.t1], description: '…' })`→`p.id`                                                       |
| A favorite (public)                         | `await me.favorite(p.id)`, `await me.unfavorite(p.id)`                                                                                                         |
| Five favorites                              | `await me.fiveFavorites()` (A … E + run)                                                                                                                       |
| A full playlist                             | `await me.fill(p.id, 20, data().catalog)`                                                                                                                      |
| Changed behind the page                     | `await me.touch(p.id, data().catalog)`, `await me.rename(p.id, name)`                                                                                          |
| Twenty playlists                            | `await me.playlistsUpTo(20)`                                                                                                                                   |
| Read-only fixtures                          | `data().users.owner` / `.fan` / `.stranger` / `.editor` / `.viewer`; `data().pl.private` / `.public` / `.fanned` / `.empty` / `.shared`; `data().admin` (seed) |
| A username for the Sign up form             | `newUsername(t)` (deleted after the test if it was created)                                                                                                    |

Rules: fixtures are **read-only** (to change something, use fresh users); names carry the run ID (`${RUN}`); never assert absolute counts on shared data (the dev database has other runs' and people's data); random content is asserted by shape (§4).

## Finding things

Prefer, in this order (design §7):

1. **Role and accessible name**: `L.button('Copy link')`, `L.role('dialog', { name: 'New playlist' })`, `L.role('heading', { level: 1 })`, `L.link(/^Create an account/)`.
2. **Label**: `L.label('Password', { selector: 'input' })`.
3. **Text**: `L.text("Couldn't load songs.")`.
4. **Within a scope**: `L.inside(section).role('button', { name: 'Shuffle' })`.
5. **`data-testid`** for text with no role or name: `L.testId('playlist-badge')` ([SELECTORS.md](SELECTORS.md)).
6. **Never** a CSS class or DOM position.

Put locators in the page object, not in the test. Names are exact strings unless you pass a RegExp. Elements hidden from assistive tech aren't found (that's on purpose: assert `exists` to mean "a person can perceive it"). For layout checks use `.visible` and `.boundingClientRect`.

Text from the screen: `.innerText` is what's rendered (it applies CSS `text-transform`); `.textContent` is the source text. Compare copy with `eql` on exact strings from the design.

## Waiting

Never sleep to wait for the app. Selectors and assertions wait by themselves (15 s for a selector, 10 s for an assertion); pass `{ timeout }` when the app needs longer (an error state after the app's two retries: `FAIL = { timeout: 20_000 }`). `S.expectPath(t, '/songs?q=come+together')` waits for the URL; `eventually(fn, until)` waits for an API state. A fixed `t.wait()` is only right when the case is "nothing happens within N s" (UT-SONG-02-E1, UT-NAV-05-N1), and it says so in a comment.

## Failures and mocks

- **Network failure (status 0)**: `await block(t, '*/api/v1/tracks?q=*')` after the page has loaded (a block matches every method); `await unblock(t)` before "Try again". Blocks are cleared after every test anyway.
- **A mocked answer**: `mockGet(url, body, status)` or `mockFailure(url, 503)` in `hooks`, or `await t.addRequestHooks(mock)` when it depends on data made in the test.
- **Counting requests**: `RequestLogger({ url, method })`, `t.addRequestHooks(logger)`, `logger.requests.length`.

## Known UI differences

When the UI doesn't do what the design says, **keep the design's assertion**, add `knownIssue: 'F-nn'` and describe it in [FINDINGS.md](FINDINGS.md) (what the design says, what the UI does, where in the code, a proposed fix). Check that the test fails for that reason: `KNOWN_ISSUES=fail make one CASE=UT-…`. Don't change a test to match the UI unless the design changed.

## Before you're done

```bash
make lint            # ESLint + Prettier
make coverage        # every design case has a test; commit docs/COVERAGE.md
make one CASE=UT-…   # the new case, then its flow, then make test
```
