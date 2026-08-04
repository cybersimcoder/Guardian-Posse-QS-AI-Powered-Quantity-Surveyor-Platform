#!/usr/bin/env bash
# =============================================================================
#  GP USB Update Watcher  (FAM-WUP air-gap extension)
#  Runs as a background daemon on air-gapped Pi deployments.
#  Watches for a USB stick containing /gp-update/manifest.json, verifies the
#  WUP receipt chain + bundle hash, then either:
#    • AUTO_UPDATE=true  → applies immediately
#    • AUTO_UPDATE=false → writes .gp-pending-update.json and logs the apply command
#
#  Modes:
#    (daemon)         bash scripts/offline/usb-update-watcher.sh
#                     Polls every USB_POLL_INTERVAL seconds (default 30).
#                     Launched automatically by install-usb-watcher.sh.
#
#    (once)           bash scripts/offline/usb-update-watcher.sh --once --usb-dir <path>
#                     Verify + apply one bundle from given path and exit.
#
#    (apply-pending)  bash scripts/offline/usb-update-watcher.sh --apply-pending
#                     Apply the bundle described in .gp-pending-update.json (USB must
#                     still be mounted).  Operator runs this when ready to proceed.
#
#    (check-pending)  bash scripts/offline/usb-update-watcher.sh --check-pending
#                     Prints pending update info (version, usb dir, detected-at) and exits.
#                     Exit 0 = pending update waiting.  Exit 1 = nothing pending.
#
#    (postpone)       bash scripts/offline/usb-update-watcher.sh --postpone
#                     Clears the pending update file so the next USB insert is treated fresh.
#
#  Environment (read from .env.offline):
#    RELAY_OPERATOR_KEY   shared HMAC key — required for receipt verification
#    GP_VERSION           current installed version
#    USB_POLL_INTERVAL    seconds between USB scans (default 30)
#    USB_MOUNT_ROOTS      colon-separated list of paths to scan (default /media:/mnt:/run/media)
#    AUTO_UPDATE          true | false (default false) — skip manual confirm step
#
#  Pending file: <SCRIPT_DIR>/.gp-pending-update.json
#  Audit log:    <SCRIPT_DIR>/gp-update-audit.log
#  Daemon log:   <SCRIPT_DIR>/usb-watcher.log
#
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${SCRIPT_DIR}/.env.offline"
AUDIT_LOG="${SCRIPT_DIR}/gp-update-audit.log"
LOG_FILE="${SCRIPT_DIR}/usb-watcher.log"
PENDING_FILE="${SCRIPT_DIR}/.gp-pending-update.json"

# ── Load env ──────────────────────────────────────────────────────────────────
if [[ -f "$ENV_FILE" ]]; then
  # shellcheck disable=SC2046
  export $(grep -v '^#' "$ENV_FILE" | grep -v '^$' | xargs) 2>/dev/null || true
fi

RELAY_OPERATOR_KEY="${RELAY_OPERATOR_KEY:-}"
GP_VERSION="${GP_VERSION:-unknown}"
AUTO_UPDATE="${AUTO_UPDATE:-false}"          # default: manual confirm required
POLL_INTERVAL="${USB_POLL_INTERVAL:-30}"
MOUNT_ROOTS="${USB_MOUNT_ROOTS:-/media:/mnt:/run/media}"
# How long (seconds) to suppress re-verification of a rejected releaseId.
# Re-insertion of the USB (mount path disappears then reappears) resets this
# guard regardless of the timer.  Set to 0 to rely solely on re-insertion.
REJECTION_COOLDOWN="${USB_REJECTION_COOLDOWN:-300}"

# ── Parse args ────────────────────────────────────────────────────────────────
ONCE_MODE=0
ONCE_DIR=""
APPLY_PENDING=0
CHECK_PENDING=0
POSTPONE=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --once)           ONCE_MODE=1; shift ;;
    --usb-dir)        ONCE_DIR="$2"; shift 2 ;;
    --apply-pending)  APPLY_PENDING=1; shift ;;
    --check-pending)  CHECK_PENDING=1; shift ;;
    --postpone)       POSTPONE=1; shift ;;
    *) echo "[USB-WATCHER] Unknown arg: $1" >&2; exit 1 ;;
  esac
done

