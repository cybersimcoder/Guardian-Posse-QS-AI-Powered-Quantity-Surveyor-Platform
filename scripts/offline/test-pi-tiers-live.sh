#!/usr/bin/env bash
# =============================================================================
#  test-pi-tiers-live.sh
#  Pi Four-Tier Live Smoke Test — runs against the real dev API server
#
#  Wraps test-pi-tiers-e2e.sh with --api-url pointed at the running API
#  server so that /arc/node-cert, /arc/score, and /arc/sacp-cr-export
#  endpoints are exercised for all four tiers.
#
#  Results are written to /tmp/pi-tier-live-results.json for audit.
#
#  Usage (CI / workflow):
#    bash scripts/offline/test-pi-tiers-live.sh
#
#  The script resolves the server port automatically via $PORT (set by the
#  Replit workflow runtime) or falls back to probing common dev ports.
#  Pass PORT= explicitly to override:
#    PORT=3000 bash scripts/offline/test-pi-tiers-live.sh
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# ---------------------------------------------------------------------------
# Resolve API server port
# ---------------------------------------------------------------------------
resolve_port() {
  # 1. $PORT env var (set by Replit workflow runtime for the api-server artifact)
  if [ -n "${PORT:-}" ]; then
    printf '%s' "$PORT"
    return
  fi

  # 2. Probe well-known dev ports until one answers /api/healthz
  for _p in 3001 3000 8080 8000 5000; do
    if curl --silent --max-time 2 "http://localhost:${_p}/api/healthz" \
         -o /dev/null -w "%{http_code}" 2>/dev/null | grep -q "^2"; then
      printf '%s' "$_p"
      return
    fi
    # Also try the /api-server prefix
    if curl --silent --max-time 2 "http://localhost:${_p}/api-server/api/healthz" \
         -o /dev/null -w "%{http_code}" 2>/dev/null | grep -q "^2"; then
      printf '%s' "$_p"
      return
    fi
  done

  printf '' # empty — will cause a skip-with-warning below
}

PORT_RESOLVED="$(resolve_port)"

if [ -z "$PORT_RESOLVED" ]; then
  printf '\nERROR: Cannot locate running API server.\n' >&2
  printf 'Start the API server first or set PORT=<port>.\n' >&2
  exit 1
fi

API_URL="http://localhost:${PORT_RESOLVED}/api-server"

# Quick connectivity check before committing to the full test run
printf 'Checking API server at %s …\n' "$API_URL"
HTTP_CODE="$(curl --silent --max-time 5 \
  -o /dev/null -w "%{http_code}" \
  "${API_URL}/api/healthz" 2>/dev/null || echo "000")"

if ! printf '%s' "$HTTP_CODE" | grep -q "^2"; then
  printf 'ERROR: API server health check returned HTTP %s\n' "$HTTP_CODE" >&2
  printf 'URL: %s/api/healthz\n' "$API_URL" >&2
  exit 1
fi

printf 'API server OK (HTTP %s)\n' "$HTTP_CODE"
printf 'Running four-tier live smoke test…\n\n'

# ---------------------------------------------------------------------------
# Run the full test suite with live endpoint checks enabled
# ---------------------------------------------------------------------------
exec bash "$SCRIPT_DIR/test-pi-tiers-e2e.sh" \
  --api-url "$API_URL" \
  "$@"
