#!/usr/bin/env bash
# The CI pipeline on this machine: the same steps as .github/workflows/ui-tests.yml, against the
# local dev stack (started here if it isn't running). Never anything but dev.
#
#   scripts/pipeline.sh                      everything but the opt-in groups
#   PRIORITY=p1 scripts/pipeline.sh          a selection (also AREA=, CASE=, TAGS=, CATEGORY=)
#   PRODIMAGE=true scripts/pipeline.sh       the production-image cases too (starts it on :8082)
#   KNOWN_ISSUES=fail scripts/pipeline.sh    the known UI differences fail the run
#   CONCURRENCY=3 (default)                  Chrome windows in parallel
set -euo pipefail
cd "$(dirname "$0")/.."

export KNOWN_ISSUES="${KNOWN_ISSUES:-xfail}"
step() { printf '\n\033[1;35m▶ %s\033[0m\n' "$*"; }

step "1/6 Install the pinned dependencies (package-lock.json)"
npm ci --no-audit --no-fund

step "2/6 Static checks: lint, format, design coverage"
npx eslint .
npx prettier . --check
if node scripts/coverage.js >/dev/null; then echo "Every design case has a test."
else node scripts/coverage.js || true; echo "Design coverage incomplete (or design not found): see above"; fi

step "3/6 Dev stack"
if [[ "${PRODIMAGE:-false}" == true ]]; then scripts/dev-stack.sh up-prod; else scripts/dev-stack.sh up; fi

step "4/6 UI tests (TestCafe, Chrome headless, ${CONCURRENCY:-3} windows)"
rm -rf reports/allure-results reports/screenshots
# A failing test must not stop the report: the quality gate below decides.
npx testcafe || true

step "5/6 Allure report"
npx --yes allure@3 generate reports/allure-results || echo "Allure report skipped (npx failed)"

step "6/6 Summary and quality gate"
node scripts/results-summary.js reports/results.json
