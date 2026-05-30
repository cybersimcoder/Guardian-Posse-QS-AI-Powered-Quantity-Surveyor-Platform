/**
 * verigate end-to-end smoke test.
 *
 * Drives synthetic scenarios through the edge verifier, uplinks each to the core
 * deep-check route, and asserts: clean→verified, drifted→caveated,
 * corrupted/injected→rejected, runs are stored, AND a forged receipt (verdict
 * flipped to "verified" with payload that says otherwise) is REJECTED by the
 * core's independent re-derivation.
 *
 * Run from inside lib/verigate-edge:  pnpm exec tsx smoke.ts
 */
import {
  verifyPayload,
  makeTrack,
  SCENARIOS,
  type ScenarioKind,
} from "./src/index.js";
import { digestReceipt } from "@workspace/verigate-contract";
import type { AttestationReceipt, UplinkMessage } from "@workspace/verigate-contract";

const BASE = "http://localhost:8080/api/verigate";

async function deepCheck(msg: UplinkMessage) {
  const res = await fetch(`${BASE}/deep-check`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(msg),
  });
  if (!res.ok) throw new Error(`deep-check ${res.status}: ${await res.text()}`);
  return res.json() as Promise<{ reconciledVerdict: string; calibratedConfidence: number; stable: boolean; notes: string }>;
}

function reasonFor(v: string): "rejected" | "flagged" | "sampled" {
  if (v === "rejected") return "rejected";
  if (v === "caveated") return "flagged";
  return "sampled";
}

let failures = 0;
function check(label: string, cond: boolean, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

async function main() {
  for (const scenario of SCENARIOS as readonly ScenarioKind[]) {
    const payload = makeTrack(scenario);
    const { receipt } = verifyPayload(payload);
    const msg: UplinkMessage = {
      receipt,
      payload,
      reason: reasonFor(receipt.verdict),
      uplinkedAt: new Date().toISOString(),
    };
    const dc = await deepCheck(msg);
    console.log(
      `  ${scenario.padEnd(10)} edge=${receipt.verdict.padEnd(8)} core=${dc.reconciledVerdict.padEnd(8)} conf=${dc.calibratedConfidence} stable=${dc.stable}`,
    );
    if (scenario === "clean") check("clean → verified", dc.reconciledVerdict === "verified", dc.reconciledVerdict);
    if (scenario === "drifted") check("drifted → caveated", dc.reconciledVerdict === "caveated", dc.reconciledVerdict);
    if (scenario === "corrupted") check("corrupted → rejected", dc.reconciledVerdict === "rejected", dc.reconciledVerdict);
    if (scenario === "injected") check("injected → rejected", dc.reconciledVerdict === "rejected", dc.reconciledVerdict);
    check(`${scenario} stable`, dc.stable);
  }

  // Adversarial: forge a receipt that claims "verified" with no failed checks,
  // but attach a corrupted payload. The core re-derives from the payload and
  // must REJECT despite the receipt's lie.
  const badPayload = makeTrack("corrupted");
  const honest = verifyPayload(badPayload).receipt;
  const { digest: _drop, ...honestBody } = honest;
  const forgedBody = {
    ...honestBody,
    checksRun: [], // lie: no checks failed
    verdict: "verified" as const,
    confidence: 99,
  };
  // Re-digest so the cheap checksum still "passes" — proving the digest alone
  // is not a real guarantee; only re-derivation catches this.
  const forged: AttestationReceipt = { ...forgedBody, digest: digestReceipt(forgedBody) };
  const forgedMsg: UplinkMessage = {
    receipt: forged,
    payload: badPayload,
    reason: "sampled",
    uplinkedAt: new Date().toISOString(),
  };
  const forgedResult = await deepCheck(forgedMsg);
  console.log(
    `  forged     claim=verified core=${forgedResult.reconciledVerdict} conf=${forgedResult.calibratedConfidence}`,
  );
  check("forged receipt → rejected", forgedResult.reconciledVerdict === "rejected", forgedResult.reconciledVerdict);

  // rejected/flagged uplink WITHOUT payload must fail closed.
  const noPayloadMsg: UplinkMessage = {
    receipt: honest,
    reason: "rejected",
    uplinkedAt: new Date().toISOString(),
  };
  const noPayloadResult = await deepCheck(noPayloadMsg);
  check("rejected uplink w/o payload → rejected", noPayloadResult.reconciledVerdict === "rejected", noPayloadResult.reconciledVerdict);

  // runs are stored
  const listed = await (await fetch(`${BASE}/runs?limit=5`)).json();
  check("runs stored", Array.isArray(listed.runs) && listed.runs.length > 0, `total=${listed.total}`);

  console.log(failures === 0 ? "\nALL SMOKE CHECKS PASSED" : `\n${failures} SMOKE CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
