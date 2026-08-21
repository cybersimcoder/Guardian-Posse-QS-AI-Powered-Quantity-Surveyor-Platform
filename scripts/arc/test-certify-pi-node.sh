#!/usr/bin/env bash
# ----------------------------------------------------------------------------
#  ARCS™ smoke test — certify-pi-node.sh end-to-end on a mocked Pi layout
#  FAM-ARC · GP-#1493–#1502 · Guardian Posse, LLC
#
#  Mocks /opt/gp-offline and /var/lib/gp-arc using temp directories so the
#  full 7-phase script runs without real Pi hardware, Postgres, or systemd.
#
#  Usage:
#    bash scripts/arc/test-certify-pi-node.sh
#    Exit code: 0 = all pass, non-zero = one or more failures.
#
#  Validates:
#    1. All 7 phases run to completion (no unhandled error exits)
#    2. ARCSD-CR receipt JSON produced at GP_ARC_ROOT/arcsd-cr-*.json
#    3. Receipt parses as valid JSON
#    4. assuranceScore >= 75 when services appear healthy
#    5. Receipt contains expected GP range, family, and inventions list
#    6. status field is CERTIFIED or CERTIFIED_WITH_WARNINGS
#    7. Assurance case file also produced at GP_ARC_ROOT/assurance-case-*.json
#    8. arcamSeal field is non-empty (Phase 6 ARCAM seal)
# ----------------------------------------------------------------------------

set -euo pipefail

# ── Helpers ──────────────────────────────────────────────────────────────────
PASS=0; FAIL=0

ok()   { printf '  OK  %s\n' "$1"; PASS=$((PASS+1)); }
fail() { printf ' FAIL %s\n' "$1"; FAIL=$((FAIL+1)); }

assert_eq() {
  local label="$1" expected="$2" actual="$3"
  if [[ "$actual" == "$expected" ]]; then
    ok "$label"
  else
    fail "$label"
    printf '       expected: %s\n' "$expected" >&2
    printf '       actual  : %s\n' "$actual"   >&2
  fi
}

assert_ge() {
  local label="$1" threshold="$2" actual="$3"
  if [[ "$actual" -ge "$threshold" ]] 2>/dev/null; then
    ok "$label"
  else
    fail "$label"
    printf '       expected >= %s, got: %s\n' "$threshold" "$actual" >&2
  fi
}

assert_nonempty() {
  local label="$1" value="$2"
  if [[ -n "$value" ]]; then
    ok "$label"
  else
    fail "$label"
    printf '       expected non-empty value\n' >&2
  fi
}

assert_file_exists() {
  local label="$1" file="$2"
  if [[ -f "$file" ]]; then
    ok "$label"
  else
    fail "$label"
    printf '       file not found: %s\n' "$file" >&2
  fi
}

assert_json_valid() {
  local label="$1" file="$2"
  if python3 -c "import json,sys; json.load(open('$file'))" 2>/dev/null; then
    ok "$label"
  elif node -e "JSON.parse(require('fs').readFileSync('$file','utf8'))" 2>/dev/null; then
    ok "$label"
  else
    fail "$label"
    printf '       file is not valid JSON: %s\n' "$file" >&2
    head -5 "$file" >&2 || true
  fi
}

assert_json_field() {
  local label="$1" file="$2" field="$3" expected="$4"
  local actual
  if command -v python3 >/dev/null 2>&1; then
    actual=$(python3 -c "import json,sys; d=json.load(open('$file')); print(d.get('$field',''))" 2>/dev/null || echo "")
  else
    actual=$(node -e "const d=JSON.parse(require('fs').readFileSync('$file','utf8')); console.log(d['$field']??'')" 2>/dev/null || echo "")
  fi
  assert_eq "$label" "$expected" "$actual"
}

assert_json_field_ge() {
  local label="$1" file="$2" field="$3" threshold="$4"
  local actual
  if command -v python3 >/dev/null 2>&1; then
    actual=$(python3 -c "import json,sys; d=json.load(open('$file')); print(int(d.get('$field',0)))" 2>/dev/null || echo "0")
  else
    actual=$(node -e "const d=JSON.parse(require('fs').readFileSync('$file','utf8')); console.log(d['$field']??0)" 2>/dev/null || echo "0")
  fi
  assert_ge "$label" "$threshold" "$actual"
}

assert_json_field_nonempty() {
  local label="$1" file="$2" field="$3"
  local actual
  if command -v python3 >/dev/null 2>&1; then
    actual=$(python3 -c "import json,sys; d=json.load(open('$file')); print(d.get('$field',''))" 2>/dev/null || echo "")
  else
    actual=$(node -e "const d=JSON.parse(require('fs').readFileSync('$file','utf8')); console.log(d['$field']??'')" 2>/dev/null || echo "")
  fi
  assert_nonempty "$label" "$actual"
}

# ── Temp filesystem layout ────────────────────────────────────────────────────
TMPDIR_ROOT="$(mktemp -d)"
trap 'rm -rf "$TMPDIR_ROOT"' EXIT

GP_OFFLINE="$TMPDIR_ROOT/opt/gp-offline"
GP_ARC="$TMPDIR_ROOT/var/lib/gp-arc"
MOCK_BIN="$TMPDIR_ROOT/mockbin"

mkdir -p "$GP_OFFLINE" "$GP_ARC" "$MOCK_BIN"

# ── 1. Create .env.offline with ARC_SIGNING_SECRET and SESSION_SECRET ────────
# ARC_SIGNING_SECRET is the Pi cert HMAC key (separate from the JWT signing key).
cat > "$GP_OFFLINE/.env.offline" <<'EOF'
NODE_ARC_SECRET=arcs-test-node-arc-secret-abc123
SESSION_SECRET=arcs-test-session-jwt-secret-abc123
DATABASE_URL="postgresql://localhost:5432/gpdb"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

# ── 2. Create a bundle manifest with real files ───────────────────────────────
# We'll hash the .env.offline file itself so the integrity check passes.
ENV_FILE="$GP_OFFLINE/.env.offline"
ENV_HASH=$(sha256sum "$ENV_FILE" | awk '{print $1}')
echo "${ENV_HASH}  ${ENV_FILE}" > "$GP_OFFLINE/bundle-sha256.txt"

# ── 3. Create proof files in /opt/gp-offline/proofs ──────────────────────────
mkdir -p "$GP_OFFLINE/proofs"
cat > "$GP_OFFLINE/proofs/arcs-smt-core.proof.json" <<'EOF'
{
  "name": "ARCS SMT arithmetic core",
  "tool": "Z3",
  "status": "PASS",
  "claim": "arithmetic-core-machine-checked-by-SMT",
  "ts": "2026-01-01T00:00:00Z"
}
EOF
cat > "$GP_OFFLINE/proofs/arcs-nucleus-hash.proof.json" <<'EOF'
{
  "name": "Nucleus hash-chain integrity",
  "tool": "Isabelle",
  "status": "VERIFIED",
  "claim": "hash-chain-is-collision-resistant",
  "ts": "2026-01-01T00:00:00Z"
}
EOF

# ── 4. Create receipt dirs so RECEIPT_COUNT > 0 ───────────────────────────────
mkdir -p "$GP_OFFLINE/receipts" "$GP_ARC/receipts"
echo '{"receiptId":"ARCEC-CR","gp":"GP-#1496"}' > "$GP_OFFLINE/receipts/arcec-cr.json"
echo '{"receiptId":"ARCBV-CR","gp":"GP-#1499"}' > "$GP_ARC/receipts/arcbv-cr.json"

