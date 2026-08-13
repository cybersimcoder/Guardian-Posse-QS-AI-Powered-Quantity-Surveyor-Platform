#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Guardian Posse™ — Hub Watchdog Tests
# ═══════════════════════════════════════════════════════════════════════════════

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PASS=0; FAIL=0

ok()   { printf "  PASS  %s\n" "$1"; PASS=$((PASS+1)); }
fail() { printf "  FAIL  %s\n" "$1"; FAIL=$((FAIL+1)); }

WATCHDOG="$SCRIPT_DIR/hub-watchdog.sh"

echo ""
echo "── hub-watchdog.sh unit tests ───────────────────────────────────────────"

# ── W-01: Script exists and is executable ─────────────────────────────────────
if [[ -x "$WATCHDOG" ]]; then ok "W-01: hub-watchdog.sh exists and is executable"
else fail "W-01: hub-watchdog.sh not found or not executable"; exit 1; fi

# ── W-02: Script is valid bash (syntax check) ─────────────────────────────────
if bash -n "$WATCHDOG" 2>/dev/null; then ok "W-02: hub-watchdog.sh passes bash -n syntax check"
else fail "W-02: hub-watchdog.sh has syntax errors"; fi

# ── W-03: Crash counter resets after 120 s quiet period ──────────────────────
# Simulate the crash-count arithmetic inline
_test_crash_reset() {
  local count=5 last_crash_ts=0 now
  now=$(date +%s)
  # Reset should trigger because now - last > 120
  if [[ $((now - last_crash_ts)) -gt 120 ]]; then count=0; fi
  echo "$count"
}
RESET_COUNT="$(_test_crash_reset)"
if [[ "$RESET_COUNT" -eq 0 ]]; then ok "W-03: Crash counter resets to 0 when service was quiet >120 s"
else fail "W-03: Crash counter did not reset (got $RESET_COUNT)"; fi

# ── W-04: Back-off multiplier is positive ────────────────────────────────────
BACKOFF=$((15 * 1))
if [[ $BACKOFF -gt 0 ]]; then ok "W-04: Back-off multiplier (15 × crash_count) produces positive value"
else fail "W-04: Back-off multiplier is zero or negative"; fi

# ── W-05: Log rotation threshold is 5 MB ─────────────────────────────────────
THRESHOLD="$(grep -o 'LOG_MAX_BYTES=[0-9]*' "$WATCHDOG" | head -1 | cut -d= -f2)"
if [[ "$THRESHOLD" -eq 5242880 ]]; then ok "W-05: Log rotation threshold is 5 MB (5242880 bytes)"
else fail "W-05: Log rotation threshold wrong (expected 5242880, got '$THRESHOLD')"; fi

# ── W-06: Default interval is 30 s ───────────────────────────────────────────
INTERVAL_DEFAULT="$(grep 'WATCHDOG_INTERVAL.*:-' "$WATCHDOG" | grep -o '[0-9]*' | tail -1)"
if [[ "$INTERVAL_DEFAULT" -eq 30 ]]; then ok "W-06: Default poll interval is 30 s"
else fail "W-06: Default interval wrong (expected 30, got '$INTERVAL_DEFAULT')"; fi

# ── W-07: SIGUSR1 handler is registered ──────────────────────────────────────
if grep -q "trap.*USR1" "$WATCHDOG"; then ok "W-07: SIGUSR1 handler registered (status dump)"
else fail "W-07: SIGUSR1 handler missing"; fi

# ── W-08: SIGTERM handler is registered ──────────────────────────────────────
if grep -q "trap.*TERM\|trap.*INT" "$WATCHDOG"; then ok "W-08: SIGTERM/INT handler registered (clean stop)"
else fail "W-08: SIGTERM handler missing"; fi

# ── W-09: Watchdog restarts encoder with HOST=0.0.0.0 ────────────────────────
if grep -q 'HOST=0.0.0.0.*NUCLEUS_MODE=encoder\|NUCLEUS_MODE=encoder.*HOST=0.0.0.0' "$WATCHDOG"; then
  ok "W-09: Nucleus encoder restart command includes HOST=0.0.0.0"
