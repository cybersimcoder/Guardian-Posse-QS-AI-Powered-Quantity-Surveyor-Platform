#!/usr/bin/env bash
# Fixture-only readiness gate for installed Packet Squirrel PCAP transfer.
# No hardware, packet capture, external target, installer execution, or secrets.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

for script in \
  "$SCRIPT_DIR/install-pentest-pi.sh" \
  "$SCRIPT_DIR/build-pentest-bundle.sh" \
  "$SCRIPT_DIR/test-install-pentest-pi.sh" \
  "$SCRIPT_DIR/pi2-evidence-upload.sh" \
  "$SCRIPT_DIR/test-pi2-evidence-upload.sh" \
  "$SCRIPT_DIR/test-packet-squirrel-readiness.sh" \
  "$ROOT/scripts/offline/loot-sync.sh" \
  "$ROOT/scripts/offline/test-loot-sync-squirrel.sh"; do
  bash -n "$script"
done
echo "PASS  installer, bundle, sync, and fixture shell syntax"

bash "$SCRIPT_DIR/test-install-pentest-pi.sh"
bash "$ROOT/scripts/offline/test-loot-sync-squirrel.sh"
bash "$SCRIPT_DIR/test-pi2-evidence-upload.sh"

BUNDLE_PLAN="$("$SCRIPT_DIR/build-pentest-bundle.sh" --dry-run)"
grep -Fq 'scripts/offline/loot-sync.sh' <<< "$BUNDLE_PLAN"
grep -Fq 'scripts/spiderclaw-pi/pi2-evidence-upload.sh' <<< "$BUNDLE_PLAN"
grep -Fq 'PACKET-SQUIRREL-ACCEPTANCE.md' <<< "$BUNDLE_PLAN"
echo "PASS  deployment bundle includes legacy sync, signed helper, and hardware checklist"

grep -Fq '**Hardware acceptance: NOT RUN.**' "$SCRIPT_DIR/PACKET-SQUIRREL-ACCEPTANCE.md"
grep -Fq 'sha256sum' "$SCRIPT_DIR/PACKET-SQUIRREL-ACCEPTANCE.md"
grep -Fq 'systemctl start gp-loot-sync.service' "$SCRIPT_DIR/PACKET-SQUIRREL-ACCEPTANCE.md"
grep -Fq 'approved passive campaign immutably bound' "$SCRIPT_DIR/PACKET-SQUIRREL-ACCEPTANCE.md"
echo "PASS  hardware checklist is explicit, operator-driven, and leaves physical acceptance NOT RUN"

echo
echo "Packet Squirrel installed-path readiness: PASS (software fixtures only)"
echo "Physical Packet Squirrel v1 acceptance: NOT RUN"