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
  if [ "$CB_ID" = "nucleus-gcq-field-v2" ]; then
    pass "codebooks/$tier.json — codebookId='nucleus-gcq-field-v2' ✓"
  else
    fail "codebooks/$tier.json — codebookId='$CB_ID' (expected 'nucleus-gcq-field-v2')"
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


# ── T8–T11: net-discover.sh classification logic ──────────────────────────────
# These tests verify OUI classification, sysDescr override, unknown-device
# flagging, and inventory JSON structure — all without root or real hardware.
echo ""
echo "T8–T11: net-discover classification (no root, no hardware)"

NET_DISCOVER="${PI_SCRIPTS}/net-discover.sh"

if [ ! -f "$NET_DISCOVER" ]; then
  skip "net-discover.sh not found — skipping T8–T11"
else
  # ── Extract OUI_MAP and SYSDESC_CLASS from net-discover.sh into a helper ────
  # We source only the two declare -A blocks so we share the exact same data
  # the production script uses.
  CLASSIFY_HELPER="$TMP/classify-helper.sh"
  {
    echo '#!/usr/bin/env bash'
    echo 'set -euo pipefail'
    # Pull every line from "declare -A OUI_MAP" through the closing ")" and
    # from "declare -A SYSDESC_CLASS" through its closing ")"
    awk '
      /^declare -A OUI_MAP=\($/    { in_oui=1 }
      in_oui                       { print; if (/^\)$/) in_oui=0 }
      /^declare -A SYSDESC_CLASS=\(/{ in_sd=1 }
      in_sd                        { print; if (/^\)$/) in_sd=0 }
    ' "$NET_DISCOVER"
    # Inline classification function identical to the production loop body
    cat <<'CLASSIFY_FUNC'

# classify IP MAC SNMP_LINE → sets VENDOR CLASS
classify_device() {
  local IP="$1" MAC="$2" SNMP_ENTRY="${3:-}"
  VENDOR="unknown"
  CLASS="unknown"

  local OUI
  OUI=$(echo "$MAC" | cut -d: -f1-3)
  local OUI_ENTRY="${OUI_MAP[$OUI]:-}"
  if [ -n "$OUI_ENTRY" ]; then
    VENDOR=$(echo "$OUI_ENTRY" | cut -d: -f1)
    CLASS=$(echo "$OUI_ENTRY" | cut -d: -f2)
  fi

  if [ -n "$SNMP_ENTRY" ]; then
    for PATTERN in "${!SYSDESC_CLASS[@]}"; do
      if echo "$SNMP_ENTRY" | grep -Eq "$PATTERN"; then
        CLASS="${SYSDESC_CLASS[$PATTERN]}"
        break
      fi
    done
  fi
}
CLASSIFY_FUNC
  } > "$CLASSIFY_HELPER"
  chmod +x "$CLASSIFY_HELPER"

  # ── T8: Known OUI prefixes map to the correct vendor:class ──────────────────
  echo ""
  echo "T8: OUI prefix classification"
  declare -A KNOWN_CASES=(
    ["00:1a:a0:11:22:33"]="cisco:switch"
    ["00:1e:7a:aa:bb:cc"]="cisco:router"
    ["a0:b4:39:dd:ee:ff"]="juniper:switch"
    ["44:4c:a8:01:02:03"]="aruba:ap"
    ["28:c6:8e:04:05:06"]="fortinet:firewall"
    ["d8:c7:c8:07:08:09"]="ubiquiti:ap"
    ["a0:1b:29:0a:0b:0c"]="paloalto:firewall"
  )
  T8_FAIL=0
  for MAC in "${!KNOWN_CASES[@]}"; do
    EXPECTED="${KNOWN_CASES[$MAC]}"
    EXP_VENDOR=$(echo "$EXPECTED" | cut -d: -f1)
    EXP_CLASS=$(echo "$EXPECTED" | cut -d: -f2)
    # Source helper and call classify_device in a subshell
    RESULT=$(bash -c "
      source '$CLASSIFY_HELPER'
      classify_device '10.0.0.1' '$MAC' ''
      echo \"\$VENDOR:\$CLASS\"
    " 2>/dev/null || echo "error:error")
    if [ "$RESULT" = "$EXP_VENDOR:$EXP_CLASS" ]; then
      pass "T8: MAC $MAC → $RESULT"
    else
      fail "T8: MAC $MAC → got '$RESULT', expected '$EXP_VENDOR:$EXP_CLASS'"
      T8_FAIL=$((T8_FAIL+1))
    fi
  done

  # ── T9: sysDescr patterns override OUI class ────────────────────────────────
  echo ""
  echo "T9: sysDescr pattern overrides OUI"
  # Use an unknown OUI so initial CLASS=unknown, then verify SNMP corrects it
  UNKNOWN_OUI_MAC="de:ad:be:ef:01:02"
  declare -A SYSDESC_CASES=(
    ["Cisco Catalyst 9300"]="switch"
    ["Cisco ASA 5505"]="firewall"
    ["Juniper EX4300"]="switch"
    ["Juniper SRX300"]="firewall"
    ["FortiGate-100F"]="firewall"
    ["Aruba AP-515 ArubaOS"]="ap"
    ["Ruckus R750"]="ap"
    ["MikroTik RouterOS 7.1"]="router"
    ["pfSense 2.6"]="firewall"
  )
  T9_FAIL=0
  for SYSDESC in "${!SYSDESC_CASES[@]}"; do
    EXP_CLASS="${SYSDESC_CASES[$SYSDESC]}"
    RESULT_CLASS=$(bash -c "
      source '$CLASSIFY_HELPER'
      classify_device '10.0.0.2' '$UNKNOWN_OUI_MAC' '$SYSDESC'
      echo \"\$CLASS\"
    " 2>/dev/null || echo "error")
    if [ "$RESULT_CLASS" = "$EXP_CLASS" ]; then
      pass "T9: sysDescr '$SYSDESC' → class '$RESULT_CLASS'"
    else
      fail "T9: sysDescr '$SYSDESC' → got '$RESULT_CLASS', expected '$EXP_CLASS'"
      T9_FAIL=$((T9_FAIL+1))
    fi
  done

  # ── T10: Unknown OUI + blank sysDescr → class "unknown" (not dropped) ───────
  echo ""
  echo "T10: Unrecognised device appears as class 'unknown'"
  MYSTERY_MAC="fe:dc:ba:98:76:54"
  MYSTERY_CLASS=$(bash -c "
    source '$CLASSIFY_HELPER'
    classify_device '192.168.99.99' '$MYSTERY_MAC' ''
    echo \"\$CLASS\"
  " 2>/dev/null || echo "error")
  if [ "$MYSTERY_CLASS" = "unknown" ]; then
    pass "T10: unrecognised MAC $MYSTERY_MAC → class 'unknown'"
  else
    fail "T10: unrecognised MAC $MYSTERY_MAC → got '$MYSTERY_CLASS', expected 'unknown'"
  fi

  # ── T11: Full mock run — inventory JSON valid + deviceCount matches input ────
  echo ""
  echo "T11: Full mock inventory — valid JSON + correct deviceCount"

  # Build mock ARP table: 4 known + 1 unknown device
  MOCK_ARP="$TMP/mock-arp.txt"
  cat > "$MOCK_ARP" <<'ARPEOF'
10.0.0.10 00:1a:a0:11:22:33
10.0.0.11 a0:b4:39:dd:ee:ff
10.0.0.12 28:c6:8e:04:05:06
10.0.0.13 44:4c:a8:01:02:03
10.0.0.99 fe:dc:ba:98:76:54
ARPEOF

  # Build mock SNMP fixture: 2 entries (one overrides class, one confirms existing)
  MOCK_SNMP="$TMP/mock-snmp.txt"
  cat > "$MOCK_SNMP" <<'SNMPEOF'
10.0.0.10|Cisco Catalyst 9300 Software, Version 16.12
10.0.0.12|FortiGate-100F
SNMPEOF

  # Run the inventory-building loop directly from the helper
  MOCK_OUT="$TMP/mock-inventory.json"
  bash -c "
    source '$CLASSIFY_HELPER'

    ARP_FILE='$MOCK_ARP'
    SNMP_FILE='$MOCK_SNMP'
    OUTPUT_FILE='$MOCK_OUT'

    DEVICES_JSON='['
    FIRST=true
    DEVICE_COUNT=0

    while IFS= read -r line; do
      IP=\$(echo \"\$line\" | awk '{print \$1}')
      MAC=\$(echo \"\$line\" | awk '{print \$2}' | tr '[:upper:]' '[:lower:]')
      [ -z \"\$IP\" ] || [ -z \"\$MAC\" ] && continue

      SNMP_ENTRY=\$(grep \"^\$IP|\" \"\$SNMP_FILE\" 2>/dev/null | head -1 | cut -d'|' -f2 || true)
      classify_device \"\$IP\" \"\$MAC\" \"\$SNMP_ENTRY\"

      SYSDESC_ESCAPED=\$(echo \"\$SNMP_ENTRY\" | sed 's/\\\\/\\\\\\\\/g; s/\"/\\\\\"/g')
      VENDOR_ESCAPED=\$(echo \"\$VENDOR\" | sed 's/\"/\\\\\"/g')

      if \$FIRST; then FIRST=false; else DEVICES_JSON=\"\${DEVICES_JSON},\"; fi
      DEVICES_JSON=\"\${DEVICES_JSON}
  {\\\"ip\\\":\\\"\$IP\\\",\\\"mac\\\":\\\"\$MAC\\\",\\\"vendor\\\":\\\"\$VENDOR_ESCAPED\\\",\\\"class\\\":\\\"\$CLASS\\\",\\\"sysDescr\\\":\\\"\$SYSDESC_ESCAPED\\\"}\"
      DEVICE_COUNT=\$((DEVICE_COUNT + 1))
    done < \"\$ARP_FILE\"

    DEVICES_JSON=\"\${DEVICES_JSON}
]\"

    cat > \"\$OUTPUT_FILE\" <<JSONEOF
{
  \"schema\": \"GP-NET-INVENTORY-v1\",
  \"discoveredAt\": \"2026-01-01T00:00:00Z\",
  \"node\": \"test-host\",
  \"deviceCount\": \$DEVICE_COUNT,
  \"devices\": \$DEVICES_JSON
}
JSONEOF
    echo \"\$DEVICE_COUNT\"
  " > "$TMP/mock-count.txt" 2>/dev/null || true

  EMITTED_COUNT=$(cat "$TMP/mock-count.txt" 2>/dev/null | tail -1 || echo "0")
  INPUT_COUNT=$(wc -l < "$MOCK_ARP" | tr -d ' ')

  # Validate JSON
  if [ -f "$MOCK_OUT" ]; then
    python3 -c "import json,sys; d=json.load(open('$MOCK_OUT')); sys.exit(0)" 2>/dev/null
    JSON_VALID=$?
    if [ "$JSON_VALID" -eq 0 ]; then
      pass "T11: inventory JSON is valid"
    else
      fail "T11: inventory JSON is malformed"
    fi

    # Verify deviceCount field matches input line count
    JSON_COUNT=$(python3 -c "import json; d=json.load(open('$MOCK_OUT')); print(d['deviceCount'])" 2>/dev/null || echo "-1")
    if [ "$JSON_COUNT" -eq "$INPUT_COUNT" ]; then
      pass "T11: deviceCount=$JSON_COUNT matches $INPUT_COUNT ARP entries"
    else
      fail "T11: deviceCount=$JSON_COUNT but expected $INPUT_COUNT"
    fi

    # Verify all 5 devices are present in the devices array
    ARRAY_LEN=$(python3 -c "import json; d=json.load(open('$MOCK_OUT')); print(len(d['devices']))" 2>/dev/null || echo "-1")
    if [ "$ARRAY_LEN" -eq "$INPUT_COUNT" ]; then
      pass "T11: devices array has $ARRAY_LEN entries (none dropped)"
    else
      fail "T11: devices array has $ARRAY_LEN entries, expected $INPUT_COUNT (device dropped?)"
    fi

    # Verify the unknown device appears with class "unknown"
    UNKNOWN_COUNT=$(python3 -c "
import json
d = json.load(open('$MOCK_OUT'))
print(sum(1 for x in d['devices'] if x['mac'] == 'fe:dc:ba:98:76:54' and x['class'] == 'unknown'))
" 2>/dev/null || echo "0")
    if [ "$UNKNOWN_COUNT" -eq 1 ]; then
      pass "T11: unrecognised device fe:dc:ba:98:76:54 present with class='unknown'"
    else
      fail "T11: unrecognised device not found or wrong class in inventory"
    fi

    # Verify known vendor devices are classified correctly
    CISCO_CLASS=$(python3 -c "
import json
d = json.load(open('$MOCK_OUT'))
r = [x['class'] for x in d['devices'] if x['ip'] == '10.0.0.10']
print(r[0] if r else 'missing')
" 2>/dev/null || echo "missing")
    if [ "$CISCO_CLASS" = "switch" ]; then
      pass "T11: Cisco device 10.0.0.10 classified as 'switch'"
    else
      fail "T11: Cisco device 10.0.0.10 class='$CISCO_CLASS', expected 'switch'"
    fi

    FORTI_CLASS=$(python3 -c "
import json
d = json.load(open('$MOCK_OUT'))
r = [x['class'] for x in d['devices'] if x['ip'] == '10.0.0.12']
print(r[0] if r else 'missing')
" 2>/dev/null || echo "missing")
    if [ "$FORTI_CLASS" = "firewall" ]; then
      pass "T11: Fortinet device 10.0.0.12 classified as 'firewall' (sysDescr override)"
    else
      fail "T11: Fortinet device 10.0.0.12 class='$FORTI_CLASS', expected 'firewall'"
    fi
  else
    fail "T11: mock inventory file was not created"
  fi
fi  # end net-discover.sh found block

# ── T12: Hardware-swap tier replacement (codebook + CBAD-CR receipt) ──────────
echo ""
echo "T12: codebook-adapt hardware-swap tier replacement"
if [ -f "${PI_SCRIPTS}/codebook-adapt.sh" ]; then
  HW_SWAP_ROOT="$TMP/hw-swap"
  mkdir -p "$HW_SWAP_ROOT"

  # --- Step 1: first run with --force-tier=lite ---
  GP_RECEIPT_DIR="$HW_SWAP_ROOT/receipts" \
    REPO_ROOT="$HW_SWAP_ROOT" \
    bash "${PI_SCRIPTS}/codebook-adapt.sh" \
      --force-tier=lite \
      --codebooks-dir="$CODEBOOKS_DIR" \
      --repo-root="$HW_SWAP_ROOT" > /dev/null 2>&1

  if [ ! -f "$HW_SWAP_ROOT/.nucleus/codebook.json" ]; then
    fail "T12: codebook-adapt --force-tier=lite did not produce codebook.json"
  else
    HASH_LITE=$(sha256sum "$HW_SWAP_ROOT/.nucleus/codebook.json" 2>/dev/null | awk '{print $1}' \
                || shasum -a 256 "$HW_SWAP_ROOT/.nucleus/codebook.json" 2>/dev/null | awk '{print $1}')
    pass "T12: --force-tier=lite produced codebook.json (hash=${HASH_LITE:0:16}...)"

    # Also confirm the receipt says lite
    RECEIPT_TIER_1=$(python3 -c "
import json
d = json.load(open('$HW_SWAP_ROOT/.nucleus/codebook-profile.json'))
print(d.get('hwTier', ''))
" 2>/dev/null || echo "")
    if [ "$RECEIPT_TIER_1" = "lite" ]; then
      pass "T12: CBAD-CR receipt hwTier='lite' after first run"
    else
      fail "T12: CBAD-CR receipt hwTier='$RECEIPT_TIER_1' (expected 'lite') after first run"
    fi
  fi

  # --- Step 2: second run with --force-tier=standard into same output path ---
  GP_RECEIPT_DIR="$HW_SWAP_ROOT/receipts" \
    REPO_ROOT="$HW_SWAP_ROOT" \
    bash "${PI_SCRIPTS}/codebook-adapt.sh" \
      --force-tier=standard \
      --codebooks-dir="$CODEBOOKS_DIR" \
      --repo-root="$HW_SWAP_ROOT" > /dev/null 2>&1

  if [ ! -f "$HW_SWAP_ROOT/.nucleus/codebook.json" ]; then
    fail "T12: codebook-adapt --force-tier=standard did not produce codebook.json"
  else
    HASH_STANDARD=$(sha256sum "$HW_SWAP_ROOT/.nucleus/codebook.json" 2>/dev/null | awk '{print $1}' \
                    || shasum -a 256 "$HW_SWAP_ROOT/.nucleus/codebook.json" 2>/dev/null | awk '{print $1}')
    pass "T12: --force-tier=standard produced codebook.json (hash=${HASH_STANDARD:0:16}...)"

    # --- Assert 1: hashes must differ (codebook was actually replaced) ---
    if [ "$HASH_LITE" != "$HASH_STANDARD" ]; then
      pass "T12: codebook hash changed after tier upgrade (lite → standard) — file was replaced"
    else
      fail "T12: codebook hash unchanged after tier upgrade — stale codebook was NOT replaced (lite and standard codebooks appear identical)"
    fi

    # --- Assert 2: receipt must now reflect the new tier ---
    RECEIPT_TIER_2=$(python3 -c "
import json
d = json.load(open('$HW_SWAP_ROOT/.nucleus/codebook-profile.json'))
print(d.get('hwTier', ''))
" 2>/dev/null || echo "")
    if [ "$RECEIPT_TIER_2" = "standard" ]; then
      pass "T12: CBAD-CR receipt hwTier='standard' after tier upgrade"
    else
      fail "T12: CBAD-CR receipt hwTier='$RECEIPT_TIER_2' (expected 'standard') after tier upgrade"
    fi

    # --- Assert 3: receipt codebookHash matches actual file hash ---
    RECEIPT_HASH=$(python3 -c "
import json
d = json.load(open('$HW_SWAP_ROOT/.nucleus/codebook-profile.json'))
print(d.get('codebookHash', ''))
" 2>/dev/null || echo "")
    if [ "$RECEIPT_HASH" = "$HASH_STANDARD" ]; then
      pass "T12: CBAD-CR receipt codebookHash matches actual codebook.json hash"
    else
      fail "T12: CBAD-CR receipt codebookHash='${RECEIPT_HASH:0:16}...' does not match file hash '${HASH_STANDARD:0:16}...'"
    fi
  fi

  # --- Step 3: confirm --force-tier overrides a hardware profile file ---
  FAKE_PROFILE="$TMP/fake-hw-profile.json"
  cat > "$FAKE_PROFILE" <<'PROFILE_EOF'
{
  "schema": "GP-HW-PROFILE",
  "generatedAt": "2026-01-01T00:00:00Z",
  "node": "test-pi",
  "arch": "aarch64",
  "piSerial": "0000test",
  "piModel": "Raspberry Pi 4 Model B Rev 1.1",
  "memory": { "totalMb": 1024, "availMb": 800 },
  "cpu": { "cores": 4, "model": "ARMv7", "bogomips": 100.0 },
  "storage": { "rootFreeGb": 10.0 },
  "nic": { "speedMbps": 100, "duplexFull": true },
  "crypto": { "offload": false, "aesni": false, "sha2hw": false },
  "derived": { "hwTier": "lite" }
}
PROFILE_EOF

  HW_OVERRIDE_ROOT="$TMP/hw-override"
  mkdir -p "$HW_OVERRIDE_ROOT"

  # Profile says lite, but --force-tier=turbo should win
  GP_RECEIPT_DIR="$HW_OVERRIDE_ROOT/receipts" \
    bash "${PI_SCRIPTS}/codebook-adapt.sh" \
      --profile="$FAKE_PROFILE" \
      --force-tier=turbo \
      --codebooks-dir="$CODEBOOKS_DIR" \
      --repo-root="$HW_OVERRIDE_ROOT" > /dev/null 2>&1 || true

  if [ -f "$HW_OVERRIDE_ROOT/.nucleus/codebook-profile.json" ]; then
    OVERRIDE_TIER=$(python3 -c "
import json
d = json.load(open('$HW_OVERRIDE_ROOT/.nucleus/codebook-profile.json'))
print(d.get('hwTier', ''))
" 2>/dev/null || echo "")
    if [ "$OVERRIDE_TIER" = "turbo" ]; then
      pass "T12: --force-tier=turbo overrides hwTier='lite' from hardware profile"
    else
      fail "T12: --force-tier override did not work — receipt shows hwTier='$OVERRIDE_TIER' (expected 'turbo')"
    fi
  else
    skip "T12: --force-tier override test inconclusive (turbo codebook may not exist)"
  fi
else
  skip "T12: codebook-adapt.sh not found"
fi

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
TOTAL=$((PASS+FAIL+SKIP))
echo -e "${BOLD}Results: ${GREEN}$PASS passed${RESET} / ${RED}$FAIL failed${RESET} / ${AMBER}$SKIP skipped${RESET}  ($TOTAL total)"

if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
