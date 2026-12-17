#!/usr/bin/env bash
set -Eeuo pipefail

usage() {
  cat <<'EOF'
Usage: bash deploy.sh [--seed] [--help]

Deploy the current checkout on this machine with Docker Compose v2.
Requires Docker to be running and a configured .env next to this script.

  --seed  Load initial catalog data after migrations (includes sample data).
  --help  Show this help message.
EOF
}

seed=false
for arg in "$@"; do
  case "$arg" in
    --seed) seed=true ;;
    -h|--help) usage; exit 0 ;;
    *) printf 'Unknown option: %s\n' "$arg" >&2; usage >&2; exit 2 ;;
  esac
done

project_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd -- "$project_dir"

fail() {
  printf 'Error: %s\n' "$1" >&2
  exit 1
}

command -v docker >/dev/null 2>&1 || fail 'Docker is not installed or is not on PATH.'
docker compose version >/dev/null 2>&1 || fail 'Docker Compose v2 is required.'
docker info >/dev/null 2>&1 || fail 'Docker is not running or you do not have access to it.'
[[ -f .env ]] || fail 'Create .env from .env.example and configure POSTGRES_PASSWORD before deploying.'
[[ -f docker-compose.yaml ]] || fail 'docker-compose.yaml is missing.'

compose=(docker compose --project-directory "$project_dir" --env-file "$project_dir/.env" -f "$project_dir/docker-compose.yaml")
step='validate configuration'

on_error() {
  local status=$?
  trap - ERR
  printf '\nDeployment failed during: %s (exit %s).\n' "$step" "$status" >&2
  printf 'Inspect services with: docker compose ps\nInspect logs with: docker compose logs --tail=100 api db\n' >&2
  exit "$status"
}
trap on_error ERR

# Validate without printing resolved environment variables or credentials.
"${compose[@]}" config --quiet

step='build API image'
printf '\n==> %s\n' "$step"
"${compose[@]}" build api

step='start PostgreSQL and wait for readiness'
printf '\n==> %s\n' "$step"
"${compose[@]}" up -d --wait --wait-timeout 120 db

step='apply database migrations'
printf '\n==> %s\n' "$step"
"${compose[@]}" run --rm --no-deps -T api node dist/database/cli.js migrate

if [[ "$seed" == true ]]; then
  step='seed initial data'
  printf '\n==> %s\n' "$step"
  "${compose[@]}" run --rm --no-deps -T api node dist/database/cli.js seed
fi

step='start API and wait for health check'
printf '\n==> %s\n' "$step"
"${compose[@]}" up -d --no-deps --no-build --wait --wait-timeout 120 api

step='show service status'
"${compose[@]}" ps
printf '\nDeployment completed. Health endpoint: http://127.0.0.1:3000/api/health\n'
