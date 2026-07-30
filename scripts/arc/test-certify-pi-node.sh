#!/usr/bin/env bash
# ============================================================================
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
# ============================================================================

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

# ── 1. Create .env.offline with SESSION_SECRET ───────────────────────────────
cat > "$GP_OFFLINE/.env.offline" <<'EOF'
SESSION_SECRET=arcs-test-secret-abc123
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

# ── Summary ───────────────────────────────────────────────────────────────────
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
[[ $FAIL -gt 0 ]] && exit 1
exit 0
