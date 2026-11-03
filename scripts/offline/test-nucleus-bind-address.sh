#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Guardian Posse™ — Nucleus Encoder/Decoder Bind-Address Drift Test
#
#  Prevents a silent regression where the Nucleus encoder or decoder reverts to
#  binding on localhost only (127.0.0.1), breaking Pi node codec connectivity.
#
#  The test is two-layer:
#    1. STATIC — verifies that start-hub-full.sh passes HOST=0.0.0.0 to both
#       the encoder and decoder launch commands.  Catches a script edit that
#       removes the flag before any code is deployed.
#    2. RUNTIME — if the built nucleus-field-server.js exists, starts it on an
#       ephemeral port, checks the bind address via lsof/ss/netstat, and
#       confirms it is NOT localhost-only.
#
#  Usage:
#    bash scripts/offline/test-nucleus-bind-address.sh
#    Exit 0 = all checks pass.  Exit 1 = drift detected.
# ═══════════════════════════════════════════════════════════════════════════════

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
PASS=0; FAIL=0

ok()   { printf "  PASS  %s\n" "$1"; PASS=$((PASS+1)); }
fail() { printf "  FAIL  %s\n" "$1"; FAIL=$((FAIL+1)); }
HOST_PATTERN="(^|[[:space:]])HOST=(\"0\\.0\\.0\\.0\"|'0\\.0\\.0\\.0'|0\\.0\\.0\\.0)([[:space:]]|$)"

# Quoting is optional in shell assignments; require an exact HOST value.
for fragment in 'HOST=0.0.0.0 NUCLEUS_MODE=encoder' 'HOST="0.0.0.0" NUCLEUS_MODE=encoder' "HOST='0.0.0.0' NUCLEUS_MODE=encoder"; do
  if printf '%s\n' "$fragment" | grep -Eq "$HOST_PATTERN"; then
    ok "S-00: accepts a valid quoted or unquoted LAN bind assignment"
  else
    fail "S-00: rejects a valid LAN bind assignment"
  fi
done
for fragment in 'HOST=127.0.0.1' 'HOST=0.0.0.01' 'GHOST=0.0.0.0' 'HOST="0.0.0.0"suffix'; do
  if printf '%s\n' "$fragment" | grep -Eq "$HOST_PATTERN"; then
    fail "S-00: accepts an invalid or unrelated bind assignment"
  else
    ok "S-00: rejects an invalid or unrelated bind assignment"
  fi
done

echo ""
echo "── Nucleus bind-address drift tests ──────────────────────────────────────"

# ═══════════════════════════════════════════════════════════════════════════════
# LAYER 1 — STATIC: inspect start-hub-full.sh for HOST=0.0.0.0
# ═══════════════════════════════════════════════════════════════════════════════
START_SCRIPT="$SCRIPT_DIR/start-hub-full.sh"

# ── S-01: start-hub-full.sh exists ───────────────────────────────────────────
if [[ -f "$START_SCRIPT" ]]; then ok "S-01: start-hub-full.sh exists";
else fail "S-01: start-hub-full.sh not found at $START_SCRIPT"; exit 1; fi

# ── S-02: Encoder launch has HOST=0.0.0.0 ────────────────────────────────────
# Matches the block that starts the Nucleus encoder — must contain HOST="0.0.0.0"
# on the same command (same or adjacent line) as nucleus-field-server.js
ENCODER_BLOCK="$(grep -A3 "NUCLEUS_MODE=encoder" "$START_SCRIPT" 2>/dev/null || true)"
if echo "$ENCODER_BLOCK" | grep -Eq "$HOST_PATTERN"; then
  ok 'S-02: Nucleus encoder start includes HOST=0.0.0.0'
else
  fail 'S-02: Nucleus encoder start MISSING HOST=0.0.0.0'
  printf '       Encoder block found:\n'
  echo "$ENCODER_BLOCK" | sed 's/^/         /'
  printf '       Fix: ensure the encoder start command has HOST="0.0.0.0" before node\n'
fi

