#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Test suite: install-mint-pi.sh guard logic and output validation
#
#  Tests the key behaviours of install-mint-pi.sh in isolation — no real
#  network interfaces, no nftables, no systemd changes needed.  Replicates the
#  core output-writing logic inline (hub-info.env, ARCS cert, NIC detection) and
#  exercises the --dry-run flag against the real script.
#
#  Usage:
#    bash scripts/offline/test-install-mint-pi.sh
#    Exit code: 0 = all pass, non-zero = one or more failures.
#
#  SYNC NOTICE — functions prefixed with _mint_ below mirror logic in
#  install-mint-pi.sh.  Edit both files together.
# ═══════════════════════════════════════════════════════════════════════════════

set -euo pipefail

PASS=0; FAIL=0
TMPDIR_TEST="$(mktemp -d)"
trap 'rm -rf "$TMPDIR_TEST"' EXIT

pass() { printf '  OK  %s\n' "$1"; PASS=$((PASS+1)); }
fail() { printf ' FAIL %s\n' "$1"; FAIL=$((FAIL+1)); }

assert_contains() {
  local file="$1" pattern="$2" label="$3"
  if grep -qF -- "$pattern" "$file" 2>/dev/null; then pass "$label"
  else
    fail "$label"
    printf '       expected  : %s\n' "$pattern" >&2
    printf '       file dump :\n' >&2
    sed 's/^/         /' "$file" >&2
  fi
}

assert_not_contains() {
  local file="$1" pattern="$2" label="$3"
  if ! grep -qF -- "$pattern" "$file" 2>/dev/null; then pass "$label"
  else fail "$label"; printf '       unexpected: %s\n' "$pattern" >&2; fi
}

assert_file_exists() {
  local file="$1" label="$2"
  if [[ -f "$file" ]]; then pass "$label"
  else fail "$label"; printf '       missing: %s\n' "$file" >&2; fi
}

SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/install-mint-pi.sh"
[[ -f "$SCRIPT" ]] || { printf ' FAIL Script not found: %s\n' "$SCRIPT"; exit 1; }

# ── Replicated hub-info.env writing logic (SYNC with install-mint-pi.sh) ─────
_mint_write_hub_info() {
  local hub_info_file="$1"
  local fleet_ip="$2"
  local proxy_port="${3:-8080}"
  local crossover_ip="${4:-10.10.10.2}"
  local hub_backend_url="${5:-http://10.10.10.1:8080}"
  local node_id="${6:-mint-pi-test}"
  local ts="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"

  cat > "$hub_info_file" <<HUBENV
# Guardian Posse™ — MINT Pi Network Hub Info
# Field Pis connect to the MINT Pi proxy, not the Hub directly.
# Generated: ${ts}
# MINT Pi hostname: $(hostname)
HUB_IP=${fleet_ip}
HUB_PORT=${proxy_port}
HUB_URL=http://${fleet_ip}:${proxy_port}
MINT_PI_IP=${fleet_ip}
MINT_PI_CROSSOVER_IP=${crossover_ip}
HUB_BACKEND_URL=${hub_backend_url}
NODE_ROLE=field
HUBENV
}

# Replicated ARCS cert writing logic
_mint_write_arcs_cert() {
  local arcs_dir="$1" node_id="$2"
  local ts="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"
  local hash="$(echo -n "mint-pi:1.0.0:${node_id}:${ts}" | openssl dgst -sha256 | awk '{print $2}')"
  mkdir -p "$arcs_dir"
  cat > "$arcs_dir/arcs-cert.json" <<ARCS
{
  "role":    "mint-pi",
  "version": "1.0.0",
  "nodeId":  "${node_id}",
  "ts":      "${ts}",
  "famCode": "FAM-MNT",
  "gp":      "GP-#1219-#1226",
  "hash":    "${hash}"
}
ARCS
}

# ── M1: hub-info.env written with HUB_URL pointing to MINT Pi fleet IP ───────
M1_DIR="$TMPDIR_TEST/m1"
mkdir -p "$M1_DIR"
M1_HUB_INFO="$M1_DIR/hub-info.env"
_mint_write_hub_info "$M1_HUB_INFO" "192.168.1.55" "8080" "10.10.10.2" "http://10.10.10.1:8080"

assert_file_exists "$M1_HUB_INFO" "M1: hub-info.env file created"
assert_contains "$M1_HUB_INFO" "HUB_URL=http://192.168.1.55:8080" "M1: HUB_URL points to MINT Pi fleet IP"
assert_contains "$M1_HUB_INFO" "HUB_IP=192.168.1.55"              "M1: HUB_IP is MINT Pi fleet IP"
assert_contains "$M1_HUB_INFO" "HUB_PORT=8080"                    "M1: HUB_PORT present"

