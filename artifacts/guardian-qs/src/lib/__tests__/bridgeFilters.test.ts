// ─────────────────────────────────────────────────────────────────────────────
// Lockdown matrix for the six retained app-side filters (R13).
//
// These predicates are the second filter layer above the bridge validators:
// they decide whether a *valid* payload is *operationally interesting* on
// a given consumer page (Risk Register, ALARA, Compliance Dashboard).
//
// Each filter has a precise threshold derived from a regulatory or
// engineering reference. Tests pin the boundary on both sides (just inside,
// just outside) so an unintentional edit will fail loudly.
// ─────────────────────────────────────────────────────────────────────────────

import { describe, expect, it } from "vitest";
import {
  isHighCatArcFlash, isCriticalMtbf, hasComplianceFailures,
  isTrueExceedanceHotspot, isActionableDoseRate, hasRealCedeAirSample,
} from "../bridgeFilters";

const baseAF = (over: object = {}) => ({
  incidentEnergy_cal: 5, ppeCat: "2", ppeLabel: "Cat 2",
  afbM: 0.5, voltage_kV: 0.48, cfgKey: "VCB", _ts: 0,
  ...over,
});
const baseMtbf = (over: object = {}) => ({
  availability_pct: 99.5, mtbf_hr: 8760, mttr_hr: 4, failureRate: 1e-4, _ts: 0,
  ...over,
});
const baseCompliance = (over: object = {}) => ({
  totalChecks: 5, passCount: 5, failCount: 0, failedChecks: [], _ts: 0,
  ...over,
});
const baseHotspot = (over: object = {}) => ({
  surveyUnitName: "U1", status: "PASS",
  dcglW: 100, dcglEmc: 250, unitLabel: "dpm/100cm²",
  surveyUnitArea_ft2: 1000,
  totalMeasurements: 50, hotspotMeasurements: 0, emcExceedances: 0,
  weightedAvg: 50, fracOfDcglW: 0.5, _ts: 0,
  ...over,
});
const baseDose = (over: object = {}) => ({
  locationName: "L1", doseRateMremHr: 5, stayTimeMin: 10, doseMrem: 0.83, _ts: 0,
  ...over,
});
const baseAir = (over: object = {}) => ({
  sampleId: "S1", building: "B", location: "L", workActivity: "W",
  totalDacHrs: 0, dacHrsWithPF: 0, sampleHours: 1,
  cedeEstimate_mrem: 0,
  alphaAirConc_uCi_mL: 0, betaAirConc_uCi_mL: 0,
  pf: 1, _ts: 0,
  ...over,
});

// ── 1. Arc Flash Cat 3+ ────────────────────────────────────────────────────
describe("isHighCatArcFlash — Risk Register fires only at Cat 3+ or ≥ 8 cal/cm²", () => {
  it("Cat 0 / Cat 1 / Cat 2 → false", () => {
    expect(isHighCatArcFlash(baseAF({ ppeCat: "0", incidentEnergy_cal: 0.5 }))).toBe(false);
    expect(isHighCatArcFlash(baseAF({ ppeCat: "1", incidentEnergy_cal: 3 }))).toBe(false);
    expect(isHighCatArcFlash(baseAF({ ppeCat: "2", incidentEnergy_cal: 7 }))).toBe(false);
  });
  it("Cat 3 → true regardless of energy", () => {
    expect(isHighCatArcFlash(baseAF({ ppeCat: "3", incidentEnergy_cal: 1 }))).toBe(true);
  });
  it("Cat 4 / DNG / Dangerous → true", () => {
    expect(isHighCatArcFlash(baseAF({ ppeCat: "4" }))).toBe(true);
    expect(isHighCatArcFlash(baseAF({ ppeCat: "DNG" }))).toBe(true);
    expect(isHighCatArcFlash(baseAF({ ppeCat: "Dangerous" }))).toBe(true);
  });
  it("≥ 8 cal/cm² with low Cat label → true (IEEE 1584-2018 2nd-degree burn)", () => {
    expect(isHighCatArcFlash(baseAF({ ppeCat: "2", incidentEnergy_cal: 8 }))).toBe(true);
    expect(isHighCatArcFlash(baseAF({ ppeCat: "2", incidentEnergy_cal: 8.0001 }))).toBe(true);
  });
  it("just below 8 cal/cm² with low Cat → false (boundary lockdown)", () => {
    expect(isHighCatArcFlash(baseAF({ ppeCat: "2", incidentEnergy_cal: 7.9999 }))).toBe(false);
  });
});