# ── 5. Mock system commands ──────────────────────────────────────────────────
# Mock systemctl: reports all services as active
cat > "$MOCK_BIN/systemctl" <<'EOF'
#!/usr/bin/env bash
# Mock systemctl — always reports active for is-active queries
case "$1" in
  is-active)
    # Exit 0 = active
    exit 0
    ;;
  *)
    exit 0
    ;;
esac
EOF
chmod +x "$MOCK_BIN/systemctl"

# Mock pg_isready: always ready
cat > "$MOCK_BIN/pg_isready" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$MOCK_BIN/pg_isready"

# Mock pgrep: finds node
cat > "$MOCK_BIN/pgrep" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$MOCK_BIN/pgrep"

# Mock journalctl: returns a few lines
cat > "$MOCK_BIN/journalctl" <<'EOF'
#!/usr/bin/env bash
printf 'Jul 30 00:00:01 pi guardian-qs[1]: started\n'
printf 'Jul 30 00:00:02 pi guardian-qs[1]: listening on port 8080\n'
printf 'Jul 30 00:00:03 pi guardian-qs[1]: ready\n'
EOF
chmod +x "$MOCK_BIN/journalctl"

# Mock psql: returns a fake audit row count
cat > "$MOCK_BIN/psql" <<'EOF'
#!/usr/bin/env bash
echo "42"
EOF
chmod +x "$MOCK_BIN/psql"

# Mock nginx (for systemctl is-active nginx; systemctl mock handles it, but
# keep a stub in case the script calls nginx directly)
cat > "$MOCK_BIN/nginx" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$MOCK_BIN/nginx"

# ── 6. Locate certify-pi-node.sh ─────────────────────────────────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CERTIFY_SCRIPT="${SCRIPT_DIR}/certify-pi-node.sh"

if [[ ! -f "$CERTIFY_SCRIPT" ]]; then
  fail "certify-pi-node.sh not found at $CERTIFY_SCRIPT"
  echo
  printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
  exit 1
fi

# ── 7. Run certify-pi-node.sh with mocked environment ────────────────────────
echo
echo "=== Running certify-pi-node.sh in mock Pi environment ==="
echo

RUN_OUTPUT="$TMPDIR_ROOT/certify-output.txt"
RUN_RC=0

# Prepend mock bin dir to PATH so our stubs shadow the real commands.
# GP_OFFLINE_ROOT and GP_ARC_ROOT redirect all hardcoded paths.
env \
  PATH="$MOCK_BIN:$PATH" \
  GP_OFFLINE_ROOT="$GP_OFFLINE" \
  GP_ARC_ROOT="$GP_ARC" \
  CERT_DIR="$GP_ARC" \
  THRESHOLD="75" \
  bash "$CERTIFY_SCRIPT" 2>&1 | tee "$RUN_OUTPUT" || RUN_RC=$?

echo
echo "=== certify-pi-node.sh exited with code $RUN_RC ==="
echo

# ── 8. Test: script completed without a hard error exit ──────────────────────
# The script uses set -e but all check() calls are non-fatal; only filesystem
# failures (mkdir, cat) should abort.  RC should be 0.
if [[ $RUN_RC -eq 0 ]]; then
  ok "T1: script exits 0 (all 7 phases ran to completion)"
else
  fail "T1: script exits 0 (all 7 phases ran to completion)"
  printf '       exit code was: %d\n' "$RUN_RC" >&2
fi

# ── 9. Test: ARCSD-CR receipt file produced ───────────────────────────────────
RECEIPT_FILE=$(find "$GP_ARC" -maxdepth 1 -name "arcsd-cr-*.json" | head -1)
if [[ -n "$RECEIPT_FILE" ]]; then
  ok "T2: ARCSD-CR receipt JSON produced at $GP_ARC/arcsd-cr-*.json"
else
  fail "T2: ARCSD-CR receipt JSON produced at $GP_ARC/arcsd-cr-*.json"
  printf '       files in %s:\n' "$GP_ARC" >&2
  ls "$GP_ARC" >&2 || true
  RECEIPT_FILE=""  # prevent later tests from trying to use a blank path
fi

# ── 10. Validate receipt structure ────────────────────────────────────────────
if [[ -n "$RECEIPT_FILE" ]]; then
  assert_json_valid      "T3: receipt is valid JSON"              "$RECEIPT_FILE"
  assert_json_field      "T4: receiptId == ARCSD-CR"              "$RECEIPT_FILE" "receiptId"  "ARCSD-CR"
  assert_json_field      "T5: family == FAM-ARC"                  "$RECEIPT_FILE" "family"     "FAM-ARC"
  assert_json_field      "T6: gp == GP-#1502"                     "$RECEIPT_FILE" "gp"         "GP-#1502"
  assert_json_field_ge   "T7: assuranceScore >= 75 (healthy node)" "$RECEIPT_FILE" "assuranceScore" "75"
  assert_json_field_nonempty "T8: arcamSeal is non-empty"         "$RECEIPT_FILE" "arcamSeal"
  assert_json_field_nonempty "T9: caseHash is non-empty"          "$RECEIPT_FILE" "caseHash"
  assert_json_field_nonempty "T10: manifestHash is non-empty"     "$RECEIPT_FILE" "manifestHash"
  assert_json_field_nonempty "T11: nodeId is non-empty"           "$RECEIPT_FILE" "nodeId"
  assert_json_field_nonempty "T12: status is non-empty"           "$RECEIPT_FILE" "status"

  # status must be CERTIFIED or CERTIFIED_WITH_WARNINGS
  STATUS=$(python3 -c "import json; d=json.load(open('$RECEIPT_FILE')); print(d.get('status',''))" 2>/dev/null \
           || node -e "const d=JSON.parse(require('fs').readFileSync('$RECEIPT_FILE','utf8')); console.log(d.status??'')" 2>/dev/null \
           || echo "")
  if [[ "$STATUS" == "CERTIFIED" || "$STATUS" == "CERTIFIED_WITH_WARNINGS" ]]; then
    ok "T13: status is CERTIFIED or CERTIFIED_WITH_WARNINGS (got: $STATUS)"
  else
    fail "T13: status is CERTIFIED or CERTIFIED_WITH_WARNINGS (got: $STATUS)"
  fi

  # inventions array must have 10 entries (GP-#1493–#1502)
  INV_COUNT=$(python3 -c "import json; d=json.load(open('$RECEIPT_FILE')); print(len(d.get('inventions',[])))" 2>/dev/null \
              || node -e "const d=JSON.parse(require('fs').readFileSync('$RECEIPT_FILE','utf8')); console.log((d.inventions??[]).length)" 2>/dev/null \
              || echo "0")
  assert_ge "T14: inventions array has 10 entries (GP-#1493–#1502)" "10" "$INV_COUNT"
else
  for n in T3 T4 T5 T6 T7 T8 T9 T10 T11 T12 T13 T14; do
    fail "$n: (skipped — no receipt file found)"
  done
fi

# ── 11. Test: assurance case file produced (Phase 5) ─────────────────────────
CASE_FILE=$(find "$GP_ARC" -maxdepth 1 -name "assurance-case-*.json" | head -1)
if [[ -n "$CASE_FILE" ]]; then
  ok "T15: assurance case JSON produced (Phase 5 ARCMR)"
  assert_json_valid "T16: assurance case is valid JSON" "$CASE_FILE"
