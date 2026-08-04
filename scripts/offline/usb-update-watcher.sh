#!/usr/bin/env bash
# =============================================================================
#  GP USB Update Watcher  (FAM-WUP air-gap extension)
#  Runs as a background daemon on air-gapped Pi deployments.
#  Watches for a USB stick containing /gp-update/manifest.json, verifies the
#  WUP receipt chain + bundle hash, applies the update, then ejects the USB.
#
#  Modes:
#    (daemon) bash scripts/offline/usb-update-watcher.sh
#             Polls for USB every POLL_INTERVAL seconds (default 30).
#             Launched automatically by start.sh when HUB_URL is unset.
#
#    (once)   bash scripts/offline/usb-update-watcher.sh --once --usb-dir /mnt/usb/gp-update
#             Apply exactly one bundle at the given path and exit.
#             Useful for manual application or testing.
#
#  Environment (read from .env.offline):
#    RELAY_OPERATOR_KEY   shared HMAC key — required for receipt verification
#    GP_VERSION           current installed version
#    USB_POLL_INTERVAL    seconds between USB scans (default 30)
#    USB_MOUNT_ROOTS      colon-separated list of paths to scan
#                         default: /media:/mnt:/run/media
#    AUTO_UPDATE          true (default) | false — require manual confirmation
#
#  Log: <SCRIPT_DIR>/gp-update-audit.log
#       Structured JSON lines — one per apply attempt.
#       Synced to hub next time connectivity is available via sync-pending-acks.sh
#
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${SCRIPT_DIR}/.env.offline"
AUDIT_LOG="${SCRIPT_DIR}/gp-update-audit.log"
LOG_FILE="${SCRIPT_DIR}/usb-watcher.log"

# ── Load env ──────────────────────────────────────────────────────────────────
if [[ -f "$ENV_FILE" ]]; then
  # shellcheck disable=SC2046
  export $(grep -v '^#' "$ENV_FILE" | grep -v '^$' | xargs) 2>/dev/null || true
fi

RELAY_OPERATOR_KEY="${RELAY_OPERATOR_KEY:-}"
GP_VERSION="${GP_VERSION:-unknown}"
AUTO_UPDATE="${AUTO_UPDATE:-true}"
POLL_INTERVAL="${USB_POLL_INTERVAL:-30}"
MOUNT_ROOTS="${USB_MOUNT_ROOTS:-/media:/mnt:/run/media}"

# ── Parse args ────────────────────────────────────────────────────────────────
ONCE_MODE=0
ONCE_DIR=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --once)     ONCE_MODE=1; shift ;;
    --usb-dir)  ONCE_DIR="$2"; shift 2 ;;
    *) echo "[USB-WATCHER] Unknown arg: $1" >&2; exit 1 ;;
  esac
done

# ── Logging ───────────────────────────────────────────────────────────────────
log() {
  echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] [USB-WATCHER] $*" | tee -a "$LOG_FILE"
}
audit() {
  # Append a structured JSON line to the audit log (deferred ack store)
  echo "$1" >> "$AUDIT_LOG"
}

# ── Crypto helpers ────────────────────────────────────────────────────────────
hmac_sha256() {
  printf '%s' "$2" | openssl dgst -sha256 -hmac "$1" 2>/dev/null | awk '{print $NF}'
}
sha256_str() {
  printf '%s' "$1" | openssl dgst -sha256 2>/dev/null | awk '{print $NF}'
}
sha256_file() {
  if command -v sha256sum &>/dev/null; then
    sha256sum "$1" | awk '{print $1}'
  else
    shasum -a 256 "$1" | awk '{print $1}'
  fi
}
json_field() {
  # json_field <json_file> <field>  — simple extraction without jq dependency
  python3 -c "import sys,json; d=json.load(open('$1')); print(d$2)" 2>/dev/null || true
}

