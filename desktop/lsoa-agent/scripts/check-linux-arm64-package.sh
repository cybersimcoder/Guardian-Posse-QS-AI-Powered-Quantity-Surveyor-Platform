#!/usr/bin/env bash
#
# Linux aarch64 package contract. This never launches the GUI or claims that
# Ollama/model readiness exists.
set -euo pipefail
if [[ "${1:-}" == "--" ]]; then
  shift
fi
input="${1:-}"
[[ -n "$input" && -e "$input" ]] || { echo "Usage: $0 <linux-arm64-tar.gz-or-extracted-directory>" >&2; exit 2; }
[[ "$(uname -s)" == "Linux" ]] ||
  { echo "FAIL: this package check requires Linux tooling." >&2; exit 1; }
tmp=""
cleanup() { [[ -z "$tmp" ]] || rm -rf "$tmp"; }
trap cleanup EXIT
stage="$input"
case "$input" in
  *.tar.gz|*.tgz) tmp="$(mktemp -d "${TMPDIR:-/tmp}/lsoa-linux-arm64.XXXXXX")"; tar -xzf "$input" -C "$tmp"; stage="$tmp" ;;
  *) [[ -d "$input" ]] || { echo "FAIL: package input must be an archive or directory." >&2; exit 1; } ;;
esac
mapfile -t asars < <(find "$stage" -type f -path '*/resources/app.asar' -print)
[[ "${#asars[@]}" -eq 1 ]] || { echo "FAIL: expected exactly one resources/app.asar." >&2; exit 1; }
app_root="$(dirname "$(dirname "${asars[0]}")")"
binary="$app_root/guardian-posse-lsoa"
[[ -x "$binary" ]] || { echo "FAIL: missing executable Linux arm64 launcher." >&2; exit 1; }
readelf -h "$binary" | grep -q 'Machine:.*AArch64' ||
  { echo "FAIL: launcher is not an aarch64 ELF binary." >&2; exit 1; }
echo "PACKAGE_STAGED_NOT_RUNNING: Linux aarch64 LSOA package structure verified."
echo "GUI_STATE: NOT_CHECKED (this contract does not launch or claim the GUI is running)."
echo "MODEL_STATE: NOT_CHECKED (no Ollama endpoint or trained-model support is claimed)."