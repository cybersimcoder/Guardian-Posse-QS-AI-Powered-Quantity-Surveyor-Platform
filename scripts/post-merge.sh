#!/bin/bash
set -e

# ---------------------------------------------------------------------------
# Sync check: set_env_var in install.sh vs test-install-env.sh
#
# Both files contain identical copies of set_env_var delimited by:
#   # SYNC-MARKER-BEGIN: env-set-fn
#   # SYNC-MARKER-END:   env-set-fn
#
# If a contributor edits one copy and forgets the other, this check fails
# the build immediately with a clear error rather than letting the test file
# silently become stale.
# ---------------------------------------------------------------------------
_extract_env_set_fn() {
  # Match "SYNC-MARKER-BEGIN: env-set-fn (" (note the space+open-paren) so the
  # explanatory comment lines that merely reference the marker name are NOT
  # treated as range starts.  The real begin markers in both files always end
  # with "env-set-fn (" followed by a parenthetical note.
  #
  # After extraction we:
  #   1. Drop the SYNC-MARKER delimiter lines themselves.
  #   2. Strip leading whitespace (the test copy is indented inside a function).
  #   3. Drop comment-only lines (lines whose first non-space char is #).
  #      install.sh carries explanatory prose comments inside the function;
  #      the test copy intentionally omits them.  Only the executable logic
  #      must stay in lockstep, so comments are excluded from the comparison.
  sed -n '/SYNC-MARKER-BEGIN: env-set-fn (/,/SYNC-MARKER-END: env-set-fn/p' "$1" \
    | grep -v 'SYNC-MARKER' \
    | sed 's/^[[:space:]]*//' \
    | grep -v '^#'
}
if ! diff \
    <(_extract_env_set_fn scripts/offline/install.sh) \
    <(_extract_env_set_fn scripts/offline/test-install-env.sh) \
    > /dev/null 2>&1; then
  echo "" >&2
  echo "SYNC ERROR: set_env_var in install.sh and test-install-env.sh have diverged." >&2
  echo "  Edit BOTH files together — see the SYNC-MARKER-BEGIN: env-set-fn comments." >&2
  echo "  Diff (install.sh vs test-install-env.sh):" >&2
  diff \
    <(_extract_env_set_fn scripts/offline/install.sh) \
    <(_extract_env_set_fn scripts/offline/test-install-env.sh) >&2 || true
  echo "" >&2
  exit 1
fi
echo "sync-check: env-set-fn identical in install.sh and test-install-env.sh — OK"

# ---------------------------------------------------------------------------
# Sync check: set_env_var in install.sh vs install-mac-hub.sh
#
# install-mac-hub.sh contains its own copy of set_env_var delimited by:
#   # SYNC-MARKER-BEGIN: hub-env-set-fn
#   # SYNC-MARKER-END:   hub-env-set-fn
#
# The canonical source is the env-set-fn region in install.sh.  If a bug is
# fixed in install.sh (e.g. the Windows line-ending fix) the hub copy must
# be updated in the same commit.  This check enforces that.
#
# The same extractor (_extract_env_set_fn) is reused: it strips SYNC-MARKER
# delimiter lines, leading whitespace, and comment-only lines so only the
# executable logic is compared.
# ---------------------------------------------------------------------------
_extract_hub_env_set_fn() {
  # Match "SYNC-MARKER-BEGIN: hub-env-set-fn (" so that the explanatory
  # comment lines that merely reference the marker name are NOT treated as
  # range starts.  The real begin marker always ends with "hub-env-set-fn ("
  # followed by a parenthetical note.
  sed -n '/SYNC-MARKER-BEGIN: hub-env-set-fn (/,/SYNC-MARKER-END: hub-env-set-fn/p' "$1" \
    | grep -v 'SYNC-MARKER' \
    | sed 's/^[[:space:]]*//' \
    | grep -v '^#'
}
if ! diff \
    <(_extract_env_set_fn scripts/offline/install.sh) \
    <(_extract_hub_env_set_fn scripts/offline/install-mac-hub.sh) \
    > /dev/null 2>&1; then
  echo "" >&2
  echo "SYNC ERROR: set_env_var in install.sh and install-mac-hub.sh have diverged." >&2
  echo "  Edit BOTH files together — see the SYNC-MARKER-BEGIN: hub-env-set-fn comments." >&2
  echo "  Diff (install.sh vs install-mac-hub.sh):" >&2
  diff \
    <(_extract_env_set_fn scripts/offline/install.sh) \
    <(_extract_hub_env_set_fn scripts/offline/install-mac-hub.sh) >&2 || true
  echo "" >&2
  exit 1
