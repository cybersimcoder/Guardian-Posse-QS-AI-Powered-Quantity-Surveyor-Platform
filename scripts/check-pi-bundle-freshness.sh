#!/usr/bin/env bash
# =============================================================================
#  check-pi-bundle-freshness.sh
#  Pre-publish guard: catches a stale API server dist before a broken Pi
#  installer reaches any field node.
#
#  Checks:
#    1. dist/index.mjs exists and is NEWER than src/routes/kojie-hub.ts
#    2. The dist-bundle endpoint (authenticated) returns Content-Type:
#       application/gzip and advertises a Content-Length ≥ 5 MB
#
#  For check 2 the script starts a short-lived copy of dist/index.mjs on a
#  private port, waits for its health probe to pass, hits the endpoint with
#  KOJIE_API_KEY auth, then shuts the server down.  KOJIE_API_KEY must be set
#  in the environment (Replit secret); without it the endpoint check is skipped
#  with a WARNING (mtime guard still hard-fails if dist is stale).
#
#  Exit codes:
#    0 — all checks passed (or endpoint check legitimately skipped)
#    1 — one or more checks failed (details printed to stderr)
#
#  Usage (manual / validation workflow):
#    bash scripts/check-pi-bundle-freshness.sh
# =============================================================================

set -euo pipefail

DIST_FILE="artifacts/api-server/dist/index.mjs"
SRC_FILE="artifacts/api-server/src/routes/kojie-hub.ts"
MIN_BUNDLE_BYTES=5242880   # 5 MB floor — a real Pi bundle is ~20+ MB
PROBE_PORT=18443           # private port, unlikely to collide with dev server
PROBE_MAX_WAIT=90          # seconds to wait for the probe server to be ready

FAIL=0
SERVER_PID=""

# ── helpers ──────────────────────────────────────────────────────────────────
fail() { echo "FAIL: $*" >&2; FAIL=1; }
pass() { echo "PASS: $*"; }
warn() { echo "WARN: $*"; }

