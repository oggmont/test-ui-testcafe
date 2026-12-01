/**
 * One TestCafe test per design case, named and tagged from its ID (UI-Test-Design.md §9).
 *
 *   const it = cases();
 *   it('UT-AUTH-01-H1', 'Log in with the username', async (t) => { … });
 *   it('UT-AUTH-01-R1', 'API unreachable', { tags: ['intercept'] }, async (t) => { … });
 *
 * From `UT-<AREA>-<NN>-<letter><n>` the meta gets: `id`, `category` (H happy, U unauth, I invalid,
 * E empty, N notfound, F role, L limit, P stale, R failure), `priority` (every H1 is p1; L, P and
 * the p3 tags are p3; the rest p2, unless `priority` is given), `area` (lower case) and `tags`
 * (comma-separated, for TAGS= / EXCLUDE_TAGS=). The Allure report shows the same labels.
 *
 * Options: tags, priority, viewport (phone | tablet), hooks (RequestMock / RequestLogger),
 * skip (a reason: the case is listed but not run), suffix (data-driven variants of one case),
 * knownIssue (a finding of docs/FINDINGS.md, e.g. 'F-01': the test still asserts the design;
 * scripts/results-summary.js reports its failure as expected and its pass as "fixed?").
 */
const CATEGORIES = {
  H: 'happy',
  U: 'unauth',
  I: 'invalid',
  E: 'empty',
  N: 'notfound',
  F: 'role',
  L: 'limit',
  P: 'stale',
  R: 'failure',
};
const P3_TAGS = ['mock', 'prodimage', 'collab', 'seed', 'a11y'];
const ID = /^UT-([A-Z0-9]+)-(\d{2})(?:-([HUIENFLPR])(\d+))?$/;

function metaFor(id, { tags = [], priority, viewport, category, knownIssue } = {}) {
  const match = ID.exec(id);
  if (!match) throw new Error(`Not a design case ID: ${id}`);
  const [, area, , letter, n] = match;
  const cat = category ?? CATEGORIES[letter] ?? 'happy';
  const allTags = [...tags];
  if (viewport && !allTags.includes(viewport)) allTags.push(viewport);
  if (area === 'A11Y' && !allTags.includes('a11y')) allTags.push('a11y');
  if (knownIssue) allTags.push('known-issue', knownIssue.toLowerCase());
  const prio =
    priority ??
    (letter === 'H' && n === '1' && !allTags.some((tag) => P3_TAGS.includes(tag))
      ? 'p1'
      : letter === 'L' || letter === 'P' || allTags.some((tag) => P3_TAGS.includes(tag))
        ? 'p3'
        : 'p2');
  const meta = {
    id,
    category: cat,
    priority: prio,
    area: area.toLowerCase(),
    tags: allTags.join(','),
    // Allure labels (the reporter reads these meta keys).
    epic: 'Runlist web UI',
    feature: `UT-${area}-${match[2]}`,
    severity: prio === 'p1' ? 'critical' : prio === 'p2' ? 'normal' : 'minor',
  };
  if (viewport) meta.viewport = viewport;
  if (knownIssue) meta.knownIssue = knownIssue;
  return meta;
}

/**
 * Returns `it(id, title, [options], fn)`. TestCafe's global `test` is a getter that starts a new
 * test on every read, so it's read once per case here (never kept in a variable).
 */
function cases() {
  return function it(id, title, options, fn) {
    if (typeof options === 'function') [fn, options] = [options, {}];
    const meta = metaFor(id, options);
    const name = `${id} ${title}${options.suffix ? ` [${options.suffix}]` : ''}`;
    const test = globalThis.test;
    if (!test) throw new Error('it() must be called while TestCafe loads a test file');
    let chain = options.skip ? test.skip : test;
    chain = chain.meta(meta);
    if (options.hooks?.length) chain = chain.requestHooks(...options.hooks);
    if (options.timeouts) chain = chain.timeouts(options.timeouts);
    return chain(name, fn);
  };
}

module.exports = { cases, metaFor, CATEGORIES };
