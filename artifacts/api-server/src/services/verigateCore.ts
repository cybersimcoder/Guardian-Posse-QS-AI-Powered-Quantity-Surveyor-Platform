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
 * TRUST MODEL: the core does NOT trust the uplinked receipt. When a payload is
 * supplied it RE-DERIVES the ground truth by re-running the edge verifier here,
 * and judges the re-derived checks — not the receipt's self-reported ones. A
 * forged receipt (e.g. flipped to "verified" with all checks faked) is caught
 * because the independent re-derivation disagrees.
 *
 * A payload is REQUIRED for every deep-check. Without it the ground truth cannot
 * be re-derived, so the core NEVER falls back to the receipt's self-reported
 * verdict/checks (those are forgeable, and the digest is non-keyed). A
 * payload-less uplink fails closed to "rejected".
 *
 * HONESTY NOTE: in this prototype the agents are DETERMINISTIC HEURISTICS over
 * the re-derived checks — NOT LLM-grounded. Re-grounding consensus in real
 * decoded-telemetry models is the Leap C research, not something this prototype
 * claims to have done. The receipt `digest` is a non-keyed checksum (tamper-
 * evidence, not authentication); authenticity via per-node signing is future
 * work. Nothing here fabricates a result; every verdict is derived from inputs.
 */
import { createHash } from "node:crypto";
import {
  canonicalize,
  type AgentVerdict,
  type CheckResult,
  type DeepCheckResult,
  type UplinkMessage,
  type Verdict,
} from "@workspace/verigate-contract";
import { EdgeVerifier } from "@workspace/verigate-edge";

// Same canonical preimage and SHA-256 protocol as the portable contract, using
// Node's native implementation. No verdict, authentication or policy shortcuts.
const nativeSha256 = (canonical: string) =>
  createHash("sha256").update(canonical, "utf8").digest("hex");
const coreVerifier = new EdgeVerifier(undefined, nativeSha256);
function verifyReceiptDigest(receipt: UplinkMessage["receipt"]): boolean {
  const { digest, ...body } = receipt;
  return nativeSha256(canonicalize(body)) === digest;
}

const VERDICT_RANK: Record<Verdict, number> = {
  verified: 0,
  caveated: 1,
  rejected: 2,
};

function worst(a: Verdict, b: Verdict): Verdict {
  return VERDICT_RANK[a] >= VERDICT_RANK[b] ? a : b;
}

/**
 * Independently re-derive the edge verdict from the payload. This is the core's
 * source of truth; the uplinked receipt is only cross-checked against it.
 */
interface Authoritative {
  checks: CheckResult[];
  verdict: Verdict;
  inputHash: string;
  reDerived: boolean;
}

function deriveTruth(msg: UplinkMessage): Authoritative {
  if (msg.payload) {
    const fresh = coreVerifier.verify(msg.payload).receipt;
    return {
      checks: fresh.checksRun,
      verdict: fresh.verdict,
      inputHash: fresh.inputHash,
      reDerived: true,
    };
  }
  // No payload: ground truth cannot be re-derived, so we trust NOTHING in the
  // receipt for the verdict. Base verdict fails closed to "rejected" and the
  // check set is empty (the receipt's self-reported checks are forgeable and are
  // never used as truth). The receipt inputHash is kept only for display.
  return {
    checks: [],
    verdict: "rejected",
    inputHash: msg.receipt.inputHash,
    reDerived: false,
  };
}

/**
 * Agent 1 — integrity auditor: receipt digest, payload availability, and
 * agreement between the uplinked receipt and the independent re-derivation.
 */
