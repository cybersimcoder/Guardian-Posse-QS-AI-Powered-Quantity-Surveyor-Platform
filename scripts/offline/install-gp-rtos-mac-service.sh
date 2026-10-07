#!/bin/bash
# Fail-closed verifier and isolated stager for an externally signed Mac binary.
# This installer deliberately has NO activation mode until the native governed
# Hub adapter, owner binding, and target acceptance are implemented and tested.
set -euo pipefail
umask 077
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
ARCHIVE="" SIG="" KEY="" KEY_ID="" TEAM="" ROOT=""
OPENSSL="/usr/bin/openssl" MODE=""
while (($#)); do
  case "$1" in
    --archive) ARCHIVE="${2:-}"; shift 2 ;;
    --signature) SIG="${2:-}"; shift 2 ;;
    --trust-key) KEY="${2:-}"; shift 2 ;;
    --expected-key-id) KEY_ID="${2:-}"; shift 2 ;;
    --expected-team-id) TEAM="${2:-}"; shift 2 ;;
    --openssl) OPENSSL="${2:-}"; shift 2 ;;
    --root) ROOT="${2:-}"; shift 2 ;;
    --dry-run) MODE=dry-run; shift ;;
    --stage) MODE=stage; shift ;;
    --activate) die "activation disabled: qualified Hub binding and native acceptance are missing" ;;
    -h|--help)
      echo "Usage: $0 --dry-run|--stage --archive FILE --signature FILE --trust-key INDEPENDENT_KEY --expected-key-id HEX --expected-team-id TEAM [--openssl ABSOLUTE_PATH] [--root NEW_ABSOLUTE_DIRECTORY for --stage]"
      exit 0 ;;
    *) die "unknown or invalid argument: $1" ;;
  esac
done
[[ "$(/usr/bin/uname -s)" == Darwin && "$(/usr/bin/uname -m)" == arm64 ]] ||
  die "ARM64 macOS is required"
[[ "$MODE" == dry-run || "$MODE" == stage ]] || die "choose --dry-run or --stage"
[[ -f "$ARCHIVE" && -f "$SIG" && -f "$KEY" ]] || die "archive, signature and independent trust key are required"
[[ "$KEY_ID" =~ ^[a-f0-9]{64}$ && "$TEAM" =~ ^[A-Z0-9]{10}$ ]] ||
  die "expected publisher key ID and Apple Team ID are required"