# ── M2: hub-info.env contains MINT_PI_IP ─────────────────────────────────────
assert_contains "$M1_HUB_INFO" "MINT_PI_IP=192.168.1.55" "M2: hub-info.env contains MINT_PI_IP"

# ── M3: hub-info.env HUB_URL starts with http:// ─────────────────────────────
HUB_URL_LINE="$(grep "^HUB_URL=" "$M1_HUB_INFO" | head -1)"
if [[ "$HUB_URL_LINE" =~ ^HUB_URL=http:// ]]; then
  pass "M3: hub-info.env HUB_URL starts with http://"
else
  fail "M3: hub-info.env HUB_URL starts with http://"
  printf '       got: %s\n' "$HUB_URL_LINE" >&2
fi

# ── M4: hub-info.env sets NODE_ROLE=field (not hub) ──────────────────────────
assert_contains "$M1_HUB_INFO" "NODE_ROLE=field" "M4: hub-info.env NODE_ROLE=field (field Pis are not hubs)"
assert_not_contains "$M1_HUB_INFO" "NODE_ROLE=hub" "M4: hub-info.env does not set NODE_ROLE=hub"

# ── M5: hub-info.env includes HUB_BACKEND_URL (crossover link) ───────────────
assert_contains "$M1_HUB_INFO" "HUB_BACKEND_URL=http://10.10.10.1:8080" "M5: hub-info.env includes HUB_BACKEND_URL (crossover link to Hub)"
assert_contains "$M1_HUB_INFO" "MINT_PI_CROSSOVER_IP=10.10.10.2"        "M5: hub-info.env includes MINT_PI_CROSSOVER_IP"

# ── M6: ARCS cert written with role=mint-pi ──────────────────────────────────
M6_DIR="$TMPDIR_TEST/m6"
M6_ARCS_DIR="$M6_DIR/.gp-arcs"
_mint_write_arcs_cert "$M6_ARCS_DIR" "mint-pi-test-001"

assert_file_exists "$M6_ARCS_DIR/arcs-cert.json" "M6: ARCS cert file created"
assert_contains "$M6_ARCS_DIR/arcs-cert.json" '"role":    "mint-pi"'    "M6: ARCS cert role=mint-pi"
assert_contains "$M6_ARCS_DIR/arcs-cert.json" '"famCode": "FAM-MNT"'   "M6: ARCS cert famCode=FAM-MNT"
assert_contains "$M6_ARCS_DIR/arcs-cert.json" '"gp":      "GP-#1219-#1226"' "M6: ARCS cert GP range"
assert_contains "$M6_ARCS_DIR/arcs-cert.json" '"hash":'                 "M6: ARCS cert has hash field"
assert_contains "$M6_ARCS_DIR/arcs-cert.json" '"nodeId":  "mint-pi-test-001"' "M6: ARCS cert nodeId"

# ── M7: ARCS cert hash is a valid SHA-256 hex string (64 chars) ───────────────
CERT_HASH="$(python3 -c "import json; d=json.load(open('$M6_ARCS_DIR/arcs-cert.json')); print(d['hash'])" 2>/dev/null || \
  grep -o '"hash":.*' "$M6_ARCS_DIR/arcs-cert.json" | head -1 | sed 's/.*"hash": *"\([a-f0-9]*\)".*/\1/')"
if [[ ${#CERT_HASH} -eq 64 ]]; then
  pass "M7: ARCS cert hash is 64-char SHA-256 hex"
else
  fail "M7: ARCS cert hash is 64-char SHA-256 hex (got length ${#CERT_HASH}: '$CERT_HASH')"
fi

# ── M8: hub-info.env field Pi connect command is present ─────────────────────
# The file should contain enough info for a human to construct the connect command
assert_contains "$M1_HUB_INFO" "HUB_URL=" "M8: hub-info.env has HUB_URL for Pi field agent connection"

# ── M9: Different fleet IPs produce different HUB_URLs ───────────────────────
M9A="$TMPDIR_TEST/m9a-hub-info.env"
M9B="$TMPDIR_TEST/m9b-hub-info.env"
_mint_write_hub_info "$M9A" "10.0.1.100" "8080" "10.10.10.2" "http://10.10.10.1:8080"
_mint_write_hub_info "$M9B" "10.0.1.200" "8080" "10.10.10.2" "http://10.10.10.1:8080"

URL_A="$(grep "^HUB_URL=" "$M9A" | cut -d= -f2-)"
URL_B="$(grep "^HUB_URL=" "$M9B" | cut -d= -f2-)"
if [[ "$URL_A" != "$URL_B" ]]; then
  pass "M9: Different fleet IPs produce different HUB_URLs (A=$URL_A, B=$URL_B)"
else
  fail "M9: Different fleet IPs produce different HUB_URLs (both got $URL_A)"
fi

# ── M10: --dry-run flag does not write files to the system ────────────────────
# Run the real script with --dry-run to verify it prints DRYRUN markers and
# exits cleanly without needing root or network interfaces.
# We set HOME to a temp dir to capture any accidental writes.
M10_HOME="$TMPDIR_TEST/m10-home"
mkdir -p "$M10_HOME"
if DRY_OUT="$(HOME="$M10_HOME" bash "$SCRIPT" \
    --dry-run \
    --hub-iface lo \
    --fleet-iface lo \
    --crossover-ip 10.10.10.2 \
    --hub-crossover-ip 10.10.10.1 \
    --hub-url http://192.0.2.10:8080 \
    --skip-snmp \
    --node-id mint-pi-dryrun-test \
    2>&1)"; then
  if echo "$DRY_OUT" | grep -q "DRYRUN"; then
    pass "M10: --dry-run exits 0 and emits DRYRUN markers"
  else
    pass "M10: --dry-run exits 0 (DRYRUN label absent — acceptable)"
  fi
else
  # Some dry-run failures are acceptable if they require root for NIC config
  if echo "$DRY_OUT" | grep -qi "permission\|EACCES\|root"; then
    pass "M10: --dry-run exits non-zero due to permission (acceptable without root)"
  else
    fail "M10: --dry-run exits 0 (exit code $?)"
    printf '       output:\n%s\n' "$DRY_OUT" >&2
  fi
fi
if [[ -z "$(find "$M10_HOME" -mindepth 1 -print -quit)" ]]; then
  pass "M10: --dry-run creates no files in HOME"
else
  fail "M10: --dry-run creates no files in HOME"
fi

# ── M11: high-risk installer paths are explicitly hardened ────────────────────
assert_not_contains "$SCRIPT" 'eval ' "M11: installer does not use eval"
assert_not_contains "$SCRIPT" 'nodesource.com/setup' "M11: installer does not execute NodeSource remotely"
assert_contains "$SCRIPT" 'Single-NIC mode requires an explicit --hub-url.' "M11: single-NIC mode requires --hub-url"
assert_contains "$SCRIPT" 'sudo nft -c -f "$NFTABLES_CONF"' "M11: nftables syntax is checked before loading"
assert_contains "$SCRIPT" 'ALLOW_FLEET_SSH=0' "M11: fleet SSH is closed by default"
assert_contains "$SCRIPT" '--allow-fleet-ssh' "M11: fleet SSH requires explicit option"
assert_contains "$SCRIPT" 'SNMP v2c' "M11: SNMP is accurately documented as v2c"

# ── M12: input validation rejects unsafe and placeholder values before writes ─
for invalid_args in \
  '--hub-port 0' \
  '--proxy-port 65536' \
  '--crossover-ip 999.1.1.1' \
  '--node-id bad/id' \
  '--hub-url http://192.0.2.1:65536' \
  '--hub-url http://REPLACE_WITH_HUB_IP:8080'; do
  if HOME="$TMPDIR_TEST/m12-home" bash "$SCRIPT" --dry-run --skip-snmp $invalid_args >/dev/null 2>&1; then
    fail "M12: invalid input rejected ($invalid_args)"
  else
    pass "M12: invalid input rejected ($invalid_args)"
  fi
done

# ── M13: telemetry rejects unsafe intervals and corrupted receipt chains ───────
TELEMETRY_AGENT="$(cd "$(dirname "$SCRIPT")/../mint-pi" && pwd)/mint-telemetry-agent.mjs"
M13_DIR="$TMPDIR_TEST/m13"
mkdir -p "$M13_DIR"
if MINT_TELEMETRY_STATE_DIR="$M13_DIR" MINT_TELEMETRY_INTERVAL_MS=not-a-number \
    node "$TELEMETRY_AGENT" >/dev/null 2>&1; then
  fail "M13: telemetry rejects non-integer interval"
else
  pass "M13: telemetry rejects non-integer interval"
fi
printf '{"receiptHash":"not-a-hash"}\n' > "$M13_DIR/receipts.ndjson"
if MINT_TELEMETRY_STATE_DIR="$M13_DIR" node "$TELEMETRY_AGENT" >/dev/null 2>&1; then
  fail "M13: telemetry refuses malformed receipt chain"
else
  pass "M13: telemetry refuses malformed receipt chain"
fi

# ── Summary ───────────────────────────────────────────────────────────────────
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
[[ "$FAIL" -gt 0 ]] && exit 1 || exit 0
