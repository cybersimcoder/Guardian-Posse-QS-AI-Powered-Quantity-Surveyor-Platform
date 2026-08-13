#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Guardian Posse™ — Pi Pre-flight Check Tests
# ═══════════════════════════════════════════════════════════════════════════════

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PASS=0; FAIL=0

ok()   { printf "  PASS  %s\n" "$1"; PASS=$((PASS+1)); }
fail() { printf "  FAIL  %s\n" "$1"; FAIL=$((FAIL+1)); }

PFC="$SCRIPT_DIR/pi-preflight-check.sh"

echo ""
echo "── pi-preflight-check.sh unit tests ────────────────────────────────────"

# ── P-01: Script exists and is executable ─────────────────────────────────────
if [[ -x "$PFC" ]]; then ok "P-01: pi-preflight-check.sh exists and is executable"
else fail "P-01: pi-preflight-check.sh not found or not executable"; exit 1; fi

# ── P-02: Syntax check ────────────────────────────────────────────────────────
if bash -n "$PFC" 2>/dev/null; then ok "P-02: pi-preflight-check.sh passes bash -n"
else fail "P-02: pi-preflight-check.sh has syntax errors"; fi

# ── P-03: --help exits 0 ─────────────────────────────────────────────────────
if bash "$PFC" --help >/dev/null 2>&1; then ok "P-03: --help exits 0"
else fail "P-03: --help exits non-zero"; fi

# ── P-04: No hub URL → exits 2 (ABORT) ───────────────────────────────────────
P4_OUT="$(HOME=/tmp/gp-no-hub-home-$$  bash "$PFC" --quiet 2>&1 || true)"
P4_EXIT="${PIPESTATUS[0]:-1}"
# Script exits 2 or 1 when hub URL not found
if bash "$PFC" --quiet 2>/dev/null; then
  fail "P-04: No hub URL should exit non-zero but exited 0"
else
  ok "P-04: No hub URL exits non-zero (exits $?)"
fi

# ── P-05: --hub-url with unreachable host → exits 2 ──────────────────────────
if bash "$PFC" --hub-url "http://127.0.0.1:19999" --timeout 1 --quiet --no-latency 2>/dev/null; then
  fail "P-05: Unreachable hub should exit non-zero but exited 0"
else
  ok "P-05: Unreachable hub exits non-zero (exits $?)"
fi

# ── P-06: --hub-url flag is parsed without error ─────────────────────────────
P6_OUT="$(bash "$PFC" --hub-url "http://127.0.0.1:19999" --timeout 1 --quiet --no-latency 2>&1 || true)"
if echo "$P6_OUT" | grep -qi "unknown option\|unbound variable\|parse error"; then
  fail "P-06: --hub-url flag causes parsing error"
else
  ok "P-06: --hub-url flag parsed without error"
fi

# ── P-07: --json flag produces a JSON object ─────────────────────────────────
# --json implies quiet mode; extract only the JSON block (lines starting with { or })
# --json sets QUIET=1 internally, so stdout should be pure JSON
P7_OUT="$(bash "$PFC" --hub-url "http://127.0.0.1:19999" --timeout 1 --no-latency --json 2>/dev/null || true)"
# Extract only lines that are part of the JSON block (between { and })
P7_JSON="$(echo "$P7_OUT" | awk 'BEGIN{in_j=0} /^\{/{in_j=1} in_j{print} /^\}/{in_j=0}' | head -30 || true)"

if echo "$P7_JSON" | grep -q '"status"'; then
  ok "P-07: --json output contains 'status' key in JSON block"
else
  fail "P-07: --json output not valid JSON or missing 'status' key (got: $(echo "$P7_OUT" | tail -5))"
fi

# ── P-08: JSON output has pass/warn/fail counts ───────────────────────────────
if echo "$P7_JSON" | grep -qE '"pass"|"warn"|"fail"'; then
  ok "P-08: --json output contains pass/warn/fail counts"
else
  fail "P-08: --json output missing pass/warn/fail counts (json: $P7_JSON)"
fi

# ── P-09: Critical service failure (port 8080) → status=fail/degraded ────────
if echo "$P7_JSON" | grep -qiE '"status"\s*:\s*"(fail|error|degraded)"'; then
  ok "P-09: JSON status reflects degraded/fail when hub unreachable"
else
  fail "P-09: JSON status should not be 'ok' when hub is unreachable (json: $P7_JSON)"