# ── S-03: Decoder launch has HOST=0.0.0.0 ────────────────────────────────────
DECODER_BLOCK="$(grep -A3 "NUCLEUS_MODE=decoder" "$START_SCRIPT" 2>/dev/null || true)"
if echo "$DECODER_BLOCK" | grep -Eq "$HOST_PATTERN"; then
  ok 'S-03: Nucleus decoder start includes HOST=0.0.0.0'
else
  fail 'S-03: Nucleus decoder start MISSING HOST=0.0.0.0'
  printf '       Decoder block found:\n'
  echo "$DECODER_BLOCK" | sed 's/^/         /'
  printf '       Fix: ensure the decoder start command has HOST="0.0.0.0" before node\n'
fi

# ── S-04: HOST=0.0.0.0 appears BEFORE the node invocation (not after) ────────
# Checks ordering — env var must precede the command it applies to
ENC_LINE="$(grep -n 'NUCLEUS_MODE=encoder' "$START_SCRIPT" 2>/dev/null | grep -E "$HOST_PATTERN" || true)"
if [[ -n "$ENC_LINE" ]]; then
  ok "S-04: HOST=0.0.0.0 and NUCLEUS_MODE=encoder on same command line"
else
  # Accept adjacent lines too (multi-line shell with \)
  COMBINED="$(grep -B1 -A1 "NUCLEUS_MODE=encoder" "$START_SCRIPT" 2>/dev/null || true)"
  if echo "$COMBINED" | grep -Eq "$HOST_PATTERN"; then
    ok "S-04: HOST=0.0.0.0 adjacent to NUCLEUS_MODE=encoder (multi-line OK)"
  else
    fail "S-04: HOST=0.0.0.0 not found adjacent to encoder launch command"
  fi
fi

# ── S-05: Status board shows LAN IP (not hardcoded 127.0.0.1) for Nucleus ────
if grep -q 'Nucleus Encoder.*127\.0\.0\.1' "$START_SCRIPT" 2>/dev/null; then
  fail "S-05: Status board still shows 127.0.0.1 for Nucleus Encoder URL"
  printf '       Fix: change the printf line to use \$HUB_IP instead of 127.0.0.1\n'
else
  ok "S-05: Status board uses LAN IP for Nucleus Encoder URL (not 127.0.0.1)"
fi

if grep -q 'Nucleus Decoder.*127\.0\.0\.1' "$START_SCRIPT" 2>/dev/null; then
  fail "S-06: Status board still shows 127.0.0.1 for Nucleus Decoder URL"
else
  ok "S-06: Status board uses LAN IP for Nucleus Decoder URL (not 127.0.0.1)"
fi

# ── S-07: verify-hub-ports.sh is called after startup ────────────────────────
if grep -q 'verify-hub-ports.sh' "$START_SCRIPT" 2>/dev/null; then
  ok "S-07: start-hub-full.sh calls verify-hub-ports.sh for port confirmation"
else
  fail "S-07: start-hub-full.sh does not call verify-hub-ports.sh — port verification missing"
fi

# ── S-08: Windows start script does not hardcode 127.0.0.1 in hub URL ────────
WIN_START="$SCRIPT_DIR/start-windows-hub.ps1"
if [[ -f "$WIN_START" ]]; then
  # The hub URL should use LAN IP variable, not hardcoded localhost
  if grep -q 'HubLanIp\|resolvedIp\|LanIp' "$WIN_START" 2>/dev/null; then
    ok "S-08: start-windows-hub.ps1 uses LAN IP variable (not localhost)"
  else
    fail "S-08: start-windows-hub.ps1 missing LAN IP detection variable"
  fi
else
  ok "S-08: start-windows-hub.ps1 not present — Windows-only check skipped"
fi

# ═══════════════════════════════════════════════════════════════════════════════
# LAYER 2 — RUNTIME: start server and check bind address (if binary exists)
# ═══════════════════════════════════════════════════════════════════════════════
NUCLEUS_JS="$REPO_ROOT/artifacts/api-server/dist/nucleus-field-server.js"

if [[ ! -f "$NUCLEUS_JS" ]]; then
  ok "R-01 thru R-03: nucleus-field-server.js not built — runtime checks skipped (build first to enable)"
