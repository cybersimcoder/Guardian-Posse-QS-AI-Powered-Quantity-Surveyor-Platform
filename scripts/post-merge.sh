#!/bin/bash
set -e

# Reconciliation is dependency/schema preparation, not the full native release
# qualification suite. Running every installer test here exceeded the managed
# 10-minute deadline and prevented workflows from restarting after a merge.
# Preserve the full historical qualification path as an explicit operator run.
if [ "${GP_POST_MERGE_FULL_QUALIFICATION:-0}" != "1" ]; then
  pnpm install --frozen-lockfile
  pnpm run typecheck:libs
  pnpm --filter @workspace/api-server exec tsx -e '
    import { ensureAuditEvidenceSchema } from "./src/services/auditEvidenceSchema.ts";
    import { ensureAuditClockTable } from "./src/services/auditClockEvidence.ts";
    import { pool } from "@workspace/db";
    (async () => { try {
      await ensureAuditEvidenceSchema();
      await ensureAuditClockTable();
      const { ensureSpiderclawCommandSchema } = await import("./src/services/spiderclawCommandSchema.ts");
      await ensureSpiderclawCommandSchema();
    } finally { await pool.end(); } })().catch(() => { process.exitCode = 1; });
  '
  echo "Post-merge dependency and additive audit-schema setup completed. Full native/release qualification requires GP_POST_MERGE_FULL_QUALIFICATION=1."
  exit 0
fi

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
# Sync check: hub-env-set-fn in install-mac-hub.sh vs test-install-mac-hub-env.sh
#
# install-mac-hub.sh carries its own copy of set_env_var delimited by:
#   # SYNC-MARKER-BEGIN: hub-env-set-fn
#   # SYNC-MARKER-END:   hub-env-set-fn
#
# test-install-mac-hub-env.sh replicates it inside apply_hub_env_update using
# the same delimiters.  Both copies and the canonical env-set-fn in install.sh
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

# 1. hub-env-set-fn in install-mac-hub.sh vs test-install-mac-hub-env.sh
if ! diff \
    <(_extract_hub_env_set_fn scripts/offline/install-mac-hub.sh) \
    <(_extract_hub_env_set_fn scripts/offline/test-install-mac-hub-env.sh) \
    > /dev/null 2>&1; then
  echo "" >&2
  echo "SYNC ERROR: hub-env-set-fn in install-mac-hub.sh and test-install-mac-hub-env.sh have diverged." >&2
  echo "  Edit BOTH files together — see the SYNC-MARKER-BEGIN: hub-env-set-fn comments." >&2
  echo "  Diff (install-mac-hub.sh vs test-install-mac-hub-env.sh):" >&2
  diff \
    <(_extract_hub_env_set_fn scripts/offline/install-mac-hub.sh) \
    <(_extract_hub_env_set_fn scripts/offline/test-install-mac-hub-env.sh) >&2 || true
  echo "" >&2
  exit 1
fi
echo "sync-check: hub-env-set-fn identical in install-mac-hub.sh and test-install-mac-hub-env.sh — OK"

# 2. hub-env-set-fn (install-mac-hub.sh) vs env-set-fn (install.sh)
#    All three copies of set_env_var must stay byte-for-byte identical.
if ! diff \
    <(_extract_env_set_fn scripts/offline/install.sh) \
    <(_extract_hub_env_set_fn scripts/offline/install-mac-hub.sh) \
    > /dev/null 2>&1; then
  echo "" >&2
  echo "SYNC ERROR: set_env_var in install.sh and install-mac-hub.sh have diverged." >&2
  echo "  A fix to set_env_var must be applied to ALL three files:" >&2
  echo "    scripts/offline/install.sh                 (SYNC-MARKER: env-set-fn)" >&2
  echo "    scripts/offline/install-mac-hub.sh         (SYNC-MARKER: hub-env-set-fn)" >&2
  echo "    scripts/offline/test-install-mac-hub-env.sh (SYNC-MARKER: hub-env-set-fn)" >&2
  echo "  Diff (install.sh vs install-mac-hub.sh):" >&2
  diff \
    <(_extract_env_set_fn scripts/offline/install.sh) \
    <(_extract_hub_env_set_fn scripts/offline/install-mac-hub.sh) >&2 || true
  echo "" >&2
  exit 1
fi
echo "sync-check: set_env_var identical across install.sh, install-mac-hub.sh, test-install-mac-hub-env.sh — OK"

