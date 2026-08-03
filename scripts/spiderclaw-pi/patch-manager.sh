#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  Guardian Posse — Standalone Patch Manager
#  Part of the Supercharged Deploy Suite (FAM-SPDS)
#
#  Manages the full patch lifecycle entirely offline and standalone — no hub,
#  relay, or distributed architecture required.  A signed patch bundle can be
#  delivered via USB, LAN share, or direct HTTPS URL.
#
#  Lifecycle:
#    1. SCAN      — poll configured source for patch-manifest.json
#    2. VERIFY    — SHA-256 + GP Ed25519 signature check before extraction
#    3. STAGE     — extract to staging dir, run pre-hooks
#    4. APPLY     — atomic symlink swap, restart affected systemd units
#    5. HEALTH    — wait + health check against /health endpoint
#    6. RECEIPT   — emit PATCH-CR CRTA receipt
#    7. ROLLBACK  — on health failure: revert symlink, restart, emit PATCH-RB-CR
#
#  Sources:
#    usb                  — auto-mounts /dev/sd* and scans for patch-manifest.json
#    lan=<path>           — local path (NFS/SMB/rsync already mounted)
#    url=<https://...>    — direct HTTPS fetch (no hub token needed)
#
#  Usage:
#    sudo bash patch-manager.sh --source usb
#    sudo bash patch-manager.sh --source lan=/mnt/gp-patches
#    sudo bash patch-manager.sh --source url=https://patches.example.com
#    sudo bash patch-manager.sh --install-timer    # install systemd timer
#    sudo bash patch-manager.sh --status           # show current version + last patch
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

INSTALL_DIR="${INSTALL_DIR:-/opt/spiderclaw}"
PATCH_WORK_DIR="/var/gp/patches"
RECEIPT_DIR="${GP_RECEIPT_DIR:-/var/gp/receipts}"
STATE_DIR="/var/gp/state"
LOG_FILE="/var/log/gp-patch-manager.log"
HEALTH_PORT="${GP_PORT:-8080}"
HEALTH_WAIT_SECS=15
SOURCE=""
INSTALL_TIMER=false
SHOW_STATUS=false

for arg in "$@"; do
  case "$arg" in
    --source=*)       SOURCE="${arg#--source=}" ;;
    --install-dir=*)  INSTALL_DIR="${arg#--install-dir=}" ;;
    --port=*)         HEALTH_PORT="${arg#--port=}" ;;
    --install-timer)  INSTALL_TIMER=true ;;
    --status)         SHOW_STATUS=true ;;
  esac
done

RED='\033[0;31m'; GREEN='\033[0;32m'; AMBER='\033[0;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

log()  { local ts; ts="$(date -u +%Y-%m-%dT%H:%M:%SZ)"; echo -e "${CYAN}${BOLD}[patch-manager]${RESET} $*"; echo "$ts [INFO] $*" >> "$LOG_FILE" 2>/dev/null || true; }
ok()   { echo -e "${GREEN}  ✓ $*${RESET}"; echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) [OK]   $*" >> "$LOG_FILE" 2>/dev/null || true; }
warn() { echo -e "${AMBER}  ⚠ $*${RESET}"; echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) [WARN] $*" >> "$LOG_FILE" 2>/dev/null || true; }
die()  { echo -e "${RED}  ✗ $*${RESET}" >&2; echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) [ERR]  $*" >> "$LOG_FILE" 2>/dev/null || true; exit 1; }

# ── Status mode (early exit — no filesystem writes needed) ───────────────────
if $SHOW_STATUS; then
  CURRENT_VER=$(cat "$STATE_DIR/current-version" 2>/dev/null || echo "unknown")
  LAST_PATCH=$(cat "$STATE_DIR/last-patch-ts" 2>/dev/null || echo "never")
  LAST_STATUS=$(cat "$STATE_DIR/last-patch-status" 2>/dev/null || echo "none")
  echo -e "${BOLD}Guardian Posse Patch Manager — Status${RESET}"
  printf "  %-22s %s\n" "Current version:"  "$CURRENT_VER"
  printf "  %-22s %s\n" "Last patch check:"  "$LAST_PATCH"
  printf "  %-22s %s\n" "Last patch status:"  "$LAST_STATUS"
  exit 0
