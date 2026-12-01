#!/usr/bin/env bash
# Starts, checks and stops the local dev stack the UI tests run against: PostgreSQL
# (db-postgresql-runlist), the API (restapi-spring-runlist) and the web UI (ui-react-runlist), all
# in Docker on this machine. The same script runs locally (sibling clones) and in GitHub Actions
# (checkouts under stack/).
#
#   scripts/dev-stack.sh up        start what isn't running yet, then wait until the UI and API answer
#   scripts/dev-stack.sh up-prod   also the UI's production image (nginx) on :8082 (prodimage cases)
#   scripts/dev-stack.sh wait      wait until the UI and the API answer
#   scripts/dev-stack.sh status    show the containers and what answers
#   scripts/dev-stack.sh down      stop the UI, the API and the database (data volume kept)
#   scripts/dev-stack.sh sweep     delete leftover test users (t<run>.*) of interrupted runs
#
# Environment: DB_REPO, API_REPO, UI_REPO (default: the sibling folders), UI_URL (default
# http://localhost:5173), API_URL (default http://localhost:8081/api/v1), PROD_IMAGE_URL (default
# http://localhost:8082), BUILD=false to start prebuilt images (CI builds them with a cache).
# The suite refuses non-local hosts too (support/env.js); this is the second lock.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB_REPO="${DB_REPO:-$ROOT/../db-postgresql-runlist}"
API_REPO="${API_REPO:-$ROOT/../restapi-spring-runlist}"
UI_REPO="${UI_REPO:-$ROOT/../ui-react-runlist}"
UI_URL="${UI_URL:-http://localhost:5173}"
API_URL="${API_URL:-http://localhost:8081/api/v1}"
PROD_IMAGE_URL="${PROD_IMAGE_URL:-http://localhost:8082}"
BUILD="${BUILD:-true}"
DB_CONTAINER=music-db-postgres

log() { printf '\033[1;34m[dev-stack]\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m[dev-stack]\033[0m %s\n' "$*" >&2; exit 1; }

require_dev() {
  local name url host
  for name in UI_URL API_URL PROD_IMAGE_URL; do
    url="${!name}"
    host=$(sed -E 's#^[a-z]+://(\[[^]]+\]|[^/:]+).*#\1#' <<<"$url")
    case "$host" in
      localhost | 127.0.0.1 | ::1 | '[::1]' | host.docker.internal | music-ui | music-ui-prod | music-api) ;;
      *) die "$name=$url is not the local dev stack. This script and the tests only touch dev." ;;
    esac
  done
}

build_flag() { [[ "$BUILD" == true ]] && echo --build || echo --no-build; }

api_up() { curl -fsS -m 5 -o /dev/null "$API_URL/reference/playlist-roles" 2>/dev/null; }
ui_up() { curl -fsS -m 10 -o /dev/null "$UI_URL/login" 2>/dev/null; }
prod_up() { curl -fsS -m 5 -o /dev/null "$PROD_IMAGE_URL/healthz" 2>/dev/null; }
db_up() { [[ "$(docker inspect -f '{{.State.Health.Status}}' "$DB_CONTAINER" 2>/dev/null)" == healthy ]]; }

wait_for() {
  local what=$1 check=$2 tries=${3:-60}
  log "Waiting for $what ..."
  for ((i = 1; i <= tries; i++)); do
    if $check; then log "$what answers."; return 0; fi
    sleep 3
  done
  die "$what didn't answer. Logs: docker logs ${4:-music-api}"
}

start_db() {
  if db_up; then log "Database already running."; return; fi
  [[ -d "$DB_REPO" ]] || die "Database repo not found at $DB_REPO (set DB_REPO, or clone oggmont/db-postgresql-runlist next to this repo)."
  log "Starting the database ($DB_REPO) ..."
  (cd "$DB_REPO" && docker compose up -d --wait postgres)
}

start_api() {
  if api_up; then log "API already answers at $API_URL."; return; fi
  [[ -d "$API_REPO" ]] || die "API repo not found at $API_REPO (set API_REPO, or clone oggmont/restapi-spring-runlist next to this repo)."
  [[ -f "$API_REPO/.env" ]] || die "$API_REPO/.env is missing (make env there, or see docs/RUNNING.md)."
  start_db
  log "Starting the API ($API_REPO) ..."
  (cd "$API_REPO" && docker compose up -d "$(build_flag)" --wait)
  wait_for "the API at $API_URL" api_up 60 music-api
}

start_ui() {
  if ui_up; then log "UI already answers at $UI_URL."; return; fi
  [[ -d "$UI_REPO" ]] || die "UI repo not found at $UI_REPO (set UI_REPO, or clone oggmont/ui-react-runlist next to this repo)."
  log "Starting the UI dev server ($UI_REPO) ..."
  (cd "$UI_REPO" && docker compose up -d "$(build_flag)" ui)
  wait_for "the UI at $UI_URL" ui_up 60 music-ui
}

start_prod() {
  if prod_up; then log "Production image already answers at $PROD_IMAGE_URL."; return; fi
  log "Starting the UI's production image ($UI_REPO, nginx) ..."
  (cd "$UI_REPO" && docker compose --profile prod up -d "$(build_flag)" ui-prod)
  wait_for "the production image at $PROD_IMAGE_URL" prod_up 40 music-ui-prod
}

down() {
  log "Stopping the UI, the API and the database (the data volume is kept) ..."
  [[ -d "$UI_REPO" ]] && (cd "$UI_REPO" && docker compose --profile prod down) || true
  [[ -d "$API_REPO" ]] && (cd "$API_REPO" && docker compose down) || true
  [[ -d "$DB_REPO" ]] && (cd "$DB_REPO" && docker compose down) || true
}

status() {
  docker ps --filter name=music- --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
  if api_up; then log "API answers at $API_URL"; else log "API does NOT answer at $API_URL"; fi
  if ui_up; then log "UI answers at $UI_URL"; else log "UI does NOT answer at $UI_URL"; fi
  if prod_up; then log "Production image answers at $PROD_IMAGE_URL"; else log "Production image is not running (optional)"; fi
}

sweep() {
  require_dev
  docker inspect "$DB_CONTAINER" >/dev/null 2>&1 || die "No local $DB_CONTAINER container: nothing to sweep."
  local sql="DELETE FROM app_user WHERE username ~ '^t[0-9a-f]{6}\\.'"
  log "Deleting leftover test users (username t<6 hex>.*) from the dev database ..."
  docker exec "$DB_CONTAINER" psql -U "${POSTGRES_USER:-music}" -d "${POSTGRES_DB:-music_db}" -c "$sql"
}

case "${1:-}" in
  up) require_dev; start_api; start_ui ;;
  up-prod) require_dev; start_api; start_ui; start_prod ;;
  wait) require_dev; wait_for "the API at $API_URL" api_up 60 music-api; wait_for "the UI at $UI_URL" ui_up 60 music-ui ;;
  down) down ;;
  status) status ;;
  sweep) sweep ;;
  *) sed -n '2,19p' "$0"; exit 2 ;;
esac