# ── Logging ───────────────────────────────────────────────────────────────────
log() {
  echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] [USB-WATCHER] $*" | tee -a "$LOG_FILE"
}
audit() {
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
  python3 -c "import sys,json; d=json.load(open('$1')); print(d$2)" 2>/dev/null || true
}

# ── Verify WUP receipt chain ──────────────────────────────────────────────────
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# SYNC NOTICE — the `verify_manifest` body (SYNC-MARKER-BEGIN/END) below MUST
# stay identical (at the algorithmic level) to the copy in
# scripts/offline/test-usb-tamper-rejection.sh.
# A post-merge CI check will flag divergence.
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# SYNC-MARKER-BEGIN: verify_manifest (authoritative source for the receipt-chain algorithm)
verify_manifest() {
  local manifest_file="$1"
  local bundle_file="$2"
  local K="$RELAY_OPERATOR_KEY"

  log "Verifying manifest: $manifest_file"

  [[ -z "$K" ]] && { log "RELAY_OPERATOR_KEY not set — cannot verify receipts"; return 1; }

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

  # Re-derive and compare every receipt
  local e_rl e_bm e_mh e_ds e_nn e_gf e_sd
  e_rl=$(hmac_sha256 "$K" "WUPRL|${r_id}|${version}|${update_type}|${wl_id}|${ts}")
  [[ "$e_rl" == "$wuprl_cr" ]] || { log "RECEIPT FAIL: WUPRL-CR mismatch — bundle not authorized"; return 1; }

  e_bm=$(hmac_sha256 "$K" "WUPBM|${bundle_hash}|${bundle_size_kb}|${wuprl_cr}")
  [[ "$e_bm" == "$wupbm_cr" ]] || { log "RECEIPT FAIL: WUPBM-CR mismatch — bundle integrity violation"; return 1; }

  e_mh=$(sha256_str "${wuprl_cr}|${wupbm_cr}|${bundle_hash}")
  [[ "$e_mh" == "$manifest_hash" ]] || { log "RECEIPT FAIL: manifestHash mismatch"; return 1; }

  e_ds=$(hmac_sha256 "$K" "WUPDS|${manifest_hash}|${operator}|${wupbm_cr}")
  [[ "$e_ds" == "$wupds_cr" ]] || { log "RECEIPT FAIL: WUPDS-CR mismatch"; return 1; }

  e_nn=$(hmac_sha256 "$K" "WUPNN|${wl_id}|all|${wupds_cr}")
  [[ "$e_nn" == "$wupnn_cr" ]] || { log "RECEIPT FAIL: WUPNN-CR mismatch"; return 1; }

  e_gf=$(hmac_sha256 "$K" "WUPGF|${wuprl_cr}|${wupbm_cr}|${wupds_cr}|${wupnn_cr}||||")
  [[ "$e_gf" == "$wupgf_cr" ]] || { log "RECEIPT FAIL: WUPGF-CR mismatch"; return 1; }

  e_sd=$(sha256_str "${wupgf_cr}|${bundle_hash}|${r_id}|all")
  [[ "$e_sd" == "$wupsd_cr" ]] || { log "RECEIPT FAIL: WUPSD-CR mismatch — chain broken"; return 1; }

  log "WUP receipt chain verified ✓  (releaseId=${r_id}  version=${version})"

  log "Verifying bundle SHA-256..."
  local actual_hash
  actual_hash=$(sha256_file "$bundle_file")
  [[ "$actual_hash" == "$bundle_hash" ]] || { log "HASH MISMATCH: expected $bundle_hash got $actual_hash"; return 1; }
  log "Bundle hash verified ✓"

  # Version check — reject downgrade (rc=2 = already current, not an error)
  if [[ "$GP_VERSION" != "unknown" ]]; then
    local cur_norm new_norm
    cur_norm=$(printf '%05d%05d%05d' $(echo "$GP_VERSION" | tr '.' ' ') 2>/dev/null || echo "000000000000000")
    new_norm=$(printf '%05d%05d%05d' $(echo "$version"    | tr '.' ' ') 2>/dev/null || echo "999999999999999")
    if [[ "$new_norm" -le "$cur_norm" ]] 2>/dev/null; then
      log "Version check: bundle $version <= current $GP_VERSION — already up to date"
      return 2
    fi
  fi

  log "Version check: $GP_VERSION -> $version ✓"
  export _PARSED_R_ID="$r_id"
  export _PARSED_VERSION="$version"
  export _PARSED_BUNDLE_HASH="$bundle_hash"
  export _PARSED_WUPSD_CR="$wupsd_cr"
  return 0
}
# SYNC-MARKER-END: verify_manifest

