import {
  CONTRACT_VERSION,
  canonicalize,
  hashInput,
  digestReceipt,
  type AttestationReceipt,
  type CheckResult,
  type PayloadEnvelope,
  type UnsignedReceipt,
  type Verdict,
} from "@workspace/verigate-contract";
import { DEFAULT_CONFIG, type VerifierConfig, type VtsPolicy } from "./registry.js";
import { runChecks } from "./checks.js";
import { computeVtsSensitivity, runOpm, standardProvedProperties } from "./opm.js";

let receiptCounter = 0;

function deriveVerdict(checks: CheckResult[]): Verdict {
  const failed = checks.filter((c) => !c.passed);
  if (failed.some((c) => c.severity === "hard")) return "rejected";
  if (failed.some((c) => c.severity === "soft")) return "caveated";
  return "verified";
}

/**
 * Map a single check to a reliability rᵢ ∈ [ε_hard, 1]:
 *   - failed HARD check  → ε_hard
 *   - failed SOFT check  → ε_soft   (ε_hard ≪ ε_soft)
 *   - passing check with a continuous margin m → ρ_floor + (1−ρ_floor)·m
 *   - passing structural/binary check (no margin) → 1 (identity)
 * A failed "info" check (which the verdict logic never produces) is treated
 * conservatively as ε_hard so it cannot silently inflate the score.
 */
function reliabilityOf(c: CheckResult, p: VtsPolicy): number {
  if (!c.passed) {
    return c.severity === "soft" ? p.epsSoft : p.epsHard;
  }
  if (c.margin === undefined) return 1;
  return p.rhoFloor + (1 - p.rhoFloor) * c.margin;
}

/** Weight for a check family (the checkId prefix before the first "."). */
function weightOf(checkId: string, p: VtsPolicy): number {
  const family = checkId.split(".")[0] ?? checkId;
  return p.weights[family] ?? p.defaultWeight;
}

/**
 * VeriGate Trust Score (VTS) — a deterministic evidence combiner.
 *
 * Each check is mapped to a reliability rᵢ ∈ [ε_hard, 1] (see `reliabilityOf`)
 * and combined as a WEIGHTED GEOMETRIC MEAN in the log domain:
 *
 *     T = exp( Σ wᵢ·ln rᵢ / Σ wᵢ )  ∈ [ε_hard, 1],   confidence = round(100·T)
 *
 * The combiner is classical — the weighted noisy-AND / log-evidence family; we
 * do NOT claim to have invented it. What is bespoke to VeriGate is the per-check
 * margin/reliability definitions, and those margins are designed heuristics
 * calibrated on SYNTHETIC data, not fielded-validated.
 *
 * Provable properties (documented on the Verigate page):
 *  1. Bounded:  T ∈ [ε_hard, 1].
 *  2. Monotone: raising any check's margin never lowers T.
 *  3. Intrinsic severity gating: a single hard failure bounds T ≤ ε_hard^(wᵢ/Σw)
 *     — gating falls out of the math, it is not a post-hoc clamp.
 */
export function computeVts(checks: CheckResult[], p: VtsPolicy): number {
  let wSum = 0;
  let wLnSum = 0;
  for (const c of checks) {
    const wRaw = weightOf(c.checkId, p);
    // A non-positive or non-finite weight would break the convex combination;
    // fall back to a unit weight so the check still counts.
    const w = Number.isFinite(wRaw) && wRaw > 0 ? wRaw : 1;
    const rRaw = reliabilityOf(c, p);
    // Fail closed: a non-finite reliability (e.g. a poisoned margin) collapses to
    // ε_hard, so it can never inflate the score or violate the proven bounds.
    const r = Math.min(
      1,
      Math.max(p.epsHard, Number.isFinite(rRaw) ? rRaw : p.epsHard),
    );
    wSum += w;
    wLnSum += w * Math.log(r);
  }
  const T = wSum > 0 ? Math.exp(wLnSum / wSum) : 1;
  return Math.round(100 * Math.min(1, Math.max(p.epsHard, T)));
}

export interface EdgeTiming {
  /** Full synchronous call through receipt assembly and digest, in microseconds. */
  totalMicros: number;
  /** Checks, confidence and input hashing only; also stored in the receipt. */
  checksMicros: number;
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
  constructor(
    private readonly cfg: VerifierConfig = DEFAULT_CONFIG,
    /** Trusted SHA-256 implementation over the EXACT canonical string.
     * Node hosts can supply native crypto; browsers retain portable SHA-256.
     * This is an implementation dependency, never an untrusted packet field.
     */
    private readonly nativeSha256?: (canonical: string) => string,
  ) {}

  verify(env: PayloadEnvelope): VerifyResult {
    const start = performance.now();

    const checks = runChecks(env, this.cfg);
    const verdict = deriveVerdict(checks);
    const confidence = computeVts(checks, this.cfg.vts);
    const inputHash = this.nativeSha256
      ? this.nativeSha256(canonicalize(env)) : hashInput(env);
    const latencyMicros = Math.round((performance.now() - start) * 1000);

    const formalAssertions = runOpm(checks, confidence, this.cfg.vts);
    const checkSensitivity = computeVtsSensitivity(checks, confidence, this.cfg.vts);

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
      provedProperties: standardProvedProperties(),
      formalAssertions,
      checkSensitivity,
    };

    const receipt: AttestationReceipt = {
      ...body,
      digest: this.nativeSha256
        ? this.nativeSha256(canonicalize(body)) : digestReceipt(body),
    };

    // Do not mutate the digest-bound receipt after hashing. Its latencyMicros
    // measures the checks phase; outer timing includes OPM and receipt hashing.
    const totalMicros = (performance.now() - start) * 1000;
    const budgetMicros = this.cfg.fastPathBudgetMicros;
    return {
      receipt,
      timing: {
        totalMicros,
        checksMicros: latencyMicros,
        budgetMicros,
        withinBudget: totalMicros < budgetMicros,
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