else
  fail "T15: assurance case JSON produced (Phase 5 ARCMR)"
  fail "T16: assurance case is valid JSON (skipped)"
fi

# ── 12. Test: manifest seal file produced (Phase 6) ──────────────────────────
MANIFEST_FILE=$(find "$GP_ARC" -maxdepth 1 -name "manifest-*.json" | head -1)
if [[ -n "$MANIFEST_FILE" ]]; then
  ok "T17: manifest seal JSON produced (Phase 6 ARCAM)"
  assert_json_valid "T18: manifest seal is valid JSON" "$MANIFEST_FILE"
else
  fail "T17: manifest seal JSON produced (Phase 6 ARCAM)"
  fail "T18: manifest seal is valid JSON (skipped)"
fi

# ── 13. Test: all 7 phase banners appear in output ───────────────────────────
declare -A PHASE_BANNERS=(
  [T19]="Phase 1"
  [T20]="Phase 2"
  [T21]="Phase 3"
  [T22]="Phase 4"
  [T23]="Phase 5"
  [T24]="Phase 6"
  [T25]="Phase 7"
)
for key in "${!PHASE_BANNERS[@]}"; do
  banner="${PHASE_BANNERS[$key]}"
  if grep -q "$banner" "$RUN_OUTPUT" 2>/dev/null; then
    ok "$key: output contains '${banner}' banner"
  else
    fail "$key: output contains '${banner}' banner"
  fi
done

# ── 14. Test: CERTIFICATION COMPLETE appears in output ───────────────────────
if grep -q "CERTIFICATION COMPLETE" "$RUN_OUTPUT" 2>/dev/null; then
  ok "T26: output contains 'CERTIFICATION COMPLETE' final banner"
else
  fail "T26: output contains 'CERTIFICATION COMPLETE' final banner"
fi

# ── 15. Test: proof files were detected (Phase 3) ────────────────────────────
if grep -q "Proof:" "$RUN_OUTPUT" 2>/dev/null; then
  ok "T27: Phase 3 detected proof files from $GP_OFFLINE/proofs"
else
  fail "T27: Phase 3 detected proof files from $GP_OFFLINE/proofs"
fi

# ── 16. Test: bundle integrity check passed (Phase 2) ────────────────────────
if grep -q "Bundle artifact integrity" "$RUN_OUTPUT" 2>/dev/null; then
  ok "T28: Phase 2 ran bundle integrity check"
else
  fail "T28: Phase 2 ran bundle integrity check"
fi

# ══════════════════════════════════════════════════════════════════════════════
# SCENARIO 2 — Bad hash in bundle-sha256.txt
# Confirms: exit 0 (non-blocking), CERTIFIED_WITH_WARNINGS, assuranceScore present
# ══════════════════════════════════════════════════════════════════════════════
echo
echo "=== Scenario 2: injecting bad hash into bundle-sha256.txt ==="
echo

TMPDIR_BAD="$(mktemp -d)"
trap 'rm -rf "$TMPDIR_BAD"' EXIT

GP_OFFLINE_BAD="$TMPDIR_BAD/opt/gp-offline"
GP_ARC_BAD="$TMPDIR_BAD/var/lib/gp-arc"
MOCK_BIN_BAD="$TMPDIR_BAD/mockbin"

mkdir -p "$GP_OFFLINE_BAD" "$GP_ARC_BAD" "$MOCK_BIN_BAD"

# .env.offline
cat > "$GP_OFFLINE_BAD/.env.offline" <<'EOF'
NODE_ARC_SECRET=arcs-bad-hash-node-arc-secret
SESSION_SECRET=arcs-bad-hash-test-secret
DATABASE_URL="postgresql://localhost:5432/gpdb"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

# Deliberately bad hash — wrong checksum for the .env.offline file
echo "0000000000000000000000000000000000000000000000000000000000000000  ${GP_OFFLINE_BAD}/.env.offline" \
  > "$GP_OFFLINE_BAD/bundle-sha256.txt"

# Proof files (so proof score is populated)
mkdir -p "$GP_OFFLINE_BAD/proofs"
cat > "$GP_OFFLINE_BAD/proofs/arcs-smt-core.proof.json" <<'EOF'
{"name":"ARCS SMT arithmetic core","tool":"Z3","status":"PASS","claim":"arithmetic-core-machine-checked-by-SMT","ts":"2026-01-01T00:00:00Z"}
EOF

# Receipt dirs
mkdir -p "$GP_OFFLINE_BAD/receipts" "$GP_ARC_BAD/receipts"
echo '{"receiptId":"ARCEC-CR","gp":"GP-#1496"}' > "$GP_OFFLINE_BAD/receipts/arcec-cr.json"

# Mock system commands (same as Scenario 1)
for cmd in systemctl pg_isready pgrep nginx; do
  cat > "$MOCK_BIN_BAD/$cmd" <<'STUB'
#!/usr/bin/env bash
exit 0
STUB
  chmod +x "$MOCK_BIN_BAD/$cmd"
done

cat > "$MOCK_BIN_BAD/journalctl" <<'STUB'
#!/usr/bin/env bash
printf 'Jul 30 00:00:01 pi guardian-qs[1]: started\n'
STUB
chmod +x "$MOCK_BIN_BAD/journalctl"

cat > "$MOCK_BIN_BAD/psql" <<'STUB'
#!/usr/bin/env bash
echo "5"
STUB
chmod +x "$MOCK_BIN_BAD/psql"

# Run certify-pi-node.sh with the bad hash environment
RUN_OUTPUT_BAD="$TMPDIR_BAD/certify-output-bad.txt"
RUN_RC_BAD=0

env \
  PATH="$MOCK_BIN_BAD:$PATH" \
  GP_OFFLINE_ROOT="$GP_OFFLINE_BAD" \
  GP_ARC_ROOT="$GP_ARC_BAD" \
  CERT_DIR="$GP_ARC_BAD" \
  THRESHOLD="90" \
  bash "$CERTIFY_SCRIPT" 2>&1 | tee "$RUN_OUTPUT_BAD" || RUN_RC_BAD=$?

echo
echo "=== Scenario 2 exited with code $RUN_RC_BAD ==="
echo

# T29: script must exit 0 even when hashes are wrong
if [[ $RUN_RC_BAD -eq 0 ]]; then
  ok "T29: script exits 0 when bundle hash mismatches (non-blocking)"
else
  fail "T29: script exits 0 when bundle hash mismatches (non-blocking)"
  printf '       exit code was: %d\n' "$RUN_RC_BAD" >&2
fi

# T30: output must contain the hash-mismatch WARN line
if grep -q "Hash mismatch" "$RUN_OUTPUT_BAD" 2>/dev/null || \
   grep -q "mismatches found" "$RUN_OUTPUT_BAD" 2>/dev/null; then
  ok "T30: output contains hash-mismatch warning"
else
  fail "T30: output contains hash-mismatch warning"
fi

# Locate the receipt produced by the bad-hash run
RECEIPT_FILE_BAD=$(find "$GP_ARC_BAD" -maxdepth 1 -name "arcsd-cr-*.json" | head -1)

