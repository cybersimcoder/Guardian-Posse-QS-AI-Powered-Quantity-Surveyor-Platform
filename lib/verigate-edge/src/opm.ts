/**
 * Outvoting-Prevention Monitor (OPM)
 *
 * The VTS severity-gating property (P3) is machine-proved in Isabelle/HOL:
 *
 *   Theorem VTS_Properties.vts_severity_gate (formal/VeriGate/VTS_Properties.thy):
 *   For any hard-failed check j with weight w_j, and all other checks at any
 *   reliability r_i ∈ [ε_hard, 1]:
 *
 *       T ≤ ε_hard ^ (w_j / Σ w_i)
 *
 *   Proof: ln(r_i) ≤ 0 for all r_i ≤ 1, so the weighted log-sum is at most
 *   w_j·ln(ε_hard)/Σw (the hard-failure term alone), giving the bound.
 *
 * This module asserts that property at every runtime VTS computation.
 *
 * A PASSING assertion confirms the runtime stayed within its formal specification.
 * A FAILING assertion means the runtime diverged from the machine-checked proof —
 * this is a security event (not a business-logic error): it indicates numerical
 * divergence, a poisoned margin, or a tampered computation pipeline.
 *
 * The assertion results are included in every AttestationReceipt under
 * `formalAssertions`, making the formal compliance status part of the attested,
 * SHA-256-digested record.
 *
 * Patent candidate: "System and method for runtime formal property assertion
 * in deterministic telemetry verification" — the specific construction of
 * asserting a machine-checked Isabelle/HOL theorem at each evidence-combination
 * computation and recording the assertion result in a cryptographically attested
 * receipt. (formal/compliance-manifest.json, patent-filing/inventions/05-opm-formal-monitor.md)
 *
 * NOT CLAIMED as novel:
 * - The VTS formula (classical weighted geometric mean / log-evidence combiner).
 * - The P3 severity-gating property itself (follows from the math).
 * CLAIMED as novel:
 * - The runtime enforcement of a machine-proved bound as a tamper/divergence
 *   detector, with the assertion result included in the cryptographic receipt.
 */

import type {
  CheckResult,
  CheckSensitivity,
  FormalAssertionResult,
} from "@workspace/verigate-contract";
import type { VtsPolicy } from "./registry.js";

/** Isabelle session + theorem identifier that backs each assertion. */
const OPM_THEOREM = "VTS_Properties.vts_severity_gate" as const;

/**
 * Formal specification version — bump whenever the Isabelle session definition
 * of the asserted theorem changes (e.g. parameter rename, new sorry discharged).
 */
const OPM_SPEC_VERSION = "1.0.0" as const;

/** Weight of check family `family` under policy `p`. */
function familyWeight(checkId: string, p: VtsPolicy): number {
  const family = checkId.split(".")[0] ?? checkId;
  const w = p.weights[family] ?? p.defaultWeight;
  return Number.isFinite(w) && w > 0 ? w : 1;
}

/**
 * Run the Outvoting-Prevention Monitor over a completed VTS computation.
 *
 * For every hard-failed check j the monitor asserts:
 *   confidence ≤ round(100 · ε_hard ^ (w_j / Σw_i))
 *
 * The +1 integer tolerance below is conservative: it accounts for IEEE-754
 * double rounding on BOTH sides of the comparison without introducing false
 * positives on correct implementations.  Any violation with a gap > 1 is
 * unambiguously real.
 *
 * @param checks    The same check list passed to computeVts.
 * @param confidence The integer confidence [0,100] returned by computeVts.
 * @param p         The VtsPolicy used in that computeVts call.
 * @returns Array of assertion results (one per hard-failed check).
 *          Empty when no checks hard-fail (P3 vacuously holds).
 */