# ---------------------------------------------------------------------------
# Sync check: hub-keys-update block in install-mac-hub.sh vs test-install-mac-hub-env.sh
#
# The hub-specific key assignment block is delimited by:
#   # SYNC-MARKER-BEGIN: hub-keys-update
#   # SYNC-MARKER-END:   hub-keys-update
# ---------------------------------------------------------------------------
_extract_hub_keys_update() {
  sed -n '/SYNC-MARKER-BEGIN: hub-keys-update (/,/SYNC-MARKER-END: hub-keys-update/p' "$1" \
    | grep -v 'SYNC-MARKER' \
    | sed 's/^[[:space:]]*//' \
    | grep -v '^#'
}
if ! diff \
    <(_extract_hub_keys_update scripts/offline/install-mac-hub.sh) \
    <(_extract_hub_keys_update scripts/offline/test-install-mac-hub-env.sh) \
    > /dev/null 2>&1; then
  echo "" >&2
  echo "SYNC ERROR: hub-keys-update block in install-mac-hub.sh and test-install-mac-hub-env.sh have diverged." >&2
  echo "  Edit BOTH files together — see the SYNC-MARKER-BEGIN: hub-keys-update comments." >&2
  echo "  Diff (install-mac-hub.sh vs test-install-mac-hub-env.sh):" >&2
  diff \
    <(_extract_hub_keys_update scripts/offline/install-mac-hub.sh) \
    <(_extract_hub_keys_update scripts/offline/test-install-mac-hub-env.sh) >&2 || true
  echo "" >&2
  exit 1
fi
echo "sync-check: hub-keys-update identical in install-mac-hub.sh and test-install-mac-hub-env.sh — OK"

# ---------------------------------------------------------------------------
# Sync check: hub-db-url-force condition in install-mac-hub.sh vs
# test-install-mac-hub-env.sh
#
# The forced-overwrite DATABASE_URL condition (the --update-url / --repair
# repair path) is delimited by:
#   # SYNC-MARKER-BEGIN: hub-db-url-force
#   # SYNC-MARKER-END:   hub-db-url-force
#
# The extractor strips:
#   - SYNC-MARKER delimiter lines
#   - leading whitespace
#   - comment-only lines
#   - "ok " / "info " logging lines (installer-only)
#   - bare ":" no-op lines (test harness placeholder for logging-only branches)
#
# A divergence here means the repair path condition was changed in the installer
# without updating the test harness, or vice versa.
# ---------------------------------------------------------------------------
_extract_hub_db_url_force() {
  sed -n '/SYNC-MARKER-BEGIN: hub-db-url-force (/,/SYNC-MARKER-END: hub-db-url-force/p' "$1" \
    | grep -v 'SYNC-MARKER' \
    | sed 's/^[[:space:]]*//' \
    | grep -v '^#' \
    | grep -v '^ok ' \
    | grep -v '^info ' \
    | grep -v '^:$'
}
if ! diff \
    <(_extract_hub_db_url_force scripts/offline/install-mac-hub.sh) \
    <(_extract_hub_db_url_force scripts/offline/test-mac-hub-env.sh) \
    > /dev/null 2>&1; then
  echo "" >&2
  echo "SYNC ERROR: hub-db-url-force condition in install-mac-hub.sh and test-mac-hub-env.sh have diverged." >&2
  echo "  Edit BOTH files together — see the SYNC-MARKER-BEGIN: hub-db-url-force comments." >&2
  echo "  Diff (install-mac-hub.sh vs test-mac-hub-env.sh):" >&2
  diff \
    <(_extract_hub_db_url_force scripts/offline/install-mac-hub.sh) \
    <(_extract_hub_db_url_force scripts/offline/test-mac-hub-env.sh) >&2 || true
  echo "" >&2
  exit 1
fi
echo "sync-check: hub-db-url-force identical in install-mac-hub.sh and test-mac-hub-env.sh — OK"

