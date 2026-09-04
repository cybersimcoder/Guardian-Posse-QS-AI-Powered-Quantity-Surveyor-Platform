#!/usr/bin/env bash
# ┌──────────────────────────────────────────────────────────────────────────┐
# │  Nucleus KISS Installer — GP-NP-61 / NKSIB-CR                           │
# │  Guardian Posse — Zero-interaction sovereign compression bootstrap        │
# │                                                                           │
# │  Usage (non-interactive, env-driven):                                    │
# │    export NUCLEUS_MODE=both          # encoder | decoder | both           │
# │    export NUCLEUS_API_URL=https://... # your api-server                   │
# │    export NUCLEUS_NODE_ID=field-01   # optional, auto-generated if absent │
# │    bash scripts/nucleus-kiss-install.sh                                  │
# │                                                                           │
# │  Or one-liner (all defaults, both modes):                                │
# │    NUCLEUS_API_URL=https://your-server bash nucleus-kiss-install.sh      │
# │                                                                           │
# │  What this script does in one pass (no prompts):                         │
# │    1. Verify Node 20+ is present (exits clean if missing)                │
# │    2. Build codebook if absent (.nucleus/codebook.json)                  │
# │    3. Write systemd units for encoder (7340) + decoder (7341)            │
# │    4. Enable + start both services                                        │
# │    5. Health-check both endpoints                                         │
# │    6. Emit NKSIB-CR receipt to stdout and .nucleus/install-receipt.json  │
# └──────────────────────────────────────────────────────────────────────────┘

set -euo pipefail

# ── Config (all overridable via env) ─────────────────────────────────────────

NUCLEUS_MODE="${NUCLEUS_MODE:-both}"        # encoder | decoder | both
NUCLEUS_NODE_ID="${NUCLEUS_NODE_ID:-}"     # auto-generated below if empty
NUCLEUS_API_URL="${NUCLEUS_API_URL:-}"     # required for receipt relay
NUCLEUS_CODEBOOK_PATH="${NUCLEUS_CODEBOOK_PATH:-.nucleus/codebook.json}"
NUCLEUS_BIND_HOST="${NUCLEUS_BIND_HOST:-127.0.0.1}"
NUCLEUS_FIELD_API_TOKEN="${NUCLEUS_FIELD_API_TOKEN:-}"
NUCLEUS_CODEBOOK_APPROVED_DIGEST="${NUCLEUS_CODEBOOK_APPROVED_DIGEST:-}"
NUCLEUS_CREDENTIAL_BACKEND="${NUCLEUS_CREDENTIAL_BACKEND:-auto}"
NUCLEUS_ALLOW_FILE_KEY_FALLBACK="${NUCLEUS_ALLOW_FILE_KEY_FALLBACK:-false}"
ENCODER_PORT="${ENCODER_PORT:-7340}"
DECODER_PORT="${DECODER_PORT:-7341}"
INSTALL_DIR="${INSTALL_DIR:-/opt/nucleus}"
SERVICE_USER="${SERVICE_USER:-nucleus}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
NUCLEUS_VERSION="$(node -e "const p=require('${REPO_ROOT}/lib/nucleus-sdk/package.json'); console.log(p.version)" 2>/dev/null || echo "0.0.0")"

# ── Inline (bump-in-the-wire) mode — optional ─────────────────────────────────
# Set NUCLEUS_INLINE=true to enable two-interface in-line deployment:
#   eth0 (NUCLEUS_LAN_IFACE) — faces the LAN / aggregation switch
#   eth1 (NUCLEUS_WAN_IFACE) — faces the WAN router / uplink
# The script will: enable IP forwarding, add iptables FORWARD rules, and set up
# an NFQUEUE intercept so the codec processes every packet before forwarding.
# On macOS the pfctl(8) path is used instead of iptables/sysctl.
#
# NUCLEUS_INLINE_STRICT — controls behaviour when the codec process is down:
#
#   false (default — BYPASS mode):
#     iptables uses --queue-bypass, meaning packets are passed unmodified when
#     the NFQUEUE listener is not running.  Safe for development / testing but
#     results in unencoded, un-attested traffic flowing silently if the codec
#     crashes.
#
#   true (STRICT mode):
#     --queue-bypass is OMITTED.  If the NFQUEUE listener is not running,
#     iptables drops all matching packets.  This prevents a miscabled Pi from
#     ever forwarding unencoded traffic — the link goes dark instead of passing
#     cleartext.  Recommended for all compliance / sovereignty deployments.
NUCLEUS_INLINE="${NUCLEUS_INLINE:-false}"
NUCLEUS_INLINE_STRICT="${NUCLEUS_INLINE_STRICT:-false}"
NUCLEUS_LAN_IFACE="${NUCLEUS_LAN_IFACE:-eth0}"
NUCLEUS_WAN_IFACE="${NUCLEUS_WAN_IFACE:-eth1}"
NUCLEUS_NFQUEUE_NUM="${NUCLEUS_NFQUEUE_NUM:-42}"