fi

# ── Install systemd timer mode (early exit) ───────────────────────────────────
if $INSTALL_TIMER; then
  log "Installing gp-patch-manager systemd timer..."
  SCRIPT_PATH="$(realpath "$0")"

  cat > /etc/systemd/system/gp-patch-manager.service <<EOF
[Unit]
Description=Guardian Posse Standalone Patch Manager
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/bin/env bash $SCRIPT_PATH --source \${GP_PATCH_SOURCE:-usb}
EnvironmentFile=-/opt/spiderclaw/.env.offline
StandardOutput=journal
StandardError=journal
EOF

  cat > /etc/systemd/system/gp-patch-manager.timer <<EOF
[Unit]
Description=Guardian Posse Patch Manager — periodic scan
After=network-online.target

[Timer]
OnBootSec=5min
OnUnitActiveSec=15min
Persistent=true
RandomizedDelaySec=60

[Install]
WantedBy=timers.target
EOF

  systemctl daemon-reload
  systemctl enable --now gp-patch-manager.timer
  ok "gp-patch-manager.timer installed and enabled (runs every 15 min)"
  exit 0
fi

# ── Require source argument for patch run ─────────────────────────────────────
[ -z "$SOURCE" ] && die "No patch source specified. Use --source usb|lan=<path>|url=<https>"

log "Guardian Posse — Standalone Patch Manager"
log "Source: $SOURCE  Install dir: $INSTALL_DIR"

# ── Bootstrap required directories before any writes ─────────────────────────
# On a fresh Pi node none of these may exist yet; create them now so that
# subsequent writes to STATE_DIR/last-patch-ts and RECEIPT_DIR don't fail.
mkdir -p "$STATE_DIR" "$PATCH_WORK_DIR" "$RECEIPT_DIR" "$(dirname "$LOG_FILE")"

echo "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$STATE_DIR/last-patch-ts"

# ── Step 1: Scan for patch manifest ───────────────────────────────────────────
log "Step 1/7: Scanning for patch manifest..."

MANIFEST_FILE="$PATCH_WORK_DIR/patch-manifest.json"
PATCH_TARBALL=""
EXPECTED_HASH=""
RELEASE_VER=""
PATCH_SIG=""

_fetch_manifest_from_path() {
  local base_path="$1"
  if [ -f "${base_path}/patch-manifest.json" ]; then
    cp "${base_path}/patch-manifest.json" "$MANIFEST_FILE"
    return 0
  fi
  return 1
}

case "$SOURCE" in
  usb)
    # Auto-scan /dev/sd* USB devices
    log "  Scanning USB block devices..."
    USB_FOUND=false
    for dev in /dev/sd?; do
      [ -b "$dev" ] || continue
      MOUNT_PT="/mnt/gp-usb-scan"
      mkdir -p "$MOUNT_PT"
      if mount -o ro "$dev" "$MOUNT_PT" 2>/dev/null; then
        if _fetch_manifest_from_path "$MOUNT_PT"; then
          ok "  Manifest found on $dev"
          # Also copy tarball if present alongside manifest
          PATCH_TGZ=$(python3 -c "import json; d=json.load(open('$MANIFEST_FILE')); print(d.get('bundleFile',''))" 2>/dev/null || true)
          [ -n "$PATCH_TGZ" ] && [ -f "${MOUNT_PT}/${PATCH_TGZ}" ] && \
            cp "${MOUNT_PT}/${PATCH_TGZ}" "$PATCH_WORK_DIR/" || true
          umount "$MOUNT_PT" 2>/dev/null || true
          USB_FOUND=true
          break
        fi
        umount "$MOUNT_PT" 2>/dev/null || true
      fi
    done
    $USB_FOUND || { warn "No USB device with patch-manifest.json found — nothing to apply"; exit 0; }
    ;;

  lan=*)
    LAN_PATH="${SOURCE#lan=}"
    log "  Checking LAN path: $LAN_PATH"
    _fetch_manifest_from_path "$LAN_PATH" || { warn "No manifest at $LAN_PATH — nothing to apply"; exit 0; }
    ok "  Manifest fetched from $LAN_PATH"
    ;;

  url=*)
    FETCH_URL="${SOURCE#url=}"
    log "  Fetching manifest from $FETCH_URL..."
    HTTP_CODE=$(curl -sfL --max-time 15 -w "%{http_code}" -o "$MANIFEST_FILE" "${FETCH_URL}/patch-manifest.json" 2>/dev/null || echo "000")
    [ "$HTTP_CODE" = "200" ] || { warn "Manifest fetch returned HTTP $HTTP_CODE — nothing to apply"; exit 0; }
    ok "  Manifest fetched (HTTP 200)"
    ;;

  *) die "Unknown source format '$SOURCE'. Use usb, lan=<path>, or url=<https>" ;;