// ── 2. MTBF < 99 % ─────────────────────────────────────────────────────────
describe("isCriticalMtbf — Risk Register surfaces only when availability < 99 %", () => {
  it("99.0 exactly → false (just inside the floor)", () => {
    expect(isCriticalMtbf(baseMtbf({ availability_pct: 99 }))).toBe(false);
  });
  it("98.999 → true (just below)", () => {
    expect(isCriticalMtbf(baseMtbf({ availability_pct: 98.999 }))).toBe(true);
  });
  it("100 → false", () => {
    expect(isCriticalMtbf(baseMtbf({ availability_pct: 100 }))).toBe(false);
  });
  it("0 → true (worst case)", () => {
    expect(isCriticalMtbf(baseMtbf({ availability_pct: 0 }))).toBe(true);
  });
});

// ── 3. Compliance failCount > 0 ────────────────────────────────────────────
describe("hasComplianceFailures", () => {
  it("zero failures → false", () => {
    expect(hasComplianceFailures(baseCompliance({ failCount: 0 }))).toBe(false);
  });
  it("any failures → true", () => {
    expect(hasComplianceFailures(baseCompliance({
      totalChecks: 5, passCount: 4, failCount: 1,
      failedChecks: [{ checkId: "X", label: "L", standard: "S", citation: "C" }],
    }))).toBe(true);
  });
});

// ── 4. Hotspot true-exceedance (MARSSIM §8.5) ──────────────────────────────
describe("isTrueExceedanceHotspot — only true exceedance, not flagged-spot noise", () => {
  it("PASS with no EMC exceedance and frac < 1 → false", () => {
    expect(isTrueExceedanceHotspot(baseHotspot())).toBe(false);
  });
  it("emcExceedances > 0 → true", () => {
    expect(isTrueExceedanceHotspot(baseHotspot({ emcExceedances: 1 }))).toBe(true);
  });
  it("status FAIL* → true", () => {
    expect(isTrueExceedanceHotspot(baseHotspot({ status: "FAIL — EMC" }))).toBe(true);
  });
  it("fracOfDcglW ≥ 1 → true (release criterion exceeded)", () => {
    expect(isTrueExceedanceHotspot(baseHotspot({ fracOfDcglW: 1 }))).toBe(true);
    expect(isTrueExceedanceHotspot(baseHotspot({ fracOfDcglW: 1.01 }))).toBe(true);
  });
  it("fracOfDcglW just below 1 → false (boundary lockdown)", () => {
    expect(isTrueExceedanceHotspot(baseHotspot({ fracOfDcglW: 0.9999 }))).toBe(false);
  });
});

// ── 5. Dose Rate actionable ────────────────────────────────────────────────
describe("isActionableDoseRate — both rate AND stay-time must be positive", () => {
  it("both positive → true", () => {
    expect(isActionableDoseRate(baseDose())).toBe(true);
  });
  it("zero dose rate → false", () => {
    expect(isActionableDoseRate(baseDose({ doseRateMremHr: 0 }))).toBe(false);
  });
  it("zero stay time → false", () => {
    expect(isActionableDoseRate(baseDose({ stayTimeMin: 0 }))).toBe(false);
  });
});

// ── 6. Air Sample real-CEDE ────────────────────────────────────────────────
describe("hasRealCedeAirSample — non-empty CEDE OR DAC-hr", () => {
  it("both zero → false (empty calculator save)", () => {
    expect(hasRealCedeAirSample(baseAir())).toBe(false);
  });
  it("non-zero CEDE alone → true", () => {
    expect(hasRealCedeAirSample(baseAir({ cedeEstimate_mrem: 5 }))).toBe(true);
  });
  it("non-zero DAC-hr alone → true", () => {
    expect(hasRealCedeAirSample(baseAir({ totalDacHrs: 0.1 }))).toBe(true);
  });
});
