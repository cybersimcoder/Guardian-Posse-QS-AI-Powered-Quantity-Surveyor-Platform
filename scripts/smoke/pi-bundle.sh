#!/usr/bin/env bash
# ============================================================================
#  Smoke test: Pi installer Phase 6 — dist-bundle endpoint
#
#  Verifies that /api/kojie/pi/dist-bundle on the production server returns a
#  valid gzip tarball ≥ 20 MB. Catches the "GCP load balancer HTML fallback"
#  regression (200 HTML ~28 KB) before any Pi operator runs the installer.
#
#  Usage:
#    GP_BASE=https://your-prod-domain.replit.app \
#    KOJIE_API_KEY=<key> \
#    bash scripts/smoke/pi-bundle.sh
#
#  Exit code: 0 = PASS, 1 = one or more checks failed.
#
#  GP_BASE defaults to the dev domain when $REPLIT_DEV_DOMAIN is set,
#  which lets this run locally during development. Override for production.
# ============================================================================
set -euo pipefail

# ── Configuration ─────────────────────────────────────────────────────────────
MIN_BYTES=20971520          # 20 MiB minimum bundle size
TIMEOUT_SECS=180            # allow up to 3 min for the initial bundle build

if [ -n "${1:-}" ]; then
  GP_BASE="$1"
elif [ -n "${GP_BASE:-}" ]; then
  : # already set
elif [ -n "${REPLIT_DEV_DOMAIN:-}" ]; then
  GP_BASE="https://${REPLIT_DEV_DOMAIN}"
else
  echo "FAIL  GP_BASE not set — export GP_BASE=https://<prod-domain> before running" >&2
  exit 1
fi

KOJIE_API_KEY="${KOJIE_API_KEY:-}"
if [ -z "$KOJIE_API_KEY" ]; then
  echo "FAIL  KOJIE_API_KEY not set" >&2
  exit 1
fi

ENDPOINT="${GP_BASE}/api-server/api/kojie/pi/dist-bundle"

# ── Helpers ───────────────────────────────────────────────────────────────────
PASS=0
FAIL=0

pass() { printf '  PASS  %s\n' "$1"; PASS=$((PASS + 1)); }
fail() { printf '  FAIL  %s\n' "$1" >&2; FAIL=$((FAIL + 1)); }

TMPFILE="$(mktemp /tmp/gp-pi-bundle-smoke-XXXXXX.tar.gz)"
HEADERS_FILE="$(mktemp /tmp/gp-pi-bundle-headers-XXXXXX.txt)"
trap 'rm -f "$TMPFILE" "$HEADERS_FILE"' EXIT

# ── Download ──────────────────────────────────────────────────────────────────
echo ""
echo "  Pi dist-bundle smoke test"
echo "  Endpoint : $ENDPOINT"
echo "  Min size : $((MIN_BYTES / 1048576)) MiB"
echo ""

HTTP_STATUS="$(curl \
  --silent \
  --show-error \
  --fail-with-body \
  --max-time "$TIMEOUT_SECS" \
  --output "$TMPFILE" \
  --dump-header "$HEADERS_FILE" \
  --write-out "%{http_code}" \
  --header "x-api-key: ${KOJIE_API_KEY}" \
  "$ENDPOINT" 2>&1 || true)"

# ── Check 1: HTTP status ──────────────────────────────────────────────────────
if [ "$HTTP_STATUS" = "200" ]; then
  pass "HTTP status 200"
else
  fail "HTTP status 200 — got: $HTTP_STATUS"
  echo "         (response body preview:)" >&2
  head -c 512 "$TMPFILE" | cat -v >&2
  echo "" >&2
fi

# ── Check 2: Content-Type ─────────────────────────────────────────────────────
CONTENT_TYPE="$(grep -i '^content-type:' "$HEADERS_FILE" | tail -1 | tr -d '\r' | sed 's/^[Cc]ontent-[Tt]ype: *//')"
if echo "$CONTENT_TYPE" | grep -qi "application/gzip\|application/x-gzip"; then
  pass "Content-Type: $CONTENT_TYPE"
else
  fail "Content-Type: expected application/gzip, got: '${CONTENT_TYPE:-<missing>}'"
fi

# ── Check 3: File size ────────────────────────────────────────────────────────
ACTUAL_BYTES="$(wc -c < "$TMPFILE" | tr -d ' ')"
ACTUAL_MIB="$(awk "BEGIN { printf \"%.1f\", $ACTUAL_BYTES / 1048576 }")"
if [ "$ACTUAL_BYTES" -ge "$MIN_BYTES" ]; then
  pass "Bundle size ${ACTUAL_MIB} MiB (≥ $((MIN_BYTES / 1048576)) MiB required)"
else
  fail "Bundle size ${ACTUAL_MIB} MiB — expected ≥ $((MIN_BYTES / 1048576)) MiB; got ${ACTUAL_BYTES} bytes"
  echo "         (first 256 bytes of received file:)" >&2
  xxd "$TMPFILE" 2>/dev/null | head -16 >&2 || hexdump -C "$TMPFILE" 2>/dev/null | head -16 >&2 || head -c 256 "$TMPFILE" | cat -v >&2
  echo "" >&2
fi

# ── Check 4: gzip integrity ───────────────────────────────────────────────────
if gzip -t "$TMPFILE" 2>/dev/null; then
  pass "gzip -t integrity check passed"
else
  fail "gzip -t failed — file is not a valid gzip archive"
fi

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo "  ────────────────────────────────────────────"
TOTAL=$((PASS + FAIL))
if [ "$FAIL" -eq 0 ]; then
  echo "  PASS  ${PASS}/${TOTAL} checks — dist-bundle endpoint healthy"
else
  echo "  FAIL  ${PASS}/${TOTAL} checks passed, ${FAIL} failed"
  echo "        content-type  : ${CONTENT_TYPE:-<missing>}"
  echo "        size          : ${ACTUAL_BYTES:-0} bytes (${ACTUAL_MIB:-0} MiB)"
fi
echo "  ────────────────────────────────────────────"
echo ""

[ "$FAIL" -eq 0 ]