esac

# Parse manifest
RELEASE_VER=$(python3 -c "import json; d=json.load(open('$MANIFEST_FILE')); print(d['version'])" 2>/dev/null || die "Invalid manifest JSON")
EXPECTED_HASH=$(python3 -c "import json; d=json.load(open('$MANIFEST_FILE')); print(d['bundleHash'])" 2>/dev/null || die "Manifest missing bundleHash")
BUNDLE_FILE=$(python3 -c "import json; d=json.load(open('$MANIFEST_FILE')); print(d['bundleFile'])" 2>/dev/null || die "Manifest missing bundleFile")
PATCH_SIG=$(python3 -c "import json; d=json.load(open('$MANIFEST_FILE')); print(d.get('signature',''))" 2>/dev/null || echo "")

log "  Patch: $RELEASE_VER  Bundle: $BUNDLE_FILE"

# Check current version — skip if already applied
CURRENT_VER=$(cat "$STATE_DIR/current-version" 2>/dev/null || echo "0.0.0")
if [ "$CURRENT_VER" = "$RELEASE_VER" ]; then
  ok "Already at version $RELEASE_VER — nothing to apply"
  echo "up-to-date" > "$STATE_DIR/last-patch-status"
  exit 0
fi

# ── Step 2: Download / locate bundle ─────────────────────────────────────────
log "Step 2/7: Locating patch bundle ($BUNDLE_FILE)..."

TARBALL="$PATCH_WORK_DIR/$BUNDLE_FILE"

if [ ! -f "$TARBALL" ]; then
  case "$SOURCE" in
    lan=*)
      LAN_PATH="${SOURCE#lan=}"
      [ -f "${LAN_PATH}/${BUNDLE_FILE}" ] || die "Bundle not found at ${LAN_PATH}/${BUNDLE_FILE}"
      cp "${LAN_PATH}/${BUNDLE_FILE}" "$TARBALL"
      ok "  Bundle copied from LAN path"
      ;;
    url=*)
      FETCH_URL="${SOURCE#url=}"
      log "  Downloading bundle from $FETCH_URL/$BUNDLE_FILE..."
      HTTP_CODE=$(curl -sfL --max-time 120 -w "%{http_code}" -o "$TARBALL" "${FETCH_URL}/${BUNDLE_FILE}" 2>/dev/null || echo "000")
      [ "$HTTP_CODE" = "200" ] || die "Bundle download failed (HTTP $HTTP_CODE)"
      ok "  Bundle downloaded ($(du -sh "$TARBALL" | cut -f1))"
      ;;
    *)
      die "Bundle $BUNDLE_FILE not found in work dir and cannot re-fetch from USB"
      ;;
  esac
fi
ok "  Bundle located: $TARBALL"

# ── Step 3: Verify SHA-256 ────────────────────────────────────────────────────
log "Step 3/7: Verifying bundle integrity..."

if command -v sha256sum &>/dev/null; then
  ACTUAL_HASH=$(sha256sum "$TARBALL" | awk '{print $1}')