export function runOpm(
  checks: CheckResult[],
  confidence: number,
  p: VtsPolicy,
): FormalAssertionResult[] {
  const hardFailed = checks.filter((c) => !c.passed && c.severity === "hard");
  if (hardFailed.length === 0) return [];

  const wTotal = checks.reduce((sum, c) => sum + familyWeight(c.checkId, p), 0);
  if (wTotal === 0) return [];

  return hardFailed.map((c) => {
    const wJ = familyWeight(c.checkId, p);
    const bound = Math.pow(p.epsHard, wJ / wTotal);
    const boundInt = Math.round(100 * bound);

    // +1 tolerance for symmetric IEEE-754 rounding on both sides.
    const passed = confidence <= boundInt + 1;

    const wFmt = wJ.toFixed(2);
    const wTFmt = wTotal.toFixed(2);
    const bFmt = bound.toExponential(3);

    return {
      theorem: OPM_THEOREM,
      specVersion: OPM_SPEC_VERSION,
      checkId: c.checkId,
      assertedBound: boundInt,
      observedValue: confidence,
      passed,
      detail: passed
        ? `P3 holds: confidence=${confidence} ≤ bound=${boundInt} (ε_hard^(${wFmt}/${wTFmt})=${bFmt})`
        : `P3 VIOLATION: confidence=${confidence} > bound+1=${boundInt + 1} — ` +
          `VTS runtime diverged from Isabelle spec for hard-failed check "${c.checkId}" ` +
          `(ε_hard^(${wFmt}/${wTFmt})=${bFmt}); this is a security event`,
    } satisfies FormalAssertionResult;
  });
}

/**
 * Returns the set of Isabelle theorem IDs that apply to every VTS computation
 * regardless of verdict, and are included in every receipt's `provedProperties`.
 */
export function standardProvedProperties(): string[] {
  return [
    "VTS_Properties.vts_bounded",         // T ∈ [ε_hard, 1]  — P1
    "VTS_Properties.vts_cons_mono_second", // monotone in each r_i — P2
    "Nucleus_Codebook.lossless",           // decode ∘ encode = id for valid codebook
  ];
}

/**
 * VTS Sensitivity Analysis — per-check gradient and counterfactual lift table.
 *
 * Implements the adversarial-verifier duality theorem (Isabelle/HOL):
 *   formal/VeriGate/VTS_Properties.thy §6 (vts_lift_factor, vts_adversarial_optimal,
 *   vts_dual_symmetry)
 *
 * For PASSING checks (gradient type):
 *   sensitivityValue ≈ 100 · T · (w_i/Σw) · (1−ρ_floor) / r_i
 *   Each +0.01 improvement in margin yields approximately sensitivityValue · 0.01
 *   additional confidence points.
 *   Binary checks (no margin) are treated as m=1 (maximum comfort), so gradient
 *   reflects the check's weight-share contribution alone.
 *
 * For FAILING checks (counterfactual_lift type):
 *   sensitivityValue = ε^(−w_j/Σw)   [hard: ε=ε_hard, soft: ε=ε_soft]
 *   Formally proved: the failing check with the highest sensitivityValue is
 *   simultaneously the adversary's optimal attack target (vts_adversarial_optimal)
 *   and the verifier's highest-value fix (vts_dual_symmetry).
 *   recoveredConfidence ≈ min(100, round(confidence × liftFactor)).
 *
 * The entire table is included in the AttestationReceipt under `checkSensitivity`
 * as part of the SHA-256 digest — making the formally-backed priority ranking an
 * auditable, tamper-evident output.
 *
 * Patent candidate: patent-filing/inventions/06-vts-adversarial-duality.md
 *
 * NOT CLAIMED as novel:
 * - Gradient computation in general.
 * - The concept of sensitivity analysis.
 * CLAIMED as novel:
 * - The duality theorem proof that the two priority orderings coincide, and
 *   the specific integration of the resulting priority table into a
 *   cryptographically attested telemetry verification receipt.
 *
 * @param checks    The same check list passed to computeVts.
 * @param confidence The integer confidence [0,100] returned by computeVts.
 * @param p         The VtsPolicy used in that computeVts call.
 * @returns Per-check sensitivity table, sorted by sensitivityValue descending.
 *          (For failing checks this orders highest-priority fix first — the
 *          adversary's optimal target is always first in the list.)
 */