# ── Apply update ──────────────────────────────────────────────────────────────
apply_update() {
  local usb_dir="$1"
  local manifest="${usb_dir}/manifest.json"
  local bundle_tar="${usb_dir}/gp-bundle.tar.gz"
  local apply_ts
  apply_ts=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

  [[ -f "$manifest" ]]   || { log "No manifest.json in $usb_dir"; return 1; }
  [[ -f "$bundle_tar" ]] || { log "No gp-bundle.tar.gz in $usb_dir"; return 1; }

  log "=== Starting air-gap update from: $usb_dir ==="

  # Parse releaseId up-front so it is available even when verify_manifest fails.
  local pre_r_id
  pre_r_id=$(json_field "$manifest" "['releaseId']" 2>/dev/null || true)

  local verify_rc=0
  verify_manifest "$manifest" "$bundle_tar" || verify_rc=$?
  if [[ $verify_rc -eq 2 ]]; then
    log "Bundle already applied — no action needed."
    rm -f "$PENDING_FILE"
    return 0
  fi
  if [[ $verify_rc -ne 0 ]]; then
    audit "{\"event\":\"verify_failed\",\"usbDir\":\"${usb_dir}\",\"releaseId\":\"${pre_r_id}\",\"ts\":\"${apply_ts}\",\"nodeId\":\"${NODE_ID:-$(hostname)}\",\"synced\":false}"
    return 1
  fi

  local r_id="$_PARSED_R_ID" version="$_PARSED_VERSION"
  local bundle_hash="$_PARSED_BUNDLE_HASH" wupsd_cr="$_PARSED_WUPSD_CR"

  # Backup
  local backup_dir="${SCRIPT_DIR}/backup-${version}-$(date +%s)"
  log "Backing up to $backup_dir..."
  mkdir -p "$backup_dir"
  for f in start.sh start.command update-checker.sh apply-update.sh usb-update-watcher.sh .env.offline; do
    [[ -f "${SCRIPT_DIR}/${f}" ]] && cp "${SCRIPT_DIR}/${f}" "${backup_dir}/" || true
  done
  ls -dt "${SCRIPT_DIR}"/backup-* 2>/dev/null | tail -n +4 | xargs rm -rf || true

  rollback() {
    log "Rolling back to $backup_dir..."
    for f in start.sh start.command update-checker.sh apply-update.sh; do
      [[ -f "${backup_dir}/${f}" ]] && cp "${backup_dir}/${f}" "${SCRIPT_DIR}/" || true
    done
  }

  # Extract
  log "Extracting bundle to $SCRIPT_DIR..."
  {
    tar -xzf "$bundle_tar" -C "$SCRIPT_DIR" --strip-components=1 \
      --exclude=".env.offline" --exclude="*.log" --exclude="backup-*" \
      --exclude=".pi-bundle-cache.tar.gz" --exclude="gp-update-audit.log" \
      --exclude=".gp-pending-update.json" 2>>"$LOG_FILE"
  } || {
    log "Extraction failed — rolling back"
    rollback
    audit "{\"event\":\"apply_failed\",\"reason\":\"extract_failed\",\"releaseId\":\"${r_id}\",\"version\":\"${version}\",\"bundleHash\":\"${bundle_hash}\",\"ts\":\"${apply_ts}\",\"nodeId\":\"${NODE_ID:-$(hostname)}\",\"wupsdCr\":\"${wupsd_cr}\",\"synced\":false}"
    return 1
  }

  # Restart service
  log "Restarting GP service..."
  local restarted=false
  if systemctl is-active --quiet gp-hub 2>/dev/null; then
    systemctl restart gp-hub && restarted=true
  elif systemctl is-active --quiet guardian-posse 2>/dev/null; then
    systemctl restart guardian-posse && restarted=true
  elif launchctl list 2>/dev/null | grep -q com.gp.hub; then
    local plist
    plist=$(launchctl list 2>/dev/null | grep com.gp.hub | awk '{print $NF}')
    launchctl unload "/Library/LaunchDaemons/${plist}.plist" 2>/dev/null || true
    launchctl load  "/Library/LaunchDaemons/${plist}.plist" 2>/dev/null && restarted=true
  fi
  [[ "$restarted" == "false" ]] && log "No managed service found — manual restart may be required"

  # Health check
  sleep 8
  local gp_port="${GP_PORT:-4000}"
  local health_status="unknown"
  health_status=$(curl -sf --max-time 5 "http://localhost:${gp_port}/health" 2>/dev/null \
    | python3 -c "import sys,json; print(json.load(sys.stdin).get('status','unknown'))" 2>/dev/null \
    || echo "unknown")
  log "Health check: $health_status"

  # Bump GP_VERSION in .env.offline
  if [[ -f "$ENV_FILE" ]]; then
    if grep -q '^GP_VERSION=' "$ENV_FILE"; then
      sed -i.bak "s/^GP_VERSION=.*/GP_VERSION=${version}/" "$ENV_FILE" && rm -f "${ENV_FILE}.bak"
    else
      echo "GP_VERSION=${version}" >> "$ENV_FILE"
    fi
    GP_VERSION="$version"
  fi

  # Write ack receipt to audit log (deferred sync).
  # ack_ts is captured HERE (end of apply) and used for BOTH the WUPPI-CR
  # derivation and the audit record "ts" field so that sync-pending-acks.sh
  # sends the exact same timestamp as appliedAt, allowing the hub to re-derive
  # and verify WUPPI-CR without a mismatch.
  local wuppi_cr wupvr_cr wupak_cr wupgf_ack wupsd_ack
  local K="${RELAY_OPERATOR_KEY:-}"
  local node_id="${NODE_ID:-$(hostname)}"
  local ack_ts; ack_ts=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
  if [[ -n "$K" ]]; then
    wuppi_cr=$(hmac_sha256 "$K" "WUPPI|${node_id}|${r_id}|applied|${ack_ts}")
    wupvr_cr=$(hmac_sha256 "$K" "WUPVR|${health_status}|${node_id}|${wuppi_cr}")
    wupak_cr=$(hmac_sha256 "$K" "WUPAK|${node_id}|applied|${wupvr_cr}")
    wupgf_ack=$(hmac_sha256 "$K" "WUPGF_ACK|${wuppi_cr}|${wupvr_cr}|none|${wupak_cr}")
    wupsd_ack=$(sha256_str "${wupgf_ack}|${r_id}|${node_id}")
  else
    wuppi_cr="no-key"; wupvr_cr="no-key"; wupak_cr="no-key"
    wupgf_ack="no-key"; wupsd_ack="no-key"
  fi
  audit "{\"event\":\"applied\",\"releaseId\":\"${r_id}\",\"version\":\"${version}\",\"bundleHash\":\"${bundle_hash}\",\"health\":\"${health_status}\",\"ts\":\"${apply_ts}\",\"ackTs\":\"${ack_ts}\",\"nodeId\":\"${NODE_ID:-unknown}\",\"receipts\":{\"WUPPI-CR\":\"${wuppi_cr}\",\"WUPVR-CR\":\"${wupvr_cr}\",\"WUPAK-CR\":\"${wupak_cr}\",\"WUPGF-CR\":\"${wupgf_ack}\",\"WUPSD-CR\":\"${wupsd_ack}\"},\"synced\":false}"

  # Clear pending file now that it's applied
  rm -f "$PENDING_FILE"

  log "=== Air-gap update APPLIED: $version (health=$health_status) ==="
  log "=== Receipts written to $AUDIT_LOG — sync when connectivity returns ==="
  return 0
}

