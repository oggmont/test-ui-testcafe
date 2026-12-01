#!/usr/bin/env node
/**
 * Markdown summary of a run (reports/results.json, TestCafe's JSON reporter) and the quality gate.
 *
 *   node scripts/results-summary.js [reports/results.json]
 *
 * Prints the summary, appends it to $GITHUB_STEP_SUMMARY when set (the run page in Actions), and
 * exits 1 when the run must fail:
 *   - any failed test that isn't a known issue (docs/FINDINGS.md), or
 *   - a known issue that now passes (fixed? then remove its knownIssue and update FINDINGS.md), or
 *   - with KNOWN_ISSUES=fail, any failed known issue too.
 */
const fs = require('node:fs');
const path = require('node:path');

// Terminal colors in TestCafe's messages (ESC [ … m).
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

const file = process.argv[2] ?? path.join(__dirname, '..', 'reports', 'results.json');
if (!fs.existsSync(file)) {
  console.error(`No results at ${file}: did the tests run?`);
  process.exit(1);
}
const report = JSON.parse(fs.readFileSync(file, 'utf8'));
const strictKnown = (process.env.KNOWN_ISSUES ?? 'xfail').toLowerCase() === 'fail';

const tests = report.fixtures.flatMap((fixture) =>
  fixture.tests.map((test) => ({
    fixture: fixture.name,
    name: test.name,
    meta: test.meta ?? {},
    skipped: Boolean(test.skipped),
    failed: !test.skipped && (test.errs?.length ?? 0) > 0,
    unstable: Boolean(test.unstable),
    durationMs: test.durationMs ?? 0,
    error: firstLine(test.errs?.[0]),
  })),
);

function firstLine(err) {
  if (!err) return '';
  const text = typeof err === 'string' ? err : (err.errMsg ?? JSON.stringify(err));
  return (
    text
      .replace(ANSI, '')
      .split('\n')
      .map((l) => l.trim())
      .find((l) => /Error|expected|failed/i.test(l) && !/^Browser:|^Screenshot:/.test(l)) ?? text.split('\n')[0]
  );
}

const known = (t) => Boolean(t.meta.knownIssue);
const failed = tests.filter((t) => t.failed && !known(t));
const expectedFailures = tests.filter((t) => t.failed && known(t));
const knownButPassing = tests.filter((t) => !t.failed && !t.skipped && known(t));
const passed = tests.filter((t) => !t.failed && !t.skipped);
const skipped = tests.filter((t) => t.skipped);

const byArea = new Map();
for (const t of tests) {
  const area = (t.meta.area ?? 'other').toUpperCase();
  const row = byArea.get(area) ?? { total: 0, passed: 0, failed: 0, known: 0, skipped: 0 };
  row.total += 1;
  if (t.skipped) row.skipped += 1;
  else if (t.failed && known(t)) row.known += 1;
  else if (t.failed) row.failed += 1;
  else row.passed += 1;
  byArea.set(area, row);
}

const minutes = ((new Date(report.endTime) - new Date(report.startTime)) / 60000).toFixed(1);
const status =
  failed.length || knownButPassing.length || (strictKnown && expectedFailures.length) ? '❌ failed' : '✅ passed';
const lines = [
  `## Runlist UI tests: ${status}`,
  '',
  `${tests.length} tests in ${minutes} min on ${(report.userAgents ?? []).join(', ')}: ` +
    `**${passed.length} passed**, **${failed.length} failed**, ${expectedFailures.length} known issues, ` +
    `${skipped.length} skipped.`,
  '',
  '| Area | Tests | Passed | Failed | Known issue | Skipped |',
  '|---|---:|---:|---:|---:|---:|',
  ...[...byArea.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([area, r]) => `| ${area} | ${r.total} | ${r.passed} | ${r.failed} | ${r.known} | ${r.skipped} |`),
  '',
];
const table = (title, rows, note) => {
  if (!rows.length) return;
  lines.push(`### ${title}`, '', ...(note ? [note, ''] : []), '| Test | Detail |', '|---|---|');
  for (const t of rows) lines.push(`| ${t.name} | ${(t.error || t.meta.knownIssue || '').replace(/\|/g, '\\|')} |`);
  lines.push('');
};
table('Failed', failed);
table(
  'Known issues (expected failures)',
  expectedFailures.map((t) => ({ ...t, error: `${t.meta.knownIssue}: ${t.error}` })),
  `The UI differs from the design here; see docs/FINDINGS.md.${strictKnown ? ' KNOWN_ISSUES=fail: they fail the run.' : ''}`,
);
table(
  'Known issues that now pass',
  knownButPassing.map((t) => ({
    ...t,
    error: `${t.meta.knownIssue}: fixed? Remove knownIssue and update docs/FINDINGS.md`,
  })),
);
const unstable = tests.filter((t) => t.unstable);
table('Unstable (passed on retry, QUARANTINE=true)', unstable);

const markdown = lines.join('\n');
console.log(markdown);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);

process.exit(status.startsWith('✅') ? 0 : 1);