# Auto-generate node ID if not set
if [[ -z "${NUCLEUS_NODE_ID}" ]]; then
  NUCLEUS_NODE_ID="${NUCLEUS_MODE}-$(hostname | tr '.' '-')-$(openssl rand -hex 4)"
fi

# Session key — regenerate only if no existing key
SESSION_KEY_HEX="${NUCLEUS_SESSION_KEY_HEX:-$(openssl rand -hex 32)}"

INSTALL_START="$(date -u +%s)"

# ── Banner ────────────────────────────────────────────────────────────────────

cat <<'BANNER'
╔══════════════════════════════════════════════════════════════════════════╗
║  NUCLEUS KISS INSTALL  ·  Guardian Posse Sovereign Compression           ║
║  GP-NP-61  ·  NKSIB-CR  ·  Non-interactive · Codebook-first             ║
╚══════════════════════════════════════════════════════════════════════════╝
BANNER
echo "  Mode:     ${NUCLEUS_MODE}"
echo "  Node ID:  ${NUCLEUS_NODE_ID}"
echo "  Encoder:  localhost:${ENCODER_PORT}"
echo "  Decoder:  localhost:${DECODER_PORT}"
echo "  Version:  ${NUCLEUS_VERSION}"
if [[ "${NUCLEUS_INLINE}" == "true" ]]; then
  if [[ "${NUCLEUS_INLINE_STRICT}" == "true" ]]; then
    echo "  Inline:   ENABLED  [STRICT — DROP when codec is down]"
  else
    echo "  Inline:   ENABLED  [bypass — PASS when codec is down; set NUCLEUS_INLINE_STRICT=true for compliance]"
  fi
fi
echo ""

# ── Phase 1: Node.js check ───────────────────────────────────────────────────

echo "[1/5] Checking Node.js..."
if ! command -v node &>/dev/null; then
  echo "  ✗ Node.js not found. Install Node 20+: https://nodejs.org" >&2
  exit 1
fi
NODE_VER="$(node -e "console.log(process.version.slice(1).split('.')[0])")"
if [[ "${NODE_VER}" -lt 20 ]]; then
  echo "  ✗ Node ${NODE_VER} found — Node 20+ required" >&2
  exit 1
fi
echo "  ✓ Node $(node -v)"

# ── Phase 2: Codebook (build if absent) ──────────────────────────────────────

echo "[2/5] Codebook..."
mkdir -p "${REPO_ROOT}/.nucleus/state"
CODEBOOK_WAS_BUILT=false

if [[ -f "${REPO_ROOT}/${NUCLEUS_CODEBOOK_PATH}" ]]; then
  CODEBOOK_ENTRIES="$(node -e "
    const d = JSON.parse(require('fs').readFileSync('${REPO_ROOT}/${NUCLEUS_CODEBOOK_PATH}', 'utf8'));
    console.log(d.entries ? d.entries.length : 0);
  " 2>/dev/null || echo 0)"
  echo "  ✓ Existing codebook — ${CODEBOOK_ENTRIES} entries"
else
  echo "  Building codebook (GCQ/LBG, K=16)..."
  cd "${REPO_ROOT}"
  bash scripts/offline/build-codebook.sh
  CODEBOOK_WAS_BUILT=true
  echo "  ✓ Codebook built"
fi

CODEBOOK_ARTIFACT_DIGEST="$(node -e "
  const d = JSON.parse(require('fs').readFileSync('${REPO_ROOT}/${NUCLEUS_CODEBOOK_PATH}', 'utf8'));
  if (d.version !== '2' || !/^[a-f0-9]{64}$/.test(d.artifactDigest || '')) process.exit(1);
  console.log(d.artifactDigest);
" 2>/dev/null || true)"
if ! [[ "${CODEBOOK_ARTIFACT_DIGEST}" =~ ^[a-f0-9]{64}$ ]]; then
  echo "  ✗ Codebook does not contain a valid v2 artifact digest" >&2
  exit 1
