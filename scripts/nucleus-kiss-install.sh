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
ENCODER_PORT="${ENCODER_PORT:-7340}"
DECODER_PORT="${DECODER_PORT:-7341}"
INSTALL_DIR="${INSTALL_DIR:-/opt/nucleus}"
SERVICE_USER="${SERVICE_USER:-nucleus}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
NUCLEUS_VERSION="$(node -e "const p=require('${REPO_ROOT}/lib/neurpac-sdk/package.json'); console.log(p.version)" 2>/dev/null || echo "0.0.0")"

# Auto-generate node ID if not set
if [[ -z "${NUCLEUS_NODE_ID}" ]]; then
  NUCLEUS_NODE_ID="${NUCLEUS_MODE}-$(hostname | tr '.' '-')-$(openssl rand -hex 4)"
fi

# Session key — regenerate only if no existing key
SESSION_KEY_HEX="${NEURPAC_SESSION_KEY_HEX:-$(openssl rand -hex 32)}"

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
  echo "  ✓ Codebook built"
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
NEURPAC_MODE=${mode}
NEURPAC_NODE_ID=${NUCLEUS_NODE_ID}-${mode}
NUCLEUS_API_URL=${NUCLEUS_API_URL}
NEURPAC_SESSION_KEY_HEX=${SESSION_KEY_HEX}
NUCLEUS_CODEBOOK_PATH=${REPO_ROOT}/${NUCLEUS_CODEBOOK_PATH}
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
WorkingDirectory=${REPO_ROOT}/lib/neurpac-sdk
EnvironmentFile=${env_file}
ExecStart=$(which node) dist/bin/neurpac-field.js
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
    node "${REPO_ROOT}/lib/neurpac-sdk/dist/bin/neurpac-field.js" &
  echo $! > "${pid_file}"
  echo "  ✓ Started ${mode} (PID $(cat "${pid_file}"), port ${port})"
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

# ── Phase 4: Start ────────────────────────────────────────────────────────────

echo "[4/5] Starting services..."
cd "${REPO_ROOT}/lib/neurpac-sdk"

# Build dist if not present
if [[ ! -f "dist/bin/neurpac-field.js" ]]; then
  echo "  Building dist..."
  npm run build --silent 2>/dev/null || pnpm run build --silent 2>/dev/null
fi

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
[[ "${NUCLEUS_MODE}" =~ encoder|both ]] && check_health "encoder" "${ENCODER_PORT}" && ENCODER_OK=true
[[ "${NUCLEUS_MODE}" =~ decoder|both ]] && check_health "decoder" "${DECODER_PORT}" && DECODER_OK=true

# ── Emit NKSIB-CR receipt ─────────────────────────────────────────────────────

INSTALL_END="$(date -u +%s)"
INSTALL_DURATION_S=$(( INSTALL_END - INSTALL_START ))
ISSUED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

# Build receipt JSON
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

if [[ "${ENCODER_OK}" == "true" ]] || [[ "${DECODER_OK}" == "true" ]]; then
  echo "  ✅ Nucleus ${NUCLEUS_MODE} is alive and sovereignly attested."
else
  echo "  ⚠  Services started but health checks failed — check logs." >&2
  exit 1
fi