if [[ -n "$RECEIPT_FILE_BAD" ]]; then
  ok "T31: ARCSD-CR receipt produced despite hash mismatch"

  assert_json_valid "T32: receipt is valid JSON (bad-hash run)" "$RECEIPT_FILE_BAD"

  # T33: status must be CERTIFIED_WITH_WARNINGS
  STATUS_BAD=$(python3 -c "import json; d=json.load(open('$RECEIPT_FILE_BAD')); print(d.get('status',''))" 2>/dev/null \
               || node -e "const d=JSON.parse(require('fs').readFileSync('$RECEIPT_FILE_BAD','utf8')); console.log(d.status??'')" 2>/dev/null \
               || echo "")
  assert_eq "T33: status is CERTIFIED_WITH_WARNINGS on hash mismatch" \
            "CERTIFIED_WITH_WARNINGS" "$STATUS_BAD"

  # T34: assuranceScore must be present (pipeline ran to completion)
  assert_json_field_nonempty "T34: assuranceScore present in receipt (pipeline ran to completion)" \
                             "$RECEIPT_FILE_BAD" "assuranceScore"
else
  fail "T31: ARCSD-CR receipt produced despite hash mismatch"
  for n in T32 T33 T34; do
    fail "$n: (skipped — no receipt file found)"
  done
fi

# ── 17. Test: offline hub — script completes quickly and receipt still written ─
#
# Pick a high-numbered port that has no listener.  A refused TCP connection
# returns immediately; --connect-timeout 5 --max-time 10 in the script ensures
# that even a dead-but-open port cannot stall the run indefinitely.
#
echo
echo "=== T35–T38: offline hub (no listener) — non-blocking upload test ==="

DEAD_PORT=$(( (RANDOM % 10000) + 50000 ))

# Fresh cert dir so this run's receipt is unambiguous.
HUB_ARC="$TMPDIR_ROOT/var/lib/gp-arc-hub-test"
mkdir -p "$HUB_ARC"

HUB_OUTPUT="$TMPDIR_ROOT/certify-hub-output.txt"
HUB_RC=0

HUB_START=$SECONDS
timeout 30 env \
  PATH="$MOCK_BIN:$PATH" \
  GP_OFFLINE_ROOT="$GP_OFFLINE" \
  GP_ARC_ROOT="$HUB_ARC" \
  CERT_DIR="$HUB_ARC" \
  THRESHOLD="75" \
  bash "$CERTIFY_SCRIPT" "--hub-url=http://127.0.0.1:${DEAD_PORT}" \
  >"$HUB_OUTPUT" 2>&1 || HUB_RC=$?
HUB_ELAPSED=$(( SECONDS - HUB_START ))

# T35: script must exit 0 (upload failure is non-blocking)
if [[ $HUB_RC -eq 0 ]]; then
  ok "T35: script exits 0 when hub is unreachable (upload is non-blocking)"
else
  fail "T35: script exits 0 when hub is unreachable (got exit code $HUB_RC)"
fi

# T36: must complete in < 15 s (connect-timeout 5 + max-time 10 caps the curl)
if [[ $HUB_ELAPSED -lt 15 ]]; then
  ok "T36: script completed in ${HUB_ELAPSED}s (< 15 s) with offline hub"
else
  fail "T36: script took ${HUB_ELAPSED}s — should complete in < 15 s with offline hub"
fi

# T37: ARCSD-CR receipt must still be written locally despite upload failure
HUB_RECEIPT=$(find "$HUB_ARC" -maxdepth 1 -name "arcsd-cr-*.json" | head -1)
if [[ -n "$HUB_RECEIPT" ]]; then
  ok "T37: ARCSD-CR receipt written locally even when hub upload failed"
else
  fail "T37: ARCSD-CR receipt written locally even when hub upload failed"
fi

# T38: output must contain the non-blocking warn message
if grep -q "Upload failed" "$HUB_OUTPUT" 2>/dev/null; then
  ok "T38: output contains 'Upload failed' warn (non-blocking) message"
else
  fail "T38: output contains 'Upload failed' warn (non-blocking) message"
fi

# ── 18. Verifier smoke test ───────────────────────────────────────────────────
# Locate verify-arcsd-receipt.sh alongside this test script.
VERIFY_SCRIPT="${SCRIPT_DIR}/verify-arcsd-receipt.sh"

if [[ ! -f "$VERIFY_SCRIPT" ]]; then
  fail "T39: verify-arcsd-receipt.sh exists at $VERIFY_SCRIPT"
  fail "T40: verifier exits 0 on fresh receipt (skipped — verifier not found)"
  fail "T41: verifier outputs VERIFICATION RESULT: PASS (skipped)"
  fail "T42: verifier exits non-zero on tampered receipt (skipped)"
  fail "T43: verifier outputs FAIL on tampered receipt (skipped)"
else
  ok "T39: verify-arcsd-receipt.sh exists at $VERIFY_SCRIPT"

  if [[ -n "$RECEIPT_FILE" ]]; then
    # T40: verifier exits 0 (PASS) on the freshly-issued receipt
    VERIFY_OUT="$TMPDIR_ROOT/verify-output.txt"
    VERIFY_RC=0
    bash "$VERIFY_SCRIPT" "$RECEIPT_FILE" 2>&1 | tee "$VERIFY_OUT" || VERIFY_RC=$?

    if [[ $VERIFY_RC -eq 0 ]]; then
      ok "T40: verifier exits 0 on fresh receipt"
    else
      fail "T40: verifier exits 0 on fresh receipt (exit code: $VERIFY_RC)"
    fi

    # T41: verifier output contains "VERIFICATION RESULT: PASS"
    if grep -q "VERIFICATION RESULT: PASS" "$VERIFY_OUT" 2>/dev/null; then
      ok "T41: verifier outputs 'VERIFICATION RESULT: PASS'"
    else
      fail "T41: verifier outputs 'VERIFICATION RESULT: PASS'"
      printf '       verifier output:\n' >&2
      tail -10 "$VERIFY_OUT" >&2 || true
    fi

    # T42/T43: tamper with arcamSeal and confirm verifier rejects it
    TAMPERED_RECEIPT="$TMPDIR_ROOT/tampered-arcsd-cr.json"
    if command -v python3 >/dev/null 2>&1; then
      python3 - "$RECEIPT_FILE" "$TAMPERED_RECEIPT" <<'PYEOF'
import json, sys
d = json.load(open(sys.argv[1]))
# Flip the last char of the seal to simulate tampering
seal = d.get("arcamSeal", "")
if seal:
    d["arcamSeal"] = seal[:-1] + ("0" if seal[-1] != "0" else "1")
json.dump(d, open(sys.argv[2], "w"), indent=2)
PYEOF
    else
      node - "$RECEIPT_FILE" "$TAMPERED_RECEIPT" <<'JSEOF'
const [,, src, dst] = process.argv;
const d = JSON.parse(require('fs').readFileSync(src,'utf8'));
const seal = d.arcamSeal ?? '';
if (seal) d.arcamSeal = seal.slice(0,-1) + (seal.slice(-1) !== '0' ? '0' : '1');
require('fs').writeFileSync(dst, JSON.stringify(d, null, 2));
JSEOF
    fi

    TAMPER_RC=0
    TAMPER_OUT="$TMPDIR_ROOT/tamper-verify-output.txt"
    bash "$VERIFY_SCRIPT" "$TAMPERED_RECEIPT" 2>&1 | tee "$TAMPER_OUT" || TAMPER_RC=$?

    if [[ $TAMPER_RC -ne 0 ]]; then
      ok "T42: verifier exits non-zero on tampered receipt"
    else
      fail "T42: verifier exits non-zero on tampered receipt (exit code was 0)"
    fi

    if grep -q "VERIFICATION RESULT: FAIL" "$TAMPER_OUT" 2>/dev/null; then
      ok "T43: verifier outputs 'VERIFICATION RESULT: FAIL' on tampered receipt"
    else
      fail "T43: verifier outputs 'VERIFICATION RESULT: FAIL' on tampered receipt"
    fi
  else
    for n in T40 T41 T42 T43; do
      fail "$n: (skipped — no receipt file found)"
    done
  fi
