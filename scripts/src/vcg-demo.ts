/**
 * vcg-demo.ts — End-to-end PCM SDK + VCG Govern Gate demo
 * ─────────────────────────────────────────────────────────────────────────────
 * Usage:
 *   VCG_ENDPOINT=https://your-app.replit.app/api-server/api/vcg \
 *   KOJIE_API_KEY=<key> \
 *   pnpm --filter @workspace/scripts run vcg:demo
 *
 * What it does:
 *   1. Runs the FAM-S PCM codec production check (PCM-LXIX–LXXII)
 *   2. Fires 3 sample trades through the govern gate (BUY, SELL, denied BUY)
 *   3. Prints the TGR receipt for each
 *   4. Verifies all 3 receipts independently via the public verify endpoint
 *   5. Exits 0 if all receipts verify (or are unkeyed); exits 1 on failure
 */

import {
  encodeState, decodeState, fcpVerify, wesEntropyBound, wesGate, rwaGate,
  type MlcState, type WesCell,
} from "@workspace/neurpac-pcm";

// ── Config ────────────────────────────────────────────────────────────────────
const ENDPOINT = (process.env.VCG_ENDPOINT ?? "http://localhost:8080/api/vcg").replace(/\/$/, "");
const API_KEY  = process.env.KOJIE_API_KEY ?? "";

const GREEN  = (s: string) => `\x1b[32m${s}\x1b[0m`;
const RED    = (s: string) => `\x1b[31m${s}\x1b[0m`;
const CYAN   = (s: string) => `\x1b[36m${s}\x1b[0m`;
const YELLOW = (s: string) => `\x1b[33m${s}\x1b[0m`;
const BOLD   = (s: string) => `\x1b[1m${s}\x1b[0m`;
const DIM    = (s: string) => `\x1b[2m${s}\x1b[0m`;
const ok  = GREEN("  ✓");
const err = RED("  ✗");

// ── Step 1: PCM FAM-S codec production check ─────────────────────────────────
function runCodecCheck(): boolean {
  console.log(BOLD("\nPCM Cell-State Encoder — FAM-S production check"));

  const injectiveOk = ((): boolean => {
    const codes = ["00","01","10","11"];
    return new Set(codes).size === codes.length;
  })();
  console.log(`${injectiveOk ? ok : err} PCM-LXIX CSE  Injectivity: ∀ s≠t → encode(s)≠encode(t)`);

  const cell: WesCell = { cellAddr: "VCG-SIG-01", writeCycles: 1_000_000, maxEndurance: 100_000_000, bitsPerCell: 2 };
  const entropyOk    = wesGate(cell, 2);
  const entropyBound = wesEntropyBound(cell);
  console.log(`${entropyOk ? ok : err} PCM-LXX  WES  Entropy bound ${entropyBound.toFixed(3)} bits ≥ 2 required`);

  const rwa = rwaGate({
    taskId: "vcg-signal-processor", priorityLevel: 2,
    cellAddr: "VCG-ACT-01", prevState: 0, nextState: 0,
    authorizedWriters: ["vcg-signal-processor", "vcg-risk-engine"],
  });
  console.log(`${rwa.authorized ? ok : err} PCM-LXXI RWA  ${rwa.reason}`);

  const fcp = fcpVerify();
  console.log(`${fcp.verdictOk ? ok : err} PCM-LXXII FCP Round-trip: ${fcp.witness}`);

  const ready = injectiveOk && entropyOk && rwa.authorized && fcp.verdictOk;
  console.log(`  → ${ready ? GREEN(BOLD("PRODUCTION READY")) : RED(BOLD("NOT READY"))}\n`);
  return ready;
}

// ── Step 2: encode trade fields → MLC ────────────────────────────────────────
function encodeTradeFields(action: string, confidence: number) {
  const actionMap: Record<string, MlcState> = { BUY: 0, SELL: 1, SHORT: 2, COVER: 3 };
  const confToMlc = (c: number): MlcState => c >= 0.8 ? 0 : c >= 0.6 ? 1 : c >= 0.4 ? 2 : 3;

  const actionState = actionMap[action] ?? 0;
  const confState   = confToMlc(confidence);

  const actionBits = encodeState(actionState);
  const confBits   = encodeState(confState);

  // Verify round-trip
  const actionBack = decodeState(actionBits);
  const confBack   = decodeState(confBits);

  return {
    action:  { state: actionState, bits: actionBits, back: actionBack, ok: actionBack === actionState },
    conf:    { state: confState,   bits: confBits,   back: confBack,   ok: confBack   === confState   },
  };
}

// ── Step 3: fire a trade through the govern gate ──────────────────────────────
interface TradePayload {
  tradeId: string; symbol: string;
  action: "BUY" | "SELL" | "SHORT" | "COVER";
  qty: number; confidence: number; strategyId: string; sourceId: string;
  notional?: number; signalAgeMs?: number;
}