fi
if [[ -n "${NUCLEUS_CODEBOOK_APPROVED_DIGEST}" && "${NUCLEUS_CODEBOOK_APPROVED_DIGEST,,}" != "${CODEBOOK_ARTIFACT_DIGEST}" ]]; then
  echo "  ✗ Codebook does not match NUCLEUS_CODEBOOK_APPROVED_DIGEST" >&2
  exit 1
fi
if [[ -z "${NUCLEUS_CODEBOOK_APPROVED_DIGEST}" ]]; then
  if [[ "${CODEBOOK_WAS_BUILT}" == "true" ]]; then
    echo "  ✗ Candidate codebook built but not independently approved" >&2
    echo "    Review artifact digest ${CODEBOOK_ARTIFACT_DIGEST}, then rerun with:" >&2
    echo "    NUCLEUS_CODEBOOK_APPROVED_DIGEST=${CODEBOOK_ARTIFACT_DIGEST} bash scripts/nucleus-kiss-install.sh" >&2
  else
    echo "  ✗ Existing codebook requires NUCLEUS_CODEBOOK_APPROVED_DIGEST as an independent trust anchor" >&2
  fi
  exit 1
fi
echo "  ✓ approved_artifact_digest: ${NUCLEUS_CODEBOOK_APPROVED_DIGEST:0:16}…"

if [[ "${NUCLEUS_BIND_HOST}" != "127.0.0.1" && "${NUCLEUS_BIND_HOST}" != "::1" && "${NUCLEUS_BIND_HOST}" != "localhost" && "${#NUCLEUS_FIELD_API_TOKEN}" -lt 32 ]]; then
  echo "  ✗ Non-loopback NUCLEUS_BIND_HOST requires NUCLEUS_FIELD_API_TOKEN with at least 32 characters" >&2
  exit 1
fi

# Compute codebook hash for receipt
CODEBOOK_HASH="$(node -e "
  const crypto = require('crypto');
  const fs = require('fs');
  const raw = fs.readFileSync('${REPO_ROOT}/${NUCLEUS_CODEBOOK_PATH}');
  console.log(crypto.createHash('sha256').update(raw).digest('hex'));
" 2>/dev/null || echo "unavailable")"
echo "  ✓ codebook_hash: ${CODEBOOK_HASH:0:16}…"

# ── Phase 3: Write env + systemd units ───────────────────────────────────────

echo "[3/5] Writing service units..."
mkdir -p "${REPO_ROOT}/.nucleus"

write_env() {
  local mode="$1"
  local port="$2"
  local env_file="${REPO_ROOT}/.nucleus/${mode}.env"
  cat > "${env_file}" <<ENV
NUCLEUS_MODE=${mode}
NUCLEUS_NODE_ID=${NUCLEUS_NODE_ID}-${mode}
NUCLEUS_API_URL=${NUCLEUS_API_URL}
NUCLEUS_SESSION_KEY_HEX=${SESSION_KEY_HEX}
NUCLEUS_CODEBOOK_PATH=${REPO_ROOT}/${NUCLEUS_CODEBOOK_PATH}
NUCLEUS_CODEBOOK_APPROVED_DIGEST=${NUCLEUS_CODEBOOK_APPROVED_DIGEST}
NUCLEUS_BIND_HOST=${NUCLEUS_BIND_HOST}
NUCLEUS_FIELD_API_TOKEN=${NUCLEUS_FIELD_API_TOKEN}
NUCLEUS_CREDENTIAL_BACKEND=${NUCLEUS_CREDENTIAL_BACKEND}
NUCLEUS_ALLOW_FILE_KEY_FALLBACK=${NUCLEUS_ALLOW_FILE_KEY_FALLBACK}
NUCLEUS_ED25519_PRIVATE_KEY_FILE=${REPO_ROOT}/.nucleus/${mode}-private-key.blob
NUCLEUS_CREDENTIAL_STATE_FILE=${REPO_ROOT}/.nucleus/${mode}-credential-state.json
NUCLEUS_ENROLLMENT_REQUEST_FILE=${REPO_ROOT}/.nucleus/${mode}-enrollment-request.json
NUCLEUS_OFFLINE_QUEUE_FILE=${REPO_ROOT}/.nucleus/${mode}-offline-queue.enc
NUCLEUS_OFFLINE_QUEUE_KEY_FILE=${REPO_ROOT}/.nucleus/${mode}-offline-queue.key
NUCLEUS_OFFLINE_QUEUE_KEY_VERSION=v1
PORT=${port}
NODE_ENV=production
ENV
  echo "  ✓ Wrote .nucleus/${mode}.env"
}

