#!/usr/bin/env bash
# Standalone macOS field-node installer. Do not invoke for a Mac Hub: the Hub
# owns its encoder/decoder processes and their existing Keychain identities.
set -euo pipefail

INSTALL_DIR="${NUCLEUS_INSTALL_DIR:-/usr/local/lib/nucleus-field}"
STATE_DIR="${NUCLEUS_STATE_DIR:-$HOME/Library/Application Support/NucleusField}"
LABEL="com.guardian-posse.nucleus-field"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
[[ "$(uname -s)" == "Darwin" ]] || { echo "This installer is for macOS." >&2; exit 1; }
command -v node >/dev/null || { echo "Node.js 20 or later is required." >&2; exit 1; }
NODE_BIN="$(command -v node)"

sudo mkdir -p "$INSTALL_DIR"
sudo rsync -a --delete --exclude .env --exclude node_modules --exclude dist --exclude state "$SCRIPT_DIR/" "$INSTALL_DIR/"
sudo chown -R root:wheel "$INSTALL_DIR"
if [[ -f "$INSTALL_DIR/dist/bin/nucleus-field.js" ]]; then
  ( cd "$INSTALL_DIR"; sudo npm install --omit=dev )
else
  ( cd "$INSTALL_DIR"; sudo npm install; sudo npm run build; sudo npm prune --omit=dev )
fi
mkdir -p "$STATE_DIR"; chmod 700 "$STATE_DIR"
ENV_FILE="$STATE_DIR/nucleus-field.env"
NEW_ENV=0
if [[ ! -f "$ENV_FILE" ]]; then cp "$INSTALL_DIR/.env.example" "$ENV_FILE"; chmod 600 "$ENV_FILE"; NEW_ENV=1; fi
set_env() {
  local escaped
  printf -v escaped '%q' "$2"
  if grep -q "^$1=" "$ENV_FILE"; then sed -i '' "s|^$1=.*|$1=$escaped|" "$ENV_FILE"; else printf '%s=%s\n' "$1" "$escaped" >>"$ENV_FILE"; fi
}
if [[ "$NEW_ENV" -eq 1 ]]; then
  : "${NUCLEUS_API_URL:?Set NUCLEUS_API_URL before first installation}"
  set_env NUCLEUS_API_URL "$NUCLEUS_API_URL"
  set_env NUCLEUS_NODE_ID "${NUCLEUS_NODE_ID:-$(hostname | tr '.' '-')}"
  set_env NUCLEUS_NODE_LABEL "${NUCLEUS_NODE_LABEL:-Nucleus Field Node}"
  set_env NUCLEUS_MODE "${NUCLEUS_MODE:-encoder}"
  set_env NUCLEUS_CREDENTIAL_BACKEND keychain
  set_env NUCLEUS_ALLOW_FILE_KEY_FALLBACK false
  set_env NUCLEUS_ED25519_PRIVATE_KEY_FILE "$STATE_DIR/nucleus-private-key.blob"
  set_env NUCLEUS_CREDENTIAL_STATE_FILE "$STATE_DIR/nucleus-credential-state.json"
  set_env NUCLEUS_ENROLLMENT_REQUEST_FILE "$STATE_DIR/nucleus-enrollment-request.json"
  set_env NUCLEUS_OFFLINE_QUEUE_FILE "$STATE_DIR/nucleus-offline-queue.enc"
  set_env NUCLEUS_OFFLINE_QUEUE_KEY_FILE "$STATE_DIR/nucleus-offline-queue.key"
fi
chmod 600 "$ENV_FILE"
ENROLLMENT_FILE="$(sed -n 's/^NUCLEUS_ENROLLMENT_REQUEST_FILE=//p' "$ENV_FILE" | tail -n 1)"
if [[ ! -f "$ENROLLMENT_FILE" ]]; then
  ( set -a; . "$ENV_FILE"; set +a; cd "$INSTALL_DIR"; node dist/bin/nucleus-field.js init-credential ) >/dev/null
fi
CREDENTIAL_ID="$(node -e 'const x=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));if(!x.credentialId)process.exit(2);process.stdout.write(x.credentialId)' "$ENROLLMENT_FILE")"
set_env NUCLEUS_CREDENTIAL_ID "$CREDENTIAL_ID"; chmod 600 "$ENV_FILE"

PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
mkdir -p "$(dirname "$PLIST")"
RUNNER="$STATE_DIR/run-nucleus-field.sh"
cat >"$RUNNER" <<EOF
#!/usr/bin/env bash
set -euo pipefail
set -a
. "$ENV_FILE"
set +a
cd "$INSTALL_DIR"
exec "$NODE_BIN" "$INSTALL_DIR/dist/bin/nucleus-field.js"
EOF
chmod 700 "$RUNNER"
cat >"$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>$LABEL</string>
<key>ProgramArguments</key><array><string>$RUNNER</string></array>
<key>WorkingDirectory</key><string>$INSTALL_DIR</string>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
</dict></plist>
EOF
launchctl bootout "gui/$(id -u)" "$PLIST" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "Installed. Enrollment request is retained at $ENROLLMENT_FILE for an administrator to submit."