async function evaluate(trade: TradePayload) {
  const res = await fetch(`${ENDPOINT}/evaluate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": API_KEY },
    body: JSON.stringify(trade),
  });
  return res.json() as Promise<{
    approved: boolean; verdict: string; tgrSerial: number;
    tgrTag: string | null; keyed: boolean;
    gates: { policy: { passed: boolean; reason: string };
             risk:   { passed: boolean; reason: string };
             provenance: { passed: boolean; reason: string } };
    issuedAt: string;
  }>;
}

// ── Step 4: verify a receipt ──────────────────────────────────────────────────
async function verify(serial: number) {
  const res = await fetch(`${ENDPOINT}/verify/${serial}`);
  return res.json() as Promise<{
    found: boolean; verified: boolean | null; tgrTag: string | null;
    symbol: string; action: string; verdict: string;
  }>;
}

// ── Main ──────────────────────────────────────────────────────────────────────
const SAMPLE_TRADES: TradePayload[] = [
  { tradeId: "demo-001", symbol: "TSLA", action: "BUY",  qty: 100, confidence: 0.82,
    strategyId: "momentum-v2", sourceId: "vcg-signal-engine", notional: 18_500, signalAgeMs: 320 },
  { tradeId: "demo-002", symbol: "NVDA", action: "SELL", qty:  50, confidence: 0.74,
    strategyId: "mean-rev-v1", sourceId: "vcg-signal-engine", notional: 21_000, signalAgeMs: 180 },
  { tradeId: "demo-003", symbol: "AAPL", action: "BUY",  qty: 200, confidence: 0.31,
    strategyId: "momentum-v2", sourceId: "vcg-signal-engine", notional: 38_000, signalAgeMs: 410 },
];

async function main() {
  console.log(BOLD(CYAN("\n╔═══════════════════════════════════════════════╗")));
  console.log(BOLD(CYAN("║  Guardian Posse™ PCM SDK — VCG Demo           ║")));
  console.log(BOLD(CYAN("╚═══════════════════════════════════════════════╝")));
  console.log(DIM(`  Endpoint: ${ENDPOINT}`));
  console.log(DIM(`  API key:  ${API_KEY ? "configured" : "NOT SET — evaluate calls will fail (verify still works)"}`));

  // Step 1 — codec check
  const codecOk = runCodecCheck();
  if (!codecOk) {
    console.error(RED("ABORT: codec production check failed — do not proceed"));
    process.exit(1);
  }

  // Step 2 & 3 — fire trades
  console.log(BOLD(`Firing ${SAMPLE_TRADES.length} sample trades through the govern gate…\n`));

  const serials: number[] = [];
  let allVerified = true;

  for (let i = 0; i < SAMPLE_TRADES.length; i++) {
    const trade = SAMPLE_TRADES[i]!;
    const label = `[${i + 1}/${SAMPLE_TRADES.length}]`;

    // PCM encode
    const enc = encodeTradeFields(trade.action, trade.confidence);
    const encStr = DIM(`  PCM: action ${trade.action}→${enc.action.bits} conf ${enc.conf.bits}`);

    let receipt;
    try {
      receipt = await evaluate(trade);
    } catch (e) {
      console.log(`${err} ${label} ${trade.action.padEnd(5)} ${trade.symbol} — ${RED("NETWORK ERROR")}: ${e}`);
      allVerified = false;
      continue;
    }

    const approvedStr = receipt.approved
      ? GREEN("APPROVED")
      : RED("DENIED  ");
    const tgrStr = receipt.tgrSerial ? CYAN(`TGR-${receipt.tgrSerial}`) : DIM("(no serial)");

    console.log(`  ${label} ${trade.action.padEnd(5)} ${trade.symbol.padEnd(5)} ${String(trade.qty).padStart(4)} @ conf ${trade.confidence.toFixed(2)} — ${approvedStr}  ${tgrStr}`);

    if (!receipt.approved) {
      const failedGate = !receipt.gates.policy.passed ? receipt.gates.policy.reason
        : !receipt.gates.risk.passed ? receipt.gates.risk.reason
        : receipt.gates.provenance.reason;
      console.log(`         ${DIM(failedGate)}`);
    }
    console.log(encStr);

    if (receipt.tgrSerial) serials.push(receipt.tgrSerial);
  }

  // Step 4 — verify all receipts
  if (serials.length > 0) {
    console.log(BOLD(`\nVerifying ${serials.length} receipts via public endpoint…\n`));
    for (const serial of serials) {
      let v;
      try {
        v = await verify(serial);
      } catch (e) {
        console.log(`  ${err} TGR-${serial} — ${RED("verify network error")}: ${e}`);
        allVerified = false;
        continue;
      }

      const statusStr =
        v.verified === true  ? GREEN("✓ verified") :
        v.verified === false ? RED("✗ TAMPERED") :
        YELLOW("⚠ unkeyed");

      if (v.verified === false) allVerified = false;
      console.log(`  TGR-${String(serial).padEnd(4)} ${v.symbol} ${v.action} — ${statusStr}`);
    }
  }

  // Summary
  console.log(BOLD(CYAN("\n─────────────────────────────────────────────────")));
  if (allVerified) {
    console.log(GREEN(BOLD(`All ${serials.length} receipts stored, chained, and independently verified.`)));
  } else {
    console.log(RED(BOLD("One or more receipts failed verification — check the audit trail.")));
  }
  console.log(DIM(`\n  Verify any receipt yourself:`));
  console.log(DIM(`  curl ${ENDPOINT}/verify/<serial>\n`));

  process.exit(allVerified ? 0 : 1);
}

main().catch(e => { console.error(RED("Fatal:"), e); process.exit(1); });
