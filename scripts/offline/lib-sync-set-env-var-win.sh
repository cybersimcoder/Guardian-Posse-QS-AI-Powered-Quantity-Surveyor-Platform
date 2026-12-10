#!/bin/bash
# ---------------------------------------------------------------------------
# Shared extractor for the Set-EnvVar Windows sync check.
#
# Sourced by both:
#   scripts/post-merge.sh              — the authoritative production guard
#   scripts/offline/test-sync-set-env-var-win.sh — the negative-path test
#
# Having a single definition means a regression in the extractor itself
# (e.g. over-stripping that produces empty output) is caught by the
# negative-path test, not hidden behind a stale duplicate.
# ---------------------------------------------------------------------------

# _extract_set_env_var_win FILE
#
# Extracts the semantic lines from the SYNC-MARKER-BEGIN: set-env-var-win
# region in FILE and normalises them so the two PowerShell functions
# (Set-EnvVar in install-windows.ps1 and Set-EnvVarInFile in
# test-install-windows-pure.ps1) can be compared despite their different
# variable names and the installer's extra -ErrorAction Stop / try/catch.
#
# Normalisation rules:
#   1. Drop SYNC-MARKER delimiter lines.
#   2. Strip leading whitespace (test copy is indented inside a function).
#   3. Drop comment-only lines (# …).
#   4. Keep only lines containing -match, -replace, Set-Content, or Add-Content.
#   5. Strip " -ErrorAction Stop" (installer-only; test omits it for brevity).
#   6. Rename $EnvFile → $_ef_ and $File → $_ef_ so the module-level
#      variable used by the installer and the parameter used by the test
#      compare as identical.
_extract_set_env_var_win() {
  sed -n '/SYNC-MARKER-BEGIN: set-env-var-win/,/SYNC-MARKER-END: set-env-var-win/p' "$1" \
    | grep -v 'SYNC-MARKER' \
    | sed 's/^[[:space:]]*//' \
    | grep -v '^#' \
    | grep -E '(-match|-replace|Set-Content|Add-Content|Set-InstallEnv)' \
    | sed 's/ -ErrorAction Stop//' \
    | sed 's/\$EnvFile/\$_ef_/g' \
    | sed 's/\$File/\$_ef_/g'
}