fi

# ══════════════════════════════════════════════════════════════════════════════
# SCENARIO 4 — psql exits non-zero (Postgres unreachable)
# Confirms: exit 0 (non-blocking), ARCSD-CR receipt produced, assuranceScore present
# ══════════════════════════════════════════════════════════════════════════════
echo
echo "=== Scenario 4: psql exits non-zero (Postgres unreachable) ==="
echo

TMPDIR_PG="$(mktemp -d)"
trap 'rm -rf "$TMPDIR_PG"' EXIT

GP_OFFLINE_PG="$TMPDIR_PG/opt/gp-offline"
GP_ARC_PG="$TMPDIR_PG/var/lib/gp-arc"
MOCK_BIN_PG="$TMPDIR_PG/mockbin"

mkdir -p "$GP_OFFLINE_PG" "$GP_ARC_PG" "$MOCK_BIN_PG"

# .env.offline
cat > "$GP_OFFLINE_PG/.env.offline" <<'EOF'
NODE_ARC_SECRET=arcs-pg-down-node-arc-secret
SESSION_SECRET=arcs-pg-down-test-secret
DATABASE_URL="postgresql://localhost:5432/gpdb"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

# Valid bundle hash so integrity passes cleanly
ENV_FILE_PG="$GP_OFFLINE_PG/.env.offline"
ENV_HASH_PG=$(sha256sum "$ENV_FILE_PG" | awk '{print $1}')
echo "${ENV_HASH_PG}  ${ENV_FILE_PG}" > "$GP_OFFLINE_PG/bundle-sha256.txt"

# Proof files (so proof score is populated)
mkdir -p "$GP_OFFLINE_PG/proofs"
cat > "$GP_OFFLINE_PG/proofs/arcs-smt-core.proof.json" <<'EOF'
{"name":"ARCS SMT arithmetic core","tool":"Z3","status":"PASS","claim":"arithmetic-core-machine-checked-by-SMT","ts":"2026-01-01T00:00:00Z"}
EOF

# Receipt dirs
mkdir -p "$GP_OFFLINE_PG/receipts" "$GP_ARC_PG/receipts"
echo '{"receiptId":"ARCEC-CR","gp":"GP-#1496"}' > "$GP_OFFLINE_PG/receipts/arcec-cr.json"

# Mock system commands (healthy services)
for cmd in systemctl pg_isready pgrep nginx; do
  cat > "$MOCK_BIN_PG/$cmd" <<'STUB'
#!/usr/bin/env bash
exit 0
STUB
  chmod +x "$MOCK_BIN_PG/$cmd"
done

cat > "$MOCK_BIN_PG/journalctl" <<'STUB'
#!/usr/bin/env bash
printf 'Jul 30 00:00:01 pi guardian-qs[1]: started\n'
STUB
chmod +x "$MOCK_BIN_PG/journalctl"

# KEY MOCK: psql exits non-zero to simulate Postgres being unreachable
cat > "$MOCK_BIN_PG/psql" <<'STUB'
#!/usr/bin/env bash
echo "psql: error: connection to server on socket \"/var/run/postgresql/.s.PGSQL.5432\" failed: No such file or directory" >&2
exit 2
STUB
chmod +x "$MOCK_BIN_PG/psql"

# Run certify-pi-node.sh with the pg-down environment
RUN_OUTPUT_PG="$TMPDIR_PG/certify-output-pg.txt"
RUN_RC_PG=0

env \
  PATH="$MOCK_BIN_PG:$PATH" \
  GP_OFFLINE_ROOT="$GP_OFFLINE_PG" \
  GP_ARC_ROOT="$GP_ARC_PG" \
  CERT_DIR="$GP_ARC_PG" \
  THRESHOLD="75" \
  bash "$CERTIFY_SCRIPT" 2>&1 | tee "$RUN_OUTPUT_PG" || RUN_RC_PG=$?

echo
echo "=== Scenario 4 exited with code $RUN_RC_PG ==="
echo

# T44: script must exit 0 even when psql is unavailable
if [[ $RUN_RC_PG -eq 0 ]]; then
  ok "T44: script exits 0 when psql exits non-zero (Postgres unreachable)"
else
  fail "T44: script exits 0 when psql exits non-zero (Postgres unreachable)"
  printf '       exit code was: %d\n' "$RUN_RC_PG" >&2
fi

# T45: ARCSD-CR receipt must still be produced
RECEIPT_FILE_PG=$(find "$GP_ARC_PG" -maxdepth 1 -name "arcsd-cr-*.json" | head -1)

if [[ -n "$RECEIPT_FILE_PG" ]]; then
  ok "T45: ARCSD-CR receipt produced despite Postgres being unreachable"

  assert_json_valid "T46: receipt is valid JSON (pg-down run)" "$RECEIPT_FILE_PG"

  # T47: assuranceScore must be present and numeric (pipeline ran to completion)
  SCORE_PG=""
  if command -v python3 >/dev/null 2>&1; then
    SCORE_PG=$(python3 -c "import json; d=json.load(open('$RECEIPT_FILE_PG')); print(d.get('assuranceScore',''))" 2>/dev/null || echo "")
  else
    SCORE_PG=$(node -e "const d=JSON.parse(require('fs').readFileSync('$RECEIPT_FILE_PG','utf8')); console.log(d.assuranceScore??'')" 2>/dev/null || echo "")
  fi
  assert_nonempty "T47: assuranceScore is populated when Postgres is unreachable" "$SCORE_PG"

  # T48: status must be CERTIFIED or CERTIFIED_WITH_WARNINGS (not empty / not error)
  STATUS_PG=$(python3 -c "import json; d=json.load(open('$RECEIPT_FILE_PG')); print(d.get('status',''))" 2>/dev/null \
              || node -e "const d=JSON.parse(require('fs').readFileSync('$RECEIPT_FILE_PG','utf8')); console.log(d.status??'')" 2>/dev/null \
              || echo "")
  if [[ "$STATUS_PG" == "CERTIFIED" || "$STATUS_PG" == "CERTIFIED_WITH_WARNINGS" ]]; then
    ok "T48: status is CERTIFIED or CERTIFIED_WITH_WARNINGS (got: $STATUS_PG)"
  else
    fail "T48: status is CERTIFIED or CERTIFIED_WITH_WARNINGS (got: $STATUS_PG)"
  fi
else
  fail "T45: ARCSD-CR receipt produced despite Postgres being unreachable"
  for n in T46 T47 T48; do
    fail "$n: (skipped — no receipt file found)"
  done
fi

# ══════════════════════════════════════════════════════════════════════════════
# SCENARIO 3 — Empty proofs/ directory (no *.proof.json files present)
# Confirms: exit 0 (non-blocking), valid receipt, assuranceScore present,
#           status is CERTIFIED or CERTIFIED_WITH_WARNINGS,
#           and the NOT_PRESENT_ON_NODE fallback is logged (PROOF_SCORE=60)
# ══════════════════════════════════════════════════════════════════════════════
echo
echo "=== Scenario 3: empty proofs/ directory (no proof files present) ==="
echo

