/**
 * verigate-core — deferred multi-agent consensus deep-check.
 *
 * The edge tier renders the fast, deterministic, hot-path verdict. This core
 * tier runs OFF the hot path on sampled/flagged payloads and re-examines them
 * with independent agents, a deterministic reconciliation layer, a calibration
 * pass, and a replay-stability check. It mirrors the kojie.works verification
 * pattern (independent agents → reconciliation that caps confidence on failure
 * → calibrated confidence → replay stability).
 *
 * HONESTY NOTE: in this prototype the agents are DETERMINISTIC HEURISTICS over
 * the receipt and (when present) the payload — NOT LLM-grounded. Re-grounding
 * the consensus in real decoded-telemetry models is the Leap C research, not
 * something this prototype claims to have done. Nothing here fabricates a
 * result; every verdict is derived from the inputs.
 */
import {
  verifyReceiptSignature,
  hashInput,
  type AgentVerdict,
  type DeepCheckResult,
  type UplinkMessage,
  type Verdict,
} from "@workspace/verigate-contract";

const VERDICT_RANK: Record<Verdict, number> = {
  verified: 0,
  caveated: 1,
  rejected: 2,
};

function worst(a: Verdict, b: Verdict): Verdict {
  return VERDICT_RANK[a] >= VERDICT_RANK[b] ? a : b;
}

/** Agent 1 — integrity auditor: receipt signature + input-hash consistency. */
function integrityAuditor(msg: UplinkMessage): AgentVerdict {
  const sigOk = verifyReceiptSignature(msg.receipt);
  let hashOk = true;
  if (msg.payload) {
    hashOk = hashInput(msg.payload) === msg.receipt.inputHash;
  }
  const passed = sigOk && hashOk;
  return {
    agentId: "integrity-auditor",
    role: "receipt signature & input-hash integrity",
    passed,
    confidence: passed ? 96 : 5,
    rationale: passed
      ? "signature valid" + (msg.payload ? " and input hash matches payload" : " (payload not supplied; hash not re-derivable)")
      : `integrity failure: ${!sigOk ? "signature mismatch" : "input-hash mismatch with supplied payload"}`,
  };
}

/** Agent 2 — drift auditor: re-weighs soft/drift signals in the receipt. */
function driftAuditor(msg: UplinkMessage): AgentVerdict {
  const drift = msg.receipt.checksRun.filter(
    (c) => !c.passed && (c.checkId.startsWith("drift") || c.checkId.startsWith("codebook")),
  );
  const passed = drift.length === 0;
  return {
    agentId: "drift-auditor",
    role: "codebook drift / version consistency",
    passed,
    confidence: passed ? 90 : 55,
    rationale: passed
      ? "no codebook/drift anomalies in the edge checks"
      : `drift signals: ${drift.map((c) => c.checkId).join(", ")}`,
  };
}

/** Agent 3 — injection adversary: argues the payload was adversarially injected. */
function injectionAdversary(msg: UplinkMessage): AgentVerdict {
  const hard = msg.receipt.checksRun.filter(
    (c) => !c.passed && c.severity === "hard",
  );
  const corruption = hard.find((c) => c.checkId.startsWith("corruption"));
  const range = hard.find((c) => c.checkId.startsWith("range"));
  const passed = hard.length === 0;
  let rationale = "no hard integrity or range violations to exploit";
  if (!passed) {
    const reasons: string[] = [];
    if (corruption) reasons.push("checksum mismatch consistent with tampering");
    if (range) reasons.push("impossible value consistent with codeword injection");
    if (reasons.length === 0) reasons.push(hard.map((c) => c.checkId).join(", "));
    rationale = `adversarial signals: ${reasons.join("; ")}`;
  }
  return {
    agentId: "injection-adversary",
    role: "adversarial mismatch / codeword injection",
    passed,
    confidence: passed ? 88 : 8,
    rationale,
  };
}

/** Agent 4 — provenance & confidence: assembles the trail, proposes confidence. */
function provenanceConfidence(msg: UplinkMessage, peers: AgentVerdict[]): AgentVerdict {
  const peerMean =
    peers.reduce((acc, a) => acc + a.confidence, 0) / Math.max(1, peers.length);
  const allPeersPass = peers.every((a) => a.passed);
  return {
    agentId: "provenance-confidence",
    role: "audit-trail assembly & confidence proposal",
    passed: allPeersPass,
    confidence: Math.round(Math.min(peerMean, msg.receipt.confidence)),
    rationale: `peer mean ${peerMean.toFixed(0)}, edge-reported ${msg.receipt.confidence}; ${
      allPeersPass ? "all agents concur" : "at least one agent dissents"
    }`,
  };
}

/**
 * Deterministic reconciliation. The agents propose; this layer decides, and the
 * AI cannot override it: any hard integrity/adversarial failure forces rejected,
 * and confidence is capped on any dissent.
 */
function reconcile(
  edgeVerdict: Verdict,
  agents: AgentVerdict[],
): { verdict: Verdict; confidence: number } {
  const integrity = agents.find((a) => a.agentId === "integrity-auditor");
  const adversary = agents.find((a) => a.agentId === "injection-adversary");

  let verdict: Verdict = edgeVerdict;
  if (integrity && !integrity.passed) verdict = "rejected";
  if (adversary && !adversary.passed) verdict = "rejected";
  if (verdict !== "rejected" && agents.some((a) => !a.passed)) {
    verdict = worst(verdict, "caveated");
  }

  const meanConf =
    agents.reduce((acc, a) => acc + a.confidence, 0) / Math.max(1, agents.length);
  let confidence = meanConf;
  if (verdict === "rejected") confidence = Math.min(confidence, 20);
  else if (verdict === "caveated") confidence = Math.min(confidence, 78);

  return { verdict, confidence: Math.round(Math.max(0, Math.min(100, confidence))) };
}

/**
 * Calibration pass. No fitted calibration data exists in this prototype, so this
 * is an HONEST pass-through (calibrated == reconciled). When a golden eval set is
 * fitted, this is where Platt scaling would map the score to true probability.
 */
function calibrate(reconciledConfidence: number): number {
  return reconciledConfidence;
}

function runAgents(msg: UplinkMessage): AgentVerdict[] {
  const integrity = integrityAuditor(msg);
  const drift = driftAuditor(msg);
  const adversary = injectionAdversary(msg);
  const provenance = provenanceConfidence(msg, [integrity, drift, adversary]);
  return [integrity, drift, adversary, provenance];
}

export function deepCheck(msg: UplinkMessage): DeepCheckResult {
  const agents = runAgents(msg);
  const { verdict, confidence } = reconcile(msg.receipt.verdict, agents);

  // Replay stability: the agents are deterministic, so a second pass under
  // identical inputs must reproduce the verdict and confidence exactly.
  const replayAgents = runAgents(msg);
  const replay = reconcile(msg.receipt.verdict, replayAgents);
  const stable =
    replay.verdict === verdict && replay.confidence === confidence;

  return {
    receiptId: msg.receipt.receiptId,
    agents,
    reconciledVerdict: verdict,
    calibratedConfidence: calibrate(confidence),
    stable,
    notes:
      "Prototype: agents are deterministic heuristics over the receipt/payload, not LLM-grounded; calibration is an honest pass-through (no fitted golden set).",
  };
}