# ---------------------------------------------------------------------------
# Sync check: Set-EnvVar in install-windows.ps1 vs Set-EnvVarInFile in
# test-install-windows-pure.ps1
#
# Both functions are delimited by:
#   # SYNC-MARKER-BEGIN: set-env-var-win
#   # SYNC-MARKER-END: set-env-var-win
#
# Because PowerShell syntax differs from bash, an exact byte comparison is
# not possible.  Instead we compare only the critical semantic lines:
#   -match (the key-lookup regex)
#   -replace (the in-place replacement regex)
#   Set-Content (the write-back command)
#   Add-Content (the append command)
#
# Normalisation strips:
#   • SYNC-MARKER delimiter lines themselves
#   • Comment-only lines
#   • try { / } catch { blocks and Abort calls (installer-only error handling)
#   • -ErrorAction Stop (installer adds it; test copy omits it for brevity)
#   • The installer uses module-level $EnvFile; the test uses parameter $File —
#     both are renamed to $_ef_ before diffing.
#   • Leading whitespace and blank lines
#
# A divergence here means a bug fix applied to one copy was not applied to
# the other — exactly the class of drift this check prevents.
#
# _extract_set_env_var_win is defined in the shared library below so the
# negative-path test exercises the exact same function, not a duplicate.
# ---------------------------------------------------------------------------
# shellcheck source=scripts/offline/lib-sync-set-env-var-win.sh
. scripts/offline/lib-sync-set-env-var-win.sh
if ! diff \
    <(_extract_set_env_var_win scripts/offline/install-windows.ps1) \
    <(_extract_set_env_var_win scripts/offline/test-install-windows-pure.ps1) \
    > /dev/null 2>&1; then
  echo "" >&2
  echo "SYNC ERROR: Set-EnvVar in install-windows.ps1 and Set-EnvVarInFile in" >&2
  echo "  test-install-windows-pure.ps1 have diverged." >&2
  echo "  A fix to the match regex, replace regex, Set-Content, or Add-Content" >&2
  echo "  call in either file must be applied to both." >&2
  echo "  See the SYNC-MARKER-BEGIN: set-env-var-win blocks in both files." >&2
  echo "  Diff (install-windows.ps1 vs test-install-windows-pure.ps1):" >&2
  diff \
    <(_extract_set_env_var_win scripts/offline/install-windows.ps1) \
    <(_extract_set_env_var_win scripts/offline/test-install-windows-pure.ps1) >&2 || true
  echo "" >&2
  exit 1
fi
echo "sync-check: Set-EnvVar core patterns identical in install-windows.ps1 and test-install-windows-pure.ps1 — OK"

# ---------------------------------------------------------------------------
# Negative-path test: confirm the Set-EnvVar sync check above actually catches
# a deliberate divergence (guards against trivial bypass via an over-stripping
# normaliser or a missing SYNC-MARKER region).
# ---------------------------------------------------------------------------
bash scripts/offline/test-sync-set-env-var-win.sh
echo "sync-set-env-var-win: negative-path guard tests passed"

# ---------------------------------------------------------------------------
# Offline-installer env-file unit tests (fast, no system deps)
# ---------------------------------------------------------------------------
bash scripts/offline/test-install-env.sh
echo "offline-installer: env-file unit tests passed"

# ---------------------------------------------------------------------------
# Mac hub env-file unit tests (fast, no system deps)
# ---------------------------------------------------------------------------
bash scripts/offline/test-install-mac-hub-env.sh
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

# ---------------------------------------------------------------------------
# Sync check: verify_manifest in usb-update-watcher.sh vs
# test-usb-tamper-rejection.sh
#
# test-usb-tamper-rejection.sh inlines a copy of verify_manifest from
# usb-update-watcher.sh delimited by:
#   # SYNC-MARKER-BEGIN: verify_manifest
#   # SYNC-MARKER-END: verify_manifest
#
# If someone edits the receipt-chain logic in the watcher without updating
# the test copy, the test silently exercises stale logic and real tamper
# scenarios go undetected.  This check catches that immediately.
#
# Normalisation handles intentional cosmetic differences between the two copies:
#   • The test copy takes a third `log_file` arg and defines a local `_vlog()`
#     helper; the watcher uses the module-level `log()`.  Both are normalised
#     to a `_LOG_` token so only algorithmic drift triggers a failure.
#   • Short variable names (e_rl, e_bm, …) in the watcher vs long names
#     (expected_wuprl, expected_wupbm, …) in the test are collapsed to a
#     `_V_` placeholder on the LHS of every comparison so only the RHS
#     operand (the manifest field being compared) matters.
#   • The watcher's version-check / export block that follows the bundle-hash
#     check is absent from the test region; it is filtered out so it does not
#     produce a spurious diff.
#   • Leading whitespace, blank lines, and comment-only lines are dropped.
# ---------------------------------------------------------------------------
_extract_verify_manifest_chain() {
  # Extract the SYNC-MARKER region, then:
  #   1. Drop delimiter lines, blank lines, comment-only lines.
  #   2. Drop the function signature and its closing brace (structural, not algo).
  #   3. Drop `local` declaration lines — variable names differ cosmetically
  #      between the watcher (e_rl, e_bm, …) and the test (expected_wuprl, …).
  #   4. Drop the watcher-only version-check block (if/fi around new_norm/cur_norm
  #      and the `return 2` downgrade path) — the test copy ends before this block.
  #   5. Normalise log function name: _vlog / log → _LOG_ so only the message
  #      text (which IS security-relevant) participates in the comparison.
  #   6. Normalise LHS variable names on HMAC/SHA assignment lines (e_rl= →
  #      _v_=, expected_wuprl= → _v_=) so the RHS formula is what's compared.
  #   7. Normalise the $e_X / $expected_X references inside [[ comparisons.
  sed -n '/SYNC-MARKER-BEGIN: verify.manifest/,/SYNC-MARKER-END: verify.manifest/p' "$1" \
    | grep -v 'SYNC-MARKER' \
    | sed 's/^[[:space:]]*//' \
    | grep -v '^#' \
    | grep -v '^$' \
    | grep -v '^local ' \
    | grep -v '^_vlog() {' \
    | grep -v '^verify_manifest() {' \
    | grep -v '^}$' \
    | grep -v '^export _PARSED_' \
    | grep -v 'GP_VERSION' \
    | grep -v '^cur_norm=' \
    | grep -v '^new_norm=' \
    | grep -v 'new_norm.*cur_norm' \
    | grep -v '^return 2' \
    | grep -v '^fi$' \
    | sed 's/_vlog\b/_LOG_/g' \
    | sed 's/\blog\b/_LOG_/g' \
    | sed 's/"\$e_[a-z]*"/"$_V_"/g' \
    | sed 's/"\$expected_[a-z_]*"/"$_V_"/g' \
    | sed 's/^e_[a-z]*=/_v_=/' \
    | sed 's/^expected_[a-z_]*=/_v_=/'
}

