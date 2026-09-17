#!/usr/bin/env bash
# Assemble and verify customer media. No credentials or signing evidence means
# this command stops before publication; it never relabels source archives.
set -euo pipefail
: "${GP_COMPONENT_VERSION:?GP_COMPONENT_VERSION is required}"
: "${SOURCE_DATE_EPOCH:?SOURCE_DATE_EPOCH is required}"
: "${GP_RELEASE_TRUST_REGISTRY_PATH:?pinned trust registry is required}"
: "${GP_RELEASE_EXPECTED_KEY_ID:?expected Ed25519 key id is required}"
: "${GP_MANIFEST_SIGN_CMD:?manifest signing command is required}"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
export GP_COMPONENT_FIXTURE_SOURCE="${GP_RELEASE_INPUT_ROOT:-$ROOT}"
for id in nucleus-sdk platform-hub gpos-stack; do
  node "$ROOT/scripts/component-packages/build-component-package.mjs" "$id"
done

# Platform signing is intentionally operator supplied. Commands must produce
# evidence files consumed by the fail-closed verifier.
if [[ -n "${WIN_SIGN_CMD:-}" ]]; then
  eval "$WIN_SIGN_CMD"
else
  echo "WIN_SIGN_CMD is required to publish Windows customer media" >&2
  exit 1
fi
if [[ -n "${MACOS_SIGN_CMD:-}" ]]; then
  eval "$MACOS_SIGN_CMD"
else
  echo "MACOS_SIGN_CMD is required to publish macOS customer media" >&2
  exit 1
fi

eval "$GP_MANIFEST_SIGN_CMD"
for release in "$ROOT"/releases/component-packages/*-"$GP_COMPONENT_VERSION"; do
  [[ -d "$release" ]] || continue
  node "$ROOT/scripts/product-packages/verify-release-signature.mjs" \
    "$release" "$GP_RELEASE_TRUST_REGISTRY_PATH" "$GP_RELEASE_EXPECTED_KEY_ID"
done
echo "Customer media verified; publication may proceed."