# ── Write pending file (detect-only mode) ────────────────────────────────────
write_pending() {
  local usb_dir="$1"
  local r_id="$_PARSED_R_ID" version="$_PARSED_VERSION"
  local detected_at
  detected_at=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
  cat > "$PENDING_FILE" <<JSON
{
  "releaseId": "${r_id}",
  "version": "${version}",
  "usbDir": "${usb_dir}",
  "detectedAt": "${detected_at}",
  "instruction": "bash scripts/offline/usb-update-watcher.sh --apply-pending"
}
JSON
  log "=========================================================="
  log "  UPDATE READY: v${version} (releaseId=${r_id})"
  log "  To apply now:   bash scripts/offline/usb-update-watcher.sh --apply-pending"
  log "  To postpone:    bash scripts/offline/usb-update-watcher.sh --postpone"
  log "  (USB must remain inserted until apply completes)"
  log "=========================================================="
}

# ── Find gp-update dir on any mounted USB ────────────────────────────────────
find_usb_update() {
  IFS=':' read -ra ROOTS <<< "$MOUNT_ROOTS"
  for root in "${ROOTS[@]}"; do
    [[ -d "$root" ]] || continue
    while IFS= read -r -d '' candidate; do
      [[ -f "${candidate}/manifest.json" ]] && echo "$candidate" && return 0
    done < <(find "$root" -maxdepth 3 -name "gp-update" -type d -print0 2>/dev/null)
  done
  return 1
}