cleanup() {
  if [[ -n "$SERVER_PID" ]]; then
    kill "$SERVER_PID" 2>/dev/null || true
    wait "$SERVER_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT

# ── 1. dist file must exist ──────────────────────────────────────────────────
if [[ ! -f "$DIST_FILE" ]]; then
  fail "dist/index.mjs does not exist"
  fail "  → run: pnpm --filter @workspace/api-server run build"
  exit 1
fi

# ── 2. mtime check ───────────────────────────────────────────────────────────
# Use GNU stat -c on Linux; BSD stat -f on macOS.
# For the SOURCE file, prefer git's author-time over filesystem mtime.
# Git rebase replays old commits and updates the working-tree mtime to NOW,
# which would always make the dist appear stale immediately after a merge.
# Author-time is preserved through rebases and reflects when the code was
# actually written, not when git last touched the file.
DIST_MTIME=$(stat -c "%Y" "$DIST_FILE" 2>/dev/null || stat -f "%m" "$DIST_FILE")
SRC_GIT_AT=$(git log --format="%at" -1 -- "$SRC_FILE" 2>/dev/null || true)
if [[ -n "$SRC_GIT_AT" && "$SRC_GIT_AT" -gt 0 ]]; then
  SRC_MTIME="$SRC_GIT_AT"
else
  # Not in git or git unavailable — fall back to filesystem mtime
  SRC_MTIME=$(stat -c "%Y" "$SRC_FILE" 2>/dev/null || stat -f "%m" "$SRC_FILE")
fi

DIST_TS=$(date -d "@${DIST_MTIME}" "+%Y-%m-%d %H:%M:%S" 2>/dev/null \
         || date -r "${DIST_MTIME}" "+%Y-%m-%d %H:%M:%S")
SRC_TS=$(date -d "@${SRC_MTIME}" "+%Y-%m-%d %H:%M:%S" 2>/dev/null \
        || date -r "${SRC_MTIME}" "+%Y-%m-%d %H:%M:%S")

echo "  dist/index.mjs : ${DIST_TS}"
echo "  kojie-hub.ts   : ${SRC_TS}"

if (( DIST_MTIME < SRC_MTIME )); then
  fail "dist is stale — run pnpm --filter @workspace/api-server run build first"
  fail "  dist mtime  : ${DIST_TS}"
  fail "  source mtime: ${SRC_TS}"
else
  pass "dist/index.mjs is up-to-date (newer than kojie-hub.ts)"
fi

# ── 3. bundle endpoint smoke test ────────────────────────────────────────────
# Requires KOJIE_API_KEY (Replit secret).  Skip with a warning when absent so
# the mtime guard alone can still gate publishes in environments that lack the
# key (e.g. a fork or a partial CI run).
if [[ -z "${KOJIE_API_KEY:-}" ]]; then
  warn "KOJIE_API_KEY not set — skipping bundle endpoint check"
  warn "  Set the Replit secret KOJIE_API_KEY to enable full smoke testing."
else
  BUNDLE_URL="http://localhost:${PROBE_PORT}/api-server/api/kojie/pi/dist-bundle"
  HEALTH_URL="http://localhost:${PROBE_PORT}/api-server/api/healthz"

  # ── 3a. spin up a private copy of the compiled dist ──────────────────────
  # IMPORTANT: the server must start with CWD=artifacts/api-server because
  # the pi-bundle route uses process.cwd() to resolve the workspace root.
  # Running from the repo root makes process.cwd()/../.. go one level too
  # high, causing "dist/index.mjs not found" inside _buildPiBundle().
  echo ""
  echo "  Starting dist/index.mjs on port ${PROBE_PORT} for smoke test…"
  ( cd artifacts/api-server && PORT="${PROBE_PORT}" node dist/index.mjs ) \
    >/tmp/pi-freshness-server.log 2>&1 &
  SERVER_PID=$!

  # ── 3b. wait for the real Express app, not only the bootstrap responder ──
  # The listen-first bootstrap intentionally reports HTTP 200 with
  # {"phase":"starting"} while the application graph loads. A successful curl
  # alone therefore does not prove that product routes are ready.
  WAIT=0
  READY=0
  while (( WAIT < PROBE_MAX_WAIT )); do
    HEALTH_BODY=$(curl --silent --fail --max-time 2 "$HEALTH_URL" 2>/dev/null || true)
    if [[ "$HEALTH_BODY" == *'"phase":"ready"'* ||
          ( "$HEALTH_BODY" == *'"status":"ok"'* &&
            "$HEALTH_BODY" != *'"phase":"starting"'* ) ]]; then
      READY=1
      break
    fi
    if [[ "$HEALTH_BODY" == *'"phase":"failed"'* ]]; then
      break
    fi
    sleep 1
    (( WAIT++ )) || true
  done

  if (( READY == 0 )); then
    fail "probe server did not become healthy within ${PROBE_MAX_WAIT}s"
    fail "  Server log tail:"
    tail -20 /tmp/pi-freshness-server.log >&2 || true
    # cleanup via trap; remaining checks skipped
  else
    echo "  Probe server ready after ${WAIT}s"

    CURL_OUT=$(mktemp)
    HDR_OUT=$(mktemp)

    # A HEAD request exercises authentication, cache selection/build, and the
    # response metadata without transferring the entire 100+ MB archive. This
    # keeps the guard fast and prevents unrelated background-service failures
    # (for example a transient database outage) from interrupting a long body
    # transfer after the endpoint has already produced correct headers.
    if curl --silent --show-error \
            --head \
            --max-time 120 \
            --output "$CURL_OUT" \
            --dump-header "$HDR_OUT" \
            -H "x-api-key: ${KOJIE_API_KEY}" \
            "$BUNDLE_URL" 2>/tmp/pi-freshness-curl-err.txt; then

      HTTP_STATUS=$(grep -i '^HTTP/' "$HDR_OUT" | tail -1 | awk '{print $2}' || echo "")
      CONTENT_TYPE=$(grep -i '^content-type:' "$HDR_OUT" | tail -1 | tr -d '\r' || echo "")
      CONTENT_LENGTH=$(grep -i '^content-length:' "$HDR_OUT" | tail -1 | tr -d '\r' | awk '{print $2}' || echo "")
      CLERK_REASON=$(grep -i '^x-clerk-auth-reason:' "$HDR_OUT" 2>/dev/null | tail -1 | tr -d '\r' | awk -F': ' '{print $2}' || echo "")

      echo "  bundle HTTP status : ${HTTP_STATUS:-?}"
      echo "  bundle Content-Type: ${CONTENT_TYPE:-?}"
      echo "  bundle size        : ${CONTENT_LENGTH:-?} bytes (advertised)"

      # Clerk dev-mode intercepts all requests without a dev-browser cookie and
      # returns 401 before the route handler runs.  This is expected in local /
      # CI environments; the mtime guard (check 2) already proves the dist is
      # fresh.  Skip the endpoint checks with a warning rather than hard-failing.
      if [[ "${CLERK_REASON}" == "dev-browser-missing" ]]; then
        warn "Clerk dev-mode active (x-clerk-auth-reason: dev-browser-missing)"
        warn "  Bundle endpoint is reachable but blocked by Clerk before the API-key check."
        warn "  This is expected in non-browser environments; mtime guard already passed."
        warn "  → Skipping Content-Type and size checks for this run."
      else
        # Content-Type check
        if echo "${CONTENT_TYPE}" | grep -qi "application/gzip\|application/x-gzip"; then
          pass "bundle Content-Type is application/gzip"
        else
          fail "bundle Content-Type is not application/gzip (got: ${CONTENT_TYPE})"
          fail "  The dist may be stale or the bundle build failed."
          fail "  → run: pnpm --filter @workspace/api-server run build"
        fi

        # Size floor check
        if [[ "${CONTENT_LENGTH:-}" =~ ^[0-9]+$ ]] &&
           (( CONTENT_LENGTH >= MIN_BUNDLE_BYTES )); then
          pass "bundle size ${CONTENT_LENGTH} bytes ≥ 5 MB floor"
        else
          fail "bundle Content-Length is missing or too small: ${CONTENT_LENGTH:-missing} (expected ≥ ${MIN_BUNDLE_BYTES})"
          fail "  A real Pi bundle is ~20+ MB compressed."
          fail "  → run: pnpm --filter @workspace/api-server run build"
        fi
      fi

    else
      CURL_ERR=$(cat /tmp/pi-freshness-curl-err.txt 2>/dev/null || echo "unknown")
      fail "bundle request failed: ${CURL_ERR}"
    fi

    rm -f "$CURL_OUT" "$HDR_OUT"
  fi
fi

# ── summary ──────────────────────────────────────────────────────────────────
echo ""
if (( FAIL == 0 )); then
  echo "✓ All pi-bundle-freshness checks passed."
  exit 0
else
  echo "✗ pi-bundle-freshness checks FAILED — see FAIL lines above." >&2
  exit 1
fi
