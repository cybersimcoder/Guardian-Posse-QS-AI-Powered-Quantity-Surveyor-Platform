#!/usr/bin/env bash
#
# Generate LINUX-SHA256SUMS.txt and detached ASCII-armored GPG signatures for
# the Guardian Posse LSOA Linux x64 and arm64 desktop tarballs.
#
# Fail-closed rules:
#   - Both Linux x64 and arm64 .tar.gz archives must exist in RELEASE_DIR.
#   - Tagged releases (GITHUB_REF=refs/tags/*) always require complete GPG
#     signing credentials (GPG_PRIVATE_KEY_BASE64, GPG_PASSPHRASE, GPG_KEY_ID).
#   - Manual unsigned QA requires explicit ALLOW_UNSIGNED=true on a non-tag ref
#     and never produces .asc signatures or claims signed status.
#   - Passphrases are supplied via a 0600 passphrase file inside an ephemeral
#     0700 GNUPGHOME, never via command-line arguments.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEFAULT_RELEASE_DIR="$(cd "$SCRIPT_DIR/.." && pwd)/release"
RELEASE_DIR="${RELEASE_DIR:-$DEFAULT_RELEASE_DIR}"
ALLOW_UNSIGNED="${ALLOW_UNSIGNED:-false}"
GPG_BIN="${GPG_BIN:-gpg}"
GITHUB_REF_VALUE="${GITHUB_REF:-}"

if [[ ! -d "$RELEASE_DIR" ]]; then
  echo "FAIL: release directory does not exist: $RELEASE_DIR" >&2
  exit 1
fi

shopt -s nullglob
x64_archives=("$RELEASE_DIR"/GuardianPosse-LSOA-*-linux-x64.tar.gz)
arm64_archives=("$RELEASE_DIR"/GuardianPosse-LSOA-*-linux-arm64.tar.gz)
shopt -u nullglob

if [[ "${#x64_archives[@]}" -ne 1 ]]; then
  echo "FAIL: expected exactly one Linux x64 tarball in $RELEASE_DIR, found ${#x64_archives[@]}." >&2
  exit 1
fi

if [[ "${#arm64_archives[@]}" -ne 1 ]]; then
  echo "FAIL: expected exactly one Linux arm64 tarball in $RELEASE_DIR, found ${#arm64_archives[@]}." >&2
  exit 1
fi

archives=("${arm64_archives[0]}" "${x64_archives[0]}")

(
  cd "$RELEASE_DIR"
  rm -f LINUX-SHA256SUMS.txt LINUX-SHA256SUMS.txt.asc
  for archive in "${archives[@]}"; do
    rm -f "$(basename "$archive").asc"
  done
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$(basename "${arm64_archives[0]}")" "$(basename "${x64_archives[0]}")" > LINUX-SHA256SUMS.txt
    sha256sum -c LINUX-SHA256SUMS.txt
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$(basename "${arm64_archives[0]}")" "$(basename "${x64_archives[0]}")" > LINUX-SHA256SUMS.txt
    shasum -a 256 -c LINUX-SHA256SUMS.txt
  else
    echo "FAIL: neither sha256sum nor shasum is available." >&2
    exit 1
  fi
)

if [[ -z "${GPG_PRIVATE_KEY_BASE64:-}" ]]; then
  if [[ "$GITHUB_REF_VALUE" == refs/tags/* || "$ALLOW_UNSIGNED" != "true" ]]; then
    echo "FAIL: Refusing unsigned Linux release without complete GPG signing secrets. Manual unsigned QA also requires explicit ALLOW_UNSIGNED=true." >&2
    exit 1
  fi
  echo "LINUX_SIGNING_STATUS=unsigned"
  exit 0
fi

if [[ -z "${GPG_PASSPHRASE:-}" || -z "${GPG_KEY_ID:-}" ]]; then
  echo "FAIL: GPG_PRIVATE_KEY_BASE64 is set but GPG_PASSPHRASE or GPG_KEY_ID is missing." >&2
  exit 1
fi

if ! command -v "$GPG_BIN" >/dev/null 2>&1; then
  echo "FAIL: GPG binary not found: $GPG_BIN" >&2
  exit 1
fi

export GNUPGHOME
GNUPGHOME="$(mktemp -d "${TMPDIR:-/tmp}/lsoa-linux-gpg.XXXXXX")"
chmod 700 "$GNUPGHOME"
passphrase_file="$GNUPGHOME/passphrase"
cleanup() {
  if command -v gpgconf >/dev/null 2>&1; then
    gpgconf --kill gpg-agent >/dev/null 2>&1 || true
  fi
  rm -rf "$GNUPGHOME"
}
trap cleanup EXIT

(
  umask 077
  printf '%s' "$GPG_PASSPHRASE" > "$passphrase_file"
)

printf '%s' "$GPG_PRIVATE_KEY_BASE64" | tr -d '[:space:]' | base64 -d | "$GPG_BIN" --batch --import >/dev/null

if ! "$GPG_BIN" --batch --list-secret-keys "$GPG_KEY_ID" >/dev/null 2>&1; then
  echo "FAIL: imported keyring does not contain secret key $GPG_KEY_ID." >&2
  exit 1
fi

sign_file() {
  local target="$1"
  local sig="${target}.asc"
  "$GPG_BIN" \
    --batch --yes \
    --pinentry-mode loopback \
    --passphrase-file "$passphrase_file" \
    --local-user "$GPG_KEY_ID" \
    --armor \
    --detach-sign \
    --output "$sig" \
    "$target"
  "$GPG_BIN" --batch --verify "$sig" "$target"
}

for archive in "${archives[@]}"; do
  sign_file "$archive"
done

sign_file "$RELEASE_DIR/LINUX-SHA256SUMS.txt"

echo "LINUX_SIGNING_STATUS=signed"
