#!/usr/bin/env bash
# Strict-offline preflight contract tests; all host commands are local stubs.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALLER="$SCRIPT_DIR/install-mac-hub.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

pass() { printf '  OK  %s\n' "$1"; }
fail() { printf ' FAIL %s\n' "$1" >&2; exit 1; }

# Load the actual production preflight function in isolation. This avoids
# requiring Darwin, Homebrew, PostgreSQL, Ollama, or a real pnpm store.
sed -n '/^strict_offline_preflight() {$/,/^# SYNC-MARKER-END: strict-offline-preflight$/p' \
  "$INSTALLER" | sed '$d' > "$TMP/preflight.sh"
source "$TMP/preflight.sh"
sed -n '/^_ollama_model_installed() {$/,/^}$/p' "$INSTALLER" > "$TMP/model-check.sh"
source "$TMP/model-check.sh"

STUBS="$TMP/bin"
mkdir -p "$STUBS" "$TMP/repo" "$TMP/tmp" \
  "$TMP/repo/scripts/offline/macos-app/node_modules/.bin"
touch "$TMP/repo/pnpm-lock.yaml" "$TMP/repo/pnpm-workspace.yaml"
printf '{"name":"offline-probe-fixture","private":true}\n' > "$TMP/repo/package.json"
touch "$TMP/repo/scripts/offline/macos-app/node_modules/.bin/electron"
export REPO_ROOT="$TMP/repo"
export TMPDIR="$TMP/tmp"
export ENV_FILE="$TMP/repo/.env.offline"
unset PGHOST PGSERVICE
export STRICT_OFFLINE=1 UPDATE_URL_ONLY=0 OLLAMA_MODEL='llama3.2:8b'
export PNPM_LOG="$TMP/pnpm.log" PNPM_RESULT=0 OLLAMA_MODEL_LIST='llama3.2:8b'
export PG_READY=1 OLLAMA_API_READY=1
export PATH="$STUBS:$PATH"

step() { :; }
ok() { :; }
die() { printf '%s\n' "$*" >&2; exit 1; }
_pg_isready() { [ "$PG_READY" = 1 ]; }

cat > "$STUBS/psql" <<'STUB'
#!/bin/sh
exit 0
STUB
cat > "$STUBS/pg_isready" <<'STUB'
#!/bin/sh
exit 0
STUB
cat > "$STUBS/createdb" <<'STUB'
#!/bin/sh
exit 0
STUB
cat > "$STUBS/curl" <<'STUB'
#!/bin/sh
case "$*" in
  *127.0.0.1:11434/api/version*) [ "$OLLAMA_API_READY" = 1 ] ;;
  *) exit 1 ;;
esac
STUB
cat > "$STUBS/ollama" <<'STUB'
#!/bin/sh
if [ "$1" = list ]; then
  printf 'NAME ID SIZE MODIFIED\n%s sha 1GB now\n' "$OLLAMA_MODEL_LIST"
  exit 0
fi
exit 1
STUB
cat > "$STUBS/pnpm" <<'STUB'
#!/bin/sh
printf '%s|%s\n' "$PWD" "$*" >> "$PNPM_LOG"
[ "$PNPM_RESULT" = 0 ]
STUB
chmod +x "$STUBS/"*

(strict_offline_preflight) || fail "available local prerequisites pass"
grep -q -- 'install --offline --frozen-lockfile --ignore-scripts' "$PNPM_LOG" ||
  fail "preflight uses a frozen offline pnpm dependency probe"
grep -q -- "$TMP/tmp/gp-mac-hub-offline-probe.*/workspace|" "$PNPM_LOG" ||
  fail "dependency probe runs against an isolated scratch workspace"
pass "available local prerequisites pass without workspace mutation"

rm -f "$PNPM_LOG"
PG_READY=0
export PG_READY
if (strict_offline_preflight) >"$TMP/missing-postgres.out" 2>&1; then
  fail "stopped PostgreSQL rejected"
fi
grep -q 'requires PostgreSQL to be running locally' "$TMP/missing-postgres.out" ||
  fail "PostgreSQL failure gives an actionable error"
[ ! -e "$PNPM_LOG" ] || fail "PostgreSQL failure stops before dependency probing"
PG_READY=1
export PG_READY
pass "unavailable PostgreSQL fails before any install action"

OLLAMA_API_READY=0
export OLLAMA_API_READY
if (strict_offline_preflight) >"$TMP/missing-ollama.out" 2>&1; then
  fail "stopped Ollama rejected"
fi
grep -q 'requires the local Ollama service to be running' "$TMP/missing-ollama.out" ||
  fail "Ollama failure gives an actionable error"
[ ! -e "$PNPM_LOG" ] || fail "Ollama failure stops before dependency probing"
OLLAMA_API_READY=1
export OLLAMA_API_READY
pass "unavailable Ollama fails before any install action"

rm -f "$PNPM_LOG"
printf 'DATABASE_URL=postgresql://db.example.test:5432/remote\n' > "$ENV_FILE"
if (strict_offline_preflight) >"$TMP/remote-db.out" 2>&1; then
  fail "remote DATABASE_URL rejected"
fi
grep -q 'remote database URLs are not allowed' "$TMP/remote-db.out" ||
  fail "remote database rejection is explicit"