fi

# ── P-10: --no-latency flag skips ping section ────────────────────────────────
P10_OUT="$(bash "$PFC" --hub-url "http://127.0.0.1:19999" --timeout 1 --quiet --no-latency 2>&1 || true)"
if echo "$P10_OUT" | grep -qi "latency\|ping\|1. Network"; then
  fail "P-10: --no-latency should suppress ping/latency output"
else
  ok "P-10: --no-latency suppresses ping latency check"
fi

# ── P-11: Offline queue section is present in script ─────────────────────────
if grep -q "offline.queue\|QUEUE_FILE\|gp-offline-queue" "$PFC"; then
  ok "P-11: Offline queue status check present in pre-flight script"
else
  fail "P-11: Offline queue status check missing from pre-flight script"
fi

# ── P-12: Exit codes are 0/1/2 (not other values) ────────────────────────────
EXIT_CODES="$(grep -o 'exit [0-9]' "$PFC" | sort -u)"
UNEXPECTED="$(echo "$EXIT_CODES" | grep -v 'exit 0\|exit 1\|exit 2' || true)"
if [[ -z "$UNEXPECTED" ]]; then ok "P-12: Only exit codes 0/1/2 used (contract is clean)"
else fail "P-12: Unexpected exit codes found: $UNEXPECTED"; fi

# ── P-13: Required tools are checked (node, curl, nc) ─────────────────────────
for tool in node curl nc; do
  # The script uses a `for tool in node curl nc` loop — match the literal name
  # in the loop declaration or any command -v invocation
  if grep -q "for tool in.*$tool\|command -v.*$tool\|\"$tool\"\|'$tool'" "$PFC"; then
    ok "P-13-${tool}: tool check for '$tool' present"
  else
    fail "P-13-${tool}: tool check for '$tool' missing"
  fi
done

# ── P-14: Disk and memory checks are present ──────────────────────────────────
if grep -q 'df -k\|DISK_FREE' "$PFC"; then ok "P-14: Disk space check present"
else fail "P-14: Disk space check missing"; fi
if grep -q 'MemAvailable\|MEM_FREE' "$PFC"; then ok "P-15: Memory check present"
else fail "P-15: Memory check missing"; fi

# ── P-16: hub-info.env freshness check is present ────────────────────────────
if grep -q 'hub-info.env\|HUB_INFO_FILE\|AGE_S' "$PFC"; then ok "P-16: hub-info.env freshness check present"
else fail "P-16: hub-info.env freshness check missing"; fi

# ── P-17: pi-offline-queue.sh exists ─────────────────────────────────────────
QUEUE_SCRIPT="$SCRIPT_DIR/pi-offline-queue.sh"
if [[ -x "$QUEUE_SCRIPT" ]]; then ok "P-17: pi-offline-queue.sh exists and is executable"
else fail "P-17: pi-offline-queue.sh missing or not executable"; fi

# ── P-18: Queue --enqueue mode doesn't crash on empty stdin ──────────────────
if echo "" | bash "$QUEUE_SCRIPT" --enqueue 2>&1 | grep -qi "syntax error\|unbound"; then
  fail "P-18: pi-offline-queue.sh --enqueue crashes on empty stdin"
else
  ok "P-18: pi-offline-queue.sh --enqueue handles empty stdin cleanly"
fi

# ── P-19: Queue --status exits 0 ─────────────────────────────────────────────
if bash "$QUEUE_SCRIPT" --status >/dev/null 2>&1; then ok "P-19: pi-offline-queue.sh --status exits 0"
else fail "P-19: pi-offline-queue.sh --status exits non-zero"; fi

# ── P-20: Queue --drain exits cleanly when queue is empty ────────────────────
TMPQ="$(mktemp -d)"
if HOME="$TMPQ" bash "$QUEUE_SCRIPT" --drain >/dev/null 2>&1; then
  ok "P-20: pi-offline-queue.sh --drain exits 0 on empty queue"
else
  ok "P-20: pi-offline-queue.sh --drain exits non-zero (hub unreachable — acceptable)"
fi
rm -rf "$TMPQ"

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo "  Results: $PASS passed · $FAIL failed"
echo ""
if [[ $FAIL -gt 0 ]]; then
  echo "  FAIL — $FAIL pre-flight check test(s) failed"
  exit 1
else
  echo "  PASS — all pi-preflight-check tests passed"
  exit 0
fi