TMPDIR_NOPROOF="$(mktemp -d)"
trap 'rm -rf "$TMPDIR_NOPROOF"' EXIT

GP_OFFLINE_NP="$TMPDIR_NOPROOF/opt/gp-offline"
GP_ARC_NP="$TMPDIR_NOPROOF/var/lib/gp-arc"
MOCK_BIN_NP="$TMPDIR_NOPROOF/mockbin"

mkdir -p "$GP_OFFLINE_NP" "$GP_ARC_NP" "$MOCK_BIN_NP"

# .env.offline
cat > "$GP_OFFLINE_NP/.env.offline" <<'EOF'
NODE_ARC_SECRET=arcs-noproof-node-arc-secret
SESSION_SECRET=arcs-noproof-test-secret
DATABASE_URL="postgresql://localhost:5432/gpdb"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

# Valid hash for bundle-sha256.txt so integrity passes cleanly
ENV_NP="$GP_OFFLINE_NP/.env.offline"
ENV_HASH_NP=$(sha256sum "$ENV_NP" | awk '{print $1}')
echo "${ENV_HASH_NP}  ${ENV_NP}" > "$GP_OFFLINE_NP/bundle-sha256.txt"

# Empty proofs/ directory — no *.proof.json files
mkdir -p "$GP_OFFLINE_NP/proofs"

# Receipt dirs so RECEIPT_COUNT > 0
mkdir -p "$GP_OFFLINE_NP/receipts" "$GP_ARC_NP/receipts"
echo '{"receiptId":"ARCEC-CR","gp":"GP-#1496"}' > "$GP_OFFLINE_NP/receipts/arcec-cr.json"

# Mock system commands (same pattern as Scenario 1/2)
for cmd in systemctl pg_isready pgrep nginx; do
  cat > "$MOCK_BIN_NP/$cmd" <<'STUB'
#!/usr/bin/env bash
exit 0
STUB
  chmod +x "$MOCK_BIN_NP/$cmd"
done

cat > "$MOCK_BIN_NP/journalctl" <<'STUB'
#!/usr/bin/env bash
printf 'Jul 30 00:00:01 pi guardian-qs[1]: started\n'
STUB
chmod +x "$MOCK_BIN_NP/journalctl"

cat > "$MOCK_BIN_NP/psql" <<'STUB'
#!/usr/bin/env bash
echo "10"
STUB
chmod +x "$MOCK_BIN_NP/psql"

# Run certify-pi-node.sh with no proof files
RUN_OUTPUT_NP="$TMPDIR_NOPROOF/certify-output-noproof.txt"
RUN_RC_NP=0

env \
  PATH="$MOCK_BIN_NP:$PATH" \
  GP_OFFLINE_ROOT="$GP_OFFLINE_NP" \
  GP_ARC_ROOT="$GP_ARC_NP" \
  CERT_DIR="$GP_ARC_NP" \
  THRESHOLD="75" \
  bash "$CERTIFY_SCRIPT" 2>&1 | tee "$RUN_OUTPUT_NP" || RUN_RC_NP=$?

echo
echo "=== Scenario 3 exited with code $RUN_RC_NP ==="
echo

# T49: script must exit 0 even with no proof files
if [[ $RUN_RC_NP -eq 0 ]]; then
  ok "T49: script exits 0 when proofs/ directory is empty (non-blocking)"
else
  fail "T49: script exits 0 when proofs/ directory is empty (non-blocking)"
  printf '       exit code was: %d\n' "$RUN_RC_NP" >&2
fi

# T50: Phase 3 must emit the NOT_PRESENT_ON_NODE fallback log line
if grep -q "NOT_PRESENT_ON_NODE" "$RUN_OUTPUT_NP" 2>/dev/null || \
   grep -q "proofs optional" "$RUN_OUTPUT_NP" 2>/dev/null; then
  ok "T50: Phase 3 logs NOT_PRESENT_ON_NODE / proofs-optional fallback"
else
  fail "T50: Phase 3 logs NOT_PRESENT_ON_NODE / proofs-optional fallback"
fi

# T51: ARCSD-CR receipt must still be produced
RECEIPT_FILE_NP=$(find "$GP_ARC_NP" -maxdepth 1 -name "arcsd-cr-*.json" | head -1)

if [[ -n "$RECEIPT_FILE_NP" ]]; then
  ok "T51: ARCSD-CR receipt produced despite empty proofs/ directory"

  assert_json_valid "T52: receipt is valid JSON (no-proof run)" "$RECEIPT_FILE_NP"

  # T53: assuranceScore must be present
  assert_json_field_nonempty "T53: assuranceScore present in receipt" \
                             "$RECEIPT_FILE_NP" "assuranceScore"

  # T54: status must be CERTIFIED or CERTIFIED_WITH_WARNINGS
  STATUS_NP=$(python3 -c "import json; d=json.load(open('$RECEIPT_FILE_NP')); print(d.get('status',''))" 2>/dev/null \
              || node -e "const d=JSON.parse(require('fs').readFileSync('$RECEIPT_FILE_NP','utf8')); console.log(d.status??'')" 2>/dev/null \
              || echo "")
  if [[ "$STATUS_NP" == "CERTIFIED" || "$STATUS_NP" == "CERTIFIED_WITH_WARNINGS" ]]; then
    ok "T54: status is CERTIFIED or CERTIFIED_WITH_WARNINGS (got: $STATUS_NP)"
  else
    fail "T54: status is CERTIFIED or CERTIFIED_WITH_WARNINGS (got: $STATUS_NP)"
  fi

  # T55: proof score of 60 (fallback) should not block certification —
  #      verify the composite assuranceScore is still a positive integer
  SCORE_NP=$(python3 -c "import json; d=json.load(open('$RECEIPT_FILE_NP')); print(int(d.get('assuranceScore',0)))" 2>/dev/null \
             || node -e "const d=JSON.parse(require('fs').readFileSync('$RECEIPT_FILE_NP','utf8')); console.log(d.assuranceScore??0)" 2>/dev/null \
             || echo "0")
  if [[ "$SCORE_NP" -gt 0 ]] 2>/dev/null; then
    ok "T55: assuranceScore > 0 confirming 60% proof fallback did not zero out composite"
  else
    fail "T55: assuranceScore > 0 confirming 60% proof fallback did not zero out composite"
  fi
else
  fail "T51: ARCSD-CR receipt produced despite empty proofs/ directory"
  for n in T52 T53 T54 T55; do
    fail "$n: (skipped — no receipt file found)"
  done
fi

# ══════════════════════════════════════════════════════════════════════════════
# SCENARIO LEGACY — .env.offline without ARC_SIGNING_SECRET (upgrade regression)
#
# Confirms: a legacy install that predates ARC_SIGNING_SECRET can still
#   1. Run all 7 certification phases to completion (exit 0)
#   2. Produce a local ARCSD-CR receipt file
#   3. Skip the Hub upload and emit the documented warning
#
# This covers the _load_key() || true fix: without it, grep exits 1 on absent
# keys and set -euo pipefail kills the script before any certification phase.
# ══════════════════════════════════════════════════════════════════════════════
echo
echo "=== LEGACY: .env.offline without ARC_SIGNING_SECRET (upgrade regression) ==="
echo

TMPDIR_LEG="$(mktemp -d)"
trap 'rm -rf "$TMPDIR_LEG"' EXIT

GP_OFFLINE_LEG="$TMPDIR_LEG/opt/gp-offline"
GP_ARC_LEG="$TMPDIR_LEG/var/lib/gp-arc"
MOCK_BIN_LEG="$TMPDIR_LEG/mockbin"

