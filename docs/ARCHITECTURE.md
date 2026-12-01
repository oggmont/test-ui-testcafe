# Architecture

How the suite is built, and why. The test design ([UI-Test-Design.md](https://github.com/oggmont/design-system-runlist/blob/main/UI-Test-Design.md)) decides _what_ is tested; this document is about _how_.

```
 tests/<area>/*.test.js ── it('UT-…', …) ──► support/cases.js (name, tags, priority from the ID)
        │
        ├─ pages/*.js ─────────► support/locators.js ─► DOM Testing Library in the page (client script)
        ├─ support/session.js (fast login) ─┐
        ├─ support/data.js (run data, fresh users) ─► support/users.js ─► support/api.js ─► API (dev)
        └─ support/network.js (blocks, mocks) ─► Chrome DevTools (native automation)
 .testcaferc.js ─ hooks ─► support/hooks.js (run setup/cleanup, per-test cleanup, viewport)
               └ filter ─► PRIORITY / AREA / CASE / TAGS / opt-in groups
               └ reporters ─► spec · xunit · json · Allure 3 ─► scripts/results-summary.js (gate)
```

## TestCafe, Chrome, native automation

TestCafe 3 drives Chrome through the DevTools protocol ("native automation"): no WebDriver, no proxy rewriting the app, and the browser installed on the machine (or the runner) is the one under test. Headless is a browser flag (`chrome:headless`); `HEADLESS=false` drops it. Chrome is the only browser: the design's `intercept` cases need DevTools, and the user asked for Chrome only.

TestCafe's own strengths are used where they fit: automatic waiting on every Selector and assertion (no sleeps), `RequestMock` and `RequestLogger`, global hooks, concurrency (several Chrome windows, one Node process), screenshots on failure, `test.meta` for selection and reporting.

Native automation has limits this suite works around, each in one helper:

| Limit                                                                                                 | Workaround                                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One browser window per test (no `t.openWindow`)                                                       | `pathInNewTab()` opens a real new tab through the DevTools `Target` domain, reads its URL and closes it (UT-AUTH-03-U1). Cases that need "a signed-out visitor" clear `sessionStorage` instead.                                                    |
| `pressKey('enter')` in a form calls `form.submit()`, skipping the app's submit handler                | `pressEnter()` sends a real key press through DevTools (`Input.dispatchKeyEvent`): implicit submission, as a person's Enter.                                                                                                                       |
| `t.doubleClick` waits for the page's requests between its two clicks, so a double-submit can't happen | `realDoubleClick()` sends two DevTools mouse presses back to back (`clickCount` 1, 2), as a person's double click (UT-FAV-01-H4).                                                                                                                  |
| No API to fail a request with a network error                                                         | `block()` uses `Network.setBlockedURLs` on TestCafe's own DevTools session: the app's `fetch` rejects and it shows its "can't reach" state (status 0). A block lives in the browser, so the global hooks clear blocks before and after every test. |
| The global `test` is a getter that starts a new test on every read                                    | `cases()` reads `globalThis.test` once per case; never store `test` in a variable.                                                                                                                                                                 |
| With concurrency, the other browsers start their tests while `testRun.before` still runs              | `setUpRun()` publishes a promise before its first `await`; the global `test.before` hook waits on it.                                                                                                                                              |

## Settings and the dev-only guard

`support/env.js` loads `.env` (dotenv), applies defaults and **throws `NotDevError` when it loads** if `UI_URL`, `API_URL` or `PROD_IMAGE_URL` isn't a local host (`localhost`, `127.0.0.1`, `::1`, the Docker names `music-ui`, `music-ui-prod`, `music-api`, and `host.docker.internal`). `.testcaferc.js` requires it first, so nothing starts on a bad URL; `support/api.js` checks every request URL again, and `scripts/dev-stack.sh` has its own check. The run ID (`{run}`, 6 hex characters) is created here once and shared through `process.env`.

## Test data

Everything follows §5 of the design.

- **`support/api.js`**: one `request()` on Node's `fetch`, straight to `API_URL` (never through the UI's `/api` proxy, so nginx's rate limits don't apply), with a timeout and the API's error envelope in the exception.
- **`support/users.js`**: `TestUser` signs up (`POST /users`) and is recorded in a process-wide registry. It keeps one access token (10 minutes) for setup calls and offers the §5.3 helpers: `playlist`, `favorite` / `unfavorite`, `fiveFavorites`, `fill`, `touch`, `rename`, `playlistsUpTo` (twenty playlists), `addCollaborator`, plus `delete()` (`DELETE /me`, which cascades).
- **`support/data.js`**: the run data, built once in `testRun.before`: the catalog by name (`{t1}` … `{t5}` from _Abbey Road_, `{t_many}`, `{q_many}`), the fixture users (owner Ana García, fan Ben Carter, stranger Kenji Watanabe, editor, viewer) and playlists (`Hidden`, `Shown`, `Fanned`, `Empty`, `Shared` + run ID) with their relations. It's shared through `globalThis` (all tests run in one Node process) and **read-only**: a case that changes something uses `fresh(t)` users, deleted after the test. Where the design names a fixture for a write (`fan` favorites a new playlist), the test uses a second fresh user, so the fixtures stay as the read-only cases expect them in a parallel run.
- **Fast login (§5.4)**, `support/session.js`: a new refresh token from `POST /auth/login`, put in `sessionStorage['runlist.refresh_token']` on the app's origin, then the page opens and the app exchanges it. Never TestCafe `Role` (it would replay a rotated refresh token, and the API revokes the session). The first login of a user also serves the browser: its refresh token was never used by Node, so one bcrypt check per test is saved, which is what limits parallelism.

## Hooks and cleanup

Global hooks in `.testcaferc.js` (`support/hooks.js`):

| Hook             | Does                                                                                                                                        |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `testRun.before` | dev guard; warms the Vite dev server (asks for each screen's module once); creates the run data; writes `reports/run-data.json`             |
| `test.before`    | waits for the run data; clears request blocks; sets the window to 1280 × 800, or 390 × 844 / 700 × 1000 from the test's `meta.viewport`     |
| `test.after`     | clears request blocks; deletes the test's fresh users and any account its Sign up form created (a login that fails means it wasn't created) |
| `testRun.after`  | deletes the fixture users and anything still in the registry                                                                                |

If the process is killed, `make sweep` deletes leftover `t<6 hex>.*` users in the dev database.

## Page objects and locators

`pages/` has one class per screen (`LoginPage`, `SignupPage`, `HomePage`, `SongsPage`, `DiscoverPage`, `PlaylistPage`, `ProfilePage`, `NotFoundPage`) and the shared parts (`Header`, `GuestHeader`, `TabBar`, `Toast`, `States`, `SongTable`, `CardList`, `AddMenu`, `PlaylistFormDialog`, `ConfirmDialog`, `ReplaceDialog`, `LoginPromptDialog`). A page object exposes **Selectors** (what a person sees) and **actions** (what a person does: `logIn`, `openAddMenu`, `removeSong`, `headerMenu`); **assertions stay in the tests**. They use TestCafe's implicit test controller (`const { t } = require('testcafe')`), so they work with concurrency without passing `t` around.

`support/locators.js` runs **DOM Testing Library** queries inside TestCafe Selectors: `role('button', { name: 'Copy link' })`, `label('Password')`, `text(…)`, and `inside(scope)` for the same queries within a section, dialog or row. Each Selector runs `queryAllBy*`, so it returns an empty list until something matches and TestCafe's waiting applies, also when the scope isn't rendered yet (the `@testing-library/testcafe` adapter throws in that case, which is why this suite wraps the DOM library itself). DTL leaves out what's hidden from assistive technology, which gives several checks for free: the desktop nav and the phone tab bar are told apart by CSS alone, and an open modal hides the page behind it.

Order of preference, as the design asks (§7): role + accessible name → label → text → `data-testid` for text without a role (a badge, a meta line, a count; see [SELECTORS.md](SELECTORS.md)) → never a CSS class (CSS Modules hash them per build).

## Network: blocks and mocks

- `block(t, '*/api/v1/tracks/random*')`: DevTools request blocking, for the `R` (`intercept`) cases: a real network failure. Blocks survive reloads, so "block → reload → error state → unblock → Try again" works as written in the design.
- `RequestMock`, for the `mock` cases: `mockGet(url, body)` and `mockFailure(url, 503)`. Attached per test (`hooks: [...]`) or at run time (`t.addRequestHooks`) when the answer depends on data the test creates. Discover's random list is mocked in the cases that favorite a card, so the favorite (a real API call) goes to a playlist the test owns and never changes playlists other tests rely on.
- `RequestLogger` counts what the UI sends (UT-FAV-01-H4: a double click sends one change; UT-FAV-06-E1: Cancel sends none).

## Selection, tags and priorities

`support/cases.js` builds each test from its ID: `it('UT-SONG-02-R1', 'Search fails', { tags: ['intercept'] }, fn)` becomes the test _UT-SONG-02-R1 Search fails_ with meta `{ id, category: 'failure', priority: 'p2', area: 'song', tags: 'intercept' }` and Allure labels (feature = flow, severity from the priority). Priorities follow §9: every `H1` is p1; `L`, `P` and the `mock`, `prodimage`, `collab`, `seed` and accessibility cases are p3; the rest p2, unless a case says otherwise. `.testcaferc.js` has one filter for all of it (`PRIORITY`, `AREA`, `CATEGORY`, `CASE`, `TAGS`, `EXCLUDE_TAGS`, `GREP`) and keeps the opt-in groups out unless they're enabled. Data-driven cases (a route list, a list of screens) are several tests with the same ID and a `[suffix]`.

## Known differences

When the UI doesn't do what the design says, the test **keeps asserting the design** and gets `knownIssue: 'F-nn'` (tags `known-issue`, `f-nn`), described in [FINDINGS.md](FINDINGS.md). It still runs; `scripts/results-summary.js` reports its failure as expected, and fails the run if it starts to pass (the day the UI is fixed, someone removes the marker). `KNOWN_ISSUES=fail` treats them as ordinary failures. Allure groups them in their own category.

## Reports and the quality gate

Four reporters at once: spec (terminal), xUnit (`reports/xunit.xml`), JSON (`reports/results.json`) and the official Allure reporter (`reports/allure-results`, every TestCafe action as a step, screenshots attached; Allure 3 builds `reports/allure-report`). `scripts/results-summary.js` reads the JSON, prints a Markdown summary by area (also to the Actions run page) and sets the exit code: the quality gate.

## Accessibility

The accessibility fixture adds axe-core 4 to the page as a client script and runs it on the whole document, also with each dialog open; serious and critical violations fail the case and are attached to the Allure report as JSON.

## Why these choices

| Choice                                     | Why                                                                                                                                              |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| TestCafe native automation, Chrome only    | As asked; DevTools gives real network failures, a real new tab and real key presses without extra tools                                          |
| DOM Testing Library                        | The design's locators are roles and names; DTL computes them like assistive tech does, and the same queries are what the UI's own unit tests use |
| A few `data-testid`s in the UI             | Only for text that has no role or name; the alternative (CSS classes, DOM position) breaks on every build                                        |
| API setup, fast login                      | Each case checks one behavior in a few steps (§4); clicking through other screens to build state is slow and couples cases                       |
| Run data read-only, fresh users for writes | Parallel runs without ordering between tests                                                                                                     |
| Allure 3 + xUnit + JSON                    | A readable report for people, a standard format for CI, and a machine-readable source for the gate                                               |
| `make` + `scripts/` + one workflow         | The same steps on a laptop, in Actions and under act                                                                                             |
