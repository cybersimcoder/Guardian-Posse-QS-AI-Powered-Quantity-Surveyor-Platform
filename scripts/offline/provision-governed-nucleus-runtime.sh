#!/usr/bin/env bash
# Provision the local, non-secret governance record for the NC2 runtime.
#
# This script does not generate a codebook, run the RTOS harness, or process
# source/training data. It only fingerprints artifacts already present locally.
# Safe to re-run: an unchanged manifest is left untouched.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="${NUCLEUS_REPO_ROOT:-$(cd "$SCRIPT_DIR/../.." && pwd)}"
STATE_DIR="${GOVERNED_NUCLEUS_STATE_DIR:-${SPIDERCLAW_STATE_DIR:-$REPO_ROOT/.nucleus/state}}"
ANCHOR_DIR="${GOVERNED_NUCLEUS_ANCHOR_DIR:-$REPO_ROOT/.governed-nucleus-anchor}"
MANIFEST="$STATE_DIR/governed-compression-manifest.json"
NC2_REL="artifacts/api-server/src/lib/embeddedCodec.ts"
CODEBOOK_REL=".nucleus/codebook.json"
RTOS_RUN_REL="native/gp-rtos-harness/build/gp-rtos-run.json"

die() { printf 'ERROR: %s\n' "$1" >&2; exit 1; }

sha256_file() {
  local file="$1"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$file" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$file" | awk '{print $1}'
  elif command -v openssl >/dev/null 2>&1; then
    openssl dgst -sha256 "$file" | awk '{print $NF}'
  else
    die "SHA-256 tool unavailable (need sha256sum, shasum, or openssl)."
  fi
}

sha256_text() {
  local text="$1"
  if command -v sha256sum >/dev/null 2>&1; then
    printf '%s' "$text" | sha256sum | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    printf '%s' "$text" | shasum -a 256 | awk '{print $1}'
  elif command -v openssl >/dev/null 2>&1; then
    printf '%s' "$text" | openssl dgst -sha256 | awk '{print $NF}'
  else
    die "SHA-256 tool unavailable (need sha256sum, shasum, or openssl)."
  fi
}

mkdir -p "$STATE_DIR"
mkdir -p "$ANCHOR_DIR"
chmod 700 "$ANCHOR_DIR"

NC2_FILE="$REPO_ROOT/$NC2_REL"
[ -f "$NC2_FILE" ] || die "NC2 codec artifact is missing: $NC2_REL"
NC2_SHA256="$(sha256_file "$NC2_FILE")"
CODEC_FINGERPRINT="$(sha256_text "nucleus-embedded-nc2|2|lossless|strict-v1|$NC2_SHA256")"

CODEBOOK_JSON='null'
CODEBOOK_STATUS='absent'
if [ -f "$REPO_ROOT/$CODEBOOK_REL" ]; then
  command -v node >/dev/null 2>&1 || die "Node.js is required to validate the configured codebook."
  node -e '
    const value = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
    process.exit(Array.isArray(value.entries) && value.entries.length === 16 ? 0 : 1);
  ' "$REPO_ROOT/$CODEBOOK_REL" || die "Configured codebook must be valid JSON with exactly 16 entries."
  CODEBOOK_STATUS='present-verified'
  CODEBOOK_JSON="$(printf '{"path":"%s","sha256":"%s"}' \
    "$REPO_ROOT/$CODEBOOK_REL" "$(sha256_file "$REPO_ROOT/$CODEBOOK_REL")")"
fi

