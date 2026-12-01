/**
 * TestCafe configuration. Chrome only; headless unless HEADLESS=false (make test-headed).
 * Every setting is an environment variable (or .env): see .env.example and docs/RUNNING.md.
 *
 * Selection (all optional, combined with AND):
 *   PRIORITY=p1|p1,p2   CASE=UT-AUTH-01 (prefix)   AREA=auth,home   CATEGORY=happy,failure
 *   TAGS=intercept      EXCLUDE_TAGS=mock          GREP=regex on the test name
 * Opt-in groups, off unless enabled: PRODIMAGE=true (needs `make up-prod` in the UI repo),
 * SEED=true (needs APP_ADMIN_USERNAME / APP_ADMIN_PASSWORD).
 */
const { env } = require('./support/env'); // also refuses any non-dev URL
const hooks = require('./support/hooks');
const createAllureReporter = require('testcafe-reporter-allure');
const { createAllureTestPlanFilter } = require('testcafe-reporter-allure/testplan');

const list = (value) =>
  String(value ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

const selection = {
  priority: list(process.env.PRIORITY),
  area: list(process.env.AREA),
  category: list(process.env.CATEGORY),
  tags: list(process.env.TAGS),
  excludeTags: list(process.env.EXCLUDE_TAGS),
  case: process.env.CASE?.trim().toUpperCase(),
  grep: process.env.GREP ? new RegExp(process.env.GREP, 'i') : null,
};

const tagsOf = (meta) => list(meta.tags);

/** Which tests run: the selection above, minus the opt-in groups that aren't enabled. */
function select(testName, fixtureName, fixturePath, testMeta = {}) {
  const tags = tagsOf(testMeta);
  if (tags.includes('prodimage') && !env.PRODIMAGE) return false;
  if (tags.includes('seed') && !(env.SEED && env.ADMIN_PASSWORD)) return false;
  if (selection.priority.length && !selection.priority.includes(testMeta.priority)) return false;
  if (selection.area.length && !selection.area.includes(testMeta.area)) return false;
  if (selection.category.length && !selection.category.includes(testMeta.category)) return false;
  if (selection.tags.length && !selection.tags.some((tag) => tags.includes(tag))) return false;
  if (selection.excludeTags.some((tag) => tags.includes(tag))) return false;
  if (selection.case && !String(testMeta.id ?? '').startsWith(selection.case)) return false;
  if (selection.grep && !selection.grep.test(testName)) return false;
  return true;
}

const allurePlan = createAllureTestPlanFilter();
const filter = allurePlan ? (...args) => allurePlan(...args) && select(...args) : select;

const chromeFlags = [
  '--window-size=1280,800',
  '--disable-search-engine-choice-screen',
  '--no-first-run',
  '--lang=en-US',
  // CI runners and containers: no sandbox user namespaces, small /dev/shm.
  ...(process.env.CI ? ['--no-sandbox', '--disable-dev-shm-usage'] : []),
];

module.exports = {
  src: ['tests/**/*.test.js'],
  browsers: [`chrome${env.HEADLESS ? ':headless' : ''} ${chromeFlags.join(' ')}`],
  concurrency: env.CONCURRENCY,
  baseUrl: env.UI_URL,

  // DOM Testing Library in every page: queries by role, label and text (support/locators.js).
  clientScripts: [require.resolve('@testing-library/dom/dist/@testing-library/dom.umd.js')],

  // Waits for conditions, never sleeps (§4.7). A cold dev server can take a while on the first page.
  selectorTimeout: 15_000,
  assertionTimeout: 15_000,
  pageLoadTimeout: 30_000,
  pageRequestTimeout: 60_000,
  ajaxRequestTimeout: 60_000,

  filter,
  hooks,

  screenshots: {
    path: 'reports/screenshots',
    takeOnFails: true,
    fullPage: true,
    pathPattern: '${FIXTURE}/${TEST}/${FILE_INDEX}.png',
  },
  // Videos of failed tests: set VIDEO=true (needs ffmpeg: brew install ffmpeg).
  ...(process.env.VIDEO === 'true' && {
    videoPath: 'reports/videos',
    videoOptions: { failedOnly: true, pathPattern: '${FIXTURE}/${TEST}.mp4' },
  }),

  reporter: [
    { name: 'spec' },
    { name: 'xunit', output: 'reports/xunit.xml' },
    { name: 'json', output: 'reports/results.json' },
    {
      // The official Allure reporter: given a config, it returns the reporter factory TestCafe wants.
      name: createAllureReporter({
        resultsDir: 'reports/allure-results',
        environmentInfo: {
          UI_URL: env.UI_URL,
          API_URL: env.API_URL,
          run: env.RUN,
          browser: `Chrome${env.HEADLESS ? ' (headless)' : ''}`,
          concurrency: String(env.CONCURRENCY),
        },
      }),
    },
  ],

  // A test that fails on a JavaScript error of the app is a real failure (UT-X-01).
  skipJsErrors: false,
  stopOnFirstFail: false,
  quarantineMode: process.env.QUARANTINE === 'true' ? { attemptLimit: 3, successThreshold: 1 } : false,
  // The app is a SPA with lazy routes: wait for its requests, not for a fixed time.
  disablePageCaching: true,
};