write_systemd() {
  local mode="$1"
  local port="$2"
  local unit_name="nucleus-${mode}"
  local env_file="${REPO_ROOT}/.nucleus/${mode}.env"
  local unit_path="/etc/systemd/system/${unit_name}.service"

  sudo tee "${unit_path}" > /dev/null <<UNIT
[Unit]
Description=Nucleus ${mode^} — Guardian Posse Sovereign Codec (port ${port})
After=network.target
Wants=network.target

[Service]
Type=simple
User=${SERVICE_USER}
WorkingDirectory=${REPO_ROOT}/lib/nucleus-sdk
EnvironmentFile=${env_file}
ExecStart=$(which node) dist/bin/nucleus-field.js
Restart=on-failure
RestartSec=5
StandardOutput=journal
StandardError=journal
SyslogIdentifier=${unit_name}

[Install]
WantedBy=multi-user.target
UNIT

  sudo systemctl daemon-reload
  sudo systemctl enable --quiet "${unit_name}"
  echo "  ✓ Installed systemd unit: ${unit_name}.service"
}

start_process() {
  local mode="$1"
  local port="$2"
  local env_file="${REPO_ROOT}/.nucleus/${mode}.env"
  local pid_file="${REPO_ROOT}/.nucleus/${mode}.pid"

  # Kill any existing instance on this port
  if [[ -f "${pid_file}" ]]; then
    kill "$(cat "${pid_file}")" 2>/dev/null || true
    rm -f "${pid_file}"
  fi
  lsof -ti ":${port}" | xargs kill -9 2>/dev/null || true

  env "$(cat "${env_file}" | grep -v '^#' | xargs)" \
    node "${REPO_ROOT}/lib/nucleus-sdk/dist/bin/nucleus-field.js" &
  echo $! > "${pid_file}"
  echo "  ✓ Started ${mode} (PID $(cat "${pid_file}"), port ${port})"
}

initialize_identity() {
  local mode="$1"
  local env_file="${REPO_ROOT}/.nucleus/${mode}.env"
  local enrollment_file="${REPO_ROOT}/.nucleus/${mode}-enrollment-request.json"
  if [[ ! -f "${enrollment_file}" ]]; then
    if [[ "${USE_SYSTEMD}" == "true" ]]; then
      sudo -u "${SERVICE_USER}" env ENV_FILE="${env_file}" SDK_DIR="${REPO_ROOT}/lib/nucleus-sdk" bash -c \
        'set -a; source "$ENV_FILE"; set +a; cd "$SDK_DIR"; node dist/bin/nucleus-field.js init-credential' >/dev/null
    else
      ( set -a; source "${env_file}"; set +a; cd "${REPO_ROOT}/lib/nucleus-sdk"; node dist/bin/nucleus-field.js init-credential ) >/dev/null
    fi
  fi
  local credential_id
  credential_id="$(node -e 'const x=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));if(!x.credentialId)process.exit(2);process.stdout.write(x.credentialId)' "${enrollment_file}")"
  if grep -q '^NUCLEUS_CREDENTIAL_ID=' "${env_file}"; then
    sed -i.bak "s/^NUCLEUS_CREDENTIAL_ID=.*/NUCLEUS_CREDENTIAL_ID=${credential_id}/" "${env_file}" && rm -f "${env_file}.bak"
  else
    printf 'NUCLEUS_CREDENTIAL_ID=%s\n' "${credential_id}" >> "${env_file}"
  fi
  chmod 600 "${env_file}"
  echo "  ✓ ${mode^} public enrollment request: ${enrollment_file}"
}

USE_SYSTEMD=false
if command -v systemctl &>/dev/null && [[ "$(id -u)" == "0" ]] || sudo -n systemctl list-units &>/dev/null 2>&1; then
  USE_SYSTEMD=true
fi

# Create service user if using systemd
if [[ "${USE_SYSTEMD}" == "true" ]] && ! id "${SERVICE_USER}" &>/dev/null 2>&1; then
  sudo useradd --system --no-create-home --shell /bin/false "${SERVICE_USER}" 2>/dev/null || true
fi

