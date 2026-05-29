import { describe, it, expect, vi, beforeEach } from "vitest";

// The calibration module reads its committed fit from disk via node:fs at module
// load time (cached). We mock readFileSync so each test controls exactly what
// "the committed fit" is, and call resetCalibrationCache() to defeat the cache.
const readFileSync = vi.fn<(...args: any[]) => string>();
vi.mock("node:fs", () => ({ readFileSync: (...args: any[]) => readFileSync(...args) }));

import { calibrateConfidence, resetCalibrationCache } from "./legalVerifyCalibration.js";
import { plattPredict } from "./plattCalibration.js";

function fitFile(fit: Record<string, unknown>) {
  return JSON.stringify({ fit, generatedAt: "2026-01-01T00:00:00Z", source: "golden set" });
}

describe("calibrateConfidence — honest pass-through", () => {
  beforeEach(() => {
    readFileSync.mockReset();
    resetCalibrationCache();
  });

  it("passes confidence through untouched when no fit file is committed", () => {
    readFileSync.mockImplementation(() => {
      throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
    });
    const r = calibrateConfidence(73);
    expect(r.value).toBe(73);
    expect(r.info.applied).toBe(false);
    expect(r.info.basis).toMatch(/no fit committed/i);
  });

  it("passes through untouched when the committed file is malformed JSON", () => {
    readFileSync.mockReturnValue("{ not json");
    const r = calibrateConfidence(60);
    expect(r.value).toBe(60);
    expect(r.info.applied).toBe(false);
  });

  it("passes through untouched when the fit lacks numeric A/B parameters", () => {
    readFileSync.mockReturnValue(fitFile({ A: "x", B: null, trustworthy: true, n: 50, positives: 10 }));
    const r = calibrateConfidence(64);
    expect(r.value).toBe(64);
    expect(r.info.applied).toBe(false);
  });

  it("passes through untouched (no false precision) when the fit is not yet trustworthy", () => {
    readFileSync.mockReturnValue(
      fitFile({ A: 0.05, B: -2, trustworthy: false, n: 8, positives: 2, scoreMin: 0, scoreMax: 100 }),
    );
    const r = calibrateConfidence(81);
    expect(r.value).toBe(81);
    expect(r.info.applied).toBe(false);
    expect(r.info.basis).toMatch(/not yet trustworthy/i);
    expect(r.info.basis).toContain("n=8");
    expect(r.info.basis).toContain("positives=2");
  });
});

describe("calibrateConfidence — applies a trustworthy fit", () => {
  beforeEach(() => {
    readFileSync.mockReset();
    resetCalibrationCache();
  });

  it("maps raw confidence through the Platt sigmoid and reports the basis", () => {
    const fit = { A: 0.08, B: -4, trustworthy: true, n: 40, positives: 12, scoreMin: 0, scoreMax: 100, trainLogLoss: 0.4 };
    readFileSync.mockReturnValue(fitFile(fit));
    const raw = 75;
    const r = calibrateConfidence(raw);
    const expected = Math.round(plattPredict(fit, raw) * 100);
    expect(r.value).toBe(expected);
    expect(r.info.applied).toBe(true);
    expect(r.info.basis).toContain("Platt fit");
    expect(r.info.basis).toContain("n=40");
  });

  it("clamps the calibrated output into [0, 100]", () => {
    const fit = { A: 10, B: -100, trustworthy: true, n: 40, positives: 20, scoreMin: 0, scoreMax: 100, trainLogLoss: 0.1 };
    readFileSync.mockReturnValue(fitFile(fit));
    const low = calibrateConfidence(0);
    const high = calibrateConfidence(100);
    expect(low.value).toBeGreaterThanOrEqual(0);
    expect(high.value).toBeLessThanOrEqual(100);
  });
});
