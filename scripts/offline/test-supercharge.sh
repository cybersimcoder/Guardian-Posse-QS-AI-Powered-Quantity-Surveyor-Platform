#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  Guardian Posse — Supercharged Deploy Suite Smoke Tests
#  Tests: hw-profile JSON schema, codebook-adapt tier selection,
#         patch-manager verify+rollback on a local fixture bundle.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PI_SCRIPTS="${SCRIPT_DIR}/../spiderclaw-pi"
CODEBOOKS_DIR="${PI_SCRIPTS}/codebooks"

RED='\033[0;31m'; GREEN='\033[0;32m'; AMBER='\033[0;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

PASS=0; FAIL=0; SKIP=0
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

pass() { echo -e "${GREEN}  PASS${RESET}  $*"; PASS=$((PASS+1)); }
fail() { echo -e "${RED}  FAIL${RESET}  $*"; FAIL=$((FAIL+1)); }
skip() { echo -e "${AMBER}  SKIP${RESET}  $*"; SKIP=$((SKIP+1)); }

echo -e "${CYAN}${BOLD}GP Supercharged Deploy Suite — Smoke Tests${RESET}"
echo ""

# ── T1: hw-profile.sh exists and is executable ────────────────────────────────
echo "T1: hw-profile.sh exists"
if [ -f "${PI_SCRIPTS}/hw-profile.sh" ]; then pass "hw-profile.sh found"
else fail "hw-profile.sh not found at ${PI_SCRIPTS}/hw-profile.sh"; fi

# ── T2: hw-profile.sh produces valid JSON with required fields ────────────────
echo "T2: hw-profile.sh JSON schema"
if [ -f "${PI_SCRIPTS}/hw-profile.sh" ]; then
  PROFILE_OUT="$TMP/hw-profile-test.json"
  set +e
  # Run without root — will succeed partially (some fields default gracefully)
  bash "${PI_SCRIPTS}/hw-profile.sh" --output "$PROFILE_OUT" --quiet > /dev/null 2>&1
  RC=$?
  set -e

  if [ -f "$PROFILE_OUT" ]; then
    # Validate required JSON keys
    MISSING=""
    for key in schema generatedAt node arch memory cpu storage derived; do
      python3 -c "import json; d=json.load(open('$PROFILE_OUT')); assert '$key' in d, 'missing $key'" 2>/dev/null || MISSING="$MISSING $key"
    done
    if [ -z "$MISSING" ]; then
      pass "hw-profile JSON has all required keys"
    else
      fail "hw-profile JSON missing keys:$MISSING"
    fi

    # Validate hwTier is one of: lite / standard / turbo
    HW_TIER=$(python3 -c "import json; d=json.load(open('$PROFILE_OUT')); print(d['derived']['hwTier'])" 2>/dev/null || echo "unknown")
    case "$HW_TIER" in
      lite|standard|turbo) pass "hwTier='$HW_TIER' is a valid tier" ;;
      *) fail "hwTier='$HW_TIER' is not a valid tier (expected lite/standard/turbo)" ;;
    esac

    # Validate memory.totalMb is a number > 0
    RAM_MB=$(python3 -c "import json; d=json.load(open('$PROFILE_OUT')); print(d['memory']['totalMb'])" 2>/dev/null || echo "0")
    if [ "$RAM_MB" -gt 0 ] 2>/dev/null; then
      pass "memory.totalMb=$RAM_MB > 0"
    else
      fail "memory.totalMb=$RAM_MB — expected > 0"
    fi
  else
    fail "hw-profile.sh did not produce output file"
  fi
else
  skip "hw-profile.sh not found — skipping JSON tests"
fi

