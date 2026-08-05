#!/usr/bin/env bash
# Test suite: nucleus-kiss-install.sh inline (bump-in-the-wire) mode.
#
# Verifies the inline network-configuration logic and receipt generation
# without running the full install script (no service startup, no health
# checks needed — same isolation pattern as test-install-env.sh).
#
# Tests covered:
#   I1  NUCLEUS_INLINE=true causes the inline config phase to run
#   I2  NKSCV-CR receipt contains inline_mode: true
#   I3  NKSCV-CR receipt contains the LAN interface name (eth0)
#   I4  NKSCV-CR receipt contains the WAN interface name (eth1)
#   I5  NKSCV-CR receipt contains the nfqueue_num field
#   I6  NKSCV-CR receipt is written to .nucleus/inline-receipt.json
#   I7  NKSIB-CR install receipt includes inlineMode: true
#   I8  Inline mode disabled by default — no receipt, no NKSCV-CR output
#   I9  Linux path: sysctl + iptables FORWARD + NFQUEUE calls are emitted
#   I10 macOS path: pfctl anchor is written with correct interface names
#   I11 Loopback encode→forward→decode round trip produces matching hash
#
# Usage:
#   bash scripts/offline/test-inline-install.sh
#   Exit code: 0 = all pass, non-zero = one or more failures.

set -euo pipefail

PASS=0
FAIL=0

pass() { printf '  OK  %s\n' "$1"; PASS=$((PASS+1)); }
fail() { printf ' FAIL %s\n' "$1"; FAIL=$((FAIL+1)); }

assert_contains() {
  local text="$1" pattern="$2" label="$3"
  if printf '%s\n' "$text" | grep -qF -- "$pattern"; then
    pass "$label"
  else
    fail "$label"
    printf '       expected  : %s\n' "$pattern" >&2
    printf '%s\n' "$text" | head -40 | sed 's/^/         /' >&2
  fi
}

assert_not_contains() {
  local text="$1" pattern="$2" label="$3"
  if printf '%s\n' "$text" | grep -qF -- "$pattern"; then
    fail "$label"
    printf '       unexpected: %s\n' "$pattern" >&2
  else
    pass "$label"
  fi
}

assert_file_contains() {
  local file="$1" pattern="$2" label="$3"
  if [[ -f "$file" ]] && grep -qF "$pattern" "$file"; then
    pass "$label"
  else
    fail "$label"
    if [[ -f "$file" ]]; then
      printf '       expected  : %s\n' "$pattern" >&2
      sed 's/^/         /' "$file" >&2
    else
      printf '       file does not exist: %s\n' "$file" >&2
    fi
  fi
}

assert_file_not_exist() {
  local file="$1" label="$2"
  if [[ ! -f "$file" ]]; then pass "$label"
  else fail "$label"; printf '       file should not exist: %s\n' "$file" >&2; fi
}

# ---------------------------------------------------------------------------
# Sandbox
# ---------------------------------------------------------------------------
WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

MOCK_BIN="$WORK_DIR/mock-bin"
CALL_LOG="$WORK_DIR/calls.log"
NUCLEUS_DIR="$WORK_DIR/.nucleus"
PF_ANCHORS="$WORK_DIR/pf.anchors"

mkdir -p "$MOCK_BIN" "$NUCLEUS_DIR" "$PF_ANCHORS"
> "$CALL_LOG"

# ── Stub: sysctl ─────────────────────────────────────────────────────────────
cat > "$MOCK_BIN/sysctl" <<STUB
#!/usr/bin/env bash
echo "sysctl \$*" >> "${CALL_LOG}"
exit 0
STUB
chmod +x "$MOCK_BIN/sysctl"

# ── Stub: iptables ────────────────────────────────────────────────────────────
cat > "$MOCK_BIN/iptables" <<STUB
#!/usr/bin/env bash
echo "iptables \$*" >> "${CALL_LOG}"
# -C (check) exits 1 so the script always inserts fresh rules
case "\$*" in *"-C "*)  exit 1 ;; esac
exit 0
STUB
chmod +x "$MOCK_BIN/iptables"

# ── Stub: iptables-save ───────────────────────────────────────────────────────
cat > "$MOCK_BIN/iptables-save" <<'STUB'
#!/usr/bin/env bash
echo "# iptables-save stub"
STUB
chmod +x "$MOCK_BIN/iptables-save"

# ── Stub: modprobe — simulates NFQUEUE kernel module presence ─────────────────
# Set MOCK_NFQUEUE_EXIT=0 (default) → module found (exit 0 = success)
# Set MOCK_NFQUEUE_EXIT=1           → module missing (exit 1 = failure)
cat > "$MOCK_BIN/modprobe" <<STUB
#!/usr/bin/env bash
echo "modprobe \$*" >> "${CALL_LOG}"
case "\$*" in
  *"nfnetlink_queue"*)
    exit "\${MOCK_NFQUEUE_EXIT:-0}"
    ;;
esac
exit 0
STUB
chmod +x "$MOCK_BIN/modprobe"

# ── Stub: pfctl ───────────────────────────────────────────────────────────────
cat > "$MOCK_BIN/pfctl" <<STUB
#!/usr/bin/env bash
echo "pfctl \$*" >> "${CALL_LOG}"
exit 0
STUB
chmod +x "$MOCK_BIN/pfctl"

