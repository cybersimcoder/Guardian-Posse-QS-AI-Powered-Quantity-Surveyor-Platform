#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  SpiderClaw™ — App Bundle Builder
#  Run this from the REPO ROOT on your build machine before prepping SD cards.
#
#  Output: scripts/spiderclaw-pi/dist/spiderclaw-bundle.tar.gz
#          (~20–80 MB, ready to copy onto the Pi SD card)
#
#  Usage:
#    bash scripts/spiderclaw-pi/bundle-app.sh
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
OUT_DIR="$SCRIPT_DIR/dist"
BUNDLE="$OUT_DIR/spiderclaw-bundle.tar.gz"
APP_DIR="$REPO_ROOT/artifacts/api-server"

GREEN='\033[0;32m'; CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'
step() { echo -e "\n${CYAN}${BOLD}▶ $*${RESET}"; }
ok()   { echo -e "${GREEN}  ✓ $*${RESET}"; }

mkdir -p "$OUT_DIR"

step "Building API server (production)"
cd "$REPO_ROOT"
pnpm --filter @workspace/api-server run build
ok "Build complete"

step "Installing production dependencies"
cd "$APP_DIR"
# Temporarily install prod deps into a staging area
STAGE="$OUT_DIR/stage"
rm -rf "$STAGE"
mkdir -p "$STAGE/app"

# Copy built output
cp -r dist "$STAGE/app/"
cp package.json "$STAGE/app/"

# Install prod deps into staging
cd "$STAGE/app"
npm install --omit=dev --ignore-scripts 2>/dev/null || \
  pnpm install --prod --ignore-scripts
ok "Production dependencies installed"

# Copy Pi-specific env template
cd "$REPO_ROOT"
cp scripts/spiderclaw-pi/.env.pi "$STAGE/app/.env.template" 2>/dev/null || \
cat > "$STAGE/app/.env.template" <<'EOF'
NODE_ENV=production
PORT=8080
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_MODEL=__MODEL__
AI_LOCAL_API_KEY=ollama
ENCLAVE_OFFLINE=1
SPIDERCLAW_KEYS_DIR=/etc/spiderclaw/keys
LOG_LEVEL=info
EOF

step "Packaging bundle"
cd "$OUT_DIR"
tar -czf spiderclaw-bundle.tar.gz -C stage .
rm -rf "$STAGE"

BUNDLE_MB=$(du -m "$BUNDLE" | cut -f1)
ok "Bundle: $BUNDLE ($BUNDLE_MB MB)"

echo ""
echo -e "${BOLD}Next step:${RESET}"
echo "  bash scripts/spiderclaw-pi/prep-sdcard.sh /Volumes/bootfs"
echo "  (mount path will vary — see prep-sdcard.sh for details)"