[[ "$OPENSSL" == /* && -x "$OPENSSL" ]] || die "OpenSSL must be an absolute executable path"
[[ "$MODE" != stage || ( "$ROOT" == /* && ! -e "$ROOT" && ! -L "$ROOT" && -d "$(dirname "$ROOT")" ) ]] ||
  die "staging requires a new absolute directory with an existing parent"
[[ "$MODE" != dry-run || -z "$ROOT" ]] || die "dry run must not specify a staging directory"
if [[ "$MODE" == stage ]]; then
  case "$ROOT" in
    "$HOME/Library/Application Support/GuardianPosse/GP_RTOS/candidates/"*)
      [[ "$(dirname "$ROOT")" == "$HOME/Library/Application Support/GuardianPosse/GP_RTOS/candidates" ]] ||
        die "stage only one level under the dedicated candidate directory" ;;
    *) die "staging root must be a new child of ~/Library/Application Support/GuardianPosse/GP_RTOS/candidates" ;;
  esac
fi
ACTUAL_KEY_ID="$("$OPENSSL" pkey -pubin -in "$KEY" -outform DER |
  /usr/bin/shasum -a 256 | /usr/bin/awk '{print $1}')" ||
  die "publisher key cannot be read"
[[ "$ACTUAL_KEY_ID" == "$KEY_ID" ]] || die "publisher key ID mismatch"
"$OPENSSL" pkeyutl -verify -pubin -inkey "$KEY" -rawin \
  -in "$ARCHIVE" -sigfile "$SIG" >/dev/null ||
  die "detached publisher signature verification failed"
TMP="$(/usr/bin/mktemp -d "${TMPDIR:-/tmp/}gp-rtos-mac-verify.XXXXXX")"
trap 'rm -rf "$TMP"' EXIT
# Parse archive as DATA, never as a shell command or a tar path: exact two
# regular members, bounded size, no symlinks, no traversal or duplicate names.
/usr/bin/python3 - "$ARCHIVE" "$TMP" <<'PY'
import hashlib, os, pathlib, re, sys, tarfile
archive, output = sys.argv[1:]
with tarfile.open(archive, "r:gz") as tar:
    entries = tar.getmembers()
    if len(entries) != 2 or {m.name for m in entries} != {"gp_rtos_service", "candidate-manifest.txt"}:
        raise SystemExit("archive must contain exactly the binary and manifest")
    for entry in entries:
        if not entry.isfile() or entry.size < 1 or entry.size > 20_000_000:
            raise SystemExit("unsafe archive entry")
        data = tar.extractfile(entry).read()
        if len(data) != entry.size:
            raise SystemExit("truncated archive entry")
        pathlib.Path(output, entry.name).write_bytes(data)
manifest = pathlib.Path(output, "candidate-manifest.txt").read_text()
rows = manifest.splitlines()
if len(rows) != 4 or not re.fullmatch(r"source_commit=[a-f0-9]{40}", rows[0]) or \
   not re.fullmatch(r"binary_sha256=[a-f0-9]{64}", rows[1]) or \
   rows[2:] != ["architecture=arm64", "readiness=NOT_READY"]:
    raise SystemExit("candidate manifest is invalid")
actual = hashlib.sha256(pathlib.Path(output, "gp_rtos_service").read_bytes()).hexdigest()
if rows[1] != "binary_sha256=" + actual:
    raise SystemExit("candidate binary hash mismatch")
PY
BIN="$TMP/gp_rtos_service"
/bin/chmod 700 "$BIN"
[[ "$(/usr/bin/lipo -archs "$BIN")" == arm64 ]] || die "binary is not ARM64-only"
/usr/bin/codesign --verify --strict "$BIN" >/dev/null 2>&1 ||
  die "macOS binary code signature is invalid"
SIGN_INFO="$(/usr/bin/codesign -dvv "$BIN" 2>&1)" ||
  die "cannot inspect macOS code signature"
printf '%s\n' "$SIGN_INFO" | /usr/bin/grep -Fqx "TeamIdentifier=$TEAM" ||
  die "Apple Team ID does not match independently approved identity"
printf '%s\n' "$SIGN_INFO" | /usr/bin/grep -q '^Authority=Developer ID Application:' ||
  die "binary lacks Developer ID Application authority"
/usr/sbin/spctl --assess --type execute "$BIN" >/dev/null 2>&1 ||
  die "Gatekeeper did not accept the binary"
if [[ "$MODE" == stage ]]; then
  # Refuse existing names and symlinked parents. Never modify the Hub tree.
  /usr/bin/python3 - "$ROOT" <<'PY'
import os, pathlib, stat, sys
dest = pathlib.Path(sys.argv[1])
if dest.exists() or dest.is_symlink():
    raise SystemExit("staging destination exists")
for parent in list(dest.parents)[:-1]:
    if parent.exists() and stat.S_ISLNK(os.lstat(parent).st_mode):
        raise SystemExit("symlinked parent is not allowed")
PY
  SELF_TEST="$("$BIN" --once)" || die "signed candidate self-test failed"
  [[ "$SELF_TEST" == *'"codecSelfTest":"passed"'* &&
     "$SELF_TEST" == *'"readiness":"NOT_READY"'* &&
     "$SELF_TEST" == *'"governedActions":false'* ]] ||
    die "signed candidate overstated readiness or did not self-test"
  # mkdir is exclusive; mv into an unchecked name could move into another
  # actor's newly created directory. Retain incomplete staging for review if
  # a later copy fails; absence of the final receipt means not accepted.
  /bin/mkdir "$ROOT" || die "staging destination was claimed by another process"
  /bin/cp "$BIN" "$ROOT/gp_rtos_service"
  /bin/cp "$TMP/candidate-manifest.txt" "$ROOT/candidate-manifest.txt"
  /bin/chmod 700 "$ROOT/gp_rtos_service"
  /bin/chmod 600 "$ROOT/candidate-manifest.txt"
  # Reviewable user LaunchAgent proposal only. Do not copy it to LaunchAgents
   # or bootstrap it: the prepared bridge is not a qualified live Hub binding.
  /usr/bin/python3 - "$ROOT" <<'PY'
import pathlib, plistlib, sys
root = pathlib.Path(sys.argv[1])
proposal = {
    "Label": "com.guardianposse.gp-rtos-host-candidate",
    "ProgramArguments": [str(root / "gp_rtos_service"), "--service"],
    "WorkingDirectory": str(root),
    "RunAtLoad": True,
    "KeepAlive": {"SuccessfulExit": False},
    "StandardOutPath": str(root / "host-service.stdout.log"),
    "StandardErrorPath": str(root / "host-service.stderr.log"),
}
(root / "launchd-proposal.plist").write_bytes(plistlib.dumps(proposal))
PY
  /bin/chmod 600 "$ROOT/launchd-proposal.plist"
  /usr/bin/shasum -a 256 "$ARCHIVE" |
    /usr/bin/awk -v key="$KEY_ID" -v team="$TEAM" \
      '{ print "archive_sha256=" $1 "\npublisher_key_id=" key \
        "\napple_team_id=" team "\nreadiness=NOT_READY\nactivation=not_performed" }' \
    >"$ROOT/staging-receipt.txt"
  printf 'Staged NOT_READY candidate and review-only launchd proposal at %s; no launchd service registered.\n' "$ROOT"
else
  printf 'Verified publisher signature, candidate manifest and macOS signing; NOT_READY. No changes made.\n'
fi