# ─────────────────────────────────────────────────────────────────────────────
# Dispatch by mode
# ─────────────────────────────────────────────────────────────────────────────

# ── --check-pending ───────────────────────────────────────────────────────────
if [[ "$CHECK_PENDING" -eq 1 ]]; then
  if [[ -f "$PENDING_FILE" ]]; then
    echo "PENDING UPDATE:"
    python3 -m json.tool "$PENDING_FILE" 2>/dev/null || cat "$PENDING_FILE"
    exit 0
  else
    echo "No pending update."
    exit 1
  fi
fi

# ── --postpone ────────────────────────────────────────────────────────────────
if [[ "$POSTPONE" -eq 1 ]]; then
  if [[ -f "$PENDING_FILE" ]]; then
    version=$(json_field "$PENDING_FILE" "['version']" 2>/dev/null || echo "unknown")
    rm -f "$PENDING_FILE"
    log "Pending update v${version} postponed — watcher will re-detect on next USB insert."
  else
    echo "No pending update to postpone."
  fi
  exit 0
fi

# ── --apply-pending ───────────────────────────────────────────────────────────
if [[ "$APPLY_PENDING" -eq 1 ]]; then
  if [[ ! -f "$PENDING_FILE" ]]; then
    echo "No pending update found ($PENDING_FILE missing)."
    echo "Use --check-pending to inspect, or insert a USB stick to trigger detection."
    exit 1
  fi
  usb_dir=$(json_field "$PENDING_FILE" "['usbDir']")
  version=$(json_field "$PENDING_FILE" "['version']")
  log "Operator confirmed apply of v${version} from $usb_dir"
  if [[ ! -d "$usb_dir" ]]; then
    echo "USB directory no longer accessible: $usb_dir"
    echo "Re-insert the USB stick and try again."
    exit 1
  fi
  apply_update "$usb_dir"
  exit $?
fi

# ── --once ────────────────────────────────────────────────────────────────────
if [[ "$ONCE_MODE" -eq 1 ]]; then
  [[ -z "$ONCE_DIR" ]] && { echo "Usage: --once --usb-dir <path>"; exit 1; }
  log "Running in --once mode: $ONCE_DIR"
  apply_update "$ONCE_DIR"
  exit $?
fi

# ── Daemon loop ───────────────────────────────────────────────────────────────
log "USB Update Watcher started."
log "  AUTO_UPDATE      : $AUTO_UPDATE"
log "  Poll interval    : ${POLL_INTERVAL}s"
log "  Mount roots      : $MOUNT_ROOTS"
log "  Current version  : $GP_VERSION"
[[ -f "$PENDING_FILE" ]] && log "  NOTICE: pending update from previous detection — run --apply-pending or --postpone"

LAST_SEEN_RELEASE=""
# Rejection-cooldown guards — prevent hammering a bad USB on every poll cycle.
# Reset when the USB mount path disappears and reappears (re-insertion).
LAST_REJECTED_RELEASE=""
LAST_REJECTION_TS=0
# Whether a USB update dir was present on the previous poll cycle.
# Used to detect physical removal → re-insertion so the cooldown resets.
_USB_WAS_PRESENT=0

