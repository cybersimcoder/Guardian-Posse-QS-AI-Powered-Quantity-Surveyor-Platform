#!/usr/bin/env bash
# Regression checks for generated Pi2 C2 identity permissions and fail-closed startup.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ROUTE="$ROOT/artifacts/api-server/src/routes/kojie-hub.ts"
INSTALLER="$ROOT/scripts/spiderclaw-pi/pi2-field-agent.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

PASS=0
FAIL=0
assert() {
  local label="$1"
  shift
  if "$@"; then
    echo "  PASS  $label"
    PASS=$((PASS + 1))
  else
    echo "  FAIL  $label" >&2
    FAIL=$((FAIL + 1))
  fi
}

assert "generated C2 service runs with the dedicated Pi2 key-reader group" \
  grep -Fq 'Group=sovereignpi-pi2' "$ROUTE"
assert "generated service grants only its dedicated group traversal/read access" \
  grep -Fq 'sudo chmod 0710 /etc/sovereignpi-pi2' "$ROUTE"
assert "generated service keeps the private key non-writable to its group" \
  grep -Fq 'sudo chmod 0640 /etc/sovereignpi-pi2/ed25519-private.pem' "$ROUTE"
assert "Pi2 installer provisions the dedicated key-reader group" \
  grep -Fq 'PI2_SERVICE_GROUP="sovereignpi-pi2"' "$INSTALLER"
assert "Pi2 installer grants the service group key access without write access" \
  grep -Fq 'chmod 0640 "$PRIVATE_KEY" /var/lib/sovereignpi-pi2/enrollment.json' "$INSTALLER"
assert "missing enrollment is the only explicit legacy bearer case" \
  grep -Fq 'if (error?.code !== "ENOENT") throw error;' "$ROUTE"
assert "orphaned private key cannot be mistaken for an un-enrolled legacy node" \
  grep -Fq 'private key exists without its enrollment record' "$ROUTE"
assert "invalid or unreadable enrolled identity terminates C2 startup" \
  grep -Fq 'process.exit(1);' "$ROUTE"
assert "signed results use the startup-validated private key" \
  grep -Fq 'PI2_PRIVATE_KEY).toString("base64")' "$ROUTE"

# Exercise the installed directory/file mode as an actual unprivileged service user
# when this test is run as root. This mirrors root:sovereignpi-pi2, 0710/0640.
if [[ "$(id -u)" -eq 0 ]] && command -v setpriv >/dev/null 2>&1; then
  SERVICE_GID="$(id -g)"
  mkdir -p "$TMP/keys"
  chmod 0711 "$TMP"
  printf 'enrolled-key-fixture\n' > "$TMP/keys/private.pem"
  chown "root:$SERVICE_GID" "$TMP/keys" "$TMP/keys/private.pem"
  chmod 0710 "$TMP/keys"
  chmod 0640 "$TMP/keys/private.pem"
  if setpriv --reuid nobody --regid "$SERVICE_GID" --clear-groups \
    sh -c 'test "$(cat "$1")" = enrolled-key-fixture' sh "$TMP/keys/private.pem"; then
    echo "  PASS  non-root service identity can read the group-granted enrolled key"
    PASS=$((PASS + 1))
  else
    echo "  FAIL  non-root service identity cannot read the group-granted enrolled key" >&2
    FAIL=$((FAIL + 1))
  fi
else
  echo "  SKIP  runtime non-root access exercise requires root and setpriv"
fi

printf '\nPi2 service identity regression: %d passed, %d failed\n' "$PASS" "$FAIL"
[[ "$FAIL" -eq 0 ]]