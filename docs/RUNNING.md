# Running the tests

Locally, in GitHub Actions, and the pipeline on your machine. Every path leads to the **dev** stack only.

## Requirements

| Tool                                                                                        | For                                          | Install (macOS)                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node.js 22.12+ (24 in CI, `.nvmrc`)                                                         | TestCafe and the scripts                     | `nvm install 24` or `brew install node`                                                                                                                                                                                                                                            |
| Google Chrome (stable)                                                                      | The browser under test                       | chrome.com, or `brew install --cask google-chrome`                                                                                                                                                                                                                                 |
| Docker                                                                                      | The dev stack (database, API, UI)            | Docker Desktop                                                                                                                                                                                                                                                                     |
| The sibling repos                                                                           | The dev stack                                | `git clone` [db-postgresql-runlist](https://github.com/oggmont/db-postgresql-runlist), [restapi-spring-runlist](https://github.com/oggmont/restapi-spring-runlist) and [ui-react-runlist](https://github.com/oggmont/ui-react-runlist) next to this repo; the API needs its `.env` |
| [design-system-runlist](https://github.com/oggmont/design-system-runlist) next to this repo | `make coverage` (optional)                   | `git clone`                                                                                                                                                                                                                                                                        |
| [act](https://github.com/nektos/act)                                                        | Running the workflow file locally (optional) | `brew install act`                                                                                                                                                                                                                                                                 |

**macOS, once:** TestCafe asks for _Screen Recording_ permission the first time it starts Chrome (_System Settings › Privacy & Security › Screen Recording › TestCafe Browser Tools_). Headless runs work without it, but the prompt waits for a key press until it's granted.

## First run

```bash
make install      # npm ci
make env          # .env: URLs + the admin credentials copied from ../restapi-spring-runlist/.env
make stack-up     # database, API and UI dev server in Docker, or reuse them if they answer
make test         # everything but the opt-in groups: headless Chrome, 3 windows in parallel
make serve        # Allure report (reports/allure-report)
```

The first run downloads nothing but npm packages: TestCafe drives the Chrome installed on the machine through DevTools ("native automation"); there is no WebDriver and no separate browser download.

## Choosing what runs

| Command                          | Runs                                                                                                                            |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `make smoke`                     | `p1`: every flow's first happy path (`H1`)                                                                                      |
| `make regression`                | `p1` + `p2`: what every UI build should pass                                                                                    |
| `make test`                      | everything except the opt-in `prodimage` and `seed` cases                                                                       |
| `make full`                      | everything (needs `make stack-up-prod` and `APP_ADMIN_PASSWORD`)                                                                |
| `make area AREA=pl`              | one area: `auth`, `sign`, `nav`, `home`, `song`, `add`, `cre`, `disc`, `pl`, `edit`, `fav`, `prof`, `role`, `resp`, `a11y`, `x` |
| `make one CASE=UT-PL-04-H1`      | one case; a prefix selects a flow (`CASE=UT-PL-04`)                                                                             |
| `make tags TAGS=intercept`       | tests with any of these tags: `intercept`, `mock`, `phone`, `tablet`, `collab`, `serial`, `known-issue`…                        |
| `make category CATEGORY=failure` | by category: `happy`, `unauth`, `invalid`, `empty`, `notfound`, `role`, `limit`, `stale`, `failure`                             |
| `make test-headed`               | anything above in visible Chrome windows: `HEADLESS=false make one CASE=UT-FAV-06-H2`                                           |

The selection is a set of environment variables read by `.testcaferc.js`, so they combine (AND): `PRIORITY=p1,p2 AREA=fav,pl npx testcafe`. `EXCLUDE_TAGS=mock` leaves tags out; `GREP=regex` matches test names. Plain TestCafe options work too: `npx testcafe -t "UT-PL-04-H1 Copy a public playlist's link"`, `npx testcafe --src tests/favorites`.

**Headless or not.** Headless Chrome is the default (`HEADLESS=true`, also in CI). `HEADLESS=false` (`make test-headed`) opens real Chrome windows, one per `CONCURRENCY`; for watching a single case, add `CONCURRENCY=1`. `npx testcafe --debug-on-fail` pauses a visible browser on the first failure.

## Settings

Environment variables win over `.env`; `.env.example` documents each.

| Variable         | Default                        |                                                                                                                                                                                                        |
| ---------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `UI_URL`         | `http://localhost:5173`        | The UI (Vite dev server). Only `localhost`, `127.0.0.1`, `::1`, `music-ui`, `music-ui-prod`, `music-api` and `host.docker.internal` are accepted: anything else stops the run before a browser starts. |
| `API_URL`        | `http://localhost:8081/api/v1` | The API, called directly for setup and cleanup (never through the UI's `/api` proxy). Same rule.                                                                                                       |
| `PROD_IMAGE_URL` | `http://localhost:8082`        | The UI's production image (nginx), for the `prodimage` cases. Same rule.                                                                                                                               |
| `HEADLESS`       | `true`                         | `false`: visible Chrome windows.                                                                                                                                                                       |
| `CONCURRENCY`    | `3`                            | Chrome windows in parallel. The API's bcrypt (every sign-up and login) is the ceiling; 3 suits a laptop, 3–4 the CI runner.                                                                            |
| `PRODIMAGE`      | `false`                        | `true`: also the cases that need the production image (rate limit, a new build under an open tab, reload on any route, security headers). Start it with `make stack-up-prod`.                          |
| `SEED`           | `false`                        | `true`: also the cases that read the seed's admin (`APP_ADMIN_USERNAME`, `APP_ADMIN_PASSWORD`, as in the API's `.env`). They only read.                                                                |
| `KNOWN_ISSUES`   | `xfail`                        | `fail`: the known UI differences ([FINDINGS.md](FINDINGS.md)) fail the run like any test.                                                                                                              |
| `VIDEO`          | `false`                        | `true`: record failed tests to `reports/videos` (needs `ffmpeg`).                                                                                                                                      |
| `QUARANTINE`     | `false`                        | `true`: retry a failed test up to 3 times; one pass counts, and the summary lists it as unstable. For hunting flakiness, not for hiding it.                                                            |

## The dev stack

```bash
make stack-up        # database + API + UI dev server; reuses whatever already answers
make stack-up-prod   # the same, plus the UI's production image (nginx) on :8082
make stack-status    # containers, and what answers
make stack-down      # stop everything (the data volume stays)
make sweep           # delete leftover test users (t<6 hex>.*) of a run that was killed
```

`scripts/dev-stack.sh` uses `../db-postgresql-runlist`, `../restapi-spring-runlist` and `../ui-react-runlist` (override with `DB_REPO`, `API_REPO`, `UI_REPO`). The database listens on host port 55432 (`music-db-postgres`), the API on 8081 (`music-api`), the UI on 5173 (`music-ui`), the production image on 8082 (`music-ui-prod`), all on the Docker network `music-db_default`. Running the UI with `npm run dev` in its own repo instead of Docker works the same.

## What a run leaves behind

Nothing. The run signs up five fixture users (`t<run>.owner`, `.fan`, `.stranger`, `.editor`, `.viewer`) and deletes them at the end; each test deletes the users it created (`t<run>.f<n>`, and accounts made through the Sign up form), passed or failed. `DELETE /me` cascades to their playlists, favorites and sessions, so playlists don't need their own cleanup. The seed (`oscargm` and his playlists) is never changed. If a run is killed (Ctrl+C twice, a closed terminal), `make sweep` deletes what it left; don't sweep while another suite (the API tests use the same `t<hex>.` prefix) is running.

## Reports

| Where                              | What                                                                                                                                                             |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| terminal                           | TestCafe's spec reporter                                                                                                                                         |
| `reports/allure-report/index.html` | Allure 3 (`make report`, `make serve`): steps of every action, screenshots of failures, labels by area, priority and category, a "Known UI differences" category |
| `reports/screenshots/`             | A full-page screenshot of every failure                                                                                                                          |
| `reports/xunit.xml`                | JUnit-style XML for any CI                                                                                                                                       |
| `reports/results.json`             | TestCafe's JSON; `make summary` turns it into the Markdown summary and quality gate                                                                              |
| `reports/run-data.json`            | The run's ID, users, playlists and catalog (no passwords)                                                                                                        |

## The pipeline in GitHub Actions

`.github/workflows/ui-tests.yml`, **manual only** (`workflow_dispatch`): nothing runs on push or on a schedule.

**Run it:** on GitHub, _Actions → UI tests → Run workflow_, pick the inputs, _Run workflow_. Or from a terminal:

```bash
gh workflow run ui-tests.yml                                   # everything but prodimage, seed included
gh workflow run ui-tests.yml -f priority=p1                    # smoke
gh workflow run ui-tests.yml -f area=fav,pl -f concurrency=4
gh workflow run ui-tests.yml -f prodimage=true                 # also build and test the nginx image
gh workflow run ui-tests.yml -f ui_ref=my-branch               # test a UI branch before it reaches main
gh run watch                                                   # follow it
gh run download --name reports                                 # the Allure report, screenshots, xUnit
```

**Inputs:** `priority`, `area`, `case`, `tags` (the selection above), `prodimage`, `seed` (default on: the stack is throwaway and knows the admin's password), `fail_on_known_issues`, `concurrency` (default 3), and `ui_ref`, `api_ref`, `db_ref` (branches, tags or SHAs of the three repos; default `main`).

**What it does**, in one `ubuntu-latest` job:

1. Checks out this repo, the database, the API, the UI (at the chosen refs) and the design.
2. Writes throwaway `.env` files: a random JWT secret and admin password (masked). None of it is prod's.
3. Builds the API image and the UI dev-server image (and the nginx image with `prodimage`) with Docker Buildx and the GitHub Actions layer cache, so later runs rebuild only what changed.
4. Starts the stack with `scripts/dev-stack.sh` inside the runner (database, API on `localhost:8081`, UI on `localhost:5173`).
5. Installs the npm packages (`npm ci`, cached), runs ESLint, Prettier and the coverage check (every design case has a test).
6. Runs the tests in the runner's Chrome, headless.
7. Builds the Allure report and uploads `reports` as an artifact (14 days); writes the summary to the run page; shows the API and UI logs if something failed.
8. Fails the job if a test failed (known UI differences excepted, unless `fail_on_known_issues`) or a known difference now passes.
9. Removes the containers and volumes.

**prod is never reached.** The job has no cloud credentials, the URLs are fixed to `localhost`, and the suite and `dev-stack.sh` refuse any other host. The design's prod (GCP project `runlist-514701`) isn't mentioned anywhere it could be used.

**Free tier.** One job on a standard GitHub-hosted runner, about 15–25 minutes for everything (less with a selection); caches and a 14-day artifact are well inside the free limits. Free for a public repository; a private one uses the account's monthly free minutes (2,000 on GitHub Free). Nothing else is billed: no paid actions, no external services.

**First time on GitHub:** the workflow file must be on the default branch before _Run workflow_ appears. The three app repos are public, so no token is needed to check them out; if one becomes private, add a fine-grained read-only token as a secret and pass it to the `actions/checkout` steps as `token`.

## The pipeline on your machine

```bash
make pipeline                            # the same steps against your dev stack (started if needed)
PRIORITY=p1 make pipeline                # with a selection
PRODIMAGE=true make pipeline             # also the production image (started on :8082)
```

`scripts/pipeline.sh` runs: `npm ci`, lint, Prettier, coverage, `dev-stack.sh up`, the tests, the Allure report, the summary and quality gate (exit code 1 if it fails).

**The workflow file itself, with act:**

```bash
make stack-up                            # act reuses your stack; it doesn't build one
make act                                 # runs .github/workflows/ui-tests.yml in a container
make act PRIORITY=p1
make act-list                            # the job as act sees it
```

`make act` passes `--network music-db_default`, so the job's container reaches the stack by container name (`http://music-ui:5173`, `http://music-api:8080/api/v1`: the design's Docker-network URLs, allowed by the guard and by the UI's dev server). Under act the workflow skips the checkouts, image builds and stack start (`if: !env.ACT`), installs Chrome in the container, and leaves the reports in `reports/` (`--bind`). The runner image is set in `.actrc` (`catthehacker/ubuntu:act-latest`).

## Troubleshooting

| Symptom                                                                    | Cause and fix                                                                                                                                                                    |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NotDevError: UI_URL=… is not the local dev stack`                         | A URL points somewhere else. Only local hosts are allowed; fix `.env` or the environment.                                                                                        |
| `The UI doesn't answer at http://localhost:5173`                           | The UI isn't running: `make stack-up` (or `npm run dev` in ui-react-runlist).                                                                                                    |
| Every test fails in `testRun.before` with an API error                     | The API or the database isn't up, or the seed is missing: `make stack-status`.                                                                                                   |
| "TestCafe requires permission to record the screen" and the run waits      | macOS, first run: grant _Screen Recording_ to _TestCafe Browser Tools_ (see Requirements), or press a key.                                                                       |
| Timeouts in many tests at once, `The operation was aborted due to timeout` | The machine is saturated (Chrome windows + Docker + bcrypt). Lower `CONCURRENCY` (2), close other heavy apps.                                                                    |
| Chrome windows left behind after Ctrl+C                                    | `pkill -f "browser/connect"` closes only the ones TestCafe started; then `make sweep`.                                                                                           |
| A `prodimage` case fails with 429                                          | `UT-AUTH-01-L1` rate-limits this IP on the nginx image for a minute; the case waits 60 s at its end. Run the `prodimage` cases alone: `PRODIMAGE=true make tags TAGS=prodimage`. |
| `seed` cases don't run                                                     | They're opt-in: `SEED=true` and `APP_ADMIN_PASSWORD` in `.env` (`make env` copies it).                                                                                           |
| A known issue "now passes" fails the run                                   | The UI was fixed: remove the test's `knownIssue`, update [FINDINGS.md](FINDINGS.md).                                                                                             |
| Flaky in CI only                                                           | Re-run with `-f concurrency=2`; download the `reports` artifact (screenshots); `QUARANTINE=true` locally to measure.                                                             |
