#!/usr/bin/env bash
# neurpac-field VPS installer
# Tested on Ubuntu 22.04 / Debian 12
# Usage: curl -sSL https://your-cdn/install.sh | bash
#        or: chmod +x install.sh && ./install.sh

set -euo pipefail

INSTALL_DIR="/opt/neurpac-field"
SERVICE_USER="neurpac"
SERVICE_NAME="neurpac-field"
NODE_VERSION="20"

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  NeurPac Field SDK — VPS Installer"
echo "  Guardian Posse / Kojie.Works"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# ── 1. Node.js ──────────────────────────────────────────────────────────────

if ! command -v node &>/dev/null || [[ "$(node -v)" < "v${NODE_VERSION}" ]]; then
  echo "[1/6] Installing Node.js ${NODE_VERSION}..."
  curl -fsSL https://deb.nodesource.com/setup_${NODE_VERSION}.x | sudo -E bash -
  sudo apt-get install -y nodejs
else
  echo "[1/6] Node.js $(node -v) already installed — skipping"
fi

# ── 2. Install directory ─────────────────────────────────────────────────────

echo "[2/6] Creating install directory at ${INSTALL_DIR}..."
sudo mkdir -p "${INSTALL_DIR}"

# ── 3. Copy SDK files ────────────────────────────────────────────────────────

echo "[3/6] Copying SDK files..."
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
sudo cp -r "${SCRIPT_DIR}"/* "${INSTALL_DIR}/"
cd "${INSTALL_DIR}"
sudo npm install --omit=dev
sudo npm run build 2>/dev/null || true   # pre-built dist may already exist

# ── 4. Create service user ───────────────────────────────────────────────────

echo "[4/6] Creating service user '${SERVICE_USER}'..."
if ! id "${SERVICE_USER}" &>/dev/null; then
  sudo useradd --system --no-create-home --shell /bin/false "${SERVICE_USER}"
fi
sudo chown -R "${SERVICE_USER}:${SERVICE_USER}" "${INSTALL_DIR}"

# ── 5. Configure .env ────────────────────────────────────────────────────────

echo ""
echo "[5/6] Configuration"
echo "  (Press ENTER to accept defaults)"
echo ""

ENV_FILE="${INSTALL_DIR}/.env"
if [[ ! -f "${ENV_FILE}" ]]; then
  sudo cp "${INSTALL_DIR}/.env.example" "${ENV_FILE}"
fi

read -rp "  NEURPAC_MODE (encoder/decoder) [encoder]: " MODE
MODE="${MODE:-encoder}"
sudo sed -i "s/^NEURPAC_MODE=.*/NEURPAC_MODE=${MODE}/" "${ENV_FILE}"

read -rp "  NEURPAC_NODE_ID [${MODE}-node-01]: " NODE_ID
NODE_ID="${NODE_ID:-${MODE}-node-01}"
sudo sed -i "s/^NEURPAC_NODE_ID=.*/NEURPAC_NODE_ID=${NODE_ID}/" "${ENV_FILE}"

read -rp "  NUCLEUS_API_URL (your api-server URL): " NUCLEUS_URL
sudo sed -i "s|^NUCLEUS_API_URL=.*|NUCLEUS_API_URL=${NUCLEUS_URL}|" "${ENV_FILE}"

SESSION_KEY="$(openssl rand -hex 32)"
sudo sed -i "s/^NEURPAC_SESSION_KEY_HEX=.*/NEURPAC_SESSION_KEY_HEX=${SESSION_KEY}/" "${ENV_FILE}"
echo "  Generated session key (stored in ${ENV_FILE})"

if [[ "${MODE}" == "encoder" ]]; then
  read -rp "  DECODER_ENDPOINT_URL (decoder VPS URL): " DECODER_URL
  sudo sed -i "s|^DECODER_ENDPOINT_URL=.*|DECODER_ENDPOINT_URL=${DECODER_URL}|" "${ENV_FILE}"
fi

read -rp "  PORT [7340]: " PORT
PORT="${PORT:-7340}"
sudo sed -i "s/^PORT=.*/PORT=${PORT}/" "${ENV_FILE}"

sudo chmod 600 "${ENV_FILE}"

# ── 6. systemd service ───────────────────────────────────────────────────────

echo "[6/6] Installing systemd service '${SERVICE_NAME}'..."
sudo tee "/etc/systemd/system/${SERVICE_NAME}.service" > /dev/null <<EOF
[Unit]
Description=NeurPac Field SDK (${MODE} node)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=${SERVICE_USER}
WorkingDirectory=${INSTALL_DIR}
EnvironmentFile=${ENV_FILE}
ExecStart=/usr/bin/node ${INSTALL_DIR}/dist/bin/neurpac-field.js
Restart=on-failure
RestartSec=5s
StandardOutput=journal
StandardError=journal
SyslogIdentifier=neurpac-field

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable "${SERVICE_NAME}"
sudo systemctl start  "${SERVICE_NAME}"

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  Installation complete!"
echo ""
echo "  Service status:  sudo systemctl status ${SERVICE_NAME}"
echo "  Logs:            sudo journalctl -u ${SERVICE_NAME} -f"
echo "  Health check:    curl http://localhost:${PORT}/health"
echo "  Config:          sudo nano ${ENV_FILE}"
echo ""
echo "  Mode: ${MODE} · Node ID: ${NODE_ID} · Port: ${PORT}"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