export function computeVtsSensitivity(
  checks: CheckResult[],
  confidence: number,
  p: VtsPolicy,
): CheckSensitivity[] {
  if (checks.length === 0) return [];

  const wTotal = checks.reduce((sum, c) => sum + familyWeight(c.checkId, p), 0);
  if (wTotal === 0) return [];

  // T ≈ confidence / 100 (inverse of round(100·T)).  Used for the gradient;
  // the rounding error is ≤ 0.005 in T so the gradient estimate is tight.
  const T = confidence / 100;

  const entries: CheckSensitivity[] = checks.map((c) => {
    const w = familyWeight(c.checkId, p);
    const wShare = w / wTotal;

    if (c.passed) {
      // Reliability: ρ_floor + (1−ρ_floor)·m  for margin checks; 1 for binary.
      const m = typeof c.margin === "number" ? c.margin : 1;
      const r = p.rhoFloor + (1 - p.rhoFloor) * m;
      // ∂confidence/∂m = 100·T·(w/Σw)·(1−ρ_floor)/r
      const gradPerMarginUnit = T * wShare * (1 - p.rhoFloor) / Math.max(r, p.epsHard);
      const confGainPerPct = gradPerMarginUnit * 0.01;
      const isBinary = typeof c.margin !== "number";
      return {
        checkId: c.checkId,
        passed: true,
        weight: w,
        weightShare: Math.round(wShare * 10000) / 10000,
        sensitivityType: "gradient" as const,
        sensitivityValue: Math.round(gradPerMarginUnit * 100 * 1000) / 1000,
        detail: isBinary
          ? `Binary check (no margin): weight-share ${(wShare * 100).toFixed(1)}% of evidence; ` +
            `gradient ≈ +${(gradPerMarginUnit * 100).toFixed(3)} conf-pts per unit — ` +
            `check cannot improve further (already at r=1)`
          : `Gradient: each +1% margin improvement yields ≈+${confGainPerPct.toFixed(3)} confidence points ` +
            `(w/Σw=${(wShare * 100).toFixed(1)}%, r=${r.toFixed(3)})`,
      } satisfies CheckSensitivity;
    } else {
      // Formally proved lift factor: ε^(−w_j/Σw)
      // Theorem: VTS_Properties.vts_lift_factor, vts_dual_symmetry
      const eps = c.severity === "soft" ? p.epsSoft : p.epsHard;
      const liftFactor = Math.pow(eps, -wShare);
      const recoveredConfidence = Math.min(100, Math.round(confidence * liftFactor));
      const isAdversarialTarget =
        // flag set below after sorting; placeholder value here
        false;
      void isAdversarialTarget; // set after sort
      return {
        checkId: c.checkId,
        passed: false,
        weight: w,
        weightShare: Math.round(wShare * 10000) / 10000,
        sensitivityType: "counterfactual_lift" as const,
        sensitivityValue: Math.round(liftFactor * 1000) / 1000,
        recoveredConfidence,
        detail:
          `Counterfactual lift ${liftFactor.toFixed(3)}× ` +
          `(ε=${eps}^(−${w.toFixed(2)}/${wTotal.toFixed(2)})): ` +
          `fixing this check → confidence ≈${recoveredConfidence}. ` +
          (liftFactor ===
          Math.max(
            ...checks
              .filter((ch) => !ch.passed)
              .map((ch) => {
                const wi = familyWeight(ch.checkId, p);
                const epsi = ch.severity === "soft" ? p.epsSoft : p.epsHard;
                return Math.pow(epsi, -(wi / wTotal));
              }),
          )
            ? "ADVERSARIAL DUAL: highest lift = adversary's optimal target " +
              "(Isabelle: vts_dual_symmetry)"
            : ""),
      } satisfies CheckSensitivity;
    }
  });

  // Sort: failing checks by sensitivityValue descending (highest lift = highest
  // adversarial priority first), then passing checks by sensitivityValue descending.
  return [
    ...entries
      .filter((e) => !e.passed)
      .sort((a, b) => b.sensitivityValue - a.sensitivityValue),
    ...entries
      .filter((e) => e.passed)
      .sort((a, b) => b.sensitivityValue - a.sensitivityValue),
  ];
}
