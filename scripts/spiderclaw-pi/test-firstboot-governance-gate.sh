#!/usr/bin/env bash
# Exercises the first-boot governed installation path without Pi hardware.
# All OS/package/service commands are mocked; tar extraction, manifest checks,
# schema-helper ordering, readiness polling, receipt creation, and READY status
# run against a temporary verified bundle.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
FIRSTBOOT="$SCRIPT_DIR/firstboot-setup.sh"
TMP="$(mktemp -d)"
MOCK_BIN="$TMP/mock-bin"
REAL_NODE="$(command -v node)"
REAL_INSTALL="$(command -v install)"
PASS=0
FAIL=0

trap 'rm -rf "$TMP"' EXIT

ok() { printf '  OK  %s\n' "$1"; PASS=$((PASS + 1)); }
bad() { printf ' FAIL %s\n' "$1"; FAIL=$((FAIL + 1)); }

mkdir -p "$TMP/stage/installer" "$MOCK_BIN"
cat > "$TMP/stage/.env.template" <<'EOF'
NODE_ENV=production
PORT=8080
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_MODEL=__MODEL__
AI_LOCAL_API_KEY=ollama
ENCLAVE_OFFLINE=1
SPIDERCLAW_KEYS_DIR=__KEYS_DIR__
SPIDERCLAW_STATE_DIR=/var/lib/spiderclaw
LOG_LEVEL=info
DATABASE_URL=postgresql://spiderclaw_db:__DBPASS__@127.0.0.1:5432/spiderclaw
EOF
printf 'CREATE TABLE IF NOT EXISTS governance_fixture (id integer);\n' \
  > "$TMP/stage/installer/provision-db.sql"
printf '#!/usr/bin/env node\n' > "$TMP/stage/installer/provision-keys.mjs"
cp "$SCRIPT_DIR/../offline/installation-receipt.mjs" \
  "$TMP/stage/installer/installation-receipt.mjs"
cp "$SCRIPT_DIR/spiderclaw.service" "$TMP/stage/spiderclaw.service"
sed -i "s|/var/lib/spiderclaw|$TMP/state|g" "$TMP/stage/spiderclaw.service"
printf 'server { listen 80; }\n' > "$TMP/stage/spiderclaw-nginx.conf"

tar -czf "$TMP/bundle.tar.gz" -C "$TMP/stage" .
BUNDLE_HASH="$(sha256sum "$TMP/bundle.tar.gz" | awk '{print $1}')"
printf '%s\n' "$BUNDLE_HASH" > "$TMP/bundle.tar.gz.sha256"
cat > "$TMP/bundle.manifest.json" <<EOF
{"schema":"spiderclaw.bundle-manifest.v1","architectureTarget":"linux/arm64","bundle":{"sha256":"$BUNDLE_HASH"},"artifacts":[]}
EOF

cat > "$MOCK_BIN/node" <<'EOF'
#!/usr/bin/env bash
if [ "${1:-}" = "-e" ] || [[ "${1:-}" == *.mjs ]]; then
  exec "$REAL_NODE" "$@"
fi
exit 0
EOF

cat > "$MOCK_BIN/curl" <<'EOF'
#!/usr/bin/env bash
url="${!#}"
count_file="$TEST_ROOT/curl-readiness-count"
case "$url" in
  *"/api/log-agg/install-readiness")
    count=0
    [ -f "$count_file" ] && count="$(cat "$count_file")"
    count=$((count + 1))
    printf '%s\n' "$count" > "$count_file"
    if [ "$count" -lt 3 ]; then
      printf '{"ok":false,"checks":{"eventStore":false,"writeOnceArchive":false}}\n'
    else
      printf '{"ok":true,"checks":{"eventStore":true,"writeOnceArchive":true}}\n'
    fi
    ;;
  *"/health")
    [ "$(cat "$count_file" 2>/dev/null || echo 0)" -ge 3 ] || exit 1
    printf '{"status":"ok"}\n'
    ;;
  *"/api/spiderclaw/field/status")
    [ "$(cat "$count_file" 2>/dev/null || echo 0)" -ge 3 ] || exit 1
    printf '{"ok":true,"phase":4,"keys":{"provisioned":true,"genesisExists":true}}\n'
    ;;
  *"/api/spiderclaw/governance/journal/verify")
    [ "$(cat "$count_file" 2>/dev/null || echo 0)" -ge 3 ] || exit 1
    if [ "${SPIDERCLAW_MOCK_JOURNAL_INVALID:-0}" = 1 ]; then
      printf '{"valid":false}\n'
      exit 1
    fi
    printf '{"valid":true,"eventCount":0,"externallyAnchored":false}\n'
    ;;
  *) exit 1 ;;
esac
EOF

cat > "$MOCK_BIN/psql" <<'EOF'
#!/usr/bin/env bash
for arg in "$@"; do
  [ "$arg" = "-tAc" ] && { printf '1\n'; exit 0; }
