#!/usr/bin/env bash
# verify-hub-integrity.sh — Verify hub files against sealed manifest
# GP-#1887 HUBV-CR  Hub Integrity Verification Receipt
#
# Regulatory mapping:
#   SI-7   Software & Firmware Integrity (NIST SP 800-53 Rev 5)
#   AU-2   Event Logging (log all verification attempts)
#   CA-7   Continuous Monitoring
#
# Usage:
#   bash verify-hub-integrity.sh [--hub-dir DIR] [--json]
#
# Exit codes:
#   0  All files match the sealed manifest
#   1  Tamper detected or manifest missing
#   2  Usage / configuration error

set -euo pipefail

HUB_DIR="${GP_HUB_DIR:-/opt/guardian-hub}"
JSON_OUT=0
MANIFEST=".gp-integrity-manifest.sha256"
SEALED_MARKER=".gp-sealed"
LOG_TAG="[verify-hub-integrity]"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --hub-dir) HUB_DIR="$2"; shift 2 ;;
    --json)    JSON_OUT=1;    shift   ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done

MANIFEST_PATH="$HUB_DIR/$MANIFEST"
SEALED_PATH="$HUB_DIR/$SEALED_MARKER"
TIMESTAMP=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

if [[ ! -f "$MANIFEST_PATH" ]]; then
  MSG="Integrity manifest not found: $MANIFEST_PATH — run harden-hub.sh first."
  if [[ "$JSON_OUT" -eq 1 ]]; then
    echo "{\"ok\":false,\"status\":\"no_manifest\",\"message\":\"$MSG\",\"ts\":\"$TIMESTAMP\"}"
  else
    echo "$LOG_TAG ERROR: $MSG" >&2
  fi
  exit 1
fi

if [[ ! -f "$SEALED_PATH" ]]; then
  MSG="Seal marker not found: $SEALED_PATH — hub may not have been hardened."
  if [[ "$JSON_OUT" -eq 1 ]]; then
    echo "{\"ok\":false,\"status\":\"no_seal_marker\",\"message\":\"$MSG\",\"ts\":\"$TIMESTAMP\"}"
  else
    echo "$LOG_TAG ERROR: $MSG" >&2
  fi
  exit 1
fi

# Read expected manifest hash from the sealed marker
EXPECTED_MANIFEST_HASH=$(grep '^MANIFEST_HASH=' "$SEALED_PATH" | cut -d= -f2)
SEALED_AT=$(grep '^SEALED_AT=' "$SEALED_PATH" | cut -d= -f2)
EXPECTED_FILE_COUNT=$(grep '^FILE_COUNT=' "$SEALED_PATH" | cut -d= -f2)

[[ "$JSON_OUT" -eq 0 ]] && echo "$LOG_TAG Verifying integrity against manifest sealed at: $SEALED_AT"

# Recompute manifest hash from file contents on disk
MANIFEST_CONTENT=$(cat "$MANIFEST_PATH")
ACTUAL_MANIFEST_HASH=$(echo -n "$MANIFEST_CONTENT" | sha256sum | awk '{print $1}')

if [[ "$ACTUAL_MANIFEST_HASH" != "$EXPECTED_MANIFEST_HASH" ]]; then
  MSG="Manifest itself has been tampered! expected=$EXPECTED_MANIFEST_HASH actual=$ACTUAL_MANIFEST_HASH"
  if [[ "$JSON_OUT" -eq 1 ]]; then
    printf '{"ok":false,"status":"manifest_tampered","expected":"%s","actual":"%s","ts":"%s"}\n' \
      "$EXPECTED_MANIFEST_HASH" "$ACTUAL_MANIFEST_HASH" "$TIMESTAMP"
  else
    echo "$LOG_TAG ❌ TAMPER DETECTED: $MSG" >&2
  fi
  exit 1
fi

# Verify each file in the manifest
PASS=0
FAIL=0
MISSING=0
FAILURES=""

while IFS='  ' read -r expected_hash rel_path; do
  [[ -z "$expected_hash" || -z "$rel_path" ]] && continue
  abs_path="$HUB_DIR/$rel_path"
  if [[ ! -f "$abs_path" ]]; then
    MISSING=$((MISSING + 1))
    FAILURES="${FAILURES}MISSING: $rel_path\n"
    continue
  fi
  actual_hash=$(sha256sum "$abs_path" | awk '{print $1}')
  if [[ "$actual_hash" == "$expected_hash" ]]; then
    PASS=$((PASS + 1))
  else
    FAIL=$((FAIL + 1))
    FAILURES="${FAILURES}TAMPER: $rel_path expected=$expected_hash actual=$actual_hash\n"
  fi
done < "$MANIFEST_PATH"

TOTAL=$((PASS + FAIL + MISSING))
STATUS="ok"
EXIT_CODE=0

if [[ "$FAIL" -gt 0 || "$MISSING" -gt 0 ]]; then
  STATUS="tampered"
  EXIT_CODE=1
fi

# HUBV-CR = SHA-256(sealedAt|actualManifestHash|pass|fail|missing|ts)
HUBV_CR=$(echo -n "${SEALED_AT}|${ACTUAL_MANIFEST_HASH}|${PASS}|${FAIL}|${MISSING}|${TIMESTAMP}" \
          | sha256sum | awk '{print $1}')

if [[ "$JSON_OUT" -eq 1 ]]; then
  printf '{"ok":%s,"status":"%s","sealed_at":"%s","files_checked":%d,"pass":%d,"fail":%d,"missing":%d,"hubv_cr":"%s","ts":"%s"}\n' \
    "$([[ $EXIT_CODE -eq 0 ]] && echo true || echo false)" \
    "$STATUS" "$SEALED_AT" "$TOTAL" "$PASS" "$FAIL" "$MISSING" "$HUBV_CR" "$TIMESTAMP"
else
  echo ""
  echo "$LOG_TAG ── Integrity Verification Report ──"
  echo "$LOG_TAG    Sealed at     : $SEALED_AT"
  echo "$LOG_TAG    Files checked : $TOTAL (expected $EXPECTED_FILE_COUNT)"
  echo "$LOG_TAG    PASS          : $PASS"
  echo "$LOG_TAG    FAIL          : $FAIL"
  echo "$LOG_TAG    MISSING       : $MISSING"
  echo "$LOG_TAG    HUBV-CR       : $HUBV_CR"
  if [[ -n "$FAILURES" ]]; then
    echo ""
    echo "$LOG_TAG ❌ FAILURES:"
    echo -e "$FAILURES" | while IFS= read -r line; do
      [[ -n "$line" ]] && echo "$LOG_TAG   $line"
    done
  fi
  echo ""
  if [[ "$EXIT_CODE" -eq 0 ]]; then
    echo "$LOG_TAG ✅ Integrity verified — all $PASS files match the sealed manifest."
  else
    echo "$LOG_TAG ❌ TAMPER DETECTED — $FAIL modified, $MISSING missing." >&2
  fi
fi

exit "$EXIT_CODE"