else
  ACTUAL_HASH=$(shasum -a 256 "$TARBALL" | awk '{print $1}')
fi

if [ "$ACTUAL_HASH" != "$EXPECTED_HASH" ]; then
  die "HASH MISMATCH — expected: $EXPECTED_HASH  got: $ACTUAL_HASH  REJECTING"
fi
ok "  SHA-256 verified ✓"

# Signature check (if manifest has a signature field + openssl available)
if [ -n "$PATCH_SIG" ] && command -v openssl &>/dev/null; then
  GP_PUBKEY="/etc/spiderclaw/keys/gp-patch-public.pem"
  if [ -f "$GP_PUBKEY" ]; then
    echo "$PATCH_SIG" | base64 -d > "$PATCH_WORK_DIR/patch.sig" 2>/dev/null || true
    if openssl dgst -sha256 -verify "$GP_PUBKEY" -signature "$PATCH_WORK_DIR/patch.sig" "$TARBALL" &>/dev/null; then
      ok "  Ed25519/RSA signature verified ✓"
    else
      die "SIGNATURE INVALID — bundle rejected"
    fi
  else
    warn "  GP public key not found at $GP_PUBKEY — signature check skipped"
  fi
fi

# ── Step 4: Stage + pre-hooks ─────────────────────────────────────────────────
log "Step 4/7: Staging update..."

STAGE_DIR="$PATCH_WORK_DIR/stage-$RELEASE_VER"
rm -rf "$STAGE_DIR"
mkdir -p "$STAGE_DIR"

tar -xzf "$TARBALL" -C "$STAGE_DIR" \
  --exclude=".env.offline" \
  --exclude="*.log" \
  --exclude="backup-*" 2>/dev/null
ok "  Extracted to $STAGE_DIR"

# Run pre-hook if present
if [ -f "$STAGE_DIR/hooks/pre-apply.sh" ]; then
  log "  Running pre-apply hook..."
  bash "$STAGE_DIR/hooks/pre-apply.sh" || die "pre-apply hook failed — aborting"
  ok "  Pre-apply hook passed"
fi

# ── Step 5: Atomic symlink swap ───────────────────────────────────────────────
log "Step 5/7: Applying update (atomic symlink swap)..."

PREV_LINK_TARGET=""
if [ -L "${INSTALL_DIR}/current" ]; then
  PREV_LINK_TARGET=$(readlink -f "${INSTALL_DIR}/current" 2>/dev/null || echo "")
elif [ -d "$INSTALL_DIR" ]; then
  # No symlink-managed install — copy directly and keep backup
  BACKUP_DIR="${INSTALL_DIR}/../gp-backup-$(date +%Y%m%dT%H%M%S)"
  mkdir -p "$BACKUP_DIR"
  for f in dist start.sh .env.offline scripts; do
    [ -e "${INSTALL_DIR}/${f}" ] && cp -r "${INSTALL_DIR}/${f}" "$BACKUP_DIR/" || true
  done
  cp -r "$STAGE_DIR"/. "$INSTALL_DIR/" 2>/dev/null || true
  ok "  Direct copy applied (no symlink layout)"
fi

if [ -L "${INSTALL_DIR}/current" ]; then
  # Symlink-managed layout: point 'current' at new stage
  cp -r "$STAGE_DIR" "${INSTALL_DIR}/releases/${RELEASE_VER}" 2>/dev/null || true
  ln -sfn "${INSTALL_DIR}/releases/${RELEASE_VER}" "${INSTALL_DIR}/current"
  ok "  Symlink updated: current → $RELEASE_VER"
fi

# ── Step 6: Restart affected units + health check ─────────────────────────────
log "Step 6/7: Restarting service..."

RESTARTED=false
for svc in gp-hub guardian-posse spiderclaw; do
  if systemctl is-active --quiet "$svc" 2>/dev/null; then
    systemctl restart "$svc" && RESTARTED=true && ok "  Restarted $svc" && break
  fi
done
$RESTARTED || warn "  No managed service detected — manual restart may be required"