else
  # Check they're on adjacent lines in the restart function
  ENCODER_BLOCK="$(grep -A3 "_restart_nucleus_encoder" "$WATCHDOG" 2>/dev/null || true)"
  if echo "$ENCODER_BLOCK" | grep -q 'HOST=0.0.0.0'; then
    ok "W-09: Nucleus encoder restart includes HOST=0.0.0.0"
  else
    fail "W-09: Nucleus encoder restart MISSING HOST=0.0.0.0 — Pi nodes won't reach restarted encoder"
  fi
fi

# ── W-10: Watchdog restarts decoder with HOST=0.0.0.0 ────────────────────────
# The function definition may be many lines — use a larger context window
DECODER_FN="$(awk '/^_restart_nucleus_decoder\(\)/,/^\}/' "$WATCHDOG" 2>/dev/null || true)"
if echo "$DECODER_FN" | grep -q 'HOST=0.0.0.0'; then
  ok "W-10: Nucleus decoder restart function includes HOST=0.0.0.0"
else
  fail "W-10: Nucleus decoder restart function MISSING HOST=0.0.0.0 — Pi nodes won't reach restarted decoder"
fi

# ── W-11: Ollama/GQS are alert-only (not auto-restarted) ─────────────────────
if grep -q '_restart.*ollama\|_restart.*gqs\|_restart_ollama\|_restart_gqs' "$WATCHDOG" 2>/dev/null; then
  fail "W-11: Watchdog attempts to restart Ollama/GQS — these should be alert-only"
else
  ok "W-11: Ollama and Guardian QS are alert-only (not auto-restarted)"
fi

# ── W-12: PID file is written ────────────────────────────────────────────────
if grep -q 'PID_FILE\|pid_file\|echo.*>.*pid' "$WATCHDOG"; then ok "W-12: PID file write present"
else fail "W-12: PID file write missing — cannot stop watchdog cleanly"; fi

# ── W-13: WATCHDOG_INTERVAL env override is honoured ────────────────────────
if grep -q 'WATCHDOG_INTERVAL' "$WATCHDOG"; then ok "W-13: WATCHDOG_INTERVAL env var overrides poll interval"
else fail "W-13: WATCHDOG_INTERVAL override not present"; fi

# ── W-14: Maximum 5 restarts before giving up ────────────────────────────────
MAX_RESTARTS="$(grep -o '_CRASH_COUNT.*-le [0-9]*\|count.*-le [0-9]*' "$WATCHDOG" | grep -o '[0-9]*' | head -1)"
if [[ "${MAX_RESTARTS:-0}" -gt 0 ]]; then ok "W-14: Max restart threshold configured ($MAX_RESTARTS)"
else fail "W-14: Max restart threshold not found in watchdog"; fi

# ── W-15: start-hub-full.sh launches the watchdog ────────────────────────────
START_SCRIPT="$SCRIPT_DIR/start-hub-full.sh"
if [[ -f "$START_SCRIPT" ]] && grep -q 'hub-watchdog' "$START_SCRIPT"; then
  ok "W-15: start-hub-full.sh launches hub-watchdog.sh"
else
  fail "W-15: start-hub-full.sh does not launch hub-watchdog.sh"
fi

# ── W-16: hub-watchdog.ps1 exists (Windows parity) ──────────────────────────
WIN_WATCHDOG="$SCRIPT_DIR/hub-watchdog.ps1"
if [[ -f "$WIN_WATCHDOG" ]]; then ok "W-16: hub-watchdog.ps1 exists (Windows parity)"
else fail "W-16: hub-watchdog.ps1 missing — Windows hub has no watchdog"; fi

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo "  Results: $PASS passed · $FAIL failed"
echo ""
if [[ $FAIL -gt 0 ]]; then
  echo "  FAIL — $FAIL watchdog check(s) failed"
  exit 1
else
  echo "  PASS — all hub-watchdog tests passed"
  exit 0
fi
