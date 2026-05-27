#!/usr/bin/env bash
# sign-linux.sh — post-build signing for the Kojie Field Toolkit Linux AppImage.
#
# Produces, alongside the AppImage in desktop/field-toolkit/release/:
#   <AppImage>.asc       — detached ASCII-armored GPG signature of the AppImage
#   SHA256SUMS           — `sha256sum` output covering every release artifact
#   SHA256SUMS.asc       — detached signature of SHA256SUMS
#
# This is the Linux-equivalent trust anchor referenced on
# https://kojie.works/downloads. Procurement / IT vetters run:
#   gpg --verify KojieFieldToolkit-<v>-linux-x86_64.AppImage.asc \
#                KojieFieldToolkit-<v>-linux-x86_64.AppImage
#   gpg --verify SHA256SUMS.asc SHA256SUMS && sha256sum -c SHA256SUMS
#
# Inputs (env, required):
#   GPG_PRIVATE_KEY_BASE64   base64-encoded ASCII-armored private key
#                            (`gpg --armor --export-secret-keys <keyid> | base64`)
#   GPG_PASSPHRASE           passphrase for the private key
#   GPG_KEY_ID               long key ID (or fingerprint) to sign with
#
# Exits 0 (no-op) if GPG_PRIVATE_KEY_BASE64 is empty — early-access builds
# can ship unsigned just like the Windows path does without a cert. CI
# decides whether absence is an error.

set -euo pipefail

RELEASE_DIR="${RELEASE_DIR:-desktop/field-toolkit/release}"

if [[ -z "${GPG_PRIVATE_KEY_BASE64:-}" ]]; then
  echo "[sign-linux] GPG_PRIVATE_KEY_BASE64 not set — skipping (unsigned build)"
  exit 0
fi

if [[ -z "${GPG_PASSPHRASE:-}" || -z "${GPG_KEY_ID:-}" ]]; then
  echo "[sign-linux] ERROR: GPG_PRIVATE_KEY_BASE64 is set but GPG_PASSPHRASE / GPG_KEY_ID is not"
  exit 1
fi

if [[ ! -d "$RELEASE_DIR" ]]; then
  echo "[sign-linux] ERROR: release dir $RELEASE_DIR does not exist — run dist:linux first"
  exit 1
fi

# Import key into an ephemeral GNUPGHOME so we don't pollute the runner.
export GNUPGHOME
GNUPGHOME="$(mktemp -d)"
chmod 700 "$GNUPGHOME"
trap 'rm -rf "$GNUPGHOME"' EXIT

echo "$GPG_PRIVATE_KEY_BASE64" | base64 -d | gpg --batch --import

# Sanity check — key must actually be present.
if ! gpg --list-secret-keys "$GPG_KEY_ID" >/dev/null 2>&1; then
  echo "[sign-linux] ERROR: imported keyring does not contain GPG_KEY_ID=$GPG_KEY_ID"
  gpg --list-secret-keys
  exit 1
fi

GPG_SIGN=(gpg
  --batch --yes
  --pinentry-mode loopback
  --passphrase "$GPG_PASSPHRASE"
  --local-user "$GPG_KEY_ID"
  --armor)

shopt -s nullglob
APPIMAGES=("$RELEASE_DIR"/*.AppImage)
if [[ ${#APPIMAGES[@]} -eq 0 ]]; then
  echo "[sign-linux] ERROR: no .AppImage files found in $RELEASE_DIR"
  exit 1
fi

# Sign each AppImage with a detached .asc signature.
for f in "${APPIMAGES[@]}"; do
  echo "[sign-linux] signing $(basename "$f")"
  "${GPG_SIGN[@]}" --detach-sign --output "${f}.asc" "$f"
done

# Generate SHA256SUMS covering EVERY artifact (AppImage, .asc, anything
# else electron-builder emitted) so the Downloads page can publish a
# single signed manifest.
(
  cd "$RELEASE_DIR"
  rm -f SHA256SUMS SHA256SUMS.asc
  # Hash everything except the manifest itself + the manifest signature.
  find . -maxdepth 1 -type f \
       ! -name SHA256SUMS \
       ! -name SHA256SUMS.asc \
       -print0 \
    | sort -z \
    | xargs -0 sha256sum > SHA256SUMS
  echo "[sign-linux] SHA256SUMS:"
  cat SHA256SUMS
)

# Sign the manifest itself so `gpg --verify SHA256SUMS.asc SHA256SUMS`
# is enough to vouch for every artifact via the SHA-256 chain.
"${GPG_SIGN[@]}" --detach-sign --output "$RELEASE_DIR/SHA256SUMS.asc" "$RELEASE_DIR/SHA256SUMS"

echo "[sign-linux] done. Artifacts:"
ls -la "$RELEASE_DIR"