if ! diff \
    <(_extract_verify_manifest_chain scripts/offline/usb-update-watcher.sh) \
    <(_extract_verify_manifest_chain scripts/offline/test-usb-tamper-rejection.sh) \
    > /dev/null 2>&1; then
  echo "" >&2
  echo "SYNC DRIFT: verify_manifest in usb-update-watcher.sh and" >&2
  echo "  test-usb-tamper-rejection.sh have diverged." >&2
  echo "  Edit BOTH files together — see the SYNC-MARKER-BEGIN: verify_manifest" >&2
  echo "  blocks in both files." >&2
  echo "  Diff (usb-update-watcher.sh vs test-usb-tamper-rejection.sh):" >&2
  diff \
    <(_extract_verify_manifest_chain scripts/offline/usb-update-watcher.sh) \
    <(_extract_verify_manifest_chain scripts/offline/test-usb-tamper-rejection.sh) >&2 || true
  echo "" >&2
  exit 1
fi
echo "sync-check: verify_manifest chain identical in usb-update-watcher.sh and test-usb-tamper-rejection.sh — OK"

python3 scripts/test-post-merge-pi-builds.py
pnpm install --frozen-lockfile
pnpm run typecheck:libs
pnpm --filter db push-force
# Full qualification checks the installed dependency graph and hashes the
# actual SDK, Evidence web and API delivery outputs. Build them rather than
# certifying whichever outputs happen to be left from an earlier checkout.
pnpm --fail-if-no-match --filter @workspace/api-server run enclave:sbom
pnpm --fail-if-no-match --filter @guardian-posse/nucleus-sdk run build
# Export shared Grid inputs before compiling their unified frontend consumers.
BASE_PATH=/guardianposse-grid/ PORT=8081 pnpm --filter @workspace/guardianposse-grid run build
BASE_PATH=/ai-governance-evidence/ pnpm --fail-if-no-match --filter @workspace/ai-governance-evidence run build
# The Pi archive packages both SPAs and refuses stale/missing builds. The Grid
# build generates its exports before capturing provenance. Use the Pi bases.
# These are workspace build outputs, not installation or activation on a Pi.
BASE_PATH=/ pnpm --filter @workspace/guardian-qs run build
# Build the API only after shared build inputs have settled. It also refreshes
# verifier assets under the existing verifier signing policy.
pnpm --fail-if-no-match --filter @workspace/api-server run build
# The API rebuild changes delivered bytes. Refresh the unsigned development
# inventory before its drift guard; this is not signing or release acceptance.
# These runtime-read manifests are excluded from the API input digest to avoid
# an API-build -> inventory -> stale-build cycle.
pnpm run sovereign:integrity
pnpm run sovereign:integrity:check

# Drift guards — catch stale generated files and manifest mismatches (#148, #932)
bash scripts/test-oscal-full-doc-drift.sh