# ── Verify WUP receipt chain ──────────────────────────────────────────────────
verify_manifest() {
  local manifest_file="$1"
  local bundle_file="$2"
  local K="$RELAY_OPERATOR_KEY"

  log "Verifying manifest: $manifest_file"

  [[ -z "$K" ]] && { log "RELAY_OPERATOR_KEY not set — cannot verify receipts"; return 1; }

  # Parse manifest fields
  local r_id version update_type wl_id bundle_hash bundle_size_kb ts
  local wuprl_cr wupbm_cr wupds_cr wupnn_cr wupgf_cr wupsd_cr manifest_hash
  r_id=$(json_field "$manifest_file" "['releaseId']")
  version=$(json_field "$manifest_file" "['version']")
  update_type=$(json_field "$manifest_file" "['updateType']")
  wl_id=$(json_field "$manifest_file" "['wlId']")
  bundle_hash=$(json_field "$manifest_file" "['bundleHash']")
  bundle_size_kb=$(json_field "$manifest_file" "['bundleSizeKb']")
  ts=$(json_field "$manifest_file" "['exportedAt']")
  wuprl_cr=$(json_field "$manifest_file" "['receipts']['WUPRL-CR']")
  wupbm_cr=$(json_field "$manifest_file" "['receipts']['WUPBM-CR']")
  wupds_cr=$(json_field "$manifest_file" "['receipts']['WUPDS-CR']")
  wupnn_cr=$(json_field "$manifest_file" "['receipts']['WUPNN-CR']")
  wupgf_cr=$(json_field "$manifest_file" "['receipts']['WUPGF-CR']")
  wupsd_cr=$(json_field "$manifest_file" "['receipts']['WUPSD-CR']")
  manifest_hash=$(json_field "$manifest_file" "['receipts']['manifestHash']")
  local operator
  operator=$(json_field "$manifest_file" "['exportedBy']")

  # Recompute and compare each receipt
  local expected_wuprl expected_wupbm expected_manifest_hash
  local expected_wupds expected_wupnn expected_wupgf expected_wupsd
  expected_wuprl=$(hmac_sha256 "$K" "WUPRL|${r_id}|${version}|${update_type}|${wl_id}|${ts}")
  [[ "$expected_wuprl" == "$wuprl_cr" ]] || { log "RECEIPT FAIL: WUPRL-CR mismatch — bundle not authorized"; return 1; }

  expected_wupbm=$(hmac_sha256 "$K" "WUPBM|${bundle_hash}|${bundle_size_kb}|${wuprl_cr}")
  [[ "$expected_wupbm" == "$wupbm_cr" ]] || { log "RECEIPT FAIL: WUPBM-CR mismatch — bundle integrity violation"; return 1; }

  expected_manifest_hash=$(sha256_str "${wuprl_cr}|${wupbm_cr}|${bundle_hash}")
  [[ "$expected_manifest_hash" == "$manifest_hash" ]] || { log "RECEIPT FAIL: manifestHash mismatch"; return 1; }

  expected_wupds=$(hmac_sha256 "$K" "WUPDS|${manifest_hash}|${operator}|${wupbm_cr}")
  [[ "$expected_wupds" == "$wupds_cr" ]] || { log "RECEIPT FAIL: WUPDS-CR mismatch"; return 1; }

  expected_wupnn=$(hmac_sha256 "$K" "WUPNN|${wl_id}|all|${wupds_cr}")
  [[ "$expected_wupnn" == "$wupnn_cr" ]] || { log "RECEIPT FAIL: WUPNN-CR mismatch"; return 1; }

  expected_wupgf=$(hmac_sha256 "$K" "WUPGF|${wuprl_cr}|${wupbm_cr}|${wupds_cr}|${wupnn_cr}||||")
  [[ "$expected_wupgf" == "$wupgf_cr" ]] || { log "RECEIPT FAIL: WUPGF-CR mismatch"; return 1; }

  expected_wupsd=$(sha256_str "${wupgf_cr}|${bundle_hash}|${r_id}|all")
  [[ "$expected_wupsd" == "$wupsd_cr" ]] || { log "RECEIPT FAIL: WUPSD-CR mismatch — chain broken"; return 1; }

  log "WUP receipt chain verified ✓  (releaseId=${r_id}  version=${version})"

  # Verify bundle hash
  log "Verifying bundle SHA-256..."
  local actual_hash
  actual_hash=$(sha256_file "$bundle_file")
  [[ "$actual_hash" == "$bundle_hash" ]] || { log "HASH MISMATCH: expected $bundle_hash got $actual_hash"; return 1; }
  log "Bundle hash verified ✓"

  # Version check — reject downgrade
  if [[ "$GP_VERSION" != "unknown" ]]; then
    # Simple semver: compare by converting X.Y.Z to zero-padded integers
    cur_norm=$(printf '%05d%05d%05d' $(echo "$GP_VERSION" | tr '.' ' ') 2>/dev/null || echo "00000000000000000")
    new_norm=$(printf '%05d%05d%05d' $(echo "$version" | tr '.' ' ') 2>/dev/null || echo "99999999999999999")
    if [[ "$new_norm" -le "$cur_norm" ]] 2>/dev/null; then
      log "Version check: bundle $version <= current $GP_VERSION — skipping (already up to date)"
      return 2   # 2 = already current, not an error
    fi
  fi

  log "Version check: $GP_VERSION -> $version ✓"
  # Export parsed fields for caller
  export _PARSED_R_ID="$r_id"
  export _PARSED_VERSION="$version"
  export _PARSED_BUNDLE_HASH="$bundle_hash"
  export _PARSED_WUPSD_CR="$wupsd_cr"
  return 0
}

