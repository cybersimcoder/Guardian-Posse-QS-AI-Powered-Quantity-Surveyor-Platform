#!/usr/bin/env bash
#
# Inspect an LSOA Linux x86_64 package archive or its extracted staging
# directory. This is a package-structure check only: it never launches the
# Electron GUI, reaches a service, or asserts that Ollama or a model exists.
#
# Usage:
#   bash scripts/check-linux-x64-package.sh release/GuardianPosse-LSOA-*.tar.gz
#   bash scripts/check-linux-x64-package.sh /path/to/extracted/GuardianPosse-LSOA

set -euo pipefail

if [[ "${1:-}" == "--" ]]; then
  shift
fi

input="${1:-}"
if [[ -z "$input" || ! -e "$input" ]]; then
  echo "Usage: $0 <linux-x64-tar.gz-or-extracted-directory>" >&2
  exit 2
fi

if [[ "$(uname -s)" != "Linux" || "$(uname -m)" != "x86_64" ]]; then
  echo "FAIL: this package check must run on a Linux x86_64 host." >&2
  exit 1
fi

tmp_dir=""
cleanup() {
  [[ -z "$tmp_dir" ]] || rm -rf "$tmp_dir"
}
trap cleanup EXIT

stage="$input"
case "$input" in
  *.tar.gz|*.tgz)
    tmp_dir="$(mktemp -d "${TMPDIR:-/tmp}/lsoa-linux-package.XXXXXX")"
    tar -xzf "$input" -C "$tmp_dir"
    stage="$tmp_dir"
    ;;
  *)
    if [[ ! -d "$input" ]]; then
      echo "FAIL: package input must be a .tar.gz archive or extracted directory." >&2
      exit 1
    fi
    ;;
esac

mapfile -t asars < <(find "$stage" -type f -path '*/resources/app.asar' -print)
if [[ "${#asars[@]}" -ne 1 ]]; then
  echo "FAIL: expected exactly one packaged resources/app.asar, found ${#asars[@]}." >&2
  exit 1
fi

app_root="$(dirname "$(dirname "${asars[0]}")")"
binary="$app_root/guardian-posse-lsoa"
if [[ ! -f "$binary" || ! -x "$binary" ]]; then
  echo "FAIL: missing executable Linux launcher: $binary" >&2
  exit 1
fi

if ! readelf -h "$binary" | grep -q 'Machine:.*Advanced Micro Devices X86-64'; then
  echo "FAIL: launcher is not an x86_64 ELF binary: $binary" >&2
  exit 1
fi

echo "PACKAGE_STAGED_NOT_RUNNING: Linux x86_64 LSOA package structure verified."
echo "GUI_STATE: NOT_CHECKED (this contract does not launch or claim the GUI is running)."
echo "MODEL_STATE: NOT_CHECKED (no Ollama endpoint or trained-model support is claimed)."