function integrityAuditor(msg: UplinkMessage, truth: Authoritative): AgentVerdict {
  const digestOk = verifyReceiptDigest(msg.receipt);

  if (!msg.payload) {
    return {
      agentId: "integrity-auditor",
      role: "receipt digest, payload availability & re-derivation agreement",
      passed: false,
      confidence: 4,
      rationale: `"${msg.reason}" uplink without payload — ground truth cannot be re-derived; failing closed (receipt self-report is never trusted for the verdict)`,
    };
  }

  if (truth.reDerived) {
    const hashOk = msg.receipt.inputHash === truth.inputHash;
    const verdictOk = msg.receipt.verdict === truth.verdict;
    const checksOk =
      canonicalize(msg.receipt.checksRun) === canonicalize(truth.checks);
    const agrees = hashOk && verdictOk && checksOk;
    const passed = digestOk && agrees;
    let rationale: string;
    if (!digestOk) rationale = "receipt digest mismatch — tampered in transit";
    else if (agrees) rationale = "digest valid and receipt agrees with independent re-derivation";
    else {
      const diffs: string[] = [];
      if (!hashOk) diffs.push("input hash");
      if (!verdictOk) diffs.push(`verdict (claims ${msg.receipt.verdict}, re-derived ${truth.verdict})`);
      if (!checksOk) diffs.push("checks");
      rationale = `receipt disagrees with independent re-derivation (forged/stale): ${diffs.join(", ")}`;
    }
    return {
      agentId: "integrity-auditor",
      role: "receipt digest, payload availability & re-derivation agreement",
      passed,
      confidence: passed ? 96 : 5,
      rationale,
    };
  }

  // Unreachable: a payload is present (handled above) yet truth was not
  // re-derived. Fail closed rather than trust anything.
  return {
    agentId: "integrity-auditor",
    role: "receipt digest, payload availability & re-derivation agreement",
    passed: false,
    confidence: 4,
    rationale: "ground truth not re-derived; failing closed",
  };
}

/** Agent 2 — drift auditor: re-weighs soft/drift signals in the re-derived checks. */
function driftAuditor(truth: Authoritative): AgentVerdict {
  const drift = truth.checks.filter(
    (c) =>
      !c.passed &&
      (c.checkId.startsWith("drift") ||
        c.checkId.startsWith("codebook") ||
        c.checkId.startsWith("consistency")),
  );
  const passed = drift.length === 0;
  return {
    agentId: "drift-auditor",
    role: "codebook drift / version & cross-field consistency",
    passed,
    confidence: passed ? 90 : 55,
    rationale: passed
      ? "no codebook-drift or cross-field consistency anomalies in the re-derived checks"
      : `drift / consistency signals: ${drift.map((c) => c.checkId).join(", ")}`,
  };
}