# ── Apply update from local path ──────────────────────────────────────────────
apply_update() {
  local usb_dir="$1"          # /mnt/usb/gp-update
  local manifest="${usb_dir}/manifest.json"
  local bundle_tar="${usb_dir}/gp-bundle.tar.gz"
  local apply_ts
  apply_ts=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

  [[ -f "$manifest" ]]    || { log "No manifest.json in $usb_dir"; return 1; }
  [[ -f "$bundle_tar" ]]  || { log "No gp-bundle.tar.gz in $usb_dir"; return 1; }

  log "=== Starting air-gap update from: $usb_dir ==="

  # Step 1: Verify
  local verify_rc=0
  verify_manifest "$manifest" "$bundle_tar" || verify_rc=$?
  if [[ $verify_rc -eq 2 ]]; then
    log "Bundle already applied — no action needed."
    return 0
  fi
  if [[ $verify_rc -ne 0 ]]; then
    audit "{\"event\":\"verify_failed\",\"usbDir\":\"${usb_dir}\",\"ts\":\"${apply_ts}\",\"nodeId\":\"${NODE_ID:-unknown}\",\"synced\":false}"
    return 1
  fi

  local r_id="$_PARSED_R_ID"
  local version="$_PARSED_VERSION"
  local bundle_hash="$_PARSED_BUNDLE_HASH"
  local wupsd_cr="$_PARSED_WUPSD_CR"

  # Step 2: Backup
  local backup_dir="${SCRIPT_DIR}/backup-${version}-$(date +%s)"
  log "Backing up to $backup_dir..."
  mkdir -p "$backup_dir"
  for f in start.sh start.command update-checker.sh apply-update.sh usb-update-watcher.sh .env.offline; do
    [[ -f "${SCRIPT_DIR}/${f}" ]] && cp "${SCRIPT_DIR}/${f}" "${backup_dir}/" || true
  done
  # Keep last 3 backups
  ls -dt "${SCRIPT_DIR}"/backup-* 2>/dev/null | tail -n +4 | xargs rm -rf || true

  # Rollback helper
  rollback() {
    log "Rolling back to $backup_dir..."
    for f in start.sh start.command update-checker.sh apply-update.sh; do
      [[ -f "${backup_dir}/${f}" ]] && cp "${backup_dir}/${f}" "${SCRIPT_DIR}/" || true
    done
  }

  # Step 3: Extract (skip .env.offline and logs — preserve site config)
  log "Extracting bundle to $SCRIPT_DIR..."
  {
    tar -xzf "$bundle_tar" -C "$SCRIPT_DIR" --strip-components=1 \
      --exclude=".env.offline" \
      --exclude="*.log" \
      --exclude="backup-*" \
      --exclude=".pi-bundle-cache.tar.gz" \
      --exclude="gp-update-audit.log" \
      2>>"$LOG_FILE"
  } || {
    log "Extraction failed — rolling back"
    rollback
    audit "{\"event\":\"apply_failed\",\"reason\":\"extract_failed\",\"releaseId\":\"${r_id}\",\"version\":\"${version}\",\"bundleHash\":\"${bundle_hash}\",\"ts\":\"${apply_ts}\",\"nodeId\":\"${NODE_ID:-unknown}\",\"wupsdCr\":\"${wupsd_cr}\",\"synced\":false}"
    return 1
  }
  log "Extraction complete"

  # Step 4: Restart service
  log "Restarting GP service..."
  local restarted=false
  if systemctl is-active --quiet gp-hub 2>/dev/null; then
    systemctl restart gp-hub && restarted=true
  elif systemctl is-active --quiet guardian-posse 2>/dev/null; then
    systemctl restart guardian-posse && restarted=true
  elif launchctl list 2>/dev/null | grep -q com.gp; then
    local plist
    plist=$(launchctl list 2>/dev/null | grep com.gp | awk '{print $NF}')
    launchctl unload "/Library/LaunchDaemons/${plist}.plist" 2>/dev/null || true
    launchctl load  "/Library/LaunchDaemons/${plist}.plist" 2>/dev/null && restarted=true
  fi
  [[ "$restarted" == "false" ]] && log "No managed service — manual restart may be required"

  # Step 5: Health check
  sleep 8
  local gp_port="${GP_PORT:-4000}"
  local health_status="unknown"
  health_status=$(curl -sf --max-time 5 "http://localhost:${gp_port}/health" 2>/dev/null \
    | python3 -c "import sys,json; print(json.load(sys.stdin).get('status','unknown'))" 2>/dev/null \
    || echo "unknown")
  log "Health check: $health_status"

  if [[ "$health_status" == "unknown" ]]; then
    log "Health check inconclusive (service may still be starting)"
  fi

  # Step 6: Bump version in .env.offline
  if [[ -f "$ENV_FILE" ]]; then
    if grep -q '^GP_VERSION=' "$ENV_FILE"; then
      sed -i.bak "s/^GP_VERSION=.*/GP_VERSION=${version}/" "$ENV_FILE" && rm -f "${ENV_FILE}.bak"
    else
      echo "GP_VERSION=${version}" >> "$ENV_FILE"
    fi
    GP_VERSION="$version"
    log "GP_VERSION updated to $version in .env.offline"
  fi

  # Step 7: Write local audit receipt (deferred ack — synced when connectivity returns)
  local wuppi_cr wupvr_cr wupak_cr wupgf_ack wupsd_ack
  local K="${RELAY_OPERATOR_KEY:-}"
  if [[ -n "$K" ]]; then
    local node_id="${NODE_ID:-$(hostname)}"
    local ack_ts
    ack_ts=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
    wuppi_cr=$(hmac_sha256 "$K" "WUPPI|${node_id}|${r_id}|applied|${ack_ts}")
    wupvr_cr=$(hmac_sha256 "$K" "WUPVR|${health_status}|${node_id}|${wuppi_cr}")
    wupak_cr=$(hmac_sha256 "$K" "WUPAK|${node_id}|applied|${wupvr_cr}")
    wupgf_ack=$(hmac_sha256 "$K" "WUPGF_ACK|${wuppi_cr}|${wupvr_cr}|none|${wupak_cr}")
    wupsd_ack=$(sha256_str "${wupgf_ack}|${r_id}|${node_id}")
  else
    wuppi_cr="no-key"; wupvr_cr="no-key"; wupak_cr="no-key"
    wupgf_ack="no-key"; wupsd_ack="no-key"
  fi

  audit "{\"event\":\"applied\",\"releaseId\":\"${r_id}\",\"version\":\"${version}\",\"bundleHash\":\"${bundle_hash}\",\"health\":\"${health_status}\",\"ts\":\"${apply_ts}\",\"nodeId\":\"${NODE_ID:-unknown}\",\"receipts\":{\"WUPPI-CR\":\"${wuppi_cr}\",\"WUPVR-CR\":\"${wupvr_cr}\",\"WUPAK-CR\":\"${wupak_cr}\",\"WUPGF-CR\":\"${wupgf_ack}\",\"WUPSD-CR\":\"${wupsd_ack}\"},\"synced\":false}"

  log "=== Air-gap update APPLIED: $version (health=$health_status) ==="
  log "=== Audit receipt written to $AUDIT_LOG ==="
  log "=== Run sync-pending-acks.sh when connectivity is available ==="
  return 0
}

