#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# The critical demonstration must remain runnable without a network client or
# hosted-model dependency. Static import checks supplement the isolated fixtures.
if grep -Eq 'from "node:(http|https|net|tls)"|fetch\(|https?://' "$ROOT/lib/gp-meza-critical-demo/index.mjs"; then
  echo "GP-MEZA critical demonstration contains a network dependency" >&2
  exit 1
fi

node "$ROOT/lib/gp-meza-critical-demo/index.mjs" --output "$TMP/one.json"
node "$ROOT/lib/gp-meza-critical-demo/index.mjs" --output "$TMP/two.json"
cmp "$TMP/one.json" "$TMP/two.json"

node --input-type=module - "$ROOT/lib/gp-meza-critical-demo/index.mjs" "$TMP/one.json" <<'NODE'
import fs from "node:fs";
const [modulePath, reportPath] = process.argv.slice(2);
const { verifyReport, verifyReceipt } = await import(`file://${modulePath}`);
const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
if (!report.passed || report.receipts.length !== 4 || !verifyReport(report)) process.exit(1);
if (!report.receipts.every(verifyReceipt)) process.exit(1);
const tampered = structuredClone(report);
tampered.receipts[0].decision = "EXECUTABLE_AFTER_TAMPER";
if (verifyReport(tampered) || verifyReceipt(tampered.receipts[0])) process.exit(1);
NODE

echo "PASS GP-MEZA critical offline demonstration tests"