/** Agent 3 — injection adversary: argues the payload was adversarially injected. */
function injectionAdversary(truth: Authoritative): AgentVerdict {
  const hard = truth.checks.filter((c) => !c.passed && c.severity === "hard");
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

/**
 * Agent 4 — codeword auditor: reports the re-derived Codeword Round-Trip
 * Attestation (CRTA) result. The keyed `codeword.roundtrip` check is a real
 * authentication of the codeword↔codebook binding (HMAC, unlike the non-keyed
 * receipt digest). The deterministic verdict already gates on a hard mismatch
 * via the re-derived truth; this agent surfaces it in the consensus.
 */
function codewordAuditor(truth: Authoritative): AgentVerdict {
  const cw = truth.checks.find((c) => c.checkId.startsWith("codeword"));
  if (!cw || cw.checkId === "codeword.noattestation") {
    return {
      agentId: "codeword-auditor",
      role: "codeword round-trip attestation (CRTA)",
      passed: true,
      confidence: 70,
      rationale:
        "no codeword attestation present; CRTA not applicable to this payload (binding not independently authenticated)",
    };
  }
  const passed = cw.passed;
  const isHard = cw.checkId === "codeword.roundtrip" && !passed;
  return {
    agentId: "codeword-auditor",
    role: "codeword round-trip attestation (CRTA)",
    passed,
    confidence: passed ? 94 : isHard ? 6 : 40,
    rationale: passed
      ? "codeword round-trip tag re-derived and authenticated under the shared key (codeword↔codebook binding intact)"
      : isHard
        ? `codeword round-trip tag mismatch — ${cw.detail ?? "binding broken (substituted/drifted codebook or tampered codeword)"}`
        : `codeword attestation present but unverifiable — ${cw.detail ?? cw.checkId}`,
  };
}

/**
 * Agent 5 — codec sovereignty auditor (FAM-NCA, GP-#1682).
 *
 * Reads the `codec_sovereignty` check result from the re-derived checks and
 * surfaces the NCASD-CR verification as a named consensus vote. When NCASD-CR
 * is present and well-formed the VeriGate edge has already confirmed the full
 * GP Codec Sovereignty Stack (CBSSD-CR → CWESD-CR → NCAGF-CR → NCASD-CR) is
 * embedded in the stream header; this agent reports that result so the core
 * consensus layer can weight it alongside the other integrity checks.
 *
 * Three outcomes:
 *   verified  — NCASD-CR present + well-formed → passed, confidence 92
 *   absent    — stream pre-dates FAM-NCA or non-sovereign encoder → passed,
 *               confidence 72 (no information, not a failure)
 *   malformed — NCASD-CR present but invalid → failed, confidence 30
 */
function codecSovereigntyAuditor(truth: Authoritative): AgentVerdict {
  const check = truth.checks.find((c) => c.checkId.startsWith("codec_sovereignty"));
  if (!check || check.checkId === "codec_sovereignty.absent") {
    return {
      agentId: "codec-sovereignty-auditor",
      role: "Nucleus Codec Sovereignty Declaration (NCASD-CR, FAM-NCA GP-#1682)",
      passed: true,
      confidence: 72,
      rationale:
        "no NCASD-CR in stream header — stream is not NCA-attested; Nucleus Codec Sovereignty Stack not verified (pre-FAM-NCA stream or non-sovereign encoder); not a failure",
    };
  }
  const passed = check.passed;
  return {
    agentId: "codec-sovereignty-auditor",
    role: "Nucleus Codec Sovereignty Declaration (NCASD-CR, FAM-NCA GP-#1682)",
    passed,
    confidence: passed ? 92 : 30,
    rationale: passed
      ? "NCASD-CR present and well-formed — full GP Codec Sovereignty Stack confirmed in stream header (CBSSD-CR → CWESD-CR → NCAGF-CR → NCASD-CR); chain integrity verified by NCA attest route"
      : `NCASD-CR malformed — governance chain suspect; ${check.detail ?? check.checkId}`,
  };
}

/** Agent 6 — provenance & confidence: assembles the trail, proposes confidence. */
function provenanceConfidence(
  truth: Authoritative,
  peers: AgentVerdict[],
): AgentVerdict {
  const peerMean =
    peers.reduce((acc, a) => acc + a.confidence, 0) / Math.max(1, peers.length);
  const allPeersPass = peers.every((a) => a.passed);
  return {
    agentId: "provenance-confidence",
    role: "audit-trail assembly & confidence proposal",
    passed: allPeersPass,
    confidence: Math.round(peerMean),
    rationale: `peer mean ${peerMean.toFixed(0)}; re-derived verdict ${truth.verdict}; ${
      allPeersPass ? "all agents concur" : "at least one agent dissents"
    }`,
  };
}

/**
 * Deterministic reconciliation. The agents propose; this layer decides, and the
 * AI cannot override it: any hard integrity/adversarial failure forces rejected,
 * and confidence is capped on any dissent. The base verdict is the RE-DERIVED
 * truth, never the receipt's claim.
 */
function reconcile(
  truthVerdict: Verdict,
  agents: AgentVerdict[],
): { verdict: Verdict; confidence: number } {
  const integrity = agents.find((a) => a.agentId === "integrity-auditor");
  const adversary = agents.find((a) => a.agentId === "injection-adversary");

  let verdict: Verdict = truthVerdict;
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

function runAgents(msg: UplinkMessage, truth: Authoritative): AgentVerdict[] {
  const integrity = integrityAuditor(msg, truth);
  const drift = driftAuditor(truth);
  const adversary = injectionAdversary(truth);
  const codeword = codewordAuditor(truth);
  const codecSov = codecSovereigntyAuditor(truth);
  const provenance = provenanceConfidence(truth, [
    integrity,
    drift,
    adversary,
    codeword,
    codecSov,
  ]);
  return [integrity, drift, adversary, codeword, codecSov, provenance];
}

export function deepCheck(msg: UplinkMessage): DeepCheckResult {
  const truth = deriveTruth(msg);
  const agents = runAgents(msg, truth);
  const { verdict, confidence } = reconcile(truth.verdict, agents);

  // Replay stability: the pipeline is deterministic, so a second pass under
  // identical inputs must reproduce the verdict and confidence exactly.
  const replayTruth = deriveTruth(msg);
  const replay = reconcile(replayTruth.verdict, runAgents(msg, replayTruth));
  const stable = replay.verdict === verdict && replay.confidence === confidence;

  return {
    receiptId: msg.receipt.receiptId,
    agents,
    reconciledVerdict: verdict,
    calibratedConfidence: calibrate(confidence),
    stable,
    notes:
      (truth.reDerived
        ? "Verdict re-derived independently from the payload (receipt not trusted). "
        : "No payload supplied; ground truth could not be re-derived, so this failed closed to rejected (receipt self-report is never trusted). ") +
      "Agents are deterministic heuristics, not LLM-grounded; calibration is an honest pass-through (no fitted golden set).",
  };
}
