#!/usr/bin/env bash
# Acceptance contract: FPE is static-but-not-operational without its declared API.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"; TMP="$(mktemp -d)"; trap 'chmod -R u+w "$TMP" 2>/dev/null || true; rm -rf "$TMP"' EXIT
CALC="$ROOT/scripts/offline/install-calculator-runtime.sh"; INSTALL="$ROOT/scripts/offline/install-forward-plan-engine.sh"
bash "$CALC" --root "$TMP/calculator" --skip-start --port 29987
CALCULATOR_ROOT="$TMP/calculator/current/public" CALCULATOR_PORT=29987 node "$TMP/calculator/current/runtime/server.mjs" >"$TMP/calc.log" 2>&1 & calc_pid=$!
for _ in $(seq 1 30); do curl -fsS http://127.0.0.1:29987/__gp/health >/dev/null 2>&1 && break; sleep .1; done
bash "$INSTALL" --root "$TMP/fpe" --skip-start --port 29990
bash "$INSTALL" --root "$TMP/fpe" --verify-install
FPE_ROOT="$TMP/fpe/current/public" FPE_PORT=29990 CALCULATOR_RUNTIME_URL=http://127.0.0.1:29987 node "$TMP/fpe/current/runtime/server.mjs" >"$TMP/fpe.log" 2>&1 & fpe_pid=$!
for _ in $(seq 1 30); do curl -fsS http://127.0.0.1:29990/__gp/health >/dev/null 2>&1 && break; sleep .1; done
curl -fsS http://127.0.0.1:29990/forward-plan-engine/ | grep -qi '<html' || { echo "FAIL FPE shell"; exit 1; }
curl -fsS http://127.0.0.1:29990/__gp/health | grep -q '"count":18' || { echo "FAIL calculator 18-item proof"; exit 1; }
[ "$(curl -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:29990/__gp/readiness)" = 503 ] || { echo "FAIL static-only readiness must be STAGED"; exit 1; }
kill "$fpe_pid" "$calc_pid"; wait "$fpe_pid" 2>/dev/null || true; wait "$calc_pid" 2>/dev/null || true
echo "PASS Forward Plan Engine installer acceptance"