mkdir -p "$GP_OFFLINE_LEG" "$GP_ARC_LEG" "$MOCK_BIN_LEG"

# .env.offline does NOT contain ARC_SIGNING_SECRET (simulates a pre-upgrade install)
cat > "$GP_OFFLINE_LEG/.env.offline" <<'EOF'
SESSION_SECRET=arcs-legacy-session-secret-no-arc-key
DATABASE_URL="postgresql://localhost:5432/gpdb"
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

ENV_FILE_LEG="$GP_OFFLINE_LEG/.env.offline"
ENV_HASH_LEG=$(sha256sum "$ENV_FILE_LEG" | awk '{print $1}')
echo "${ENV_HASH_LEG}  ${ENV_FILE_LEG}" > "$GP_OFFLINE_LEG/bundle-sha256.txt"

mkdir -p "$GP_OFFLINE_LEG/proofs"
cat > "$GP_OFFLINE_LEG/proofs/arcs-smt-core.proof.json" <<'EOF'
{"name":"ARCS SMT arithmetic core","tool":"Z3","status":"PASS","claim":"arithmetic-core-machine-checked-by-SMT","ts":"2026-01-01T00:00:00Z"}
EOF

mkdir -p "$GP_OFFLINE_LEG/receipts" "$GP_ARC_LEG/receipts"
echo '{"receiptId":"ARCEC-CR","gp":"GP-#1496"}' > "$GP_OFFLINE_LEG/receipts/arcec-cr.json"

for cmd in systemctl pg_isready pgrep nginx; do
  printf '#!/usr/bin/env bash\nexit 0\n' > "$MOCK_BIN_LEG/$cmd"
  chmod +x "$MOCK_BIN_LEG/$cmd"
done
printf '#!/usr/bin/env bash\nprintf "Jul 30 00:00:01 pi guardian-qs[1]: started\\n"\n' \
  > "$MOCK_BIN_LEG/journalctl"
chmod +x "$MOCK_BIN_LEG/journalctl"
printf '#!/usr/bin/env bash\necho "10"\n' > "$MOCK_BIN_LEG/psql"
chmod +x "$MOCK_BIN_LEG/psql"

# Run without --hub-url so hub-upload section is skipped cleanly
LEG_OUTPUT="$TMPDIR_LEG/certify-output-legacy.txt"
LEG_RC=0
env \
  PATH="$MOCK_BIN_LEG:$PATH" \
  GP_OFFLINE_ROOT="$GP_OFFLINE_LEG" \
  GP_ARC_ROOT="$GP_ARC_LEG" \
  CERT_DIR="$GP_ARC_LEG" \
  THRESHOLD="75" \
  bash "$CERTIFY_SCRIPT" 2>&1 | tee "$LEG_OUTPUT" || LEG_RC=$?

echo "=== LEGACY exited with code $LEG_RC ==="

# TL1: script must exit 0 (absent key must not abort the run)
if [[ $LEG_RC -eq 0 ]]; then
  ok "TL1: script exits 0 on legacy .env.offline without ARC_SIGNING_SECRET"
else
  fail "TL1: script exits 0 on legacy .env.offline without ARC_SIGNING_SECRET (got $LEG_RC)"
fi

# TL2: ARCSD-CR receipt must be written despite the absent key
LEG_RECEIPT=$(find "$GP_ARC_LEG" -maxdepth 1 -name "arcsd-cr-*.json" | head -1)
if [[ -n "$LEG_RECEIPT" ]]; then
  ok "TL2: ARCSD-CR receipt written even when ARC_SIGNING_SECRET absent"
else
  fail "TL2: ARCSD-CR receipt written even when ARC_SIGNING_SECRET absent"
fi

# TL3: all 7 phase banners present (certification ran to completion)
if grep -q "CERTIFICATION COMPLETE" "$LEG_OUTPUT" 2>/dev/null; then
  ok "TL3: 'CERTIFICATION COMPLETE' banner present (all phases ran)"
else
  fail "TL3: 'CERTIFICATION COMPLETE' banner present (all phases ran)"
fi

# Now run WITH --hub-url to prove the script skips upload with a warning and
# does NOT exit non-zero when ARC_SIGNING_SECRET is absent.
DEAD_PORT_LEG=$(( (RANDOM % 10000) + 40000 ))
GP_ARC_LEG2="$TMPDIR_LEG/var/lib/gp-arc-hub"
mkdir -p "$GP_ARC_LEG2"

LEG2_OUTPUT="$TMPDIR_LEG/certify-output-legacy-hub.txt"
LEG2_RC=0
env \
  PATH="$MOCK_BIN_LEG:$PATH" \
  GP_OFFLINE_ROOT="$GP_OFFLINE_LEG" \
  GP_ARC_ROOT="$GP_ARC_LEG2" \
  CERT_DIR="$GP_ARC_LEG2" \
  THRESHOLD="75" \
  bash "$CERTIFY_SCRIPT" "--hub-url=http://127.0.0.1:${DEAD_PORT_LEG}" \
  2>&1 | tee "$LEG2_OUTPUT" || LEG2_RC=$?

# TL4: script exits 0 even when hub-url given but ARC_SIGNING_SECRET absent
if [[ $LEG2_RC -eq 0 ]]; then
  ok "TL4: script exits 0 when hub-url set but ARC_SIGNING_SECRET absent (skip-and-warn)"
else
  fail "TL4: script exits 0 when hub-url set but ARC_SIGNING_SECRET absent (got $LEG2_RC)"
fi

# TL5: warning message about NODE_ARC_SECRET must appear
if grep -q "NODE_ARC_SECRET" "$LEG2_OUTPUT" 2>/dev/null; then
  ok "TL5: output warns about missing NODE_ARC_SECRET"
else
  fail "TL5: output warns about missing NODE_ARC_SECRET"
fi

# ══════════════════════════════════════════════════════════════════════════════
# SCENARIO TI — Fresh-install integration: installer secret → certifier HMAC
#
# Proves the full lifecycle that install-mac-hub.sh enables:
#   1. .env.offline contains NODE_ARC_SECRET (simulating installer fresh output)
#   2. certify-pi-node.sh reads NODE_ARC_SECRET from .env.offline
#   3. HMAC in Hub upload matches independent recomputation using NODE_ARC_SECRET
#   4. Therefore a Hub with the same secret (enrolled by the installer's step 6c
#      psql INSERT) would verify and accept the cert
#
# This proves installer → DB enrollment → certifier → Hub verification is
# end-to-end consistent.
# ══════════════════════════════════════════════════════════════════════════════
echo
echo "=== INSTALL FLOW: fresh .env.offline (installer-generated secret) → certifier HMAC ==="
echo

TI_SECRET="ti-fresh-install-arc-secret-abc123"
TMPDIR_TI="$(mktemp -d)"
trap 'rm -rf "$TMPDIR_TI"' EXIT

GP_OFFLINE_TI="$TMPDIR_TI/opt/gp-offline"
GP_ARC_TI="$TMPDIR_TI/var/lib/gp-arc"
MOCK_BIN_TI="$TMPDIR_TI/mockbin"
TI_BODY_FILE="$TMPDIR_TI/hub-upload-body.json"

mkdir -p "$GP_OFFLINE_TI" "$GP_ARC_TI" "$MOCK_BIN_TI"

