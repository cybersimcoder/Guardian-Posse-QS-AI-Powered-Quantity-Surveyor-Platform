#!/usr/bin/env bash
# Source-only and temporary-directory checks. Never installs on a host.
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

bash -n "$DIR/install.sh" "$DIR/firstboot-setup.sh" "$DIR/smoke-test.sh"
node --check "$DIR/provision-keys.mjs"

SPIDERCLAW_INSTALL_DIR="$TMP/unused-app" SPIDERCLAW_KEYS_DIR="$TMP/unused-keys" \
  bash "$DIR/install.sh" --preflight-target >"$TMP/preflight.out"
grep -q 'No installation was performed' "$TMP/preflight.out"

mkdir "$TMP/existing-keys"
printf 'preserve existing identity\n' > "$TMP/existing-keys/spiderclaw.key.pem"
if SPIDERCLAW_INSTALL_DIR="$TMP/unused-app" SPIDERCLAW_KEYS_DIR="$TMP/existing-keys" \
    bash "$DIR/install.sh" --preflight-target >"$TMP/rejected.out" 2>&1; then
  echo "Existing SpiderClaw identity was not rejected" >&2
  exit 1
fi
if node "$DIR/provision-keys.mjs" --keys-dir "$TMP/existing-keys" \
    >"$TMP/rejected-provision.out" 2>&1; then
  echo "Existing SpiderClaw key was overwritten" >&2
  exit 1
fi
grep -qx 'preserve existing identity' "$TMP/existing-keys/spiderclaw.key.pem"
[ ! -e "$TMP/existing-keys/spiderclaw.pub.pem" ]

mkdir "$TMP/symlink-keys"
ln -s "$TMP/nonexistent-target" "$TMP/symlink-keys/spiderclaw.key.pem"
if node "$DIR/provision-keys.mjs" --keys-dir "$TMP/symlink-keys" \
    >"$TMP/rejected-symlink.out" 2>&1; then
  echo "Dangling key symlink was accepted" >&2
  exit 1
fi
[ ! -e "$TMP/nonexistent-target" ]

node "$DIR/provision-keys.mjs" --keys-dir "$TMP/new-keys" >"$TMP/provision.out"
before="$(sha256sum "$TMP/new-keys/spiderclaw.key.pem" | cut -d' ' -f1)"
if node "$DIR/provision-keys.mjs" --keys-dir "$TMP/new-keys" \
    >"$TMP/rejected-reprovision.out" 2>&1; then
  echo "Reprovisioning an existing identity succeeded" >&2
  exit 1
fi
after="$(sha256sum "$TMP/new-keys/spiderclaw.key.pem" | cut -d' ' -f1)"
[ "$before" = "$after" ]

grep -Fq '_check_env_secret_key "DATABASE_URL"' "$DIR/smoke-test.sh"
if grep -Fq '_check_env_key "DATABASE_URL"' "$DIR/smoke-test.sh" ||
   grep -Fq 'production ready on' "$DIR/smoke-test.sh"; then
  echo "Smoke test leaks a database URL or overstates production readiness" >&2
  exit 1
fi
grep -Fq 'STATE_DIR="/var/lib/spiderclaw"' "$DIR/install.sh"
grep -Fq 'SPIDERCLAW_STATE_DIR=$STATE_DIR' "$DIR/install.sh"
grep -Fq 'ReadWritePaths=/opt/spiderclaw /etc/spiderclaw /var/log/spiderclaw /var/lib/spiderclaw' "$DIR/spiderclaw.service"
grep -Fq 'governedAgentAction":"NOT_READY:' "$DIR/install.sh"
grep -Fq 'effectiveEnforcement":"NOT_MEASURED"' "$DIR/install.sh"
grep -Fq 'READINESS_GOVRND=false' "$DIR/install.sh"
grep -Fq 'installationAcceptance":"NOT_READY:' "$DIR/install.sh"
grep -Fq 'exit 20' "$DIR/install.sh"
grep -Fq 'spiderclawLocalRuntime' "$DIR/install.sh"
echo "SpiderClaw installer identity and smoke-output safety: PASS"