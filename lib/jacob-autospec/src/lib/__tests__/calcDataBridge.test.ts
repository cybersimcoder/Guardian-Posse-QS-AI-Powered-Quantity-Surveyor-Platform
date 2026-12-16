// ─────────────────────────────────────────────────────────────────────────────
// Writer-side contract tests for AutoSpec calcDataBridge (R10 + R12).
//
// AutoSpec uses the SAME `makeBridge<T>(key, name, validator)` factory as
// Kojie, so testing the contract here proves the contract for both apps:
//
//   1. DEV mode + valid payload  →  saved to localStorage; no error logged.
//   2. DEV mode + invalid payload →  console.error fired; nothing written
//                                    (writer aborts the save).
//   3. .load() round-trips a saved valid payload.
//   4. .clear() removes the slot.
//
// This is the missing R10 contract test the architect flagged as
// "key untested contract" — without it, a future refactor of `makeBridge`
// could silently break the dev-assert without anyone noticing.
// ─────────────────────────────────────────────────────────────────────────────

import { beforeEach, describe, expect, it, vi } from "vitest";
import { bridgeSilPfd, bridgePsm } from "../calcDataBridge";

beforeEach(() => {
  localStorage.clear();
});

describe("bridgeSilPfd — writer-side dev-assert contract", () => {
  it("valid payload writes to localStorage and round-trips", () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    bridgeSilPfd.save({
      pfdTotal: 0.01, silAchieved: "1", rrf: 100, mttfD_yr: 5,
      arch: "1oo1", dc_pct: 60, componentCount: 2,
    });
    expect(errSpy).not.toHaveBeenCalled();
    expect(localStorage.getItem("autospec_bridge_sil_pfd")).not.toBeNull();
    const r = bridgeSilPfd.load();
    expect(r).not.toBeNull();
    expect(r!.silAchieved).toBe("1");
    expect(r!.componentCount).toBe(2);
  });

  it("invalid payload (pfdTotal = 0) is REJECTED in DEV with console.error and NOT written", () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    bridgeSilPfd.save({
      pfdTotal: 0, silAchieved: "—", rrf: null, mttfD_yr: 1,
      arch: "1oo1", dc_pct: 60, componentCount: 1,
    });
    expect(errSpy).toHaveBeenCalledOnce();
    expect(errSpy.mock.calls[0][0]).toContain("bridgeSilPfd");
    expect(localStorage.getItem("autospec_bridge_sil_pfd")).toBeNull();
  });

  it("invalid payload (dc_pct = 100) is REJECTED in DEV — IEC 61511 cap", () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    bridgeSilPfd.save({
      pfdTotal: 0.01, silAchieved: "1", rrf: 100, mttfD_yr: 5,
      arch: "1oo1", dc_pct: 100, componentCount: 1,
    });
    expect(errSpy).toHaveBeenCalledOnce();
    expect(localStorage.getItem("autospec_bridge_sil_pfd")).toBeNull();
  });

  it("null RRF (Infinity-equivalent) is accepted", () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    bridgeSilPfd.save({
      pfdTotal: 1e-12, silAchieved: "4", rrf: null, mttfD_yr: 1000,
      arch: "1oo3", dc_pct: 90, componentCount: 3,
    });
    expect(errSpy).not.toHaveBeenCalled();
    expect(bridgeSilPfd.load()).not.toBeNull();
  });

  it(".clear() removes the slot", () => {
    bridgeSilPfd.save({
      pfdTotal: 0.01, silAchieved: "1", rrf: 100, mttfD_yr: 5,
      arch: "1oo1", dc_pct: 60, componentCount: 1,
    });
    expect(localStorage.getItem("autospec_bridge_sil_pfd")).not.toBeNull();
    bridgeSilPfd.clear();
    expect(localStorage.getItem("autospec_bridge_sil_pfd")).toBeNull();
  });
});

describe("bridgePsm — writer-side dev-assert contract", () => {
  it("valid PSM payload (triggered) writes and round-trips", () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    bridgePsm.save({
      facilityName: "Plant A", psmTriggered: true, rmpTriggered: true,
      triggeredChems: ["Chlorine"], totalChemicals: 3,
    });
    expect(errSpy).not.toHaveBeenCalled();
    const r = bridgePsm.load();
    expect(r).not.toBeNull();
    expect(r!.psmTriggered).toBe(true);
    expect(r!.triggeredChems).toEqual(["Chlorine"]);
  });

  it("valid PSM payload (clean — no chems triggered) writes", () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    bridgePsm.save({
      facilityName: "Plant B", psmTriggered: false, rmpTriggered: false,
      triggeredChems: [], totalChemicals: 5,
    });
    expect(errSpy).not.toHaveBeenCalled();
    expect(bridgePsm.load()?.psmTriggered).toBe(false);
  });

  it("REJECTS psmTriggered=true with empty triggeredChems (invariant violation)", () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    bridgePsm.save({
      facilityName: "X", psmTriggered: true, rmpTriggered: false,
      triggeredChems: [], totalChemicals: 5,
    });
    expect(errSpy).toHaveBeenCalledOnce();
    expect(localStorage.getItem("autospec_bridge_psm_applicability")).toBeNull();
  });

  it("REJECTS rmpTriggered=true with psmTriggered=false (RMP ⊂ PSM)", () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    bridgePsm.save({
      facilityName: "X", psmTriggered: false, rmpTriggered: true,
      triggeredChems: [], totalChemicals: 5,
    });
    expect(errSpy).toHaveBeenCalledOnce();
    expect(localStorage.getItem("autospec_bridge_psm_applicability")).toBeNull();
  });

  it("REJECTS triggeredChems.length > totalChemicals", () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    bridgePsm.save({
      facilityName: "X", psmTriggered: true, rmpTriggered: false,
      triggeredChems: ["A", "B", "C"], totalChemicals: 2,
    });
    expect(errSpy).toHaveBeenCalledOnce();
    expect(localStorage.getItem("autospec_bridge_psm_applicability")).toBeNull();
  });
});
