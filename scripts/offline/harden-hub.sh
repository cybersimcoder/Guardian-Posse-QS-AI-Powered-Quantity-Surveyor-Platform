#!/usr/bin/env bash
# harden-hub.sh — Post-install Hub source protection
# GP-#1886 HUBS-CR  Hub Source Protection Receipt
#
# Regulatory mapping:
#   SI-7   Software & Firmware Integrity (NIST SP 800-53 Rev 5)
#   CM-6   Configuration Settings
#   SA-10  Developer Configuration Management
#   AC-6   Least Privilege
#
# What this does:
#   1. Strips TypeScript source (*.ts, *.tsx) from the dist tree — compiled
#      JS is all the hub needs at runtime.
#   2. Removes any stray .git directory / index files (no commit history on disk).
#   3. Sets restrictive file permissions: dirs 750, files 640; binaries 550.
#   4. Builds a SHA-256 integrity manifest (.gp-integrity-manifest.sha256).
#   5. Root-owns the manifest and writes a .gp-sealed marker.
#   6. Emits a CRTA-style HUBS-CR receipt (HMAC-SHA256).
#
# Usage:
#   sudo bash harden-hub.sh [--hub-dir DIR] [--hub-key KEY]
#
# Options:
#   --hub-dir   Path to hub installation root (default: /opt/guardian-hub)
#   --hub-key   HMAC key override (falls back to RELAY_OPERATOR_KEY env var,
#               then SESSION_SECRET env var, then a hardened random file)
#   --dry-run   Print what would change without making changes

set -euo pipefail

# ── Defaults ────────────────────────────────────────────────────────────────
HUB_DIR="${GP_HUB_DIR:-/opt/guardian-hub}"
HUB_KEY="${RELAY_OPERATOR_KEY:-${SESSION_SECRET:-}}"
DRY_RUN=0
MANIFEST=".gp-integrity-manifest.sha256"
SEALED_MARKER=".gp-sealed"
RECEIPT_FILE=".gp-hubs-cr.txt"
LOG_TAG="[harden-hub]"

# ── Argument parsing ─────────────────────────────────────────────────────────
while [[ $# -gt 0 ]]; do
  case "$1" in
    --hub-dir)  HUB_DIR="$2";  shift 2 ;;
    --hub-key)  HUB_KEY="$2";  shift 2 ;;
    --dry-run)  DRY_RUN=1;     shift   ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
done

# ── Sanity checks ────────────────────────────────────────────────────────────
if [[ ! -d "$HUB_DIR" ]]; then
  echo "$LOG_TAG ERROR: Hub directory not found: $HUB_DIR" >&2
  exit 1
fi

if [[ "$EUID" -ne 0 && "$DRY_RUN" -eq 0 ]]; then
  echo "$LOG_TAG ERROR: Must run as root (sudo) to set ownership and permissions." >&2
  exit 1
fi

if [[ -z "$HUB_KEY" ]]; then
  # Generate a random key and persist it to a root-readable-only file
  KEY_FILE="/etc/guardian-hub/.hub-seal-key"
  if [[ ! -f "$KEY_FILE" ]]; then
    [[ "$DRY_RUN" -eq 0 ]] && mkdir -p "$(dirname "$KEY_FILE")"
    [[ "$DRY_RUN" -eq 0 ]] && head -c 64 /dev/urandom | base64 > "$KEY_FILE"
    [[ "$DRY_RUN" -eq 0 ]] && chmod 400 "$KEY_FILE"
    echo "$LOG_TAG Generated new seal key: $KEY_FILE"
  fi
  HUB_KEY="$(cat "$KEY_FILE" 2>/dev/null || echo "gp-hub-dev-key")"
fi

echo "$LOG_TAG Hub directory : $HUB_DIR"
echo "$LOG_TAG Dry run       : $DRY_RUN"
echo ""

# ── Step 1: Strip TypeScript source files ────────────────────────────────────
echo "$LOG_TAG [1/5] Stripping TypeScript source files..."
TS_COUNT=0
while IFS= read -r -d '' f; do
  TS_COUNT=$((TS_COUNT + 1))
  echo "$LOG_TAG   REMOVE $f"
  [[ "$DRY_RUN" -eq 0 ]] && rm -f "$f"
done < <(find "$HUB_DIR" -type f \( -name "*.ts" -o -name "*.tsx" \) \
           -not -path "*/node_modules/*" \
           -not -name "*.d.ts" \
           -print0)
echo "$LOG_TAG   Removed $TS_COUNT .ts/.tsx files."

# ── Step 2: Remove .git remnants ─────────────────────────────────────────────
echo "$LOG_TAG [2/5] Removing .git remnants..."
GIT_COUNT=0
while IFS= read -r -d '' f; do
  GIT_COUNT=$((GIT_COUNT + 1))
  echo "$LOG_TAG   REMOVE $f"
  [[ "$DRY_RUN" -eq 0 ]] && rm -rf "$f"
done < <(find "$HUB_DIR" -maxdepth 4 \( -name ".git" -o -name ".gitignore" -o -name ".gitattributes" \) -print0)
echo "$LOG_TAG   Removed $GIT_COUNT git artifact(s)."