fi
echo "sync-check: hub-env-set-fn identical in install-mac-hub.sh and install.sh — OK"

# ---------------------------------------------------------------------------
# Sync check: db-port-update block in install.sh vs test-install-env.sh
#
# The subsequent-runs DATABASE_URL/PORT guard is delimited by:
#   # SYNC-MARKER-BEGIN: db-port-update
#   # SYNC-MARKER-END:   db-port-update
#
# The extractor additionally strips:
#   - "info " lines (install.sh logging absent from the test harness)
#   - bare ":" no-op lines (harness placeholders for info-only else branches)
# This leaves only the executable comparison/branch logic, which must be
# identical in both files.
# ---------------------------------------------------------------------------
_extract_db_port_update() {
  sed -n '/SYNC-MARKER-BEGIN: db-port-update (/,/SYNC-MARKER-END: db-port-update/p' "$1" \
    | grep -v 'SYNC-MARKER' \
    | sed 's/^[[:space:]]*//' \
    | grep -v '^#' \
    | grep -v '^info ' \
    | grep -v '^:$'
}
if ! diff \
    <(_extract_db_port_update scripts/offline/install.sh) \
    <(_extract_db_port_update scripts/offline/test-install-env.sh) \
    > /dev/null 2>&1; then
  echo "" >&2
  echo "SYNC ERROR: db-port-update block in install.sh and test-install-env.sh have diverged." >&2
  echo "  Edit BOTH files together — see the SYNC-MARKER-BEGIN: db-port-update comments." >&2
  echo "  Diff (install.sh vs test-install-env.sh):" >&2
  diff \
    <(_extract_db_port_update scripts/offline/install.sh) \
    <(_extract_db_port_update scripts/offline/test-install-env.sh) >&2 || true
  echo "" >&2
  exit 1
fi
echo "sync-check: db-port-update identical in install.sh and test-install-env.sh — OK"

# ---------------------------------------------------------------------------
# Sync check: hub-env-set-fn in install-mac-hub.sh vs test-mac-hub-env.sh
#
# install-mac-hub.sh carries its own copy of set_env_var delimited by:
#   # SYNC-MARKER-BEGIN: hub-env-set-fn
#   # SYNC-MARKER-END:   hub-env-set-fn
#
# test-mac-hub-env.sh replicates it inside apply_hub_env_update using the
# same delimiters.  Both copies and the canonical env-set-fn in install.sh
# must stay identical — a fix to one must propagate to all three.
# ---------------------------------------------------------------------------
_extract_hub_env_set_fn() {
  # Match "hub-env-set-fn (" (space + open-paren) so comment lines that merely
  # reference the marker name without the trailing ( are not treated as range starts.
  sed -n '/SYNC-MARKER-BEGIN: hub-env-set-fn (/,/SYNC-MARKER-END: hub-env-set-fn/p' "$1" \
    | grep -v 'SYNC-MARKER' \
    | sed 's/^[[:space:]]*//' \
    | grep -v '^#'
}

# 1. hub-env-set-fn in install-mac-hub.sh vs test-mac-hub-env.sh
if ! diff \
    <(_extract_hub_env_set_fn scripts/offline/install-mac-hub.sh) \
    <(_extract_hub_env_set_fn scripts/offline/test-mac-hub-env.sh) \
    > /dev/null 2>&1; then
  echo "" >&2
  echo "SYNC ERROR: hub-env-set-fn in install-mac-hub.sh and test-mac-hub-env.sh have diverged." >&2
  echo "  Edit BOTH files together — see the SYNC-MARKER-BEGIN: hub-env-set-fn comments." >&2
  echo "  Diff (install-mac-hub.sh vs test-mac-hub-env.sh):" >&2
  diff \
    <(_extract_hub_env_set_fn scripts/offline/install-mac-hub.sh) \
    <(_extract_hub_env_set_fn scripts/offline/test-mac-hub-env.sh) >&2 || true
  echo "" >&2
  exit 1
fi
echo "sync-check: hub-env-set-fn identical in install-mac-hub.sh and test-mac-hub-env.sh — OK"