# A checked-in-looking JSON file is not enough to claim simulator validation.
# Only a compatible native harness run record with a passing summary and
# successful NC2 round trips is represented as available.
RTOS_STATUS='unavailable'
RTOS_RECORD_JSON='null'
if [ -f "$REPO_ROOT/$RTOS_RUN_REL" ] && command -v node >/dev/null 2>&1; then
  if node -e '
    const fs = require("fs");
    const run = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    const valid = run.harness === "gp-rtos-native" &&
      run.codec === "NC2-LZ77" &&
      typeof run.scheduler === "string" &&
      /FreeRTOS.*POSIX/i.test(run.scheduler) &&
      run.summary && run.summary.result === "PASS" &&
      Array.isArray(run.receipts) && run.receipts.length > 0 &&
      run.receipts.every((receipt) => receipt.roundtripValid === true);
    process.exit(valid ? 0 : 1);
  ' "$REPO_ROOT/$RTOS_RUN_REL"; then
    RTOS_STATUS='recorded-simulator-port'
    RTOS_RECORD_JSON="$(printf '{"path":"%s","sha256":"%s"}' \
      "$RTOS_RUN_REL" "$(sha256_file "$REPO_ROOT/$RTOS_RUN_REL")")"
  fi
fi

tmp_manifest="$(mktemp "$STATE_DIR/.governed-compression-manifest.XXXXXX")"
trap 'rm -f "$tmp_manifest"' EXIT
CREATED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
if [ -f "$MANIFEST" ] && command -v node >/dev/null 2>&1; then
  CREATED_AT="$(node -e 'try { const d = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); process.stdout.write(typeof d.createdAt === "string" ? d.createdAt : ""); } catch {}' "$MANIFEST")"
  [ -n "$CREATED_AT" ] || CREATED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
fi
cat > "$tmp_manifest" <<EOF
{
  "schema": "governed-compression-manifest-v1",
  "createdAt": "$CREATED_AT",
  "runtime": {
    "id": "nucleus-governed-local-runtime",
    "version": "1",
    "stateDirectory": "$STATE_DIR"
  },
  "codec": {
    "id": "nucleus-embedded-nc2",
    "version": "2",
    "fingerprint": "$CODEC_FINGERPRINT",
    "mode": "lossless",
    "implementation": "Nucleus Embedded NC2-LZ77",
    "artifactPath": "$NC2_FILE",
    "artifactSha256": "$NC2_SHA256"
  },
  "codebook": {
    "status": "$CODEBOOK_STATUS",
    "path": $(if [ "$CODEBOOK_JSON" = 'null' ]; then printf 'null'; else printf '%s' "$CODEBOOK_JSON" | node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>process.stdout.write(JSON.parse(s).path ? JSON.stringify(JSON.parse(s).path) : "null"))'; fi),
    "sha256": $(if [ "$CODEBOOK_JSON" = 'null' ]; then printf 'null'; else printf '%s' "$CODEBOOK_JSON" | node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>process.stdout.write(JSON.stringify(JSON.parse(s).sha256)))'; fi),
    "governanceOnly": true,
    "appliesTo": "future-codebook-mode-only",
    "note": "The artifact is fingerprinted for governance provenance. It is not applied to the lossless NC2 byte stream; the codebook-driven Full path remains unavailable for arbitrary lossless data."
  },
  "rtosValidation": {
    "status": "$RTOS_STATUS",
    "mode": "simulator-port",
    "onTarget": false,
    "artifactPath": $(if [ "$RTOS_RECORD_JSON" = 'null' ]; then printf 'null'; else printf '%s' "$RTOS_RECORD_JSON" | node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>process.stdout.write(JSON.stringify(JSON.parse(s).path)))'; fi),
    "artifactSha256": $(if [ "$RTOS_RECORD_JSON" = 'null' ]; then printf 'null'; else printf '%s' "$RTOS_RECORD_JSON" | node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>process.stdout.write(JSON.stringify(JSON.parse(s).sha256)))'; fi)
  }
}
EOF

if [ -f "$MANIFEST" ] && cmp -s "$tmp_manifest" "$MANIFEST"; then
  printf 'Governed Nucleus runtime manifest already current: %s\n' "$MANIFEST"
else
  mv "$tmp_manifest" "$MANIFEST"
  chmod 600 "$MANIFEST"
  printf 'Governed Nucleus runtime manifest provisioned: %s\n' "$MANIFEST"
fi