# ── Step 3: Restrictive file permissions ─────────────────────────────────────
echo "$LOG_TAG [3/5] Setting restrictive permissions..."
if [[ "$DRY_RUN" -eq 0 ]]; then
  # Directories: 750 (rwxr-x---)
  find "$HUB_DIR" -type d -not -path "*/node_modules/*" -exec chmod 750 {} \;
  # Regular files: 640 (rw-r-----)
  find "$HUB_DIR" -type f -not -path "*/node_modules/*" \
       -not -name "*.sh" -not -name "*.mjs" -not -name "*.cjs" \
       -exec chmod 640 {} \;
  # Executable scripts and compiled JS: 550 (r-xr-x---)
  find "$HUB_DIR" -type f \( -name "*.sh" -o -name "*.mjs" -o -name "*.cjs" \) \
       -not -path "*/node_modules/*" -exec chmod 550 {} \;
  # Node modules kept readable for require(); don't break them
  find "$HUB_DIR/node_modules" -type d -exec chmod 755 {} \; 2>/dev/null || true
  find "$HUB_DIR/node_modules" -type f -exec chmod 644 {} \; 2>/dev/null || true
fi
echo "$LOG_TAG   Permissions set."

# ── Step 4: Build SHA-256 integrity manifest ─────────────────────────────────
echo "$LOG_TAG [4/5] Building integrity manifest..."
MANIFEST_PATH="$HUB_DIR/$MANIFEST"
TIMESTAMP=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

if [[ "$DRY_RUN" -eq 0 ]]; then
  # Clear old manifest before hashing so it doesn't hash itself
  > "$MANIFEST_PATH"
fi

FILE_COUNT=0
MANIFEST_LINES=""
while IFS= read -r -d '' f; do
  HASH=$(sha256sum "$f" | awk '{print $1}')
  REL="${f#"$HUB_DIR/"}"
  LINE="$HASH  $REL"
  MANIFEST_LINES="${MANIFEST_LINES}${LINE}"$'\n'
  FILE_COUNT=$((FILE_COUNT + 1))
done < <(find "$HUB_DIR" -type f \
           -not -path "*/node_modules/.cache/*" \
           -not -name "$MANIFEST" \
           -not -name "$SEALED_MARKER" \
           -not -name "$RECEIPT_FILE" \
           -not -name ".gp-seal-key" \
           | sort -z 2>/dev/null || \
         find "$HUB_DIR" -type f \
           -not -path "*/node_modules/.cache/*" \
           -not -name "$MANIFEST" \
           -not -name "$SEALED_MARKER" \
           -not -name "$RECEIPT_FILE" \
           | sort | tr '\n' '\0')

echo "$LOG_TAG   Hashed $FILE_COUNT files."

# ── Step 5: Write manifest, seal marker, and CRTA receipt ────────────────────
echo "$LOG_TAG [5/5] Writing manifest and CRTA receipt..."

MANIFEST_HASH=$(echo -n "$MANIFEST_LINES" | sha256sum | awk '{print $1}')

# HUBS-CR = HMAC-SHA256(key, "HUBS|hubDir|manifestHash|timestamp|fileCount")
HUBS_CR=$(echo -n "HUBS|${HUB_DIR}|${MANIFEST_HASH}|${TIMESTAMP}|${FILE_COUNT}" \
          | openssl dgst -sha256 -hmac "$HUB_KEY" -binary | xxd -p -c 64)

if [[ "$DRY_RUN" -eq 0 ]]; then
  printf '%s' "$MANIFEST_LINES" > "$MANIFEST_PATH"
  chmod 440 "$MANIFEST_PATH"

  # Sealed marker — includes manifest hash + receipt for tamper detection
  cat > "$HUB_DIR/$SEALED_MARKER" <<EOF
GP_SEALED=1
SEALED_AT=$TIMESTAMP
HUB_DIR=$HUB_DIR
FILE_COUNT=$FILE_COUNT
MANIFEST_HASH=$MANIFEST_HASH
HUBS_CR=$HUBS_CR
EOF
  chmod 440 "$HUB_DIR/$SEALED_MARKER"

  # Human-readable receipt
  cat > "$HUB_DIR/$RECEIPT_FILE" <<EOF
# GP Hub Source Protection Receipt — HUBS-CR
# Invention GP-#1886
# Regulatory: NIST SP 800-53 Rev 5 SI-7, CM-6, SA-10, AC-6
SEALED_AT=$TIMESTAMP
HUB_DIR=$HUB_DIR
FILE_COUNT=$FILE_COUNT
TS_FILES_REMOVED=$TS_COUNT
GIT_FILES_REMOVED=$GIT_COUNT
MANIFEST_HASH=$MANIFEST_HASH
HUBS_CR=$HUBS_CR
EOF
  chmod 440 "$HUB_DIR/$RECEIPT_FILE"

  # Root-own the critical files
  chown root:root "$MANIFEST_PATH" "$HUB_DIR/$SEALED_MARKER" "$HUB_DIR/$RECEIPT_FILE" 2>/dev/null || true
fi

echo ""
echo "$LOG_TAG ✅ Hub hardened successfully."
echo "$LOG_TAG    Files hashed   : $FILE_COUNT"
echo "$LOG_TAG    TS removed     : $TS_COUNT"
echo "$LOG_TAG    Git removed    : $GIT_COUNT"
echo "$LOG_TAG    Manifest hash  : $MANIFEST_HASH"
echo "$LOG_TAG    HUBS-CR        : $HUBS_CR"
echo "$LOG_TAG    Receipt        : $HUB_DIR/$RECEIPT_FILE"
