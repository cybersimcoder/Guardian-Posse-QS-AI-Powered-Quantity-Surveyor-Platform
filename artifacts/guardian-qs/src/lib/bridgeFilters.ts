// ─────────────────────────────────────────────────────────────────────────────
// Guardian QS — app-side bridge display filters (R13)
//
// Bridges in `bridgeReaders.ts` validate that a payload is *physically and
// regulatorily well-formed*. These filters are a separate, narrower layer:
// even a perfectly valid payload may not be *operationally interesting* to a
// given consumer page.
//
// For example, `bridgeArcFlash` validation accepts any valid Cat 0–4 result.
// But the Risk Register only fires for Cat 3+ / ≥ 8 cal/cm² — Cat 0/1/2 stays
// in supply-chain procurement only, avoiding double-banner noise.
//
// Each filter is a pure predicate over the corresponding typed bridge — easy
// to unit-test, easy to reason about, and impossible for the consumer page to
// silently drift away from the agreed semantics (the page calls into here
// instead of inlining the threshold).
// ─────────────────────────────────────────────────────────────────────────────

import type {
  ArcFlashBridge, MtbfBridge, ComplianceBridge,
  HotspotBridge, DoseRateBridge, AirSampleBridge,
  Iso14971Bridge, CfrPart11Bridge,
} from "./bridgeReaders";

/**
 * Risk Register surfaces an Arc Flash bridge only at Cat 3+ ("3" / "4" /
 * "DNG" / "Dangerous") or ≥ 8 cal/cm² (2nd-degree burn risk per IEEE 1584-2018).
 * Cat 0/1/2 results stay in supply-chain procurement only — they are real,
 * but they are not Risk Register-worthy.
 */
export function isHighCatArcFlash(d: ArcFlashBridge): boolean {
  if (["3", "4", "DNG", "Dangerous"].includes(d.ppeCat)) return true;
  return d.incidentEnergy_cal >= 8;
}

/**
 * Risk Register surfaces an MTBF bridge only when availability < 99 %
 * ("two-nines" — the floor for D&D-supporting infrastructure on the
 * critical path). 99 % and above is celebrated, not risk-tracked.
 */
export function isCriticalMtbf(d: MtbfBridge): boolean {
  return d.availability_pct < 99;
}

/**
 * Compliance bridge is interesting iff at least one check failed.
 * A clean run (failCount === 0) is informational only.
 */
export function hasComplianceFailures(d: ComplianceBridge): boolean {
  return d.failCount > 0;
}

/**
 * ALARA shows a Hotspot bridge only when the planner must act:
 *   • EMC failure (emcExceedances > 0), OR
 *   • the evaluator returned a FAIL status, OR
 *   • the weighted average ≥ DCGL_W (release criterion exceeded).
 *
 * Flagged hotspot rows alone are not enough — a unit can have flagged spots
 * that still pass both DCGL_W and the EMC test (MARSSIM §8.5).
 */
export function isTrueExceedanceHotspot(d: HotspotBridge): boolean {
  return d.emcExceedances > 0
      || d.status.startsWith("FAIL")
      || d.fracOfDcglW >= 1;
}

/**
 * Dose Rate bridge is actionable only when both the rate and the stay-time
 * are positive. Either zero ⇒ no exposure to track on the ALARA roll-up.
 */
export function isActionableDoseRate(d: DoseRateBridge): boolean {
  return d.doseRateMremHr > 0 && d.stayTimeMin > 0;
}

/**
 * Air Sample bridge is shown only when there is a real CEDE estimate or a
 * real DAC-hr accumulation — an empty calculator save (all zeros) is
 * suppressed on the ALARA panel.
 */
export function hasRealCedeAirSample(d: AirSampleBridge): boolean {
  return d.totalDacHrs > 0 || d.cedeEstimate_mrem > 0;
}

/**
 * Risk Register surfaces an ISO 14971 bridge only when the calculated risk
 * region is *not* broadly acceptable. ALARP and intolerable are both
 * Risk-Register-worthy per ISO 14971 §7 — ALARP requires documented
 * cost/benefit justification, intolerable forbids release entirely.
 */
export function isElevatedIso14971Risk(d: Iso14971Bridge): boolean {
  return d.region !== "acceptable";
}

/**
 * Compliance Dashboard surfaces a Part 11 bridge only when the assessor
 * concludes the system is *not* Inspection-Ready. A clean run (verdict =
 * "Inspection-Ready", inspectionReady = true) is informational only and
 * does not need to nag the dashboard reviewer.
 */
export function isPart11NotInspectionReady(d: CfrPart11Bridge): boolean {
  return !d.inspectionReady;
}