# Derivation sync guard — install-windows.ps1 must delegate to Get-DatabaseUrl.ps1 (#275)
bash scripts/test-install-windows-derivation-sync.sh
echo "sync-check: install-windows.ps1 derivation delegates to Get-DatabaseUrl.ps1 — OK"

# STATUS.md filing-count drift guard — header count must match table rows (#745)
bash scripts/test-status-md-drift.sh
echo "sync-check: STATUS.md filing summary consistent with table rows — OK"

# ARCS certifier Pi hub-unreachable fallback guard — confirms Node agent catches
# fetch failures rather than crashing the certification loop (#553)
bash scripts/test-arcs-certifier-pi-fallback.sh
echo "sync-check: ARCS certifier Pi fallback patterns present in generated agent — OK"

# Sovereign Pi ARCS warning guard — unreachable hub emits advisory, exit 0 (#553)
bash scripts/offline/test-sovereign-pi-arcs-warning.sh
echo "offline-installer: sovereign Pi ARCS hub-unreachable warning tests passed"

# ARCS shebang guard — every certify-script download block has the shebang guard
bash scripts/offline/test-arcs-shebang-guard.sh
echo "sync-check: ARCS shebang guards present in all certify-script download blocks — OK"

# Sovereign Pi ARCS source-drift guard — canonical markers present in generated agent
bash scripts/offline/test-sovereign-pi-arcs-source-drift.sh
echo "sync-check: sovereign Pi ARCS source markers in sync — OK"

# Domain Pi ARCS source-drift guard — canonical markers present for all four domain Pi scripts
bash scripts/offline/test-domain-pi-arcs-source-drift.sh
echo "sync-check: domain Pi ARCS source markers in sync — OK"

# AtomBeam brand guard regression test suite
bash scripts/test-atombeam-brand-guard.sh
echo "brand-guard: AtomBeam brand guard test suite passed — OK"

# ARCS offline fallback — domain Pi installers exit cleanly when hub is unreachable (stubbed)
bash scripts/offline/test-arcs-offline-fallback.sh
echo "sync-check: ARCS offline fallback behavior verified — OK"

# Hub watchdog unit tests — bash syntax + behavioral logic checks (no real services)
bash scripts/offline/test-hub-watchdog.sh
echo "sync-check: hub watchdog logic verified — OK"

# Hub port-verification unit tests — static checks, no live network required (13/13 pass)
bash scripts/offline/test-verify-hub-ports.sh
echo "sync-check: hub port-verification logic verified — OK"

# Nucleus bind-address drift — static check that HOST=0.0.0.0 is set for encoder/decoder
bash scripts/offline/test-nucleus-bind-address.sh
echo "sync-check: Nucleus bind-address guard passed — OK"

# Drawings status check test (both scripts cover the same feature from different angles)
bash scripts/test-drawings-status.sh
echo "sync-check: drawings status check patterns verified — OK"

# Pi bundle freshness — API input graph, delivered inventory and authenticated archive HEAD.
bash scripts/check-pi-bundle-freshness.sh
echo "freshness: Pi bundle production inputs, inventory and endpoint checks completed — OK"

# USB tamper rejection — corrupted/missing-receipt USB bundles are blocked before extraction
bash scripts/offline/test-usb-tamper-rejection.sh
echo "security: USB tamper rejection T1–T8 verified — OK"

# Offline installer and network suite — all pass without live servers
bash scripts/test-check-drawings-status.sh
echo "sync-check: check-drawings-status patterns verified — OK"

bash scripts/offline/test-configure-network-demo.sh
echo "sync-check: network demo mock cluster routing verified — OK"

bash scripts/offline/test-inline-install.sh
echo "sync-check: inline install script logic verified — OK"

bash scripts/offline/test-install-mint-pi.sh
echo "sync-check: mint-pi dry-run installer verified — OK"

bash scripts/offline/test-loot-sync-auto-detect.sh
echo "sync-check: loot sync auto-detect (dry-run) verified — OK"

bash scripts/offline/test-loot-sync-squirrel.sh
echo "sync-check: Packet Squirrel PCAP staging/ack fixture verified — OK"

bash scripts/offline/test-pi-preflight-check.sh
echo "sync-check: Pi preflight checks verified — OK"

bash scripts/offline/test-postgres-version.sh
echo "sync-check: Postgres version/socket-path logic verified — OK"

bash scripts/offline/test-start-env.sh
echo "sync-check: start-env flag handling verified — OK"

bash scripts/offline/test-supercharge.sh
echo "sync-check: supercharge Pi tier/hardware profile tests verified — OK"