# 2. hub-env-set-fn (install-mac-hub.sh) vs env-set-fn (install.sh)
#    All three copies of set_env_var must stay byte-for-byte identical.
if ! diff \
    <(_extract_env_set_fn scripts/offline/install.sh) \
    <(_extract_hub_env_set_fn scripts/offline/install-mac-hub.sh) \
    > /dev/null 2>&1; then
  echo "" >&2
  echo "SYNC ERROR: set_env_var in install.sh and install-mac-hub.sh have diverged." >&2
  echo "  A fix to set_env_var must be applied to ALL three files:" >&2
  echo "    scripts/offline/install.sh          (SYNC-MARKER: env-set-fn)" >&2
  echo "    scripts/offline/install-mac-hub.sh  (SYNC-MARKER: hub-env-set-fn)" >&2
  echo "    scripts/offline/test-mac-hub-env.sh (SYNC-MARKER: hub-env-set-fn)" >&2
  echo "  Diff (install.sh vs install-mac-hub.sh):" >&2
  diff \
    <(_extract_env_set_fn scripts/offline/install.sh) \
    <(_extract_hub_env_set_fn scripts/offline/install-mac-hub.sh) >&2 || true
  echo "" >&2
  exit 1
fi
echo "sync-check: set_env_var identical across install.sh, install-mac-hub.sh, test-mac-hub-env.sh — OK"

# ---------------------------------------------------------------------------
# Offline-installer env-file unit tests (fast, no system deps)
# ---------------------------------------------------------------------------
bash scripts/offline/test-install-env.sh
echo "offline-installer: env-file unit tests passed"

# ---------------------------------------------------------------------------
# Mac hub env-file unit tests (fast, no system deps)
# ---------------------------------------------------------------------------
bash scripts/offline/test-mac-hub-env.sh
echo "mac-hub: env-file unit tests passed"

# ---------------------------------------------------------------------------
# Windows-installer pure derivation/parsing tests (pwsh, cross-platform)
#
# test-install-windows-pure.ps1 tests Get-DatabaseUrl (dot-sourced by
# install-windows.ps1) — no child processes, no pg_isready, no real DB.
#
# test-start-windows-pure.ps1 tests Get-DatabaseConnection (dot-sourced by
# start-windows.ps1) — same guarantees.
#
# Both files dot-source the same shared modules the real scripts use, so
# they cannot drift from the installer or launcher behaviour.
#
# Failure policy:
#   - CI environments (CI=true): pwsh is required; absent → hard failure.
#   - Local dev (no CI variable): gracefully skipped with an install hint.
#
# The full integration tests in test-install-windows.ps1 and
# test-start-windows.ps1 spawn powershell.exe child processes and require a
# Windows runner; they are not invoked here (see task #274).
# ---------------------------------------------------------------------------
if command -v pwsh > /dev/null 2>&1; then
  pwsh -NonInteractive -File scripts/offline/test-install-windows-pure.ps1
  pwsh -NonInteractive -File scripts/offline/test-start-windows-pure.ps1
  echo "offline-installer: Windows pure derivation/parsing tests passed"
elif [ -n "${CI:-}" ]; then
  echo "" >&2
  echo "ERROR: pwsh (PowerShell Core) is required in CI to run Windows installer" >&2
  echo "       pure tests but was not found on PATH." >&2
  echo "       Install it: https://learn.microsoft.com/en-us/powershell/scripting/install/installing-powershell" >&2
  echo "" >&2
  exit 1
else
  echo "offline-installer: pwsh not found — skipping Windows pure tests (install pwsh to enable)"
fi

# ---------------------------------------------------------------------------
# Offline-installer argument-parsing smoke tests (mocked system commands)
# ---------------------------------------------------------------------------
bash scripts/offline/test-install-args.sh
echo "offline-installer: argument-parsing smoke tests passed"

# ---------------------------------------------------------------------------
# Offline-installer idempotency integration tests (mocked system commands)
# ---------------------------------------------------------------------------
bash scripts/offline/test-install-idempotent.sh
echo "offline-installer: idempotency tests passed"

# ---------------------------------------------------------------------------
# Offline-installer peer-auth warning tests (mocked system commands)
# ---------------------------------------------------------------------------
bash scripts/offline/test-peer-auth-warning.sh
echo "offline-installer: peer-auth warning tests passed"

pnpm install --frozen-lockfile
pnpm --filter db push-force
pnpm --filter @workspace/api-server run gen:verifier-assets
pnpm --filter @workspace/api-server run gen:verifier-signature
pnpm --filter @workspace/atombeam-grid run gen:oscal
pnpm --filter @workspace/atombeam-grid run gen:whitepaper-pdf
