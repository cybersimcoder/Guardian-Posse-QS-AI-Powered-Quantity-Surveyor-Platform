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

import type { CheckResult, FormalAssertionResult } from "@workspace/verigate-contract";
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
    "NeurPac_Codebook.lossless",           // decode ∘ encode = id for valid codebook
  ];
}