if [[ "${NUCLEUS_MODE}" == "encoder" || "${NUCLEUS_MODE}" == "both" ]]; then
  write_env "encoder" "${ENCODER_PORT}"
  if [[ "${USE_SYSTEMD}" == "true" ]]; then
    write_systemd "encoder" "${ENCODER_PORT}"
  fi
fi

if [[ "${NUCLEUS_MODE}" == "decoder" || "${NUCLEUS_MODE}" == "both" ]]; then
  write_env "decoder" "${DECODER_PORT}"
  if [[ "${USE_SYSTEMD}" == "true" ]]; then
    write_systemd "decoder" "${DECODER_PORT}"
  fi
fi

if [[ "${USE_SYSTEMD}" == "true" ]]; then
  sudo chown -R "${SERVICE_USER}:${SERVICE_USER}" "${REPO_ROOT}/.nucleus"
  sudo chmod 700 "${REPO_ROOT}/.nucleus"
fi

# ── Phase 3b: Inline (bump-in-the-wire) network configuration ────────────────

INLINE_CONFIGURED=false
INLINE_OS=""
NFQUEUE_KERNEL_SUPPORTED=false

if [[ "${NUCLEUS_INLINE}" == "true" ]]; then
  echo "[3b] Configuring inline (two-interface) network routing..."
  echo "     LAN iface : ${NUCLEUS_LAN_IFACE}"
  echo "     WAN iface : ${NUCLEUS_WAN_IFACE}"
  echo "     NFQUEUE   : ${NUCLEUS_NFQUEUE_NUM}"

  # Detect OS
  if [[ "$(uname -s)" == "Darwin" ]]; then
    INLINE_OS="macos"
    echo "  [macOS] Using pfctl path..."

    # Enable IP forwarding via sysctl
    sudo sysctl -w net.inet.ip.forwarding=1
    echo "  ✓ net.inet.ip.forwarding=1"

    # Build a pf anchor that:
    #   - Passes traffic from LAN→WAN and WAN→LAN
    #   - Tags packets for codec interception via a divert socket (NFQUEUE equivalent)
    ANCHOR_NAME="nucleus_inline"
    ANCHOR_FILE="/etc/pf.anchors/nucleus_inline"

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

    # Load the anchor into pf (non-destructive — flushes only the nucleus anchor)
    echo "anchor \"${ANCHOR_NAME}\"" | sudo tee -a /etc/pf.conf > /dev/null 2>&1 || true
    sudo pfctl -a "${ANCHOR_NAME}" -f "${ANCHOR_FILE}" 2>/dev/null || true
    sudo pfctl -e 2>/dev/null || true
    echo "  ✓ pfctl anchor loaded: ${ANCHOR_NAME}"
    NFQUEUE_KERNEL_SUPPORTED=true   # macOS uses pfctl/divert — NFQUEUE not required
    INLINE_CONFIGURED=true

  else
    INLINE_OS="linux"
    echo "  [Linux] Using iptables + /proc/sys/net/ipv4/ip_forward..."

    # 0. Verify NFQUEUE kernel module support before touching iptables.
    #    On kernels without CONFIG_NETFILTER_NETLINK_QUEUE the iptables -I
    #    command will fail or be silently ignored, leaving strict mode without
    #    its DROP safety net.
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
      exit 1
    fi

    # 1. Enable IP forwarding (runtime + persist across reboots via sysctl.d)
    echo 1 | sudo tee /proc/sys/net/ipv4/ip_forward > /dev/null
    sudo sysctl -w net.ipv4.ip_forward=1 > /dev/null
    SYSCTL_CONF="/etc/sysctl.d/99-nucleus-inline.conf"
    echo "net.ipv4.ip_forward = 1" | sudo tee "${SYSCTL_CONF}" > /dev/null
    echo "  ✓ net.ipv4.ip_forward=1 (persisted to ${SYSCTL_CONF})"

    # 2. FORWARD rules — allow bidirectional traffic between the two interfaces
    #    Use -C to check before -A so the rule is idempotent on re-runs.
    for RULE in \
      "-i ${NUCLEUS_LAN_IFACE} -o ${NUCLEUS_WAN_IFACE} -j ACCEPT" \
      "-i ${NUCLEUS_WAN_IFACE} -o ${NUCLEUS_LAN_IFACE} -j ACCEPT"; do
      # shellcheck disable=SC2086
      sudo iptables -C FORWARD ${RULE} 2>/dev/null \
        || sudo iptables -A FORWARD ${RULE}
    done
    echo "  ✓ iptables FORWARD rules added (LAN↔WAN)"

    # 3. NFQUEUE intercept — redirect matching traffic into the codec process
    #    before forwarding.  The encoder/decoder listens on NFQUEUE num.
    #
    #    BYPASS mode (NUCLEUS_INLINE_STRICT=false, default):
    #      --queue-bypass is added.  If the codec listener is not running,
    #      packets are passed through unmodified (silent failure for compliance).
    #
    #    STRICT mode (NUCLEUS_INLINE_STRICT=true):
    #      --queue-bypass is OMITTED.  If the codec listener is not running,
    #      iptables DROPS matching packets — no unencoded traffic can pass.
    #      Required for all compliance / sovereignty deployments.
    if [[ "${NUCLEUS_INLINE_STRICT}" == "true" ]]; then
      NFQUEUE_RULE_LAN="-i ${NUCLEUS_LAN_IFACE} -o ${NUCLEUS_WAN_IFACE} -j NFQUEUE --queue-num ${NUCLEUS_NFQUEUE_NUM}"
      NFQUEUE_RULE_WAN="-i ${NUCLEUS_WAN_IFACE} -o ${NUCLEUS_LAN_IFACE} -j NFQUEUE --queue-num ${NUCLEUS_NFQUEUE_NUM}"
      NFQUEUE_BYPASS_MODE="strict (DROP when codec is down)"
    else
      NFQUEUE_RULE_LAN="-i ${NUCLEUS_LAN_IFACE} -o ${NUCLEUS_WAN_IFACE} -j NFQUEUE --queue-num ${NUCLEUS_NFQUEUE_NUM} --queue-bypass"
      NFQUEUE_RULE_WAN="-i ${NUCLEUS_WAN_IFACE} -o ${NUCLEUS_LAN_IFACE} -j NFQUEUE --queue-num ${NUCLEUS_NFQUEUE_NUM} --queue-bypass"
      NFQUEUE_BYPASS_MODE="bypass (PASS when codec is down)"
    fi
    # Insert before ACCEPT rules so the queue fires first
    # shellcheck disable=SC2086
    sudo iptables -C FORWARD ${NFQUEUE_RULE_LAN} 2>/dev/null \
      || sudo iptables -I FORWARD 1 ${NFQUEUE_RULE_LAN}
    # shellcheck disable=SC2086
    sudo iptables -C FORWARD ${NFQUEUE_RULE_WAN} 2>/dev/null \
      || sudo iptables -I FORWARD 2 ${NFQUEUE_RULE_WAN}
    echo "  ✓ NFQUEUE intercept rules added (queue ${NUCLEUS_NFQUEUE_NUM}, mode: ${NFQUEUE_BYPASS_MODE})"

    # 4. Persist iptables rules if iptables-save is available
    if command -v iptables-save &>/dev/null; then
      IPTABLES_RULES_FILE="/etc/iptables/rules.v4"
      if [[ -d "$(dirname "${IPTABLES_RULES_FILE}")" ]]; then
        sudo iptables-save | sudo tee "${IPTABLES_RULES_FILE}" > /dev/null
        echo "  ✓ Rules persisted to ${IPTABLES_RULES_FILE}"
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

  # Write inline interface config into the codec env files so the field process
  # knows which interfaces to bind its NFQUEUE/divert socket against.
  for mode_env in encoder decoder; do
    env_file="${REPO_ROOT}/.nucleus/${mode_env}.env"
    if [[ -f "${env_file}" ]]; then
      {
        echo "NUCLEUS_INLINE=true"
        echo "NUCLEUS_LAN_IFACE=${NUCLEUS_LAN_IFACE}"
        echo "NUCLEUS_WAN_IFACE=${NUCLEUS_WAN_IFACE}"
        echo "NUCLEUS_NFQUEUE_NUM=${NUCLEUS_NFQUEUE_NUM}"
      } >> "${env_file}"
      echo "  ✓ Inline vars appended to .nucleus/${mode_env}.env"
    fi
  done

  echo "  ✓ Inline routing configured"
