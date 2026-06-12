/**
 * VeriGate bridge demo — one command drives the whole chain:
 *
 *   1. EDGE   — generate synthetic telemetry, run the deterministic edge gate
 *               (lib/verigate-edge) and produce a digest-stamped receipt.
 *   2. UPLINK — POST the receipt to the core API (/verigate/receipts), which
 *               persists it and (when configured) relays it to the external
 *               Guardian Posse bridge.
 *   3. CORE   — POST the receipt + payload to /verigate/deep-check so the core
 *               independently RE-DERIVES the verdict (multi-agent consensus).
 *   4. BRIDGE — read /verigate/relay-status to show whether the external bridge
 *               is live or dormant (local-only).
 *
 * Honesty notes (kept deliberately visible in the output):
 *   • The receipt `digest` is a NON-KEYED SHA-256. It detects corruption in
 *     transit, NOT forgery — anyone can recompute it. Trust comes from the core
 *     re-deriving the verdict from the payload, not from the digest.
 *   • Telemetry here is SYNTHETIC (makeTrack), generated locally.
 *   • The Guardian Posse bridge is DORMANT until CROSS_PLATFORM_SSO_SECRET is
 *     set on the api-server AND the remote Fleet API accepts the relay. Until
 *     then every receipt is stored locally and the relay reports "local-only".
 *
 * Usage:
 *   pnpm --filter @workspace/verigate-bridge-demo demo            # all scenarios
 *   pnpm --filter @workspace/verigate-bridge-demo demo clean      # one scenario
 *   VERIGATE_CORE_URL=https://host/api demo                       # custom core
 */
import {
  makeTrack,
  verifyPayload,
  SCENARIOS,
  type ScenarioKind,
} from "@workspace/verigate-edge";
import type {
  AttestationReceipt,
  DeepCheckResult,
  PayloadEnvelope,
  UplinkReason,
} from "@workspace/verigate-contract";

// ── Core API location ─────────────────────────────────────────────────────────
// In this Replit container the workspace proxy forwards /api-server/api/* to the
// api-server artifact. Override with VERIGATE_CORE_URL to point at any core.
const CORE_URL = (
  process.env.VERIGATE_CORE_URL ??
  (process.env.REPLIT_DEV_DOMAIN
    ? `https://${process.env.REPLIT_DEV_DOMAIN}/api-server/api`
    : "http://localhost/api-server/api")
).replace(/\/+$/, "");

// ── Tiny TTY-aware formatting (no dependencies) ───────────────────────────────
const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (code: string, s: string) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);
const bold = (s: string) => c("1", s);
const dim = (s: string) => c("2", s);
const green = (s: string) => c("32", s);
const yellow = (s: string) => c("33", s);
const red = (s: string) => c("31", s);
const cyan = (s: string) => c("36", s);

function verdictColor(verdict: string): string {
  if (verdict === "verified") return green(verdict.toUpperCase());
  if (verdict === "caveated") return yellow(verdict.toUpperCase());
  return red(verdict.toUpperCase());
}