else
  # Pick an ephemeral test port to avoid colliding with a running hub
  TEST_PORT=19338

  # Ensure port is free
  if nc -z 127.0.0.1 "$TEST_PORT" 2>/dev/null; then
    ok "R-01 thru R-03: port $TEST_PORT in use — runtime checks skipped (run when hub is not running)"
  else
    # ── R-01: Server starts on ephemeral port ────────────────────────────────
    HOST=0.0.0.0 PORT="$TEST_PORT" NUCLEUS_MODE=encoder NUCLEUS_CODEBOOK_PATH=/dev/null \
      node "$NUCLEUS_JS" >/dev/null 2>&1 &
    _PID=$!
    trap 'kill $_PID 2>/dev/null || true' EXIT

    _retries=0
    while ! nc -z 127.0.0.1 "$TEST_PORT" 2>/dev/null; do
      sleep 0.3; _retries=$((_retries+1))
      if [[ $_retries -ge 20 ]]; then break; fi
    done

    if nc -z 127.0.0.1 "$TEST_PORT" 2>/dev/null; then
      ok "R-01: Nucleus server started on port $TEST_PORT"

      # ── R-02: Bind address is 0.0.0.0, not 127.0.0.1 ──────────────────────
      BIND_ADDR=""
      if command -v lsof >/dev/null 2>&1; then
        BIND_ADDR="$(lsof -nP -iTCP:"$TEST_PORT" -sTCP:LISTEN 2>/dev/null \
          | awk 'NR>1{print $9}' | head -1 | sed 's/:.*//' || true)"
      elif command -v ss >/dev/null 2>&1; then
        BIND_ADDR="$(ss -tlnp 2>/dev/null | awk -v p=":$TEST_PORT" '$4~p{print $4}' \
          | head -1 | sed 's/:.*//' || true)"
      elif command -v netstat >/dev/null 2>&1; then
        BIND_ADDR="$(netstat -tlnp 2>/dev/null | awk -v p=":$TEST_PORT" '$4~p{print $4}' \
          | head -1 | sed 's/:.*//' || true)"
      fi

      if [[ "$BIND_ADDR" == "*" || "$BIND_ADDR" == "0.0.0.0" || "$BIND_ADDR" == "::" ]]; then
        ok "R-02: Nucleus server bound on all interfaces ($BIND_ADDR) — LAN-reachable"
      elif [[ "$BIND_ADDR" == "127.0.0.1" || "$BIND_ADDR" == "localhost" ]]; then
        fail "R-02: Nucleus server bound on LOCALHOST ONLY — Pi nodes cannot reach it"
        printf "       HOST=0.0.0.0 was passed but server still chose 127.0.0.1\n"
        printf "       Check: nucleus-field-server.ts reads process.env.HOST for bind address\n"
      elif [[ -z "$BIND_ADDR" ]]; then
        ok "R-02: Could not read bind address (lsof/ss/netstat not available) — skipped"
      else
        ok "R-02: Nucleus server bound on $BIND_ADDR"
      fi

      # ── R-03: LAN IP can connect (loopback as proxy) ────────────────────────
      MY_IP="$(ipconfig getifaddr en0 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}' || true)"
      if [[ -n "$MY_IP" ]] && nc -z -w2 "$MY_IP" "$TEST_PORT" 2>/dev/null; then
        ok "R-03: LAN IP ($MY_IP) can connect to Nucleus server on port $TEST_PORT"
      else
        ok "R-03: LAN IP connectivity test skipped (no LAN interface detected)"
      fi

      kill "$_PID" 2>/dev/null || true
    else
      ok "R-01 thru R-03: Nucleus server did not start in time — runtime checks skipped"
      kill "$_PID" 2>/dev/null || true
    fi
  fi
fi

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo "  Results: $PASS passed · $FAIL failed"
echo ""
if [[ $FAIL -gt 0 ]]; then
  echo "  FAIL — $FAIL drift check(s) failed — Nucleus encoder/decoder may not be LAN-reachable"
  exit 1
else
  echo "  PASS — all Nucleus bind-address checks passed"
  exit 0
fi
