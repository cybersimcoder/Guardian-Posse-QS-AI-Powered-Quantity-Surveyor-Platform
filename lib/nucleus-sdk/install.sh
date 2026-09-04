#!/usr/bin/env bash
# Linux production installer. Run from a released nucleus-sdk directory as root.
set -euo pipefail

INSTALL_DIR="${NUCLEUS_INSTALL_DIR:-/opt/nucleus-field}"
STATE_DIR="${NUCLEUS_STATE_DIR:-/var/lib/nucleus-field}"
SERVICE_USER="${NUCLEUS_SERVICE_USER:-nucleus}"
SERVICE_NAME="nucleus-field"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

[[ "$(id -u)" -eq 0 ]] || { echo "Run this installer as root." >&2; exit 1; }
command -v node >/dev/null || { echo "Node.js 20 or later is required." >&2; exit 1; }

install -d -m 0755 "$INSTALL_DIR"
# Do not copy .env and do not place durable material under the release directory.
if command -v rsync >/dev/null; then
  rsync -a --delete --exclude .env --exclude node_modules --exclude dist --exclude state "$SCRIPT_DIR/" "$INSTALL_DIR/"
else
  cp -a "$SCRIPT_DIR"/. "$INSTALL_DIR/"
  rm -rf "$INSTALL_DIR/node_modules"
fi
if [[ -f "$INSTALL_DIR/dist/bin/nucleus-field.js" ]]; then
  ( cd "$INSTALL_DIR"; npm install --omit=dev )
else
  ( cd "$INSTALL_DIR"; npm install; npm run build; npm prune --omit=dev )
fi

if ! id "$SERVICE_USER" >/dev/null 2>&1; then
  useradd --system --home-dir "$STATE_DIR" --create-home --shell /usr/sbin/nologin "$SERVICE_USER"
fi
install -d -o "$SERVICE_USER" -g "$SERVICE_USER" -m 0700 "$STATE_DIR"
ENV_FILE="$STATE_DIR/nucleus-field.env"
NEW_ENV=0
if [[ ! -f "$ENV_FILE" ]]; then
  cp "$INSTALL_DIR/.env.example" "$ENV_FILE"
  chown "$SERVICE_USER:$SERVICE_USER" "$ENV_FILE"; chmod 0600 "$ENV_FILE"
  NEW_ENV=1
fi

set_env() {
  local key="$1" value="$2"
  if grep -q "^${key}=" "$ENV_FILE"; then
    sed -i "s|^${key}=.*|${key}=${value}|" "$ENV_FILE"
  else
    printf '%s=%s\n' "$key" "$value" >> "$ENV_FILE"
  fi
}
if [[ "$NEW_ENV" -eq 1 ]]; then
  : "${NUCLEUS_API_URL:?Set NUCLEUS_API_URL before first installation}"
  set_env NUCLEUS_API_URL "$NUCLEUS_API_URL"
  set_env NUCLEUS_NODE_ID "${NUCLEUS_NODE_ID:-$(hostname | tr '.' '-')}"
  set_env NUCLEUS_NODE_LABEL "${NUCLEUS_NODE_LABEL:-Nucleus Field Node}"
  set_env NUCLEUS_MODE "${NUCLEUS_MODE:-encoder}"
  # Durable files are deliberately outside the versioned application directory.
  set_env NUCLEUS_CREDENTIAL_BACKEND "${NUCLEUS_CREDENTIAL_BACKEND:-auto}"
  set_env NUCLEUS_ALLOW_FILE_KEY_FALLBACK "${NUCLEUS_ALLOW_FILE_KEY_FALLBACK:-false}"
  set_env NUCLEUS_ED25519_PRIVATE_KEY_FILE "$STATE_DIR/nucleus-private-key.blob"
  set_env NUCLEUS_CREDENTIAL_STATE_FILE "$STATE_DIR/nucleus-credential-state.json"
  set_env NUCLEUS_ENROLLMENT_REQUEST_FILE "$STATE_DIR/nucleus-enrollment-request.json"
  set_env NUCLEUS_OFFLINE_QUEUE_FILE "$STATE_DIR/nucleus-offline-queue.enc"
  set_env NUCLEUS_OFFLINE_QUEUE_KEY_FILE "$STATE_DIR/nucleus-offline-queue.key"
fi
chown "$SERVICE_USER:$SERVICE_USER" "$ENV_FILE"; chmod 0600 "$ENV_FILE"

ENROLLMENT_FILE="$(sed -n 's/^NUCLEUS_ENROLLMENT_REQUEST_FILE=//p' "$ENV_FILE" | tail -n 1)"
if [[ ! -f "$ENROLLMENT_FILE" ]]; then
  # `auto` selects Secret Service/TPM2 where supported. File storage is used
  # only when the operator sets both backend=file and the fallback opt-in.
  runuser -u "$SERVICE_USER" -- bash -c 'set -a; . "$1"; set +a; cd "$2"; node dist/bin/nucleus-field.js init-credential' -- "$ENV_FILE" "$INSTALL_DIR" >/dev/null
fi
CREDENTIAL_ID="$(node -e 'const fs=require("fs");const p=process.argv[1];const x=JSON.parse(fs.readFileSync(p,"utf8"));if(typeof x.credentialId!=="string"||!x.credentialId)process.exit(2);process.stdout.write(x.credentialId)' "$ENROLLMENT_FILE")"
set_env NUCLEUS_CREDENTIAL_ID "$CREDENTIAL_ID"
chown "$SERVICE_USER:$SERVICE_USER" "$ENV_FILE"; chmod 0600 "$ENV_FILE"

cat >"/etc/systemd/system/$SERVICE_NAME.service" <<EOF
[Unit]
Description=Nucleus Field SDK
After=network-online.target
Wants=network-online.target
[Service]
User=$SERVICE_USER
WorkingDirectory=$INSTALL_DIR
EnvironmentFile=$ENV_FILE
ExecStart=/usr/bin/node $INSTALL_DIR/dist/bin/nucleus-field.js
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=$STATE_DIR
[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable "$SERVICE_NAME"
systemctl restart "$SERVICE_NAME"
echo "Installed. Enrollment request is retained at $ENROLLMENT_FILE for an administrator to submit."