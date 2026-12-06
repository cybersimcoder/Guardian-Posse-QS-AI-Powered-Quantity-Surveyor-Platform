#!/usr/bin/env bash
# Sandbox compiler fixture only. Never install into the Mac, PATH or a service.
set -euo pipefail
[[ "$(uname -s)" == Linux && "$(id -u)" != 0 ]] || {
  printf '%s\n' 'STOP: Linux sandbox non-root fixture only.' >&2; exit 1;
}
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
BASE="$ROOT/generated-artifacts/catalog-qualification"
mkdir -p "$BASE" || exit 1
LOCK="$BASE/build.lock"
mkdir "$LOCK" 2>/dev/null || { printf '%s\n' 'STOP: fixture build already locked.' >&2; exit 1; }
cleanup() { local status=$?; rmdir "$LOCK" 2>/dev/null || true; exit "$status"; }
trap cleanup EXIT
URL="https://ftp.postgresql.org/pub/source/v15.18/postgresql-15.18.tar.bz2"
# Published upstream SHA256; checksum verification is not a release signature.
EXPECTED="11df0df97fe3ea4ba9a791faaf39cee1d2fe571e78885b5b55d8517d27c323b4"
state=0
node "$ROOT/scripts/offline/catalog-postgres-fixture-state.mjs" --check "$EXPECTED" || state=$?
if (( state == 0 )); then
  "$BASE/runtime/bin/postgres" --version | grep -E '\(PostgreSQL\) 15\.18([[:space:]]|$)' >/dev/null
  printf '%s\n' 'Reusing byte-checked PostgreSQL 15.18 development fixture.'
  exit 0
fi
if (( state != 10 )); then
  printf '%s\n' 'STOP: fixture cache check failed unexpectedly.' >&2
  exit "$state"
fi
curl --fail --location --max-time 90 --silent --show-error \
  -o "$BASE/postgresql-15.18.tar.bz2" "$URL" || exit 1
printf '%s  %s\n' "$EXPECTED" "$BASE/postgresql-15.18.tar.bz2" | sha256sum -c - || exit 1
tar -xjf "$BASE/postgresql-15.18.tar.bz2" -C "$BASE" || exit 1
cd "$BASE/postgresql-15.18" || exit 1
./configure --prefix="$BASE/runtime" --without-readline --without-zlib > "$BASE/configure.log" 2>&1 || exit 1
make -j2 > "$BASE/build.log" 2>&1 || exit 1
make install > "$BASE/install.log" 2>&1 || exit 1
make -C contrib/pg_trgm -j2 install >> "$BASE/install.log" 2>&1 || exit 1
"$BASE/runtime/bin/postgres" --version || exit 1
node "$ROOT/scripts/offline/catalog-postgres-fixture-state.mjs" --write "$EXPECTED"
printf '%s\n' 'Fixture built. No database or listener was started; run pnpm test:catalog-baseline separately.'