while true; do
  usb_dir=""
  usb_dir=$(find_usb_update 2>/dev/null || true)

  if [[ -n "$usb_dir" ]]; then
    # ── Re-insertion detection ──────────────────────────────────────────────
    # If the USB was absent last cycle and is now present again, the operator
    # has physically re-inserted a stick.  Clear ALL rejection state so a
    # corrected or freshly-signed bundle gets a fair chance immediately.
    if [[ "$_USB_WAS_PRESENT" -eq 0 ]]; then
      if [[ -n "$LAST_REJECTED_RELEASE" ]]; then
        log "USB (re-)inserted — clearing rejection cooldown for $LAST_REJECTED_RELEASE"
        # Also unblock the seen-release gate so the outer check lets the
        # releaseId through again (without this, LAST_SEEN_RELEASE would still
        # match and verification would be silently skipped forever).
        [[ "$LAST_SEEN_RELEASE" == "$LAST_REJECTED_RELEASE" ]] && LAST_SEEN_RELEASE=""
      fi
      LAST_REJECTED_RELEASE=""
      LAST_REJECTION_TS=0
    fi
    _USB_WAS_PRESENT=1

    r_id=$(json_field "${usb_dir}/manifest.json" "['releaseId']" 2>/dev/null || true)
    pending_r_id=$(json_field "$PENDING_FILE" "['releaseId']" 2>/dev/null || true)

    # Skip if this release is already pending (avoid repeated log spam)
    if [[ -f "$PENDING_FILE" && "$r_id" == "$pending_r_id" ]]; then
      sleep "$POLL_INTERVAL"
      continue
    fi

    # ── Rejection cooldown check ────────────────────────────────────────────
    # If this releaseId was already rejected and the cooldown has not expired,
    # skip re-verification silently to avoid log spam and wasted crypto ops.
    if [[ -n "$r_id" && "$r_id" == "$LAST_REJECTED_RELEASE" ]]; then
      _now=$(date +%s)
      _elapsed=$(( _now - LAST_REJECTION_TS ))
      if [[ "$REJECTION_COOLDOWN" -gt 0 && "$_elapsed" -lt "$REJECTION_COOLDOWN" ]]; then
        sleep "$POLL_INTERVAL"
        continue
      else
        # Cooldown expired — allow one fresh retry by clearing ALL rejection
        # state, including LAST_SEEN_RELEASE, so the outer gate lets it through.
        log "Rejection cooldown expired for $r_id — retrying verification."
        [[ "$LAST_SEEN_RELEASE" == "$LAST_REJECTED_RELEASE" ]] && LAST_SEEN_RELEASE=""
        LAST_REJECTED_RELEASE=""
        LAST_REJECTION_TS=0
      fi
    fi

    if [[ -n "$r_id" && "$r_id" != "$LAST_SEEN_RELEASE" ]]; then
      log "USB update found: $usb_dir  (releaseId=$r_id)"

      # Verify first regardless of AUTO_UPDATE
      verify_rc=0
      verify_manifest "${usb_dir}/manifest.json" "${usb_dir}/gp-bundle.tar.gz" || verify_rc=$?

      if [[ $verify_rc -eq 2 ]]; then
        log "Already at this version — nothing to do."
        LAST_SEEN_RELEASE="$r_id"
      elif [[ $verify_rc -ne 0 ]]; then
        log "Verification FAILED for $r_id — bundle rejected."
        audit "{\"event\":\"verify_failed\",\"usbDir\":\"${usb_dir}\",\"ts\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\",\"nodeId\":\"${NODE_ID:-$(hostname)}\",\"releaseId\":\"${r_id}\",\"synced\":false}"
        # Arm rejection-cooldown so the same bad bundle is not retried until
        # either the cooldown expires or the stick is physically re-inserted.
        # LAST_SEEN_RELEASE is set so that within-cooldown poll cycles hitting
        # the outer gate also skip silently (belt-and-suspenders).
        LAST_REJECTED_RELEASE="$r_id"
        LAST_REJECTION_TS=$(date +%s)
        LAST_SEEN_RELEASE="$r_id"
      elif [[ "$AUTO_UPDATE" == "true" ]]; then
        apply_update "$usb_dir" && LAST_SEEN_RELEASE="$r_id" || true
      else
        write_pending "$usb_dir"
        LAST_SEEN_RELEASE="$r_id"
      fi
    fi
  else
    # No USB present this cycle — mark absent so next appearance is treated
    # as a fresh insertion and clears the rejection guard.
    _USB_WAS_PRESENT=0
  fi

  sleep "$POLL_INTERVAL"
done