[ ! -e "$PNPM_LOG" ] || fail "remote DATABASE_URL stops before dependency probing"
rm -f "$ENV_FILE"
pass "remote database URL fails before any install action"

printf 'DATABASE_URL=postgresql:///guardian_posse_local?host=remote.example.test\n' > "$ENV_FILE"
if (strict_offline_preflight) >"$TMP/remote-query-host.out" 2>&1; then
  fail "remote database URL query host rejected"
fi
grep -q 'host query parameter to be local' "$TMP/remote-query-host.out" ||
  fail "remote URL query host rejection is explicit"
rm -f "$ENV_FILE"
PGHOSTADDR=203.0.113.42
export PGHOSTADDR
if (strict_offline_preflight) >"$TMP/remote-pghostaddr.out" 2>&1; then
  fail "remote PGHOSTADDR rejected"
fi
grep -q 'PGHOSTADDR to be a loopback' "$TMP/remote-pghostaddr.out" ||
  fail "remote PGHOSTADDR rejection is explicit"
unset PGHOSTADDR
pass "remote libpq host overrides fail before any install action"

OLLAMA_MODEL_LIST='unrelated:latest'
export OLLAMA_MODEL_LIST
if (strict_offline_preflight) >"$TMP/missing-model.out" 2>&1; then
  fail "missing model rejected"
fi
grep -q "requires model 'llama3.2:8b'" "$TMP/missing-model.out" ||
  fail "missing model gives an actionable error"
[ ! -e "$PNPM_LOG" ] || fail "model failure stops before dependency probing"
pass "missing model fails before any install action"

OLLAMA_MODEL_LIST='llama3.2:8b'
PNPM_RESULT=1
export OLLAMA_MODEL_LIST PNPM_RESULT
if (strict_offline_preflight) >"$TMP/missing-deps.out" 2>&1; then
  fail "uncached dependencies rejected"
fi
grep -q 'dependency preflight failed' "$TMP/missing-deps.out" ||
  fail "dependency failure gives an actionable error"
pass "unavailable dependencies fail during isolated offline preflight"

# Guard against accidental removal/movement of strict-mode network safeguards.
grep -q 'Strict offline mode will not install PostgreSQL' "$INSTALLER" ||
  fail "strict PostgreSQL install guard exists"
grep -q 'Strict offline mode will not install Ollama' "$INSTALLER" ||
  fail "strict Ollama install guard exists"
grep -q 'Strict offline mode will not pull model' "$INSTALLER" ||
  fail "strict Ollama pull guard exists"
grep -q 'Strict offline mode will not install Electron dependencies' "$INSTALLER" ||
  fail "strict Electron npm install guard exists"
grep -q 'pnpm install --offline --frozen-lockfile' "$INSTALLER" ||
  fail "actual strict dependency install is offline and frozen"
# Evaluate the maintained formal-check block against an owned stand-in. The
# current installer runs pre-staged checks offline; a historical log sentence
# about skipping the harness is not its network/readiness contract.
FORMAL_BLOCK="$(sed -n '/^HARNESS=.*install-isabelle-harness.sh/,/^# .*8b\./p' "$INSTALLER" | sed '$d')"
[ -n "$FORMAL_BLOCK" ] || fail "formal verification block remains inspectable"
mkdir -p "$TMP/formal/scripts/spiderclaw-pi"
FORMAL_ARGS="$TMP/formal-args"; export FORMAL_ARGS
cat > "$TMP/formal/scripts/spiderclaw-pi/install-isabelle-harness.sh" <<'FORMAL_FIXTURE'
printf '%s\n' "$*" >> "$FORMAL_ARGS"
exit "${FORMAL_RESULT:-0}"
FORMAL_FIXTURE
evaluate_formal() (
  REPO_ROOT="$TMP/formal"; WITH_ISABELLE="$1"; STRICT_OFFLINE=1
  step() { :; }; info() { :; }; warn() { :; }
  eval "$FORMAL_BLOCK"
)
FORMAL_RESULT=0; export FORMAL_RESULT
evaluate_formal 0 || fail "lightweight offline formal check runs"
[ "$(cat "$FORMAL_ARGS")" = '--skip-proofs --offline' ] ||
  fail "lightweight formal check never provisions or claims kernel verification"
: > "$FORMAL_ARGS"
evaluate_formal 1 || fail "required pre-staged offline formal check runs"
[ "$(cat "$FORMAL_ARGS")" = '--offline' ] ||
  fail "required formal check does not skip proofs or provision tools"
FORMAL_RESULT=1
if evaluate_formal 1; then fail "required kernel failure must reject installation"; fi
rm "$TMP/formal/scripts/spiderclaw-pi/install-isabelle-harness.sh"
if evaluate_formal 1; then fail "missing required formal harness must reject installation"; fi
pass "strict formal checks use pre-staged offline tools and preserve required failure"
PRECHECK_LINE="$(grep -n '^strict_offline_preflight$' "$INSTALLER" | cut -d: -f1)"
MUTATION_LINE="$(grep -n '^provision_hub_document_store$' "$INSTALLER" | cut -d: -f1)"
[ "$PRECHECK_LINE" -lt "$MUTATION_LINE" ] ||
  fail "strict preflight precedes Hub document-store provisioning"
pass "strict mode prevents network provisioning and preflights before install mutation"

echo "All strict-offline Mac Hub tests passed."