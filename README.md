# test-ui-testcafe

End-to-end tests of the **Runlist web UI** ([ui-react-runlist](https://github.com/oggmont/ui-react-runlist)) in **TestCafe** and **JavaScript**, in **Chrome** (headless or in a visible window), built from the test design in [design-system-runlist/UI-Test-Design.md](https://github.com/oggmont/design-system-runlist/blob/main/UI-Test-Design.md).

- **Every case of the design**: 256 cases in 39 flows, from login to the phone layout, each a test named by its design ID (`UT-PL-04-H1 …`). [docs/COVERAGE.md](docs/COVERAGE.md) maps each one to its test.
- **Page objects** for every screen, dialog and shared part; locators **by role and accessible name** (DOM Testing Library), as people and screen readers find things.
- **Fast and independent**: each test gets its own users and data through the API, signs in through the API (no login form unless the form is the point), and runs in parallel with the others.
- **Real failures, real mocks**: network failures through Chrome DevTools (the app sees status 0), canned answers through TestCafe's `RequestMock`.
- **Dev only.** The suite refuses to start unless the UI and the API are on this machine (or its Docker network). It never touches prod.
- **Leaves nothing behind.** Each test deletes the users it created (with their playlists and favorites), passed or failed; each run deletes its fixture users; `make sweep` cleans up after a killed run.
- **A manual GitHub Actions pipeline** that builds its own throwaway stack (database, API, UI) in the runner, on the free tier, and the same pipeline **locally** (`make pipeline`, or the workflow file itself with `act`). Allure 3 report, xUnit, screenshots of failures, and a summary on the run page.

## Stack

Node.js 24 · [TestCafe 3](https://testcafe.io) (native automation over Chrome DevTools) · [DOM Testing Library](https://testing-library.com/docs/dom-testing-library/intro) (role, label and text queries) · [axe-core 4](https://github.com/dequelabs/axe-core) (accessibility) · [Allure Report 3](https://allurereport.org) (official TestCafe reporter) · ESLint 10 · Prettier · GitHub Actions · [act](https://github.com/nektos/act)

## Quick start

Needs Node.js 22.12+, Google Chrome, Docker, and the three sibling repos (`../db-postgresql-runlist`, `../restapi-spring-runlist`, `../ui-react-runlist`).

```bash
make install      # npm ci
make env          # .env: URLs + the admin credentials copied from the API's .env
make stack-up     # database, API and UI in Docker (reused if they're already running)
make test         # everything but the opt-in groups, headless Chrome, 3 windows in parallel
make serve        # Allure report
```

`make help` lists every command. [docs/RUNNING.md](docs/RUNNING.md) covers selection, settings, CI and troubleshooting.

| Command                     | Runs                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------ |
| `make smoke`                | p1: the happy path of every flow                                                     |
| `make regression`           | p1 + p2: every UI build                                                              |
| `make test`                 | everything except the opt-in `prodimage` and `seed` cases                            |
| `make test-headed`          | the same in visible Chrome windows                                                   |
| `make full`                 | everything, opt-in groups included                                                   |
| `make area AREA=pl`         | one area                                                                             |
| `make one CASE=UT-PL-04-H1` | one case (or a flow: `CASE=UT-PL-04`); add `HEADLESS=false` to watch it              |
| `make tags TAGS=intercept`  | by tag                                                                               |
| `make pipeline`             | the CI pipeline on this machine: checks, stack, tests, report, summary, quality gate |
| `make act`                  | the GitHub workflow itself, locally, with act                                        |

## A test

```js
it('UT-FAV-03-H1', 'Favorite', async (t) => {
  await S.fastLogin(t, await fresh(t), `/playlists/${data().pl.public.id}`);
  await t.click(page.favorite);
  await t.expect(page.favorite.innerText).eql('Favorited');
  await t.expect(toast.message.innerText).eql(`Added Shown ${RUN} to favorites · 1 of 5`);
});
```

`fresh(t)` signs up a new user for this test (deleted after it); `fastLogin` hands the browser a new refresh token from the API and opens the page; `page.favorite` is the playlist page's `Favorite` button, found by role and name. The ID gives the test its tags: `happy`, `p1`, area `fav`. [docs/WRITING-TESTS.md](docs/WRITING-TESTS.md) explains the parts.

## How it's built

- **Settings** with the dev-only guard (`support/env.js`); an **API client** and **test users** with the design's setup helpers (`playlist`, `favorite`, `fill`, `touch`, `rename`…).
- **Run data** created once per run (owner, fan, stranger, collaborators, four playlists, the catalog by name) and read-only for every test; **fresh users** per test.
- **Global hooks** (`.testcaferc.js`): run setup and cleanup, each test's cleanup, the viewport from the test's meta, no request blocks leaking between tests.
- **Page objects** (`pages/`) and **locators** by role, label, text and, for text without a role, a few `data-testid`s added to the UI for this suite.
- **Network** helpers: DevTools request blocks, `RequestMock`, a real Enter key, a real new tab.
- **Reporting**: spec, xUnit, JSON, Allure 3; a Markdown summary and quality gate that knows the [known UI differences](docs/FINDINGS.md).

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains each part and why.

## Pipeline

**GitHub Actions**, manual only: _Actions → UI tests → Run workflow_, or `gh workflow run ui-tests.yml -f priority=p1`. It checks out the database, the API and the UI at the refs you choose, builds their images with a cache, starts them in Docker inside the runner with throwaway secrets, runs lint and the coverage check, then the UI tests in headless Chrome against `localhost`, and publishes the reports as an artifact and a summary on the run page. Details: [RUNNING.md › The pipeline in GitHub Actions](docs/RUNNING.md#the-pipeline-in-github-actions).

**Locally**: `make pipeline` runs the same steps against your dev stack; `make act` runs the workflow file in a container on your Docker network. See [RUNNING.md › The pipeline on your machine](docs/RUNNING.md#the-pipeline-on-your-machine).

## What the tests found

The suite asserts the design, so where the UI differs a test fails on purpose and is marked as a known issue instead of being bent to the build. It found seven such differences, each written up in [docs/FINDINGS.md](docs/FINDINGS.md) with the cause in the code and a proposed fix: focus after an empty Login, the _Log in to favorite_ dialog left open over Login, the account button's accessible name, avatar contrast, focus after closing a dialog and a reload loop after a deploy have been fixed in the UI. One is still open (F-03): a rename made while _Edit details_ is open isn't detected, because the API's playlist `version` only counts track changes, a disagreement between the two designs.

## Layout

```
.
├── .testcaferc.js              browsers, timeouts, selection filter, hooks, reporters
├── package.json, package-lock.json
├── Makefile                    every command; make help
├── allurerc.mjs                Allure 3 report settings
├── .env.example                settings template (.env is git-ignored)
├── .github/workflows/ui-tests.yml   the manual pipeline
├── support/                    the framework
│   ├── env.js                  settings + dev-only guard
│   ├── api.js, users.js        API client; test users and the §5.3 setup helpers
│   ├── data.js                 run data (§5.2, §5.5), fresh users, placeholders
│   ├── hooks.js                global hooks: run setup/cleanup, per-test cleanup, viewport
│   ├── session.js              fast login (§5.4), storage, URL waits
│   ├── locators.js             role / label / text / test-id queries (DOM Testing Library)
│   ├── network.js              DevTools blocks, mocks, real Enter, new tab, clipboard
│   ├── cases.js                one test per design case: name, tags, priority from the ID
│   ├── a11y.js, wait.js, viewports.js
├── pages/                      page objects
│   ├── components.js           headers, tab bar, toast, states, song table, cards, dialogs
│   ├── auth.pages.js           Login, Sign up
│   └── app.pages.js            Home, Songs, add menu, Discover, Playlist, Profile, not found
├── tests/<area>/ut-*.test.js   one file per area, one test per design case
├── scripts/
│   ├── dev-stack.sh            start / check / stop the dev stack, sweep leftovers
│   ├── pipeline.sh             the pipeline's steps, locally
│   ├── results-summary.js      Markdown summary + quality gate (reports/results.json)
│   └── coverage.js             design case IDs → tests (docs/COVERAGE.md)
└── docs/
```

## Documentation

| Document                                       | For                                                                                   |
| ---------------------------------------------- | ------------------------------------------------------------------------------------- |
| [docs/RUNNING.md](docs/RUNNING.md)             | Running locally and in CI, settings, reports, cleanup, troubleshooting                |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)   | How the framework is built and why                                                    |
| [docs/WRITING-TESTS.md](docs/WRITING-TESTS.md) | Adding or changing a test; page objects and locators                                  |
| [docs/SELECTORS.md](docs/SELECTORS.md)         | The `data-testid`s this suite added to ui-react-runlist, and the rule for adding more |
| [docs/FINDINGS.md](docs/FINDINGS.md)           | Where the UI differs from the design                                                  |
| [docs/COVERAGE.md](docs/COVERAGE.md)           | Every design case and the test that covers it (generated)                             |

## Related repositories

| Repo                                                                                                                                                                                  | Role                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| [design-system-runlist](https://github.com/oggmont/design-system-runlist)                                                                                                             | UI-Design.md, UI-Test-Design.md (the cases these tests implement) |
| [ui-react-runlist](https://github.com/oggmont/ui-react-runlist)                                                                                                                       | The web UI under test                                             |
| [restapi-spring-runlist](https://github.com/oggmont/restapi-spring-runlist)                                                                                                           | The API behind it (and the setup calls)                           |
| [db-postgresql-runlist](https://github.com/oggmont/db-postgresql-runlist)                                                                                                             | Its PostgreSQL database and seed                                  |
| [test-restapi-robot](https://github.com/oggmont/test-restapi-robot), [-python](https://github.com/oggmont/test-restapi-python), [-java](https://github.com/oggmont/test-restapi-java) | The API's own test suites                                         |
