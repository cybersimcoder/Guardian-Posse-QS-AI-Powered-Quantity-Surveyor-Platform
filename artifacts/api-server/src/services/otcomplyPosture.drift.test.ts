// ─── Drift guard: OTComply posture arithmetic stays internally consistent ──────
//
// Every time a GP receipt is minted or a CMMC L2 control status changes, the
// author must update CMMC_L2_FAMILIES. Two silent bugs can creep in:
//
//   1. A control is flipped from OPEN-POAM to MET in a family's `controls` array
//      but the family-level `met` counter is not incremented (or vice-versa).
//
//   2. A new control is added to a family's `controls` array but the family-level
//      `practices` counter is not incremented (or vice-versa).
//
// Both are purely arithmetic: the sum of family.practices must equal the
// reported total, and the sum of family.met must equal the reported met.
// This suite asserts exactly those two invariants so any such drift is caught
// at test time, not in production dashboards.

import { describe, it, expect } from "vitest";
import { CMMC_L2_FAMILIES } from "../routes/otcomply-intelligence.js";

// ── Invariant helpers ─────────────────────────────────────────────────────────

function sumPractices(): number {
  return CMMC_L2_FAMILIES.reduce((acc, f) => acc + f.practices, 0);
}

function sumMet(): number {
  return CMMC_L2_FAMILIES.reduce((acc, f) => acc + f.met, 0);
}

// Count controls whose status is "MET" inside each family's controls array,
// then sum across families. This is the ground-truth count derived from the
// individual control records — if a status flip happens, this number moves.
function countMetFromControls(): number {
  return CMMC_L2_FAMILIES.reduce(
    (acc, f) => acc + f.controls.filter(c => c.status === "MET").length,
    0,
  );
}

// Count total controls from the controls arrays (ground truth for practices).
function countPracticesFromControls(): number {
  return CMMC_L2_FAMILIES.reduce((acc, f) => acc + f.controls.length, 0);
}

// ─────────────────────────────────────────────────────────────────────────────

describe("OTComply posture drift — family-level counters match control records", () => {
  it("sum of family.practices equals the reported total (110)", () => {
    const total = sumPractices();
    expect(total).toBe(110);
  });

  it("sum of family.met excludes the unqualified authoritative-time control (104)", () => {
    const met = sumMet();
    expect(met).toBe(104);
  });

  it("does not promote clock formatting or provider assumptions to a qualified CMMC time-source claim", () => {
    const time = CMMC_L2_FAMILIES.flatMap(f => f.controls).find(c => c.id === "AU.L2-3.3.7");
    expect(time?.status).toBe("PARTIAL");
    expect(time?.gpReceipt).toBe("");
  });

  it("sum of family.practices equals the count derived from controls arrays", () => {
    const fromCounters  = sumPractices();
    const fromControls  = countPracticesFromControls();
    expect(fromCounters).toBe(fromControls);
  });

  it("sum of family.met equals the count of MET controls in the controls arrays", () => {
    const fromCounters = sumMet();
    const fromControls = countMetFromControls();
    expect(fromCounters).toBe(fromControls);
  });

  it("per-family: each family.practices matches its controls array length", () => {
    for (const family of CMMC_L2_FAMILIES) {
      expect(family.controls.length, `${family.abbrev} practices counter`).toBe(family.practices);
    }
  });

  it("per-family: each family.met matches its MET-status control count", () => {
    for (const family of CMMC_L2_FAMILIES) {
      const metCount = family.controls.filter(c => c.status === "MET").length;
      expect(metCount, `${family.abbrev} met counter`).toBe(family.met);
    }
  });
});