# .env.offline simulating fresh installer output (install-mac-hub.sh step 5)
cat > "$GP_OFFLINE_TI/.env.offline" <<EOF
SESSION_SECRET=ti-session-secret
DATABASE_URL="postgresql://localhost:5432/gpdb"
NODE_ARC_SECRET=${TI_SECRET}
AI_PROVIDER_DEFAULT=local
PORT=8080
EOF

ENV_FILE_TI="$GP_OFFLINE_TI/.env.offline"
ENV_HASH_TI=$(sha256sum "$ENV_FILE_TI" | awk '{print $1}')
echo "${ENV_HASH_TI}  ${ENV_FILE_TI}" > "$GP_OFFLINE_TI/bundle-sha256.txt"

mkdir -p "$GP_OFFLINE_TI/proofs" "$GP_OFFLINE_TI/receipts" "$GP_ARC_TI/receipts"
cat > "$GP_OFFLINE_TI/proofs/arcs-smt-core.proof.json" <<'EOF'
{"name":"ARCS SMT arithmetic core","tool":"Z3","status":"PASS","claim":"arithmetic-core-machine-checked-by-SMT","ts":"2026-01-01T00:00:00Z"}
EOF
echo '{"receiptId":"ARCEC-CR","gp":"GP-#1496"}' > "$GP_OFFLINE_TI/receipts/arcec-cr.json"

for cmd in systemctl pg_isready pgrep nginx; do
  printf '#!/usr/bin/env bash\nexit 0\n' > "$MOCK_BIN_TI/$cmd"
  chmod +x "$MOCK_BIN_TI/$cmd"
done
printf '#!/usr/bin/env bash\nprintf "Jul 30 00:00:01 pi guardian-qs[1]: started\\n"\n' \
  > "$MOCK_BIN_TI/journalctl"
chmod +x "$MOCK_BIN_TI/journalctl"
printf '#!/usr/bin/env bash\necho "10"\n' > "$MOCK_BIN_TI/psql"
chmod +x "$MOCK_BIN_TI/psql"

# Mock curl: reads stdin (the UPLOAD_JSON piped via -d @-) and saves to file.
# certify-pi-node.sh calls: echo "${UPLOAD_JSON}" | curl -sf ... -d @- >/dev/null 2>&1
# stdin IS the upload JSON; stdout is discarded by the certifier.
cat > "$MOCK_BIN_TI/curl" <<CURLEOF
#!/usr/bin/env bash
# stdin is the UPLOAD_JSON from certify-pi-node.sh's -d @- argument
cat > "${TI_BODY_FILE}"
echo '{"ok":true,"hubVerified":true}'
exit 0
CURLEOF
chmod +x "$MOCK_BIN_TI/curl"

TI_HUB_URL="http://127.0.0.1:18500"   # arbitrary — curl is fully mocked
TI_OUTPUT="$TMPDIR_TI/certify-output-ti.txt"
TI_RC=0
env \
  PATH="$MOCK_BIN_TI:$PATH" \
  GP_OFFLINE_ROOT="$GP_OFFLINE_TI" \
  GP_ARC_ROOT="$GP_ARC_TI" \
  CERT_DIR="$GP_ARC_TI" \
  THRESHOLD="75" \
  bash "$CERTIFY_SCRIPT" "--hub-url=${TI_HUB_URL}" 2>&1 | tee "$TI_OUTPUT" || TI_RC=$?

echo "=== INSTALL FLOW exited with code $TI_RC ==="

# TI1: certifier must exit 0 on a fresh .env.offline with NODE_ARC_SECRET
if [[ $TI_RC -eq 0 ]]; then
  ok "TI1: certifier exits 0 on fresh .env.offline with installer-generated NODE_ARC_SECRET"
else
  fail "TI1: certifier exits 0 on fresh .env.offline with installer-generated NODE_ARC_SECRET (got $TI_RC)"
fi

# TI2: ARCSD-CR receipt must be produced
TI_RECEIPT=$(find "$GP_ARC_TI" -maxdepth 1 -name "arcsd-cr-*.json" | head -1)
if [[ -n "$TI_RECEIPT" ]]; then
  ok "TI2: ARCSD-CR receipt produced on fresh-install .env.offline"
else
  fail "TI2: ARCSD-CR receipt produced on fresh-install .env.offline"
fi

# TI3: HMAC in Hub upload must match recomputation using the same NODE_ARC_SECRET
# that install-mac-hub.sh would have enrolled in wup_node_states.arc_hmac_secret.
# This proves the full lifecycle: installer generates secret → DB enrolled →
# certifier reads it → Hub verifies against stored DB value → cert accepted.
if [[ -f "$TI_BODY_FILE" ]]; then
  _jq() {
    python3 -c "import json,sys; d=json.load(open(sys.argv[1])); print(d.get(sys.argv[2],''))" \
      "$TI_BODY_FILE" "$1" 2>/dev/null \
    || node -e "const d=JSON.parse(require('fs').readFileSync('${TI_BODY_FILE}','utf8')); console.log(d['$1']??'')" 2>/dev/null \
    || echo ""
  }

  TI_CAPTURED_HMAC=$(_jq hmacSig)
  TI_SAFE_NODE=$(_jq node)          # SAFE_NODE_ID in certify-pi-node.sh
  TI_STATUS_UP=$(_jq status)
  TI_SCORE_UP=$(python3 -c "import json; print(int(json.load(open('${TI_BODY_FILE}')).get('assuranceScore',0)))" 2>/dev/null \
                || node -e "const d=JSON.parse(require('fs').readFileSync('${TI_BODY_FILE}','utf8')); console.log(d.assuranceScore??0)" 2>/dev/null \
                || echo "0")
  TI_CERT_AT=$(_jq certifiedAt)

  if [[ -n "$TI_CAPTURED_HMAC" && -n "$TI_SAFE_NODE" && -n "$TI_CERT_AT" ]]; then
    # Recompute canonical using the same formula as certify-pi-node.sh Phase 7:
    # CANONICAL="${SAFE_NODE_ID}:${CERT_STATUS}:${ASSURANCE_SCORE}:${CERT_ISSUED_AT}"
    TI_CANONICAL="${TI_SAFE_NODE}:${TI_STATUS_UP}:${TI_SCORE_UP}:${TI_CERT_AT}"
    TI_EXPECTED=$(printf '%s' "${TI_CANONICAL}" | openssl dgst -sha256 -hmac "${TI_SECRET}" | awk '{print $2}')

    if [[ "$TI_CAPTURED_HMAC" == "$TI_EXPECTED" ]]; then
      ok "TI3: Hub upload HMAC matches recomputed HMAC — installer secret → certifier HMAC → Hub verification consistent"
    else
      fail "TI3: HMAC mismatch — installer secret does not match certifier's upload HMAC"
      printf '       captured HMAC : %s\n' "$TI_CAPTURED_HMAC" >&2
      printf '       expected HMAC : %s\n' "$TI_EXPECTED" >&2
      printf '       canonical     : %s\n' "$TI_CANONICAL" >&2
    fi
  else
    fail "TI3: could not extract HMAC or canonical fields from Hub upload body"
    printf '       body file: %s (exists: %s)\n' "$TI_BODY_FILE" "$(test -f "$TI_BODY_FILE" && echo yes || echo no)" >&2
  fi
else
  fail "TI3: Hub upload body not captured — curl mock may not have been invoked"
fi

# ── Summary ───────────────────────────────────────────────────────────────────
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
[[ $FAIL -gt 0 ]] && exit 1
exit 0