# ── Find GP_UPDATE dir on any mounted USB ─────────────────────────────────────
find_usb_update() {
  IFS=':' read -ra ROOTS <<< "$MOUNT_ROOTS"
  for root in "${ROOTS[@]}"; do
    [[ -d "$root" ]] || continue
    # Check direct children (e.g. /media/user/GP-UPDATE/gp-update)
    while IFS= read -r -d '' candidate; do
      [[ -f "${candidate}/manifest.json" ]] && echo "$candidate" && return 0
    done < <(find "$root" -maxdepth 3 -name "gp-update" -type d -print0 2>/dev/null)
  done
  return 1
}

# ── Main: once mode ───────────────────────────────────────────────────────────
if [[ "$ONCE_MODE" -eq 1 ]]; then
  [[ -z "$ONCE_DIR" ]] && { echo "Usage: --once --usb-dir <path>"; exit 1; }
  log "Running in --once mode: $ONCE_DIR"
  apply_update "$ONCE_DIR"
  exit $?
fi

# ── Main: daemon loop ─────────────────────────────────────────────────────────
log "USB Update Watcher started.  Scan interval: ${POLL_INTERVAL}s"
log "Mount roots: $MOUNT_ROOTS"
log "Current version: $GP_VERSION"

LAST_APPLIED_RELEASE=""

while true; do
  usb_dir=""
  usb_dir=$(find_usb_update 2>/dev/null || true)

  if [[ -n "$usb_dir" ]]; then
    # Read releaseId from manifest to avoid re-applying the same USB repeatedly
    r_id=$(json_field "${usb_dir}/manifest.json" "['releaseId']" 2>/dev/null || true)
    if [[ -n "$r_id" && "$r_id" != "$LAST_APPLIED_RELEASE" ]]; then
      log "USB update found: $usb_dir  (releaseId=$r_id)"
      if [[ "$AUTO_UPDATE" == "false" ]]; then
        log "AUTO_UPDATE=false — skipping automatic apply. Run manually:"
        log "  bash scripts/offline/usb-update-watcher.sh --once --usb-dir ${usb_dir}"
      else
        apply_update "$usb_dir" && LAST_APPLIED_RELEASE="$r_id" || true
      fi
    fi
  fi

  sleep "$POLL_INTERVAL"
done