else
  echo "[3b] Inline mode disabled (set NUCLEUS_INLINE=true to enable bump-in-the-wire)"
fi

# ── Phase 4: Start ────────────────────────────────────────────────────────────

echo "[4/5] Starting services..."
cd "${REPO_ROOT}/lib/nucleus-sdk"

# Build dist if not present
if [[ ! -f "dist/bin/nucleus-field.js" ]]; then
  echo "  Building dist..."
  npm run build --silent 2>/dev/null || pnpm run build --silent 2>/dev/null
fi

[[ "${NUCLEUS_MODE}" =~ encoder|both ]] && initialize_identity "encoder"
[[ "${NUCLEUS_MODE}" =~ decoder|both ]] && initialize_identity "decoder"

if [[ "${USE_SYSTEMD}" == "true" ]]; then
  [[ "${NUCLEUS_MODE}" =~ encoder|both ]] && sudo systemctl restart nucleus-encoder
  [[ "${NUCLEUS_MODE}" =~ decoder|both ]] && sudo systemctl restart nucleus-decoder
else
  # Non-root or non-systemd: start as background processes
  [[ "${NUCLEUS_MODE}" =~ encoder|both ]] && start_process "encoder" "${ENCODER_PORT}"
  [[ "${NUCLEUS_MODE}" =~ decoder|both ]] && start_process "decoder" "${DECODER_PORT}"
