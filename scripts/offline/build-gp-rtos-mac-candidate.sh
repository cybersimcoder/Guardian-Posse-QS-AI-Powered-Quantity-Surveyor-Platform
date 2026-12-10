#!/bin/bash
# Build an unsigned, NOT_READY ARM64 host candidate on the physical Mac.
# The existing authorized native signing process must sign its executable and
# archive before install-gp-rtos-mac-service.sh can stage it.
set -euo pipefail
umask 077
export LC_ALL=C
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
EVIDENCE="$OUT.self-test"
[[ ! -e "$EVIDENCE" && ! -L "$EVIDENCE" ]] ||
  die "self-test evidence path is occupied; preserve it and choose a new approved output"
REV="$(/usr/bin/git -C "$ROOT" rev-parse HEAD)" || die "source must be a Git checkout"
[[ "$REV" == "$EXPECTED" ]] || die "source commit differs from approved pin"
[[ -z "$(/usr/bin/git -C "$ROOT" status --porcelain --untracked-files=all -- \
  native/gp-rtos-harness native/vendor/freertos-kernel \
  scripts/offline/build-gp-rtos-mac-candidate.sh scripts/offline/gp-rtos-build-self-test.py)" ]] ||
  die "runtime source is dirty or contains untracked files"
HELPER="$ROOT/scripts/offline/gp-rtos-build-self-test.py"
[[ -f "$HELPER" && ! -L "$HELPER" &&
  "$(/usr/bin/git -C "$ROOT" hash-object --no-filters "$HELPER")" == \
  "$(/usr/bin/git -C "$ROOT" rev-parse "$REV:scripts/offline/gp-rtos-build-self-test.py")" ]] ||
  die "reviewed self-test supervisor differs from source pin"
[[ -x /usr/bin/python3 ]] || die "existing Python 3 is required; no tool installation authorized"
SDK="$(/usr/bin/xcrun --sdk macosx --show-sdk-path)" || die "macOS SDK unavailable"
[[ -f "$SDK/usr/include/string.h" ]] || die "macOS SDK headers unavailable"
TMP="$(/usr/bin/mktemp -d "${TMPDIR:-/tmp/}gp-rtos-mac-candidate.XXXXXX")"
trap 'rm -rf "$TMP"' EXIT
/usr/bin/git -C "$ROOT" archive "$REV" native/gp-rtos-harness native/vendor/freertos-kernel |
  /usr/bin/tar -xf - -C "$TMP"
/usr/bin/python3 "$ROOT/scripts/release-content-gate.py" "$TMP"
# Git archives can contain tracked Linux build products with source-identical
# timestamps. Never let make reuse them: compile into a new directory outside
# the archived native tree. No retained checkout or historical output is cleaned.
# No app credentials, signing authority, build hooks, or working Hub tree.
/usr/bin/env -i HOME="$TMP" PATH=/usr/bin:/bin:/usr/sbin:/sbin SDKROOT="$SDK" \
  /usr/bin/make -C "$TMP/native/gp-rtos-harness" \
  BUILD="$TMP/mac-source-build" CC="/usr/bin/xcrun --sdk macosx clang" service
BIN="$TMP/mac-source-build/gp_rtos_service"
[[ "$(/usr/bin/lipo -archs "$BIN")" == arm64 ]] || die "binary is not ARM64-only"
# The helper retains exact unsigned snapshot, bounded raw streams and a strict
# result outside TMP, including failure/timeout evidence. No retry or admission.
printf 'Self-test evidence destination: %s\n' "$EVIDENCE"
/usr/bin/python3 -I -S -B "$HELPER" --binary "$BIN" --evidence "$EVIDENCE" \
  --source-commit "$REV" ||
  die "bounded host self-test failed; preserve evidence and do not retry"
# Explicit guards also preserve failure meaning if this script is invoked by a
# conditional shell caller. Never adopt a concurrently created output directory
# or overwrite a candidate member; retain partial publication for review.
/bin/mkdir "$OUT" || die "candidate destination occupied or unavailable; preserve evidence"
(set -o noclobber; /bin/cat "$EVIDENCE/worker.snapshot" >"$OUT/gp_rtos_service") ||
  die "tested snapshot could not be published; preserve evidence and partial candidate"
/bin/chmod 700 "$OUT/gp_rtos_service" ||
  die "candidate permissions failed; preserve evidence and partial candidate"
/usr/bin/shasum -a 256 "$OUT/gp_rtos_service" |
  /usr/bin/awk -v rev="$REV" '
    { printf "source_commit=%s\nbinary_sha256=%s\narchitecture=arm64\nreadiness=NOT_READY\n", rev, $1 }
  ' | (set -o noclobber; /bin/cat >"$OUT/candidate-manifest.txt") ||
  die "candidate manifest publication failed; preserve evidence and partial candidate"
printf 'Built unsigned NOT_READY candidate in %s\n' "$OUT"
printf 'Preserve the original build manifest and self-test evidence unchanged.\n'
printf 'Separate signing/release approval is required; the packager writes a\n'
printf 'post-signing manifest. Do not install or bootstrap this directory.\n'