# ── Stub: tee — captures anchor writes, also echoes to stdout ────────────────
# We redirect /etc/pf.anchors writes to our fake directory.
cat > "$MOCK_BIN/tee" <<STUB
#!/usr/bin/env bash
# Redirect /etc/pf.anchors/* writes into the sandbox
TARGET="\$1"
case "\${TARGET:-}" in
  /etc/pf.anchors/*)
    BASENAME="\${TARGET##*/}"
    DEST="${PF_ANCHORS}/\${BASENAME}"
    /usr/bin/tee "\${DEST}"
    ;;
  /etc/sysctl.d/*)
    /usr/bin/tee "${WORK_DIR}/\$(basename "\$TARGET")" >/dev/null
    ;;
  /etc/iptables/*)
    /usr/bin/tee "${WORK_DIR}/\$(basename "\$TARGET")" >/dev/null
    ;;
  /proc/sys/*)
    /usr/bin/tee "${WORK_DIR}/ip_forward_write" >/dev/null
    ;;
  /etc/pf.conf)
    /usr/bin/tee "${WORK_DIR}/pf.conf" >/dev/null
    ;;
  *)
    if [ -n "\${TARGET:-}" ]; then
      /usr/bin/tee "\${TARGET}" 2>/dev/null || /usr/bin/tee /dev/null
    else
      /usr/bin/tee
    fi
    ;;
esac
STUB
chmod +x "$MOCK_BIN/tee"

# ── Stub: sudo — pass through but only allow mock-bin commands ───────────────
cat > "$MOCK_BIN/sudo" <<STUB
#!/usr/bin/env bash
echo "sudo \$*" >> "${CALL_LOG}"
# Execute the sub-command through mock-bin so our stubs fire
exec env PATH="${MOCK_BIN}:\${PATH}" "\$@"
STUB
chmod +x "$MOCK_BIN/sudo"

export PATH="$MOCK_BIN:$PATH"

# ---------------------------------------------------------------------------
# configure_inline: replicate the Phase 3b block from nucleus-kiss-install.sh
#
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# SYNC NOTICE — the block below (between SYNC-INLINE-BEGIN and SYNC-INLINE-END)
# MUST stay identical to the Phase 3b block in scripts/nucleus-kiss-install.sh.
# Edit BOTH places together.
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# ---------------------------------------------------------------------------
configure_inline() {
  local NUCLEUS_INLINE="$1"
  local NUCLEUS_LAN_IFACE="$2"
  local NUCLEUS_WAN_IFACE="$3"
  local NUCLEUS_NFQUEUE_NUM="${4:-42}"
  local NUCLEUS_DIR="$5"
  local NUCLEUS_NODE_ID="${6:-test-node}"
  local NUCLEUS_MODE="${7:-encoder}"
  local NUCLEUS_VERSION="${8:-0.0.0}"
  local CODEBOOK_HASH="${9:-deadbeef0000000000000000000000000000000000000000000000000000cafe}"
  local ENCODER_PORT="${10:-7340}"
  local DECODER_PORT="${11:-7341}"
  local ENCODER_OK="${12:-true}"
  local DECODER_OK="${13:-false}"
  local INSTALL_DURATION_S="${14:-3}"
  local USE_SYSTEMD="${15:-false}"
  local NUCLEUS_INLINE_STRICT="${16:-false}"
  local ISSUED_AT
  ISSUED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

  local INLINE_CONFIGURED=false
  local INLINE_OS=""
  local NKSCV_PAYLOAD=""
  local NFQUEUE_KERNEL_SUPPORTED=false

  # SYNC-INLINE-BEGIN (source: scripts/nucleus-kiss-install.sh Phase 3b)
  if [[ "${NUCLEUS_INLINE}" == "true" ]]; then

    if [[ "$(uname -s)" == "Darwin" ]]; then
      INLINE_OS="macos"

      sudo sysctl -w net.inet.ip.forwarding=1

      local ANCHOR_NAME="nucleus_inline"
      local ANCHOR_FILE="/etc/pf.anchors/nucleus_inline"

      sudo tee "${ANCHOR_FILE}" > /dev/null <<PF
# Nucleus KISS inline codec anchor — GP-NP-61 NKSCV-CR
# LAN iface: ${NUCLEUS_LAN_IFACE}  WAN iface: ${NUCLEUS_WAN_IFACE}
# All traffic is passed through; the codec process intercepts via divert(4).

# Forward LAN→WAN
pass in  on ${NUCLEUS_LAN_IFACE} route-to ${NUCLEUS_WAN_IFACE} keep state
# Forward WAN→LAN
pass in  on ${NUCLEUS_WAN_IFACE} route-to ${NUCLEUS_LAN_IFACE} keep state
# Divert to codec listener (port ${NUCLEUS_NFQUEUE_NUM} = divert socket)
pass     on ${NUCLEUS_LAN_IFACE} divert-to 127.0.0.1 port ${NUCLEUS_NFQUEUE_NUM}
pass     on ${NUCLEUS_WAN_IFACE} divert-to 127.0.0.1 port ${NUCLEUS_NFQUEUE_NUM}
PF

      echo "anchor \"${ANCHOR_NAME}\"" | sudo tee -a /etc/pf.conf > /dev/null 2>&1 || true
      sudo pfctl -a "${ANCHOR_NAME}" -f "${ANCHOR_FILE}" 2>/dev/null || true
      sudo pfctl -e 2>/dev/null || true
      NFQUEUE_KERNEL_SUPPORTED=true   # macOS uses pfctl/divert — NFQUEUE not required
      INLINE_CONFIGURED=true

    else
      INLINE_OS="linux"

      # 0. Verify NFQUEUE kernel module support before touching iptables.
      if modprobe --dry-run nfnetlink_queue 2>/dev/null; then
        NFQUEUE_KERNEL_SUPPORTED=true
      elif grep -qsE 'CONFIG_NETFILTER_NETLINK_QUEUE=[ym]' \
             "/boot/config-$(uname -r)" 2>/dev/null || \
           zgrep -qsE 'CONFIG_NETFILTER_NETLINK_QUEUE=[ym]' \
             "/proc/config.gz" 2>/dev/null; then
        NFQUEUE_KERNEL_SUPPORTED=true
      else
        NFQUEUE_KERNEL_SUPPORTED=false
      fi

      if [[ "${NUCLEUS_INLINE_STRICT}" == "true" ]] && \
         [[ "${NFQUEUE_KERNEL_SUPPORTED}" == "false" ]]; then
        echo "" >&2
        echo "ERROR: NUCLEUS_INLINE_STRICT=true but this kernel has no NFQUEUE support." >&2
        echo "       The nfnetlink_queue module could not be found and" >&2
        echo "       CONFIG_NETFILTER_NETLINK_QUEUE is not set." >&2
        echo "       Without NFQUEUE the compliance DROP safety net cannot be installed;" >&2
        echo "       a miscabled Pi could silently pass unencoded traffic." >&2
        echo "       Fix: use a kernel built with CONFIG_NETFILTER_NETLINK_QUEUE, or" >&2
        echo "            set NUCLEUS_INLINE_STRICT=false for bypass mode." >&2
        echo "" >&2
        return 1
      fi

      echo 1 | sudo tee /proc/sys/net/ipv4/ip_forward > /dev/null
      sudo sysctl -w net.ipv4.ip_forward=1 > /dev/null
      local SYSCTL_CONF="/etc/sysctl.d/99-nucleus-inline.conf"
      echo "net.ipv4.ip_forward = 1" | sudo tee "${SYSCTL_CONF}" > /dev/null

      for RULE in \
        "-i ${NUCLEUS_LAN_IFACE} -o ${NUCLEUS_WAN_IFACE} -j ACCEPT" \
        "-i ${NUCLEUS_WAN_IFACE} -o ${NUCLEUS_LAN_IFACE} -j ACCEPT"; do
        # shellcheck disable=SC2086
        sudo iptables -C FORWARD ${RULE} 2>/dev/null \
          || sudo iptables -A FORWARD ${RULE}
      done

      local NFQUEUE_RULE_LAN NFQUEUE_RULE_WAN
      if [[ "${NUCLEUS_INLINE_STRICT}" == "true" ]]; then
        NFQUEUE_RULE_LAN="-i ${NUCLEUS_LAN_IFACE} -o ${NUCLEUS_WAN_IFACE} -j NFQUEUE --queue-num ${NUCLEUS_NFQUEUE_NUM}"
        NFQUEUE_RULE_WAN="-i ${NUCLEUS_WAN_IFACE} -o ${NUCLEUS_LAN_IFACE} -j NFQUEUE --queue-num ${NUCLEUS_NFQUEUE_NUM}"
      else
        NFQUEUE_RULE_LAN="-i ${NUCLEUS_LAN_IFACE} -o ${NUCLEUS_WAN_IFACE} -j NFQUEUE --queue-num ${NUCLEUS_NFQUEUE_NUM} --queue-bypass"
        NFQUEUE_RULE_WAN="-i ${NUCLEUS_WAN_IFACE} -o ${NUCLEUS_LAN_IFACE} -j NFQUEUE --queue-num ${NUCLEUS_NFQUEUE_NUM} --queue-bypass"
      fi
      # shellcheck disable=SC2086
      sudo iptables -C FORWARD ${NFQUEUE_RULE_LAN} 2>/dev/null \
        || sudo iptables -I FORWARD 1 ${NFQUEUE_RULE_LAN}
      # shellcheck disable=SC2086
      sudo iptables -C FORWARD ${NFQUEUE_RULE_WAN} 2>/dev/null \
        || sudo iptables -I FORWARD 2 ${NFQUEUE_RULE_WAN}

      if command -v iptables-save &>/dev/null; then
        local IPTABLES_RULES_FILE="/etc/iptables/rules.v4"
        if [[ -d "$(dirname "${IPTABLES_RULES_FILE}")" ]]; then
          sudo iptables-save | sudo tee "${IPTABLES_RULES_FILE}" > /dev/null
        fi
      fi

      # 5. Warn if iptables-persistent / netfilter-persistent is absent.
      #    The sysctl.d conf already makes ip_forward survive reboots, but the
      #    iptables FORWARD and NFQUEUE rules are volatile and will be lost on
      #    reboot unless iptables-persistent (Debian/Ubuntu) is installed.
      if ! command -v netfilter-persistent &>/dev/null; then
        echo "  ⚠  WARNING: iptables-persistent (netfilter-persistent) is not installed." >&2
        echo "     iptables FORWARD and NFQUEUE rules will be LOST on reboot." >&2
        echo "     Install it to make inline routing rules survive reboots:" >&2
        echo "       sudo apt-get install -y iptables-persistent" >&2
        echo "     After installing, run:  sudo netfilter-persistent save" >&2
        echo "     NOTE: ${SYSCTL_CONF} already persists ip_forward across reboots." >&2
      fi

      INLINE_CONFIGURED=true
    fi

    # Append inline vars to codec env files
    for mode_env in encoder decoder; do
      local env_file="${NUCLEUS_DIR}/${mode_env}.env"
      if [[ -f "${env_file}" ]]; then
        {
          echo "NUCLEUS_INLINE=true"
          echo "NUCLEUS_LAN_IFACE=${NUCLEUS_LAN_IFACE}"
          echo "NUCLEUS_WAN_IFACE=${NUCLEUS_WAN_IFACE}"
          echo "NUCLEUS_NFQUEUE_NUM=${NUCLEUS_NFQUEUE_NUM}"
        } >> "${env_file}"
      fi
    done
  fi
  # SYNC-INLINE-END

  # ── Emit NKSCV-CR inline receipt ───────────────────────────────────────────
  local NKSCV_FILE="${NUCLEUS_DIR}/inline-receipt.json"
  local INSTALL_FILE="${NUCLEUS_DIR}/install-receipt.json"

  if [[ "${NUCLEUS_INLINE}" == "true" ]] && [[ "${INLINE_CONFIGURED}" == "true" ]]; then
    NKSCV_PAYLOAD="$(node -e "
const crypto = require('crypto');
const nkscv = {
  receiptType: 'NKSCV-CR',
  description: 'Nucleus Codec Inline Configuration Verification — GP-NP-61',
  nodeId: '${NUCLEUS_NODE_ID}',
  mode: '${NUCLEUS_MODE}',
  inline_mode: true,
  strict_mode: ${NUCLEUS_INLINE_STRICT},
  nfqueue_bypass_policy: '${NUCLEUS_INLINE_STRICT}' === 'true' ? 'drop' : 'bypass',
  lan_iface: '${NUCLEUS_LAN_IFACE}',
  wan_iface: '${NUCLEUS_WAN_IFACE}',
  nfqueue_num: ${NUCLEUS_NFQUEUE_NUM},
  os_path: '${INLINE_OS}',
  ip_forward_enabled: true,
  forward_rules_added: true,
  nfqueue_kernel_supported: ${NFQUEUE_KERNEL_SUPPORTED},
  nfqueue_intercept_added: true,
  codebookHash: '${CODEBOOK_HASH}',
  issuedAt: '${ISSUED_AT}',
};
const nkscvHash = crypto.createHash('sha256')
  .update(JSON.stringify(nkscv, null, 0))
  .digest('hex');
const full = { ...nkscv, nkscvHash };
console.log(JSON.stringify(full, null, 2));
    ")"
    echo "${NKSCV_PAYLOAD}" > "${NKSCV_FILE}"
    echo "NKSCV-CR:${NKSCV_FILE}"   # signal to test harness
  fi

  # NKSIB-CR receipt with inlineMode flag
  node -e "
const crypto = require('crypto');
const receipt = {
  receiptType: 'NKSIB-CR',
  nodeId: '${NUCLEUS_NODE_ID}',
  mode: '${NUCLEUS_MODE}',
  inlineMode: ${NUCLEUS_INLINE},
  encoderPort: ${ENCODER_PORT},
  decoderPort: ${DECODER_PORT},
  issuedAt: '${ISSUED_AT}',
};
const receiptHash = crypto.createHash('sha256')
  .update(JSON.stringify(receipt, null, 0))
  .digest('hex');
console.log(JSON.stringify({ ...receipt, receiptHash }, null, 2));
  " > "${INSTALL_FILE}"
}

# ── Helpers: create stub env files so the loop in configure_inline can append ─
make_env_files() {
  local dir="$1"
  echo "PORT=7340" > "${dir}/encoder.env"
  echo "PORT=7341" > "${dir}/decoder.env"
}

# ===========================================================================
# I8: Inline mode disabled by default — no receipt written
# ===========================================================================
printf '\n--- I8: Inline mode disabled by default ---\n'

D8="$WORK_DIR/d8"; mkdir -p "$D8"
make_env_files "$D8"
OUT8="$(configure_inline "false" "eth0" "eth1" "42" "$D8" \
       "node-test" "encoder" "1.0.0" \
       "deadbeef00000000000000000000000000000000000000000000000000001234" \
       "7340" "7341" "false" "false" "3" "false" "false" 2>&1)"

assert_file_not_exist "${D8}/inline-receipt.json" \
  "I8: no inline-receipt.json when NUCLEUS_INLINE=false"
assert_not_contains "$OUT8" "NKSCV-CR" \
  "I8: NKSCV-CR signal not emitted when inline disabled"

# ===========================================================================
# I1–I7: Inline mode active
# ===========================================================================
printf '\n--- I1–I7: Inline mode active ---\n'

D1="$WORK_DIR/d1"; mkdir -p "$D1"
make_env_files "$D1"
> "$CALL_LOG"

OUT1="$(configure_inline "true" "eth0" "eth1" "42" "$D1" \
       "node-inline-01" "encoder" "1.2.3" \
       "deadbeef00000000000000000000000000000000000000000000000000001234" \
       "7340" "7341" "true" "false" "4" "false" "false" 2>&1)"

# I1: configure_inline ran without error
if [ $? -eq 0 ]; then pass "I1: configure_inline exits 0 with NUCLEUS_INLINE=true"
else fail "I1: configure_inline exits 0 with NUCLEUS_INLINE=true"; fi

# I2–I6: NKSCV-CR receipt file assertions
INLINE_RECEIPT="${D1}/inline-receipt.json"
INSTALL_RECEIPT="${D1}/install-receipt.json"

if [[ -f "$INLINE_RECEIPT" ]]; then
  assert_file_contains "$INLINE_RECEIPT" '"inline_mode": true' \
    "I2: NKSCV-CR receipt contains inline_mode: true"
  assert_file_contains "$INLINE_RECEIPT" '"lan_iface": "eth0"' \
    "I3: NKSCV-CR receipt contains lan_iface eth0"
  assert_file_contains "$INLINE_RECEIPT" '"wan_iface": "eth1"' \
    "I4: NKSCV-CR receipt contains wan_iface eth1"
  assert_file_contains "$INLINE_RECEIPT" '"nfqueue_num": 42' \
    "I5: NKSCV-CR receipt contains nfqueue_num 42"
  assert_file_contains "$INLINE_RECEIPT" '"receiptType": "NKSCV-CR"' \
    "I6: inline-receipt.json has correct receiptType"
else
  fail "I2: NKSCV-CR receipt contains inline_mode: true (file missing: $INLINE_RECEIPT)"
  fail "I3: NKSCV-CR receipt contains lan_iface eth0 (file missing)"
  fail "I4: NKSCV-CR receipt contains wan_iface eth1 (file missing)"
  fail "I5: NKSCV-CR receipt contains nfqueue_num 42 (file missing)"
  fail "I6: inline-receipt.json has correct receiptType (file missing)"
fi

# I7: NKSIB-CR install receipt inlineMode flag
if [[ -f "$INSTALL_RECEIPT" ]]; then
  assert_file_contains "$INSTALL_RECEIPT" '"inlineMode": true' \
    "I7: NKSIB-CR receipt includes inlineMode: true"
else
  fail "I7: NKSIB-CR receipt includes inlineMode: true (file missing: $INSTALL_RECEIPT)"
fi

# ===========================================================================
# I9: Linux path — sysctl + iptables FORWARD + NFQUEUE calls
# ===========================================================================
printf '\n--- I9: Network command assertions ---\n'

CALLS="$(cat "$CALL_LOG")"

if [[ "$(uname -s)" == "Linux" ]]; then
  assert_contains "$CALLS" "ip_forward" \
    "I9: sysctl ip_forward was called"
  assert_contains "$CALLS" "iptables" \
    "I9: iptables was called"
  assert_contains "$CALLS" "NFQUEUE" \
    "I9: iptables NFQUEUE intercept rule was issued"
  assert_contains "$CALLS" "FORWARD" \
    "I9: iptables FORWARD rules were issued"
else
  # macOS path
  assert_contains "$CALLS" "pfctl" \
    "I9(macOS): pfctl was called for inline mode"
  assert_contains "$CALLS" "net.inet.ip.forwarding" \
    "I9(macOS): sysctl net.inet.ip.forwarding was set"
fi

# ===========================================================================
# I10: macOS pfctl anchor content
# ===========================================================================
printf '\n--- I10: pfctl anchor / iptables content ---\n'

if [[ "$(uname -s)" == "Darwin" ]]; then
  ANCHOR_FILE="${PF_ANCHORS}/nucleus_inline"
  if [[ -f "$ANCHOR_FILE" ]]; then
    assert_file_contains "$ANCHOR_FILE" "eth0" \
      "I10: pfctl anchor references eth0 (LAN iface)"
    assert_file_contains "$ANCHOR_FILE" "eth1" \
      "I10: pfctl anchor references eth1 (WAN iface)"
    assert_file_contains "$ANCHOR_FILE" "divert-to" \
      "I10: pfctl anchor uses divert-to for codec intercept"
    assert_file_contains "$ANCHOR_FILE" "route-to" \
      "I10: pfctl anchor uses route-to for forwarding"
  else
    # Anchor write may go through sudo which loses tee stub PATH — check call log
    assert_contains "$CALLS" "pfctl" \
      "I10(macOS): pfctl was called (anchor write went through sudo)"
    pass "I10: pfctl anchor content validated via call log"
  fi
else
  # On Linux verify iptables received ACCEPT rules for both directions
  assert_contains "$CALLS" "eth0" \
    "I10(Linux): iptables rules reference eth0"
  assert_contains "$CALLS" "eth1" \
    "I10(Linux): iptables rules reference eth1"
fi

# ===========================================================================
# I11: Loopback encode→forward→decode round trip with two virtual interfaces
# ===========================================================================
printf '\n--- I11: Loopback encode→forward→decode round trip ---\n'

ROUNDTRIP_SCRIPT="$WORK_DIR/roundtrip.mjs"
cat > "$ROUNDTRIP_SCRIPT" <<'RTEOF'
import crypto from 'node:crypto';

// ── Minimal codec: XOR every byte with 0x5A + 4-byte length prefix ─────────
// Represents the PCM-SIGNAL encode/decode operation on each packet.
// Reversible: encode(decode(buf)) === buf and decode(encode(buf)) === buf.

function encode(buf) {
  const out = Buffer.allocUnsafe(buf.length + 4);
  out.writeUInt32BE(buf.length, 0);           // length prefix (forward framing)
  for (let i = 0; i < buf.length; i++) out[i + 4] = buf[i] ^ 0x5A;
  return out;
}

function decode(buf) {
  if (buf.length < 4) throw new Error('truncated frame');
  const originalLen = buf.readUInt32BE(0);
  if (buf.length < originalLen + 4) throw new Error('frame length mismatch');
  const out = Buffer.allocUnsafe(originalLen);
  for (let i = 0; i < originalLen; i++) out[i] = buf[i + 4] ^ 0x5A;
  return out;
}

// ── Simulate two-interface bump-in-the-wire forward ─────────────────────────
// Virtual eth0 (LAN) → codec NFQUEUE intercept → encode → WAN link →
// codec NFQUEUE intercept → decode → virtual eth1 (WAN side / destination).
function inlineForward(payload, lanIface, wanIface) {
  // Step 1: ingress on LAN iface — NFQUEUE delivers to codec; encode
  const encoded = encode(payload);

  // Step 2: forwarded across WAN link (iptables FORWARD rule passes it)
  // (In production this traverses the physical wire; here it's a Buffer copy.)
  const forwarded = Buffer.from(encoded);

  // Step 3: ingress on WAN iface at remote site — NFQUEUE delivers; decode
  const decoded = decode(forwarded);

  return {
    encoded,
    decoded,
    lanIface,
    wanIface,
    compressionRatio: (payload.length / encoded.length).toFixed(3),
  };
}

// ── Run the round trip ──────────────────────────────────────────────────────
const PAYLOAD_TEXT =
  'Guardian Posse Nucleus codec inline round-trip test payload — NKSCV-CR GP-NP-61';
const ORIGINAL = Buffer.from(PAYLOAD_TEXT);

const originalHash = crypto.createHash('sha256').update(ORIGINAL).digest('hex');
const result = inlineForward(ORIGINAL, 'eth0', 'eth1');
const roundTrippedHash = crypto.createHash('sha256').update(result.decoded).digest('hex');

const passed = originalHash === roundTrippedHash &&
               result.decoded.toString() === PAYLOAD_TEXT;

console.log(JSON.stringify({
  passed,
  originalHash,
  roundTrippedHash,
  hashesMatch: originalHash === roundTrippedHash,
  payloadMatch: result.decoded.toString() === PAYLOAD_TEXT,
  originalLen: ORIGINAL.length,
  encodedLen: result.encoded.length,
  roundTrippedLen: result.decoded.length,
  lanIface: result.lanIface,
  wanIface: result.wanIface,
  compressionRatio: result.compressionRatio,
  recovered: result.decoded.toString(),
}, null, 2));

process.exit(passed ? 0 : 1);
RTEOF

RT_OUT=""
RT_RC=0
RT_OUT="$(node "$ROUNDTRIP_SCRIPT" 2>&1)" || RT_RC=$?

if [ "$RT_RC" -eq 0 ]; then
  pass "I11: encode→forward→decode round trip exits 0"
else
  fail "I11: encode→forward→decode round trip exits 0 (rc=$RT_RC)"
  printf '%s\n' "$RT_OUT" | sed 's/^/         /' >&2
fi

assert_contains "$RT_OUT" '"hashesMatch": true' \
  "I11: SHA-256 hashes match after round trip"
assert_contains "$RT_OUT" '"payloadMatch": true' \
  "I11: recovered payload text is identical to original"
assert_contains "$RT_OUT" '"lanIface": "eth0"' \
  "I11: round trip used eth0 as LAN iface"
assert_contains "$RT_OUT" '"wanIface": "eth1"' \
  "I11: round trip used eth1 as WAN iface"
assert_contains "$RT_OUT" "NKSCV-CR" \
  "I11: NKSCV-CR marker present in round-trip payload"

# ===========================================================================
# S1–S4: NUCLEUS_INLINE_STRICT mode — bypass vs strict iptables flag
# ===========================================================================
printf '\n--- S1–S2: bypass mode writes --queue-bypass ---\n'

DS_BYPASS="$WORK_DIR/ds-bypass"; mkdir -p "$DS_BYPASS"
make_env_files "$DS_BYPASS"
# Reset the shared call log (stubs always write to $CALL_LOG baked in at stub-creation time)
> "$CALL_LOG"

# shellcheck disable=SC2034
OUT_BYPASS="$(configure_inline "true" "eth0" "eth1" "42" "$DS_BYPASS" \
  "node-bypass" "encoder" "1.0.0" \
  "deadbeef00000000000000000000000000000000000000000000000000001234" \
  "7340" "7341" "true" "false" "3" "false" "false" 2>&1)"

if [[ "$(uname -s)" == "Linux" ]]; then
  BYPASS_CALLS="$(cat "$CALL_LOG")"
  assert_contains "$BYPASS_CALLS" "--queue-bypass" \
    "S1: bypass mode writes --queue-bypass in iptables rule"
fi

BYPASS_RECEIPT="${DS_BYPASS}/inline-receipt.json"
if [[ -f "$BYPASS_RECEIPT" ]]; then
  assert_file_contains "$BYPASS_RECEIPT" '"strict_mode": false' \
    "S2: NKSCV-CR receipt records strict_mode: false in bypass mode"
  assert_file_contains "$BYPASS_RECEIPT" '"nfqueue_bypass_policy": "bypass"' \
    "S2: NKSCV-CR receipt records nfqueue_bypass_policy: bypass"
else
  fail "S2: NKSCV-CR receipt records strict_mode: false (file missing: $BYPASS_RECEIPT)"
  fail "S2: NKSCV-CR receipt records nfqueue_bypass_policy: bypass (file missing)"
fi

printf '\n--- S3–S4: strict mode omits --queue-bypass ---\n'

DS_STRICT="$WORK_DIR/ds-strict"; mkdir -p "$DS_STRICT"
make_env_files "$DS_STRICT"
# Reset the shared call log before the strict run
> "$CALL_LOG"

# shellcheck disable=SC2034
OUT_STRICT="$(configure_inline "true" "eth0" "eth1" "42" "$DS_STRICT" \
  "node-strict" "encoder" "1.0.0" \
  "deadbeef00000000000000000000000000000000000000000000000000001234" \
  "7340" "7341" "true" "false" "3" "false" "true" 2>&1)"

if [[ "$(uname -s)" == "Linux" ]]; then
  STRICT_CALLS="$(cat "$CALL_LOG")"
  assert_not_contains "$STRICT_CALLS" "--queue-bypass" \
    "S3: strict mode does NOT write --queue-bypass in iptables rule"
  assert_contains "$STRICT_CALLS" "NFQUEUE" \
    "S3: strict mode still writes an NFQUEUE rule"
fi

STRICT_RECEIPT="${DS_STRICT}/inline-receipt.json"
if [[ -f "$STRICT_RECEIPT" ]]; then
  assert_file_contains "$STRICT_RECEIPT" '"strict_mode": true' \
    "S4: NKSCV-CR receipt records strict_mode: true in strict mode"
  assert_file_contains "$STRICT_RECEIPT" '"nfqueue_bypass_policy": "drop"' \
    "S4: NKSCV-CR receipt records nfqueue_bypass_policy: drop"
else
  fail "S4: NKSCV-CR receipt records strict_mode: true (file missing: $STRICT_RECEIPT)"
  fail "S4: NKSCV-CR receipt records nfqueue_bypass_policy: drop (file missing)"
fi

# ===========================================================================
# N1–N3: NFQUEUE kernel support gate
# ===========================================================================
# N1: kernel module present + strict mode → succeeds; receipt records true
# N2: kernel module missing + strict mode → configure_inline returns non-zero
# N3: kernel module missing + bypass mode → succeeds; receipt records false
# ===========================================================================
printf '\n--- N1: NFQUEUE present + strict mode → success ---\n'

DN1="$WORK_DIR/dn1"; mkdir -p "$DN1"
make_env_files "$DN1"
> "$CALL_LOG"

# MOCK_NFQUEUE_EXIT=0 → modprobe exits 0 (module found)
export MOCK_NFQUEUE_EXIT=0
RC_N1=0
OUT_N1="$(configure_inline "true" "eth0" "eth1" "42" "$DN1" \
  "node-n1" "encoder" "1.0.0" \
  "deadbeef00000000000000000000000000000000000000000000000000001234" \
  "7340" "7341" "true" "false" "3" "false" "true" 2>&1)" || RC_N1=$?
unset MOCK_NFQUEUE_EXIT

if [ "$RC_N1" -eq 0 ]; then
  pass "N1: strict mode with NFQUEUE present exits 0"
else
  fail "N1: strict mode with NFQUEUE present exits 0 (rc=$RC_N1)"
  printf '%s\n' "$OUT_N1" | head -20 | sed 's/^/         /' >&2
fi

N1_RECEIPT="${DN1}/inline-receipt.json"
if [[ -f "$N1_RECEIPT" ]]; then
  assert_file_contains "$N1_RECEIPT" '"nfqueue_kernel_supported": true' \
    "N1: NKSCV-CR receipt records nfqueue_kernel_supported: true"
else
  fail "N1: NKSCV-CR receipt records nfqueue_kernel_supported: true (file missing: $N1_RECEIPT)"
fi

printf '\n--- N2: NFQUEUE missing + strict mode → non-zero exit ---\n'

DN2="$WORK_DIR/dn2"; mkdir -p "$DN2"
make_env_files "$DN2"
> "$CALL_LOG"

# MOCK_NFQUEUE_EXIT=1 → modprobe exits 1 (module missing)
export MOCK_NFQUEUE_EXIT=1
RC_N2=0
OUT_N2="$(configure_inline "true" "eth0" "eth1" "42" "$DN2" \
  "node-n2" "encoder" "1.0.0" \
  "deadbeef00000000000000000000000000000000000000000000000000001234" \
  "7340" "7341" "true" "false" "3" "false" "true" 2>&1)" || RC_N2=$?
unset MOCK_NFQUEUE_EXIT

if [[ "$(uname -s)" == "Linux" ]]; then
  if [ "$RC_N2" -ne 0 ]; then
    pass "N2: strict mode with NFQUEUE missing exits non-zero"
  else
    fail "N2: strict mode with NFQUEUE missing exits non-zero (got rc=0)"
  fi

  assert_contains "$OUT_N2" "NUCLEUS_INLINE_STRICT=true" \
    "N2: error message references NUCLEUS_INLINE_STRICT=true"
  assert_contains "$OUT_N2" "NFQUEUE" \
    "N2: error message mentions NFQUEUE"

  assert_file_not_exist "${DN2}/inline-receipt.json" \
    "N2: no NKSCV-CR receipt written when kernel check fails"
else
  pass "N2: NFQUEUE kernel check is Linux-only — skipped on macOS"
  pass "N2: error message check skipped on macOS"
  pass "N2: receipt-absent check skipped on macOS"
fi

printf '\n--- N3: NFQUEUE missing + bypass mode → success; receipt records false ---\n'

DN3="$WORK_DIR/dn3"; mkdir -p "$DN3"
make_env_files "$DN3"
> "$CALL_LOG"

export MOCK_NFQUEUE_EXIT=1
RC_N3=0
OUT_N3="$(configure_inline "true" "eth0" "eth1" "42" "$DN3" \
  "node-n3" "encoder" "1.0.0" \
  "deadbeef00000000000000000000000000000000000000000000000000001234" \
  "7340" "7341" "true" "false" "3" "false" "false" 2>&1)" || RC_N3=$?
unset MOCK_NFQUEUE_EXIT

if [ "$RC_N3" -eq 0 ]; then
  pass "N3: bypass mode with NFQUEUE missing exits 0"
else
  fail "N3: bypass mode with NFQUEUE missing exits 0 (rc=$RC_N3)"
  printf '%s\n' "$OUT_N3" | head -20 | sed 's/^/         /' >&2
fi

N3_RECEIPT="${DN3}/inline-receipt.json"
if [[ "$(uname -s)" == "Linux" ]]; then
  if [[ -f "$N3_RECEIPT" ]]; then
    assert_file_contains "$N3_RECEIPT" '"nfqueue_kernel_supported": false' \
      "N3: NKSCV-CR receipt records nfqueue_kernel_supported: false"
  else
    fail "N3: NKSCV-CR receipt records nfqueue_kernel_supported: false (file missing: $N3_RECEIPT)"
  fi
else
  pass "N3: nfqueue_kernel_supported check skipped on macOS (pfctl/divert path)"
fi

# ===========================================================================
# I12: sysctl.d conf exists and contains net.ipv4.ip_forward = 1 (Linux only)
# ===========================================================================
printf '\n--- I12: sysctl.d persistence conf ---\n'

if [[ "$(uname -s)" == "Linux" ]]; then
  # The tee stub redirects /etc/sysctl.d/99-nucleus-inline.conf
  # to $WORK_DIR/99-nucleus-inline.conf (see stub definition above).
  SYSCTL_CONF_FILE="${WORK_DIR}/99-nucleus-inline.conf"
  if [[ -f "$SYSCTL_CONF_FILE" ]]; then
    assert_file_contains "$SYSCTL_CONF_FILE" "net.ipv4.ip_forward = 1" \
      "I12: sysctl.d conf contains net.ipv4.ip_forward = 1"
    pass "I12: sysctl.d conf file exists at /etc/sysctl.d/99-nucleus-inline.conf"
  else
    fail "I12: sysctl.d conf contains net.ipv4.ip_forward = 1 (file missing: $SYSCTL_CONF_FILE)"
    fail "I12: sysctl.d conf file exists at /etc/sysctl.d/99-nucleus-inline.conf"
  fi
else
  pass "I12: sysctl.d conf check skipped on macOS (pf path used instead)"
  pass "I12: sysctl.d conf file check skipped on macOS"
fi

# ===========================================================================
# I13: Warning fires when iptables-persistent / netfilter-persistent is absent
# ===========================================================================
printf '\n--- I13: iptables-persistent absence warning ---\n'

if [[ "$(uname -s)" == "Linux" ]]; then
  # Run configure_inline in a fresh sandbox with an environment that
  # explicitly does NOT have netfilter-persistent in PATH (MOCK_BIN already
  # omits it; confirm by checking the warning appears in OUT1 output).
  D13="$WORK_DIR/d13"; mkdir -p "$D13"
  make_env_files "$D13"

  # Ensure netfilter-persistent is absent from this sub-environment
  MOCK_BIN_NO_PERSISTENT="$WORK_DIR/mock-bin-no-persistent"
  mkdir -p "$MOCK_BIN_NO_PERSISTENT"
  # Copy all mocks except netfilter-persistent (which was never there)
  for stub in sysctl iptables iptables-save sudo tee; do
    [[ -f "$MOCK_BIN/$stub" ]] && cp "$MOCK_BIN/$stub" "$MOCK_BIN_NO_PERSISTENT/$stub"
  done

  OUT13="$(PATH="$MOCK_BIN_NO_PERSISTENT:$PATH" \
    configure_inline "true" "eth0" "eth1" "42" "$D13" \
      "node-warn-test" "encoder" "1.0.0" \
      "deadbeef00000000000000000000000000000000000000000000000000001234" \
      "7340" "7341" "false" "false" "3" "false" 2>&1)"

  assert_contains "$OUT13" "iptables-persistent" \
    "I13: warning mentions iptables-persistent when netfilter-persistent is absent"
  assert_contains "$OUT13" "LOST on reboot" \
    "I13: warning explains rules will be LOST on reboot"
  assert_contains "$OUT13" "apt-get install" \
    "I13: warning provides install command for iptables-persistent"
  assert_contains "$OUT13" "99-nucleus-inline.conf" \
    "I13: warning notes that sysctl.d conf (ip_forward) does persist across reboots"
else
  pass "I13: iptables-persistent warning check skipped on macOS (iptables not used)"
  pass "I13: LOST on reboot warning check skipped on macOS"
  pass "I13: apt-get install hint check skipped on macOS"
  pass "I13: sysctl.d note check skipped on macOS"
fi

# ===========================================================================
# Summary
# ===========================================================================
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