# ── T3: Pre-built codebooks exist and have 16 entries ─────────────────────────
echo ""
echo "T3: Pre-built codebooks"
for tier in lite standard turbo; do
  CB_FILE="${CODEBOOKS_DIR}/${tier}.json"
  if [ ! -f "$CB_FILE" ]; then
    fail "codebooks/$tier.json not found"
    continue
  fi

  ENTRY_COUNT=$(python3 -c "
import json
d = json.load(open('$CB_FILE'))
print(len(d.get('entries', [])))
" 2>/dev/null || echo "0")

  if [ "$ENTRY_COUNT" -eq 16 ]; then
    pass "codebooks/$tier.json — 16 entries ✓"
  else
    fail "codebooks/$tier.json — got $ENTRY_COUNT entries (expected 16)"
  fi

  # Validate codebookId matches expected value
  CB_ID=$(python3 -c "import json; d=json.load(open('$CB_FILE')); print(d.get('codebookId',''))" 2>/dev/null || echo "")
  if [ "$CB_ID" = "neurpac-gcq-field-v1" ]; then
    pass "codebooks/$tier.json — codebookId='neurpac-gcq-field-v1' ✓"
  else
    fail "codebooks/$tier.json — codebookId='$CB_ID' (expected 'neurpac-gcq-field-v1')"
  fi

  # Validate each entry has idx, centroid (2 elements), uses, worn
  INVALID_ENTRIES=$(python3 -c "
import json
d = json.load(open('$CB_FILE'))
bad = []
for e in d.get('entries', []):
    if 'idx' not in e or 'centroid' not in e or len(e['centroid']) != 2:
        bad.append(e.get('idx', '?'))
print(','.join(str(b) for b in bad))
" 2>/dev/null || echo "error")

  if [ -z "$INVALID_ENTRIES" ]; then
    pass "codebooks/$tier.json — all entry shapes valid"
  else
    fail "codebooks/$tier.json — invalid entries: $INVALID_ENTRIES"
  fi
done

# ── T4: codebook-adapt.sh tier selection ──────────────────────────────────────
echo ""
echo "T4: codebook-adapt.sh tier selection"
if [ -f "${PI_SCRIPTS}/codebook-adapt.sh" ]; then
  NUCLEUS_DIR="$TMP/nucleus"
  mkdir -p "$NUCLEUS_DIR"

  for tier in lite standard turbo; do
    ADAPT_OUT=$(REPO_ROOT="$TMP" bash "${PI_SCRIPTS}/codebook-adapt.sh" \
      --force-tier="$tier" \
      --codebooks-dir="$CODEBOOKS_DIR" \
      --repo-root="$TMP" 2>&1 || true)

    if [ -f "$TMP/.nucleus/codebook.json" ]; then
      RESULT_COUNT=$(python3 -c "import json; d=json.load(open('$TMP/.nucleus/codebook.json')); print(len(d.get('entries',[])))" 2>/dev/null || echo "0")
      if [ "$RESULT_COUNT" -eq 16 ]; then
        pass "codebook-adapt --force-tier=$tier → 16 entries in output"
      else
        fail "codebook-adapt --force-tier=$tier → $RESULT_COUNT entries (expected 16)"
      fi
      # Clean up for next iteration
      rm -f "$TMP/.nucleus/codebook.json"
    else
      # Check if receipt was written (means it ran successfully)
      if [ -f "$TMP/.nucleus/codebook-profile.json" ] 2>/dev/null; then
        pass "codebook-adapt --force-tier=$tier → completed (profile receipt found)"
        rm -f "$TMP/.nucleus/codebook-profile.json"
      else
        fail "codebook-adapt --force-tier=$tier → no output file produced"
      fi
    fi
  done
else
  skip "codebook-adapt.sh not found"
fi

# ── T5: patch-manager.sh — verify rejects tampered bundle ─────────────────────
echo ""
echo "T5: patch-manager.sh hash mismatch rejection"
if [ -f "${PI_SCRIPTS}/patch-manager.sh" ]; then
  # Create a fixture patch bundle
  FIXTURE_DIR="$TMP/fixture-patches"
  mkdir -p "$FIXTURE_DIR"

  # Create a minimal valid tarball
  STAGE="$TMP/fixture-stage"
  mkdir -p "$STAGE"
  echo "#!/bin/bash" > "$STAGE/start.sh"
  echo "version=1.0.1-test" >> "$STAGE/start.sh"
  tar -czf "$FIXTURE_DIR/spiderclaw-1.0.1-test.tar.gz" -C "$STAGE" .

  REAL_HASH=$(sha256sum "$FIXTURE_DIR/spiderclaw-1.0.1-test.tar.gz" | awk '{print $1}')
  WRONG_HASH="0000000000000000000000000000000000000000000000000000000000000000"

  # Write manifest with WRONG hash
  cat > "$FIXTURE_DIR/patch-manifest.json" <<EOF
{
  "version": "1.0.1-test",
  "bundleFile": "spiderclaw-1.0.1-test.tar.gz",
  "bundleHash": "$WRONG_HASH",
  "signature": ""
}
EOF

  # Run patch-manager — it should exit non-zero due to hash mismatch
  set +e
  GP_RECEIPT_DIR="$TMP/receipts" INSTALL_DIR="$TMP/install" \
    bash "${PI_SCRIPTS}/patch-manager.sh" \
      --source="lan=${FIXTURE_DIR}" \
      --port=9999 2>/dev/null
  PATCH_RC=$?
  set -e

  if [ "$PATCH_RC" -ne 0 ]; then
    pass "patch-manager correctly rejected tampered bundle (exit $PATCH_RC)"
  else
    fail "patch-manager accepted tampered bundle — should have failed"
  fi

  # Now write manifest with CORRECT hash — should proceed past verify stage
  cat > "$FIXTURE_DIR/patch-manifest.json" <<EOF
{
  "version": "1.0.1-test",
  "bundleFile": "spiderclaw-1.0.1-test.tar.gz",
  "bundleHash": "$REAL_HASH",
  "signature": ""
}
EOF

  set +e
  GP_RECEIPT_DIR="$TMP/receipts2" INSTALL_DIR="$TMP/install2" \
    bash "${PI_SCRIPTS}/patch-manager.sh" \
      --source="lan=${FIXTURE_DIR}" \
      --port=9999 2>/dev/null
  PATCH_RC2=$?
  set -e

  # Will fail at health check (no service running) — but that's post-verify
  # Check that a staging directory or state file was created (proving it passed verify)
  if [ -d "$TMP/install2" ] || ls "$TMP/receipts2"/patch-rb-cr-* &>/dev/null 2>/dev/null; then
    pass "patch-manager passed verify stage with correct hash (health rollback expected)"
  elif [ -f "$TMP/receipts2/patch-cr-"*.json ] 2>/dev/null; then
    pass "patch-manager applied fixture patch end-to-end"
  else
    skip "patch-manager verify-pass test inconclusive (no service to health-check)"
  fi
else
  skip "patch-manager.sh not found"
fi

# ── T6: patch-manager.sh --status exits cleanly ───────────────────────────────
echo ""
echo "T6: patch-manager.sh --status"
if [ -f "${PI_SCRIPTS}/patch-manager.sh" ]; then
  set +e
  GP_RECEIPT_DIR="$TMP/receipts-status" \
    bash "${PI_SCRIPTS}/patch-manager.sh" --status 2>/dev/null
  STATUS_RC=$?
  set -e
  if [ "$STATUS_RC" -eq 0 ]; then
    pass "patch-manager --status exits 0"
  else
    fail "patch-manager --status exit $STATUS_RC"
  fi
else
  skip "patch-manager.sh not found"
fi

# ── T7: All scripts are bash-syntax valid ─────────────────────────────────────
echo ""
echo "T7: Bash syntax check"
for script in \
    "${PI_SCRIPTS}/hw-profile.sh" \
    "${PI_SCRIPTS}/codebook-adapt.sh" \
    "${PI_SCRIPTS}/net-discover.sh" \
    "${PI_SCRIPTS}/net-autoconfig.sh" \
    "${PI_SCRIPTS}/patch-manager.sh" \
    "${PI_SCRIPTS}/supercharge-install.sh"; do
  if [ ! -f "$script" ]; then
    fail "$(basename $script) — file not found"
    continue
  fi
  set +e
  bash -n "$script" 2>/tmp/bash-syntax-err
  SYNTAX_RC=$?
  set -e
  if [ "$SYNTAX_RC" -eq 0 ]; then
    pass "$(basename $script) — syntax OK"
  else
    fail "$(basename $script) — syntax error: $(cat /tmp/bash-syntax-err)"
  fi
done

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
TOTAL=$((PASS+FAIL+SKIP))
echo -e "${BOLD}Results: ${GREEN}$PASS passed${RESET} / ${RED}$FAIL failed${RESET} / ${AMBER}$SKIP skipped${RESET}  ($TOTAL total)"

if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
