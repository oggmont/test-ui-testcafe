/**
 * Accessibility smoke (UT-A11Y-01): axe-core 4 in the page (fixture `clientScripts`), run on the
 * whole document, so an open dialog is checked with the page behind it.
 */
const { ClientFunction } = require('testcafe');
const { attachment } = require('allure-js-commons');

const AXE_SCRIPT = require.resolve('axe-core/axe.min.js');
const BLOCKING = ['serious', 'critical'];

const runAxe = ClientFunction((levels) =>
  window.axe.run(document, { resultTypes: ['violations'] }).then((result) =>
    result.violations
      .filter((v) => levels.includes(v.impact))
      .map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        nodes: v.nodes.slice(0, 5).map((n) => n.target.join(' ')),
      })),
  ),
);

/** The serious and critical violations on the page right now (also attached to the report). */
async function seriousViolations(t, label) {
  await t.expect(ClientFunction(() => Boolean(window.axe))()).ok('axe-core is loaded');
  const violations = await runAxe(BLOCKING);
  if (violations.length) {
    await attachment(`axe ${label}`, JSON.stringify(violations, null, 2), 'application/json').catch(() => {});
  }
  return violations;
}

const describe = (violations) =>
  violations.map((v) => `${v.impact} ${v.id}: ${v.help} → ${v.nodes.join(', ')}`).join('\n');

module.exports = { AXE_SCRIPT, seriousViolations, describe };