log "  Waiting ${HEALTH_WAIT_SECS}s for service to stabilise..."
sleep "$HEALTH_WAIT_SECS"

HEALTH_URL="http://localhost:${HEALTH_PORT}/health"
HEALTH_RESP=$(curl -sf --max-time 5 "$HEALTH_URL" 2>/dev/null || echo '{"status":"unknown"}')
HEALTH_STATUS=$(python3 -c "import sys,json; print(json.loads(sys.stdin.read()).get('status','unknown'))" <<< "$HEALTH_RESP" 2>/dev/null || echo "unknown")

if [[ "$HEALTH_STATUS" == "ok" || "$HEALTH_STATUS" == "healthy" || "$HEALTH_STATUS" == "up" ]]; then
  ok "  Health check passed ($HEALTH_STATUS)"
  PATCH_STATUS="applied"
else
  warn "  Health check returned '$HEALTH_STATUS' — initiating rollback"

  # Rollback
  if [ -n "$PREV_LINK_TARGET" ] && [ -L "${INSTALL_DIR}/current" ]; then
    ln -sfn "$PREV_LINK_TARGET" "${INSTALL_DIR}/current"
    ok "  Symlink rolled back to $PREV_LINK_TARGET"
  elif [ -d "$BACKUP_DIR" ]; then
    cp -r "$BACKUP_DIR"/. "$INSTALL_DIR/" 2>/dev/null || true
    ok "  Files restored from backup"
  fi

  $RESTARTED && { systemctl restart gp-hub 2>/dev/null || systemctl restart guardian-posse 2>/dev/null || systemctl restart spiderclaw 2>/dev/null || true; }

  # Emit rollback receipt
  RB_TS="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  PI_SERIAL=$(grep -m1 '^Serial' /proc/cpuinfo 2>/dev/null | cut -d: -f2 | xargs || echo "unknown")
  cat > "$RECEIPT_DIR/patch-rb-cr-$(date -u +%Y%m%dT%H%M%SZ).json" <<EOF
{
  "schema": "PATCH-RB-CR",
  "invention": "FAM-SPDS / GP Standalone Patch Manager — Rollback",
  "rolledBackAt": "$RB_TS",
  "node": "$(hostname)",
  "piSerial": "$PI_SERIAL",
  "attemptedVersion": "$RELEASE_VER",
  "rolledBackTo": "$CURRENT_VER",
  "healthStatus": "$HEALTH_STATUS",
  "patchSource": "$SOURCE"
}
EOF
  echo "rollback" > "$STATE_DIR/last-patch-status"
  die "Patch $RELEASE_VER rolled back due to health check failure"
fi

# ── Step 7: Receipt ───────────────────────────────────────────────────────────
log "Step 7/7: Writing PATCH-CR receipt..."

PATCH_TS="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
PI_SERIAL=$(grep -m1 '^Serial' /proc/cpuinfo 2>/dev/null | cut -d: -f2 | xargs || echo "unknown")
NODE_HOSTNAME="$(hostname)"

cat > "$RECEIPT_DIR/patch-cr-$(date -u +%Y%m%dT%H%M%SZ).json" <<EOF
{
  "schema": "PATCH-CR",
  "invention": "FAM-SPDS / GP Standalone Patch Manager",
  "appliedAt": "$PATCH_TS",
  "node": "$NODE_HOSTNAME",
  "piSerial": "$PI_SERIAL",
  "fromVersion": "$CURRENT_VER",
  "toVersion": "$RELEASE_VER",
  "bundleFile": "$BUNDLE_FILE",
  "bundleHash": "$EXPECTED_HASH",
  "healthStatus": "$HEALTH_STATUS",
  "patchSource": "$SOURCE",
  "status": "$PATCH_STATUS"
}
EOF

# Update state
echo "$RELEASE_VER" > "$STATE_DIR/current-version"
echo "$PATCH_TS"    > "$STATE_DIR/last-patch-ts"
echo "applied"      > "$STATE_DIR/last-patch-status"

ok "PATCH-CR receipt written"
ok "Patch $RELEASE_VER applied successfully"