done
exit 0
EOF

cat > "$MOCK_BIN/su" <<'EOF'
#!/usr/bin/env bash
printf '1\n'
EOF

for command in systemctl nginx ollama useradd chown ln; do
  cat > "$MOCK_BIN/$command" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
done

cat > "$MOCK_BIN/uname" <<'EOF'
#!/usr/bin/env bash
if [ "${1:-}" = "-m" ]; then
  printf 'aarch64\n'
else
  exec /usr/bin/uname "$@"
fi
EOF

cat > "$MOCK_BIN/id" <<'EOF'
#!/usr/bin/env bash
exit 1
EOF

cat > "$MOCK_BIN/sleep" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF

cat > "$MOCK_BIN/install" <<'EOF'
#!/usr/bin/env bash
dest="${!#}"
if [[ "$dest" == "$TEST_ROOT"* ]]; then
  args=()
  while (($#)); do
    case "$1" in
      -o|-g) shift 2 ;;
      *) args+=("$1"); shift ;;
    esac
  done
  exec "$REAL_INSTALL" "${args[@]}"
fi
exit 0
EOF

cat > "$MOCK_BIN/rm" <<'EOF'
#!/usr/bin/env bash
for arg in "$@"; do
  [[ "$arg" = /etc/* ]] && exit 0
done
exec /bin/rm "$@"
EOF

chmod +x "$MOCK_BIN"/*

if PATH="$MOCK_BIN:$PATH" TEST_ROOT="$TMP" REAL_NODE="$REAL_NODE" REAL_INSTALL="$REAL_INSTALL" \
  SPIDERCLAW_FIRSTBOOT_LOG="$TMP/firstboot.log" \
  SPIDERCLAW_FIRSTBOOT_STATUS_FILE="$TMP/status.txt" \
  SPIDERCLAW_BUNDLE_PATH="$TMP/bundle.tar.gz" \
  SPIDERCLAW_BUNDLE_MANIFEST="$TMP/bundle.manifest.json" \
  SPIDERCLAW_INSTALL_DIR="$TMP/install" \
  SPIDERCLAW_KEYS_DIR="$TMP/keys" \
  SPIDERCLAW_STATE_DIR="$TMP/state" \
  SPIDERCLAW_RECEIPT_DIR="$TMP/receipts" \
  SPIDERCLAW_RECEIPT_PATH="$TMP/receipts/installation-readiness.json" \
  SPIDERCLAW_WEB_ROOT="$TMP/web" \
  SPIDERCLAW_SERVICE_USER="spiderclaw-fixture" \
  bash "$FIRSTBOOT" > "$TMP/firstboot.stdout" 2>&1; then
  bad "firstboot keeps governed installation acceptance NOT_READY without action/relay evidence"
elif grep -qi 'installation is NOT_READY' "$TMP/firstboot.stdout" &&
     grep -qx 'PHASE_4_NOT_READY' "$TMP/status.txt" 2>/dev/null; then
  ok "firstboot keeps governed installation acceptance NOT_READY without action/relay evidence"
else
  bad "firstboot keeps governed installation acceptance NOT_READY without action/relay evidence"
  sed -n '1,220p' "$TMP/firstboot.stdout"
fi

if [ -f "$TMP/install/installer/provision-db.sql" ]; then
  ok "schema helper is extracted before database provisioning"
else
  bad "schema helper is extracted before database provisioning"
fi

if [ "$(cat "$TMP/curl-readiness-count" 2>/dev/null || echo 0)" -ge 3 ]; then
  ok "firstboot waits through delayed governed API readiness"
else
  bad "firstboot waits through delayed governed API readiness"
fi

if grep -qx 'PHASE_4_NOT_READY' "$TMP/status.txt" 2>/dev/null; then
  ok "firstboot never promotes local runtime checks to governed READY"
else
  bad "firstboot never promotes local runtime checks to governed READY"
fi

if [ -f "$TMP/keys/install-verification-receipt.json" ] && node -e '
const receipt = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
if (receipt.schema !== "spiderclaw.install-verification.v1" ||
    receipt.bundleSha256 !== process.argv[2] ||
    !receipt.databaseAccessible || !receipt.logAggregationReady ||
    !receipt.apiHealth || !receipt.fieldStatus || !receipt.governanceJournalValid ||
     !/^AVAILABLE:/.test(receipt.localRuntime) ||
     !/^NOT_READY:/.test(receipt.governedAgentAction) ||
     !/^NOT_READY:/.test(receipt.receiptBridge) ||
    receipt.effectiveEnforcement !== "NOT_MEASURED") process.exit(1);
' "$TMP/keys/install-verification-receipt.json" "$BUNDLE_HASH"; then
  ok "firstboot records local runtime availability separately from unproven action/relay acceptance"
else
  bad "firstboot records local runtime availability separately from unproven action/relay acceptance"
fi

if [ -f "$TMP/receipts/installation-readiness.json" ] && node -e '
const receipt = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
if (receipt.status !== "NOT_READY" || receipt.readiness?.govRnd?.ready !== false ||
    !/NOT_READY/.test(receipt.readiness?.govRnd?.detail || "")) process.exit(1);
' "$TMP/receipts/installation-readiness.json"; then
  ok "common firstboot acceptance receipt is NOT_READY despite valid local identity and journal"
else
  bad "common firstboot acceptance receipt is NOT_READY despite valid local identity and journal"
fi

if [ -d "$TMP/state" ] && [ "$(stat -c '%a' "$TMP/state")" = 700 ] &&
   grep -q "ReadWritePaths=.* $TMP/state" "$TMP/install/spiderclaw.service"; then
  ok "firstboot provisions the owner-only journal state path allowed by systemd"
else
  bad "firstboot provisions the owner-only journal state path allowed by systemd"
fi

if grep -q 'max_attempts=30' "$FIRSTBOOT" && grep -q 'max_attempts=30' "$SCRIPT_DIR/install.sh"; then
  ok "both installer paths use bounded readiness polling"
else
  bad "both installer paths use bounded readiness polling"
fi

set +e
if PATH="$MOCK_BIN:$PATH" TEST_ROOT="$TMP" REAL_NODE="$REAL_NODE" REAL_INSTALL="$REAL_INSTALL" \
  SPIDERCLAW_MOCK_JOURNAL_INVALID=1 \
  SPIDERCLAW_FIRSTBOOT_LOG="$TMP/not-ready-firstboot.log" \
  SPIDERCLAW_FIRSTBOOT_STATUS_FILE="$TMP/not-ready-status.txt" \
  SPIDERCLAW_BUNDLE_PATH="$TMP/bundle.tar.gz" \
  SPIDERCLAW_BUNDLE_MANIFEST="$TMP/bundle.manifest.json" \
  SPIDERCLAW_INSTALL_DIR="$TMP/not-ready-install" \
  SPIDERCLAW_KEYS_DIR="$TMP/not-ready-keys" \
  SPIDERCLAW_STATE_DIR="$TMP/not-ready-state" \
  SPIDERCLAW_RECEIPT_DIR="$TMP/not-ready-receipts" \
  SPIDERCLAW_RECEIPT_PATH="$TMP/not-ready-receipts/installation-readiness.json" \
  SPIDERCLAW_WEB_ROOT="$TMP/not-ready-web" \
  SPIDERCLAW_SERVICE_USER="spiderclaw-fixture" \
  bash "$FIRSTBOOT" > "$TMP/not-ready.stdout" 2>&1; then
  bad "invalid governance journal prevents a READY firstboot status"
elif grep -q 'governanceJournal=false' "$TMP/not-ready.stdout" &&
     ! grep -qx 'STATUS=READY' "$TMP/not-ready-status.txt" 2>/dev/null; then
  ok "invalid governance journal prevents a READY firstboot status"
else
  bad "invalid governance journal prevents a READY firstboot status"
  sed -n '1,220p' "$TMP/not-ready.stdout"
fi
set -e

printf 'existing Pi identity\n' > "$TMP/keys/spiderclaw.key.pem"
if PATH="$MOCK_BIN:$PATH" TEST_ROOT="$TMP" REAL_NODE="$REAL_NODE" REAL_INSTALL="$REAL_INSTALL" \
  SPIDERCLAW_FIRSTBOOT_LOG="$TMP/firstboot.log" \
  SPIDERCLAW_FIRSTBOOT_STATUS_FILE="$TMP/status.txt" \
  SPIDERCLAW_BUNDLE_PATH="$TMP/bundle.tar.gz" \
  SPIDERCLAW_BUNDLE_MANIFEST="$TMP/bundle.manifest.json" \
  SPIDERCLAW_INSTALL_DIR="$TMP/install" \
  SPIDERCLAW_KEYS_DIR="$TMP/keys" \
  SPIDERCLAW_STATE_DIR="$TMP/state" \
  SPIDERCLAW_RECEIPT_DIR="$TMP/receipts" \
  SPIDERCLAW_RECEIPT_PATH="$TMP/receipts/installation-readiness.json" \
  SPIDERCLAW_WEB_ROOT="$TMP/web" \
  SPIDERCLAW_SERVICE_USER="spiderclaw-fixture" \
  bash "$FIRSTBOOT" > "$TMP/rerun.stdout" 2>&1; then
  bad "firstboot refuses automatic reprovisioning of an existing Pi identity"
elif grep -q 'NOT_READY_EXISTING_IDENTITY' "$TMP/rerun.stdout" &&
     grep -qx 'existing Pi identity' "$TMP/keys/spiderclaw.key.pem"; then
  ok "firstboot refuses automatic reprovisioning of an existing Pi identity"
else
  bad "firstboot refuses automatic reprovisioning of an existing Pi identity"
fi

echo "Results: $PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]