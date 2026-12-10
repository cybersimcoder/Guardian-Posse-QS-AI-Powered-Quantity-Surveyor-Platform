#!/usr/bin/env bash
# Isolate native credential provisioning in synthetic installer fixtures.
# Keep Node real for argument parsing and installation readiness receipts.
gp_test_install_credential_fixture() {
  local root="$1"
  mkdir -p "$root/scripts/offline"
  cat > "$root/scripts/offline/provision-nucleus-chain-key.cjs" <<'EOF'
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../..");
const expected = path.join(root, ".env.offline");
if (process.argv.length !== 3 || process.argv[2] !== expected) process.exit(1);
fs.writeFileSync(path.join(root, ".fixture-chain-env-path"), process.argv[2]);
EOF
  cat > "$root/scripts/offline/provision-nucleus-credentials.mjs" <<'EOF'
// Synthetic fixture: never inspect or create real credentials or use Keychain.
EOF
}