function rule(label = "") {
  const line = "─".repeat(Math.max(4, 64 - label.length));
  console.log(dim(`\n── ${label} ${line}`));
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${CORE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`POST ${path} → HTTP ${res.status}: ${text.slice(0, 300)}`);
  }
  return JSON.parse(text) as T;
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${CORE_URL}${path}`);
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`GET ${path} → HTTP ${res.status}: ${text.slice(0, 300)}`);
  }
  return JSON.parse(text) as T;
}

// Map an edge verdict to the reason we cite when uplinking for deep-check.
function uplinkReason(verdict: AttestationReceipt["verdict"]): UplinkReason {
  if (verdict === "rejected") return "rejected";
  if (verdict === "caveated") return "flagged";
  return "sampled";
}

interface ReceiptIngestResponse {
  ok: boolean;
  receiptId: string;
  relay: { relayed: boolean; status: string };
}

interface RelayStatus {
  platform: string;
  registered: boolean;
  online: boolean;
  mode: string;
  evidencePushed: number;
  evidenceFailed: number;
  lastEvidenceAt: string | null;
}

async function runScenario(kind: ScenarioKind): Promise<AttestationReceipt["verdict"]> {
  rule(`scenario: ${cyan(kind)}`);

  // 1 ── EDGE: synthesize telemetry and run the deterministic gate.
  const env: PayloadEnvelope = makeTrack(kind);
  const { receipt, timing } = verifyPayload(env);
  const failed = receipt.checksRun.filter((ch) => !ch.passed);

  console.log(`${bold("1. EDGE")}      verdict ${verdictColor(receipt.verdict)}  ` +
    `confidence ${receipt.confidence}  ` +
    `${timing.totalMicros}µs ${timing.withinBudget ? green("(in budget)") : red("(over budget)")}`);
  console.log(dim(`            inputHash ${receipt.inputHash.slice(0, 20)}…  digest ${receipt.digest.slice(0, 20)}…`));
  if (failed.length) {
    for (const ch of failed) {
      console.log(dim(`            ✗ [${ch.severity}] ${ch.checkId}${ch.detail ? `: ${ch.detail}` : ""}`));
    }
  } else {
    console.log(dim("            ✓ all checks passed"));
  }

  // 2 ── UPLINK: persist the receipt to the core ledger + (maybe) relay it.
  const ingest = await postJson<ReceiptIngestResponse>("/verigate/receipts", receipt);
  const relayLabel = ingest.relay.relayed
    ? green(`relayed to bridge (${ingest.relay.status})`)
    : yellow(`stored locally (${ingest.relay.status})`);
  console.log(`${bold("2. UPLINK")}    ledger ok=${ingest.ok}  receipt ${dim(ingest.receiptId)}  → ${relayLabel}`);

  // 3 ── CORE: independent re-derivation (does NOT trust the edge digest).
  const deep = await postJson<DeepCheckResult>("/verigate/deep-check", {
    receipt,
    reason: uplinkReason(receipt.verdict),
    payload: env,
  });
  const agree = deep.reconciledVerdict === receipt.verdict;
  console.log(`${bold("3. CORE")}      re-derived ${verdictColor(deep.reconciledVerdict)}  ` +
    `calibrated ${deep.calibratedConfidence}  ` +
    `${deep.stable ? green("stable") : yellow("unstable")}  ` +
    `${agree ? green("agrees with edge") : yellow("differs from edge")}`);
  console.log(dim(`            ${deep.agents.length} agents: ` +
    deep.agents.map((a) => `${a.role}=${a.passed ? "✓" : "✗"}(${a.confidence})`).join("  ")));
  if (deep.notes) console.log(dim(`            note: ${deep.notes}`));

  return receipt.verdict;
}

async function main() {
  const arg = process.argv[2];
  const kinds: ScenarioKind[] =
    arg && SCENARIOS.includes(arg as ScenarioKind)
      ? [arg as ScenarioKind]
      : SCENARIOS;

  console.log(bold("\nVeriGate bridge demo"));
  console.log(dim(`core: ${CORE_URL}`));
  console.log(dim(`scenarios: ${kinds.join(", ")}`));

  // Fail fast with a clear message if the core isn't reachable.
  let status: RelayStatus;
  try {
    status = await getJson<RelayStatus>("/verigate/relay-status");
  } catch (err: any) {
    console.error(red(`\nCannot reach the core API at ${CORE_URL}.`));
    console.error(red(`  ${err?.message ?? err}`));
    console.error(dim("\nIs the api-server running? Override the target with VERIGATE_CORE_URL."));
    process.exit(1);
  }

  const tally: Record<string, number> = {};
  for (const kind of kinds) {
    try {
      const v = await runScenario(kind);
      tally[v] = (tally[v] ?? 0) + 1;
    } catch (err: any) {
      console.error(red(`\nScenario "${kind}" failed: ${err?.message ?? err}`));
      process.exitCode = 1;
    }
  }

  // 4 ── BRIDGE: report the live external-bridge posture (re-read after pushes).
  rule("bridge status");
  const after = await getJson<RelayStatus>("/verigate/relay-status").catch(() => status);
  const live = after.registered;
  console.log(`${bold("4. BRIDGE")}    platform ${cyan(after.platform)}  ` +
    (live ? green("LIVE") : yellow("DORMANT (local-only)")));
  console.log(dim(`            mode: ${after.mode}`));
  console.log(dim(`            evidence pushed=${after.evidencePushed} failed=${after.evidenceFailed} lastAt=${after.lastEvidenceAt ?? "—"}`));
  if (!live) {
    console.log(dim("            → set CROSS_PLATFORM_SSO_SECRET on the api-server to attempt a live session."));
  }

  rule("summary");
  console.log(`verdicts: ${Object.entries(tally).map(([k, n]) => `${k}=${n}`).join("  ") || "none"}`);
  console.log(dim("digest = corruption-evidence, NOT authentication. Telemetry is synthetic. " +
    "The bridge is dormant until keyed + accepted by the remote platform.\n"));
}

main().catch((err) => {
  console.error(red(`\nUnexpected error: ${err?.message ?? err}`));
  process.exit(1);
});