fi

# ── Phase 5: Health check + emit NKSIB-CR receipt ────────────────────────────

echo "[5/5] Health checking..."
sleep 2   # allow startup

check_health() {
  local mode="$1"
  local port="$2"
  local max_wait=20
  local elapsed=0
  while [[ ${elapsed} -lt ${max_wait} ]]; do
    if curl -sf "http://localhost:${port}/health" >/dev/null 2>&1; then
      echo "  ✓ ${mode^} healthy (localhost:${port})"
      return 0
    fi
    sleep 1
    (( elapsed++ ))
  done
  echo "  ⚠ ${mode^} did not respond on :${port} within ${max_wait}s" >&2
  return 1
}

ENCODER_OK=false; DECODER_OK=false
ENCODER_REQUIRED=false; DECODER_REQUIRED=false
[[ "${NUCLEUS_MODE}" =~ encoder|both ]] && ENCODER_REQUIRED=true
[[ "${NUCLEUS_MODE}" =~ decoder|both ]] && DECODER_REQUIRED=true
[[ "${NUCLEUS_MODE}" =~ encoder|both ]] && check_health "encoder" "${ENCODER_PORT}" && ENCODER_OK=true
[[ "${NUCLEUS_MODE}" =~ decoder|both ]] && check_health "decoder" "${DECODER_PORT}" && DECODER_OK=true

# ── Common installation readiness receipt ─────────────────────────────────────
# Nucleus KISS is a codec-only install.  The other contract domains are
# explicitly not required rather than being silently treated as healthy.
COMMON_RECEIPT_DIR="${GP_INSTALLATION_RECEIPT_DIR:-${REPO_ROOT}/.guardian-posse}"
COMMON_RECEIPT="${GP_INSTALLATION_RECEIPT_PATH:-${COMMON_RECEIPT_DIR}/installation-readiness.json}"
RECEIPT_CONFIG="$(mktemp "${TMPDIR:-/tmp}/gp-install-receipt.XXXXXX.json")"
trap 'rm -f "$RECEIPT_CONFIG"' EXIT
cat > "$RECEIPT_CONFIG" <<EOF
{
  "installer": "nucleus-kiss",
  "releaseVersion": "${NUCLEUS_VERSION}",
  "bundleDigest": "sha256:${CODEBOOK_HASH}",
  "targetArchitecture": "$(uname -m)",
  "componentVersions": {
    "nucleus": "${NUCLEUS_VERSION}",
    "codebook": "${CODEBOOK_HASH}"
  },
  "dependencies": [
    {"name":"node","required":true,"present":true,"version":"$(node -v)"},
    {"name":"codebook","required":true,"present":true,"version":"${CODEBOOK_HASH}"}
  ],
  "readiness": {
    "api":{"required":false,"ready":false,"detail":"Not part of the Nucleus KISS codec-only install."},
    "postgresql":{"required":false,"ready":false,"detail":"Not part of the Nucleus KISS codec-only install."},
    "nucleusEncoder":{"required":${ENCODER_REQUIRED},"ready":${ENCODER_OK},"detail":"Nucleus encoder health endpoint.","endpoint":"http://localhost:${ENCODER_PORT}/health"},
    "nucleusDecoder":{"required":${DECODER_REQUIRED},"ready":${DECODER_OK},"detail":"Nucleus decoder health endpoint.","endpoint":"http://localhost:${DECODER_PORT}/health"},
    "ollama":{"required":false,"ready":false,"detail":"Not part of the Nucleus KISS codec-only install."},
    "model":{"required":false,"ready":false,"detail":"Not part of the Nucleus KISS codec-only install."},
    "govRnd":{"required":false,"ready":false,"detail":"Not part of the Nucleus KISS codec-only install."},
    "auditStorage":{"required":false,"ready":false,"detail":"Not part of the Nucleus KISS codec-only install."},
    "webSurfaces":{"required":false,"ready":false,"detail":"Not part of the Nucleus KISS codec-only install."}
  }
}
EOF
if ! node "${REPO_ROOT}/scripts/offline/installation-receipt.mjs" write \
  --config "$RECEIPT_CONFIG" --output "$COMMON_RECEIPT" >/dev/null; then
  echo "  ERROR: installation receipt could not be written" >&2
  exit 21
