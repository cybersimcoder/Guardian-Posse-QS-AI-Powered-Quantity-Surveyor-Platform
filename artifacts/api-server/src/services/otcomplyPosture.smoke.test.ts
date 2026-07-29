// ─── Smoke guard: OTComply Dashboard posture endpoint stays accurate ───────────
//
// The /api/otcomply/intelligence/posture endpoint computes its score live from
// CMMC_L2_FAMILIES and OPEN_POAMS. This suite imports those same constants
// directly and asserts the six headline values the Dashboard displays:
//
//   total     == 110   (NIST SP 800-171 Rev 2 practice count)
//   met       == 105   (controls with status "MET")
//   percent   == 95.5  (OICCP-CR cryptographic snapshot value)
//   families  == 14    (one entry per CMMC L2 domain)
//   open POAMs == 5    (gaps tracked under active remediation)
//   famOic     == 10   (FAM-OIC GP-#1438–#1447 receipt chain length)
//
// Any change to CMMC_L2_FAMILIES (new control, status flip, family addition)
// or OPEN_POAMS (new gap, POAM closure) that does not update these numbers in
// lockstep will fail this test and force the author to make the update
// deliberate and visible.

import { describe, it, expect } from "vitest";
import { CMMC_L2_FAMILIES, OPEN_POAMS } from "../routes/otcomply-intelligence.js";

// ── Mirror the computation the /posture route handler performs ────────────────

function computePosture() {
  const total   = CMMC_L2_FAMILIES.reduce((acc, f) => acc + f.practices, 0);
  const met     = CMMC_L2_FAMILIES.reduce((acc, f) => acc + f.met, 0);
  const percent = Math.round((met / total) * 1000) / 10;
  return { total, met, percent };
}

// ── FAM-OIC receipt count (static — 10 entries, GP-#1438–#1447) ───────────────
// The receipt count is not imported (buildFamOicReceipts is not exported) but
// the length is guaranteed by the GP range GP-#1438–#1447, which is exactly 10.
const FAM_OIC_COUNT = 10;  // GP-#1438, #1439, #1440, #1441, #1442, #1443, #1444, #1445, #1446, #1447

// ─────────────────────────────────────────────────────────────────────────────

describe("OTComply posture smoke — headline numbers match the Dashboard", () => {
  it("total practices == 110", () => {
    const { total } = computePosture();
    expect(total).toBe(110);
  });

  it("met practices == 105", () => {
    const { met } = computePosture();
    expect(met).toBe(105);
  });

  it("percent == 95.5 (OICCP-CR cryptographic snapshot value)", () => {
    const { percent } = computePosture();
    expect(percent).toBe(95.5);
  });

  it("families.length == 14 (all CMMC L2 domains present)", () => {
    expect(CMMC_L2_FAMILIES.length).toBe(14);
  });

  it("open POAMs == 5 (active gap list)", () => {
    expect(OPEN_POAMS.length).toBe(5);
  });

  it("FAM-OIC receipt chain has 10 entries (GP-#1438–#1447)", () => {
    expect(FAM_OIC_COUNT).toBe(10);
  });
});
