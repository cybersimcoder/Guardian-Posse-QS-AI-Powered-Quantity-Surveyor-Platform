#!/bin/bash
# Build an unsigned, NOT_READY ARM64 host candidate on the physical Mac.
# The existing authorized native signing process must sign its executable and
# archive before install-gp-rtos-mac-service.sh can stage it.
set -euo pipefail
umask 077
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="" EXPECTED=""
while (($#)); do
  case "$1" in
    --output) OUT="${2:-}"; shift 2 ;;
    --expected-commit) EXPECTED="${2:-}"; shift 2 ;;
    *) die "usage: $0 --expected-commit FULL_SHA --output NEW_DIRECTORY" ;;
  esac
done
[[ "$(/usr/bin/uname -s)" == Darwin && "$(/usr/bin/uname -m)" == arm64 ]] ||
  die "build only on the intended ARM64 macOS target"
[[ "$EXPECTED" =~ ^[a-f0-9]{40}$ ]] || die "expected source commit must be a full SHA-1"
[[ -n "$OUT" && "$OUT" == /* && ! -e "$OUT" && ! -L "$OUT" ]] ||
  die "output must be a new absolute directory"
[[ -d "$(dirname "$OUT")" ]] || die "output parent must already exist"
[[ "$(dirname "$OUT")" == "$HOME/Library/Application Support/GuardianPosse/GP_RTOS/builds" ]] ||
  die "output must be a new child of the dedicated GP_RTOS builds directory"
[[ ! -L "$(dirname "$OUT")" ]] || die "build output parent must not be a symlink"
REV="$(/usr/bin/git -C "$ROOT" rev-parse HEAD)" || die "source must be a Git checkout"
[[ "$REV" == "$EXPECTED" ]] || die "source commit differs from approved pin"
[[ -z "$(/usr/bin/git -C "$ROOT" status --porcelain --untracked-files=all -- \
  native/gp-rtos-harness native/vendor/freertos-kernel)" ]] ||
  die "runtime source is dirty or contains untracked files"
SDK="$(/usr/bin/xcrun --sdk macosx --show-sdk-path)" || die "macOS SDK unavailable"
[[ -f "$SDK/usr/include/string.h" ]] || die "macOS SDK headers unavailable"
TMP="$(/usr/bin/mktemp -d "${TMPDIR:-/tmp/}gp-rtos-mac-candidate.XXXXXX")"
trap 'rm -rf "$TMP"' EXIT
/usr/bin/git -C "$ROOT" archive "$REV" native/gp-rtos-harness native/vendor/freertos-kernel |
  /usr/bin/tar -xf - -C "$TMP"
# Git archives can contain tracked Linux build products with source-identical
# timestamps. Never let make reuse them: compile into a new directory outside
# the archived native tree. No retained checkout or historical output is cleaned.
# No app credentials, signing authority, build hooks, or working Hub tree.
/usr/bin/env -i HOME="$TMP" PATH=/usr/bin:/bin:/usr/sbin:/sbin SDKROOT="$SDK" \
  /usr/bin/make -C "$TMP/native/gp-rtos-harness" \
  BUILD="$TMP/mac-source-build" CC="/usr/bin/xcrun --sdk macosx clang" service
BIN="$TMP/mac-source-build/gp_rtos_service"
[[ "$(/usr/bin/lipo -archs "$BIN")" == arm64 ]] || die "binary is not ARM64-only"
# A self-test is not a governance or Hub-adapter acceptance.
"$BIN" --once >"$TMP/check.json" || die "host self-test failed"
/usr/bin/grep -q '"readiness":"NOT_READY"' "$TMP/check.json" ||
  die "host self-test promoted readiness"
/bin/mkdir "$OUT"
/bin/cp "$BIN" "$OUT/gp_rtos_service"
/usr/bin/shasum -a 256 "$OUT/gp_rtos_service" |
  /usr/bin/awk -v rev="$REV" '
    { print "source_commit=" rev "\nbinary_sha256=" $1
      "\narchitecture=arm64\nreadiness=NOT_READY" }
  ' >"$OUT/candidate-manifest.txt"
printf 'Built unsigned NOT_READY candidate in %s\n' "$OUT"
printf 'Sign the executable with the approved Mac signing process, update its\n'
printf 'manifest hash, then package and sign the archive using the existing\n'
printf 'GP_RTOS release authority. Do not install or bootstrap this directory.\n'
