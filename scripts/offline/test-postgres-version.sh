#!/usr/bin/env bash
# Unit tests for the _pg_brew_svc() version-detection helper used by
# install.sh and start.sh.
#
# Run with:
#   bash scripts/offline/test-postgres-version.sh
#
# Exit code 0 = all tests passed.  Non-zero = at least one failure.

set -euo pipefail

PASS=0
FAIL=0

_assert_eq() {
  local desc="$1" expected="$2" got="$3"
  if [ "$expected" = "$got" ]; then
    printf 'PASS: %s\n' "$desc"
    PASS=$(( PASS + 1 ))
  else
    printf 'FAIL: %s — expected "%s", got "%s"\n' "$desc" "$expected" "$got" >&2
    FAIL=$(( FAIL + 1 ))
  fi
}

# ---------------------------------------------------------------------------
# Inline a testable copy of _pg_brew_svc() that accepts a version string as
# $1 instead of shelling out to psql, so these tests run without a live
# Postgres install.
# ---------------------------------------------------------------------------
_pg_brew_svc_from_version_str() {
  local version_str="$1"
  local maj
  maj=$(printf '%s\n' "$version_str" | grep -oE '[0-9]+' | head -1)
  if [ -n "$maj" ] && [ "$maj" -ge 10 ] 2>/dev/null; then
    echo "postgresql@${maj}"
  else
    echo "postgresql@15"
  fi
}

# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

# Typical psql --version output for common major versions
_assert_eq "PG 15 → postgresql@15" \
  "postgresql@15" \
  "$(_pg_brew_svc_from_version_str "psql (PostgreSQL) 15.6")"

_assert_eq "PG 14 → postgresql@14" \
  "postgresql@14" \
  "$(_pg_brew_svc_from_version_str "psql (PostgreSQL) 14.11")"

_assert_eq "PG 16 → postgresql@16" \
  "postgresql@16" \
  "$(_pg_brew_svc_from_version_str "psql (PostgreSQL) 16.2")"

_assert_eq "PG 17 → postgresql@17" \
  "postgresql@17" \
  "$(_pg_brew_svc_from_version_str "psql (PostgreSQL) 17.0")"

_assert_eq "PG 13 → postgresql@13" \
  "postgresql@13" \
  "$(_pg_brew_svc_from_version_str "psql (PostgreSQL) 13.14")"

# Some distros omit the patch: "psql (PostgreSQL) 15"
_assert_eq "PG 15 no-patch → postgresql@15" \
  "postgresql@15" \
  "$(_pg_brew_svc_from_version_str "psql (PostgreSQL) 15")"

# Empty / unparseable input should fall back to the default (@15)
_assert_eq "empty input → postgresql@15 fallback" \
  "postgresql@15" \
  "$(_pg_brew_svc_from_version_str "")"

_assert_eq "garbage input → postgresql@15 fallback" \
  "postgresql@15" \
  "$(_pg_brew_svc_from_version_str "not a version string")"

# Single-digit version numbers (< 10) should fall back, not produce @9 etc.
_assert_eq "single-digit version → postgresql@15 fallback" \
  "postgresql@15" \
  "$(_pg_brew_svc_from_version_str "psql (PostgreSQL) 9.6")"

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
echo
echo "Results: $PASS passed, $FAIL failed"
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
