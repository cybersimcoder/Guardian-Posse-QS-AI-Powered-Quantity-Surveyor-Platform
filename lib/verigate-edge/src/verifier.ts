import {
  CONTRACT_VERSION,
  hashInput,
  digestReceipt,
  type AttestationReceipt,
  type CheckResult,
  type PayloadEnvelope,
  type UnsignedReceipt,
  type Verdict,
} from "@workspace/verigate-contract";
import { DEFAULT_CONFIG, type VerifierConfig } from "./registry.js";
import { runChecks } from "./checks.js";

let receiptCounter = 0;

function deriveVerdict(checks: CheckResult[]): Verdict {
  const failed = checks.filter((c) => !c.passed);
  if (failed.some((c) => c.severity === "hard")) return "rejected";
  if (failed.some((c) => c.severity === "soft")) return "caveated";
  return "verified";
}

function deriveConfidence(
  checks: CheckResult[],
  verdict: Verdict,
  cfg: VerifierConfig,
): number {
  const p = cfg.confidence;
  let trust = 100;
  for (const c of checks) {
    if (c.passed) continue;
    if (c.severity === "hard") trust -= p.hardPenalty;
    else if (c.severity === "soft") trust -= p.softPenalty;
    else trust -= p.infoPenalty;
  }
  trust = Math.max(0, Math.min(100, trust));
  if (verdict === "rejected") return Math.min(trust, p.rejectedCap);
  if (verdict === "caveated") {
    return Math.max(p.caveatedFloor, Math.min(trust, p.caveatedCap));
  }
  return trust;
}

export interface EdgeTiming {
  /** Measured hot-path latency in microseconds. */
  totalMicros: number;
  /** Configured fast-path budget in microseconds. */
  budgetMicros: number;
  /** Whether the measured latency stayed within budget on this host. */
  withinBudget: boolean;
}

export interface VerifyResult {
  receipt: AttestationReceipt;
  /** Latency-tiering telemetry for the deterministic fast path. */
  timing: EdgeTiming;
}

/**
 * A configured edge verifier. Holds the local config once; `verify` is a pure,
 * synchronous hot-path call that returns a digest-stamped attestation receipt.
 */
export class EdgeVerifier {
  constructor(private readonly cfg: VerifierConfig = DEFAULT_CONFIG) {}

  verify(env: PayloadEnvelope): VerifyResult {
    const start = performance.now();

    const checks = runChecks(env, this.cfg);
    const verdict = deriveVerdict(checks);
    const confidence = deriveConfidence(checks, verdict, this.cfg);
    const inputHash = hashInput(env);
    const latencyMicros = Math.round((performance.now() - start) * 1000);

    const body: UnsignedReceipt = {
      receiptId: `rcpt-${Date.now().toString(36)}-${(receiptCounter++).toString(36)}`,
      contractVersion: CONTRACT_VERSION,
      inputHash,
      codebookVersion: env.codebook.version,
      checksRun: checks,
      verdict,
      confidence,
      latencyMicros,
      issuedAt: new Date().toISOString(),
    };

    const receipt: AttestationReceipt = {
      ...body,
      digest: digestReceipt(body),
    };

    const budgetMicros = this.cfg.fastPathBudgetMicros;
    return {
      receipt,
      timing: {
        totalMicros: latencyMicros,
        budgetMicros,
        withinBudget: latencyMicros <= budgetMicros,
      },
    };
  }
}

/** Convenience: verify a single envelope with the default or a custom config. */
export function verifyPayload(
  env: PayloadEnvelope,
  cfg?: VerifierConfig,
): VerifyResult {
  return new EdgeVerifier(cfg).verify(env);
}
