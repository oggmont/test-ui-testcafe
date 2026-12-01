// Allure 3 report configuration: `make report` / `make serve` (npx allure …), and the CI pipeline.
// Docs: https://allurereport.org/docs/v3/configure/

/** True when the result carries the Allure label `tag` with this value (TestCafe meta `tags`). */
const hasTag = (data, tag) =>
  (data.labels ?? []).some((l) => (l.name === 'tag' || l.name === 'tags') && String(l.value).split(',').includes(tag));

export default {
  name: 'Runlist UI tests (dev) · TestCafe + Chrome',
  output: './reports/allure-report',
  historyPath: './reports/history.jsonl',
  hideLabels: ['thread', 'host', 'framework', 'language', /^_/],
  categories: [
    {
      // knownIssue: F-nn — the UI differs from the design; each one is in docs/FINDINGS.md
      name: 'Known UI differences (docs/FINDINGS.md)',
      matchers: [(data) => hasTag(data, 'known-issue')],
      groupByMessage: false,
      expand: true,
    },
    { name: 'Product errors', matchers: { statuses: ['failed'] }, expand: true },
    { name: 'Test errors', matchers: { statuses: ['broken'] } },
  ],
  plugins: {
    awesome: {
      options: {
        reportLanguage: 'en',
        singleFile: true,
        groupBy: ['parentSuite', 'suite'],
      },
    },
  },
};