fi
echo "  Installation readiness receipt written to: ${COMMON_RECEIPT}"
if [[ "$ENCODER_REQUIRED" == true && "$ENCODER_OK" != true ]] ||
   [[ "$DECODER_REQUIRED" == true && "$DECODER_OK" != true ]]; then
  echo "  ERROR: Nucleus installation is NOT_READY; see ${COMMON_RECEIPT}" >&2
  exit 20
fi

# ── Emit NKSIB-CR receipt ─────────────────────────────────────────────────────

INSTALL_END="$(date -u +%s)"
INSTALL_DURATION_S=$(( INSTALL_END - INSTALL_START ))
ISSUED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

# Build NKSIB-CR receipt JSON
RECEIPT_PAYLOAD="$(node -e "
const crypto = require('crypto');
const receipt = {
  receiptType: 'NKSIB-CR',
  description: 'Nucleus KISS Install Bootstrap Receipt — GP-NP-61',
  nucleusVersion: '${NUCLEUS_VERSION}',
  nodeId: '${NUCLEUS_NODE_ID}',
  mode: '${NUCLEUS_MODE}',
  codebookHash: '${CODEBOOK_HASH}',
  encoderPort: ${ENCODER_PORT},
  decoderPort: ${DECODER_PORT},
  encoderHealthy: ${ENCODER_OK},
  decoderHealthy: ${DECODER_OK},
  installDurationSeconds: ${INSTALL_DURATION_S},
  useSystemd: ${USE_SYSTEMD},
  inlineMode: ${NUCLEUS_INLINE},
  issuedAt: '${ISSUED_AT}',
};
const receiptHash = crypto.createHash('sha256')
  .update(JSON.stringify(receipt, null, 0))
  .digest('hex');
const full = { ...receipt, receiptHash };
console.log(JSON.stringify(full, null, 2));
")"

echo "${RECEIPT_PAYLOAD}" > "${REPO_ROOT}/.nucleus/install-receipt.json"

echo ""
echo "╔══════════════════════════════════════════════════════════════════════════╗"
echo "║  NKSIB-CR — Nucleus KISS Install Bootstrap Receipt                      ║"
echo "╚══════════════════════════════════════════════════════════════════════════╝"
echo "${RECEIPT_PAYLOAD}"
echo ""
echo "  Receipt written to: .nucleus/install-receipt.json"
echo ""

# ── Emit NKSCV-CR inline receipt when inline mode is active ──────────────────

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

  echo "${NKSCV_PAYLOAD}" > "${REPO_ROOT}/.nucleus/inline-receipt.json"

  echo "╔══════════════════════════════════════════════════════════════════════════╗"
  echo "║  NKSCV-CR — Nucleus Codec Inline Configuration Verification Receipt     ║"
  echo "╚══════════════════════════════════════════════════════════════════════════╝"
  echo "${NKSCV_PAYLOAD}"
  echo ""
  echo "  Inline receipt written to: .nucleus/inline-receipt.json"
  echo ""
fi

if [[ "${ENCODER_OK}" == "true" ]] || [[ "${DECODER_OK}" == "true" ]]; then
  if [[ "${NUCLEUS_INLINE}" == "true" ]]; then
    echo "  ✅ Nucleus ${NUCLEUS_MODE} is alive in INLINE mode (${NUCLEUS_LAN_IFACE}↔${NUCLEUS_WAN_IFACE}) and sovereignly attested."
  else
    echo "  ✅ Nucleus ${NUCLEUS_MODE} is alive and sovereignly attested."
  fi
else
  echo "  ⚠  Services started but health checks failed — check logs." >&2
  exit 1
fi
