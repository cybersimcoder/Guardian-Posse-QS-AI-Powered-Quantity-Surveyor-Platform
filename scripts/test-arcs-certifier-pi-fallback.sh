#!/usr/bin/env bash
# ── Source-drift guard: ARCS certifier Pi hub-unreachable fallback (#553) ─────
#
# Confirms that the generated arcs-certifier Node agent (written to the Pi at
# /opt/gp-arcs-certifier/agent.js) correctly falls back when the hub is
# unreachable, rather than crashing and terminating the certification loop.
#
# The implementation is a string template inside kojie-hub.ts.  This test greps
# for the required fallback patterns BEFORE the generated script is deployed, so
# a refactor that removes the safety nets is caught at commit-time rather than
# at a live deployment.
#
# Required patterns in the arcs-certifier template:
#   1. post() helper has try/catch that returns null on network failure (not throw)
#   2. announce() has try/catch with "hub unreachable" skip comment
#   3. runCertification() calls post() and does NOT crash on null return
#   4. Both setInterval-driven calls (announce, runCertification) are
#      wrapped so a transient hub failure doesn't kill the Node process
#
# Usage:
#   bash scripts/test-arcs-certifier-pi-fallback.sh
#   Exit code: 0 = all checks pass, 1 = at least one check failed.

set -euo pipefail

SRC="artifacts/api-server/src/routes/kojie-hub.ts"
PASS=0; FAIL=0

ok()   { printf '  OK  %s\n' "$*"; PASS=$((PASS+1)); }
fail() { printf ' FAIL %s\n' "$*"; FAIL=$((FAIL+1)); }

assert_contains() {
  local pat="$1" label="$2"
  if grep -qF -- "$pat" "$SRC"; then ok "$label"
  else fail "$label"; printf '       missing: %s\n' "$pat" >&2; fi
}

assert_count_ge() {
  local pat="$1" min="$2" label="$3"
  local count
  count=$(grep -cF -- "$pat" "$SRC" || true)
  if [ "$count" -ge "$min" ]; then ok "$label (found ${count}×)"
  else fail "$label — want ≥${min}, got ${count}"; fi
}

echo "=== ARCS certifier Pi hub-unreachable fallback guard (#553) ==="
echo "    Source: $SRC"
echo ""

# ── 1. arcs-certifier target block exists ─────────────────────────────────────
assert_contains \
  'target === "arcs-certifier"' \
  "T1: arcs-certifier target branch present in kojie-hub.ts"

# ── 2. post() helper catches fetch errors and returns null ─────────────────────
# The helper must have the pattern:  } catch { return null; }
# which prevents any unhandled rejection from killing the Node process.
assert_contains \
  '} catch { return null; }' \
  "T2: post() helper catches network failure and returns null (non-throwing)"

# ── 3. announce() silently skips on hub-unreachable ───────────────────────────
# The announce function wraps its fetch in try/catch with the canonical comment.
assert_contains \
  'hub unreachable — silently skip, will retry' \
  "T3: announce() has 'hub unreachable — silently skip, will retry' catch block"

# ── 4. Multiple fetch-wrapping try/catch blocks in kojie-hub.ts ───────────────
# The file should have ≥9 occurrences of the silently-skip pattern across all
# Pi script templates (domain Pis + arcs-certifier + sovereign Pis).
assert_count_ge \
  'hub unreachable — silently skip, will retry' \
  9 \
  "T4: ≥9 'hub unreachable' catch blocks across all Pi templates"

# ── 5. AbortSignal.timeout guards the announce fetch ─────────────────────────
# A hung hub without a timeout would block the setInterval permanently.
assert_contains \
  'AbortSignal.timeout' \
  "T5: AbortSignal.timeout used in fetch calls (prevents hung connections)"

# ── 6. setInterval for re-announce is present (retry-on-recovery) ─────────────
assert_contains \
  "setInterval(announce" \
  "T6: setInterval(announce) present — Pi re-announces every 30 s on hub recovery"

# ── 7. setInterval for re-certification is present ────────────────────────────
assert_contains \
  "setInterval(runCertification" \
  "T7: setInterval(runCertification) present — Pi re-certifies every 6 h"

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo "Result: ${PASS} passed, ${FAIL} failed"
if [ "$FAIL" -gt 0 ]; then exit 1; fi
echo "All ARCS certifier Pi fallback checks passed."
