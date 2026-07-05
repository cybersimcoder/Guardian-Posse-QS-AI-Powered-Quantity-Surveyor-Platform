#!/usr/bin/env bash
# Unit tests for helpers used by install.sh and start.sh:
#   - _pg_brew_svc()       version-detection helper
#   - _pg_socket_host()    Linux socket-path detection helper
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
# Testable copy of _pg_socket_host() that accepts mocked inputs instead of
# probing the live filesystem or running pg_lsclusters.
#
# Arguments:
#   $1  pghost_val        — value to treat as $PGHOST ("" = not set)
#   $2  var_run_direct    — "yes" if /var/run/postgresql/.s.PGSQL.* exists;
#                           "" if absent
#   $3  lsclusters_out    — fake `pg_lsclusters --no-header` output;
#                           "" means the command is unavailable
#   $4  subdir_sock_path  — absolute path to a socket in a version-specific
#                           sub-dir, e.g. "/var/run/postgresql/16-main/.s.PGSQL.5432";
#                           "" means none found
#   $5  tmp_port          — port number whose socket exists in /tmp
#                           (e.g. "5432" → /tmp/.s.PGSQL.5432); "" means none
#
# Mirrors the exact branch logic of _pg_socket_host() so the tests remain a
# faithful proxy for what the real function does on Linux.
# ---------------------------------------------------------------------------
_pg_socket_host_testable() {
  local pghost_val="$1"
  local var_run_direct="$2"
  local lsclusters_out="$3"
  local subdir_sock_path="$4"
  local tmp_port="$5"

  # 1. Honour explicit PGHOST.
  if [ -n "$pghost_val" ]; then
    printf '%s' "$pghost_val"
    return 0
  fi

  # 2. Default socket directory present → use pg defaults (return empty).
  if [ -n "$var_run_direct" ]; then
    return 0
  fi

  # 3. pg_lsclusters path.
  if [ -n "$lsclusters_out" ]; then
    local port
    port=$(printf '%s\n' "$lsclusters_out" \
           | awk '$4=="online"{print $3; exit}')
    if [ -n "$port" ]; then
      # a. Version-specific sub-directory: return dirname of the socket file.
      if [ -n "$subdir_sock_path" ]; then
        printf '%s' "$(dirname "$subdir_sock_path")"
        return 0
      fi
      # b. /tmp socket for this port.
      if [ -n "$tmp_port" ] && [ "$tmp_port" = "$port" ]; then
        printf '/tmp'
        return 0
      fi
    fi
  fi

  # 4. Generic /tmp scan (when pg_lsclusters is absent).
  if [ -n "$tmp_port" ]; then
    printf '/tmp'
    return 0
  fi

  # Could not detect — return empty.
  return 0
}

# ---------------------------------------------------------------------------
# Tests — _pg_brew_svc version detection
# ---------------------------------------------------------------------------
echo "=== _pg_brew_svc version detection ==="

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
# Tests — _pg_socket_host socket-path detection
# ---------------------------------------------------------------------------
echo
echo "=== _pg_socket_host socket-path detection ==="

# 1. Explicit PGHOST override always wins.
_assert_eq "PGHOST set → returns PGHOST value" \
  "/custom/pg/socket" \
  "$(_pg_socket_host_testable "/custom/pg/socket" "" "" "" "")"

# 2. Default socket directory present → return empty (use pg defaults).
_assert_eq "default /var/run/postgresql socket present → empty (use defaults)" \
  "" \
  "$(_pg_socket_host_testable "" "yes" "" "" "")"

# 3. pg_lsclusters reports an online cluster; socket is in a version-specific
#    sub-directory → return the exact directory (dirname of socket file).
_assert_eq "pg_lsclusters online + version-specific subdir socket → exact subdir" \
  "/var/run/postgresql/16-main" \
  "$(_pg_socket_host_testable "" "" \
     "16  main    5432 online postgres /var/lib/postgresql/16/main /var/log/pg.log" \
     "/var/run/postgresql/16-main/.s.PGSQL.5432" \
     "")"

# 4. pg_lsclusters reports an online cluster; socket is in /tmp.
_assert_eq "pg_lsclusters online on port 5432, socket in /tmp → /tmp" \
  "/tmp" \
  "$(_pg_socket_host_testable "" "" \
     "16  main    5432 online postgres /var/lib/postgresql/16/main /var/log/pg.log" \
     "" \
     "5432")"

# 5. pg_lsclusters present but cluster is not online → falls through to
#    generic /tmp scan.
_assert_eq "pg_lsclusters cluster offline, /tmp socket present → /tmp" \
  "/tmp" \
  "$(_pg_socket_host_testable "" "" \
     "16  main    5432 down postgres /var/lib/postgresql/16/main /var/log/pg.log" \
     "" \
     "5432")"

# 6. No pg_lsclusters, no default socket, but /tmp has a socket → /tmp.
_assert_eq "no lsclusters, no default socket, /tmp socket present → /tmp" \
  "/tmp" \
  "$(_pg_socket_host_testable "" "" "" "" "5433")"

# 7. No sockets anywhere, no PGHOST → empty (caller uses pg defaults / fails
#    loudly if the socket is truly absent).
_assert_eq "no socket found anywhere → empty" \
  "" \
  "$(_pg_socket_host_testable "" "" "" "" "")"

# 8. PGHOST takes precedence even when default sockets also exist.
_assert_eq "PGHOST set and default socket present → PGHOST wins" \
  "/run/pg-custom" \
  "$(_pg_socket_host_testable "/run/pg-custom" "yes" \
     "16  main    5432 online postgres /a /b" \
     "/var/run/postgresql/16-main/.s.PGSQL.5432" \
     "5432")"

# 9. Multiple clusters in pg_lsclusters output; only the first online one
#    is used.
_assert_eq "multiple clusters — first online port used for /tmp lookup" \
  "/tmp" \
  "$(_pg_socket_host_testable "" "" \
     "$(printf '15  old     5433 down   postgres /x /y\n16  main    5432 online postgres /a /b')" \
     "" \
     "5432")"

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
echo
echo "Results: $PASS passed, $FAIL failed"
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
