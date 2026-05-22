import { describe, it, expect } from "vitest";
import { fitPlatt, plattPredict, plattCurve, type CalibrationSample } from "./plattCalibration.js";

// Deterministic PRNG so the tests don't flake under different Math.random
// seeds across Node versions. Simple LCG — enough for synthetic data.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

describe("fitPlatt", () => {
  it("returns degenerate fit on empty input", () => {
    const f = fitPlatt([]);
    expect(f.n).toBe(0);
    expect(f.trustworthy).toBe(false);
    expect(f.A).toBe(0);
  });

  it("returns degenerate fit when all samples are one class", () => {
    const samples: CalibrationSample[] = Array.from({ length: 30 }, (_, i) => ({ score: i, replied: false }));
    const f = fitPlatt(samples);
    expect(f.trustworthy).toBe(false);
    expect(f.A).toBe(0);
    // B should reflect ~0% positive rate (clamped to logit(0.01) ≈ -4.6).
    expect(plattPredict(f, 50)).toBeLessThan(0.05);
  });

  it("returns degenerate fit on too few positives", () => {
    const samples: CalibrationSample[] = [];
    for (let i = 0; i < 100; i++) samples.push({ score: i, replied: i >= 99 }); // 1 positive
    const f = fitPlatt(samples);
    expect(f.trustworthy).toBe(false);
  });

  it("recovers a monotonic increasing calibration from synthetic data", () => {
    // Generate samples whose true reply probability is σ(0.05·x − 2):
    //  - score=0  → p≈0.12
    //  - score=40 → p≈0.50
    //  - score=80 → p≈0.88
    const rand = rng(42);
    const trueA = 0.05, trueB = -2;
    const samples: CalibrationSample[] = [];
    for (let i = 0; i < 500; i++) {
      const score = rand() * 100;
      const z = trueA * score + trueB;
      const p = 1 / (1 + Math.exp(-z));
      samples.push({ score, replied: rand() < p });
    }
    const f = fitPlatt(samples);
    expect(f.trustworthy).toBe(true);
    // Recovered A should be positive (monotonic) and roughly the right scale.
    expect(f.A).toBeGreaterThan(0.02);
    expect(f.A).toBeLessThan(0.10);
    // Predicted probabilities should be monotonic in score.
    const p10 = plattPredict(f, 10);
    const p50 = plattPredict(f, 50);
    const p90 = plattPredict(f, 90);
    expect(p10).toBeLessThan(p50);
    expect(p50).toBeLessThan(p90);
    // Mid-range prediction should be near the true probability
    // σ(0.05·50 − 2) = σ(0.5) ≈ 0.6225.
    const truthAt50 = 1 / (1 + Math.exp(-(trueA * 50 + trueB)));
    expect(Math.abs(p50 - truthAt50)).toBeLessThan(0.07);
  });

  it("plattCurve returns the requested number of monotonic points", () => {
    const samples: CalibrationSample[] = [];
    const rand = rng(7);
    for (let i = 0; i < 60; i++) {
      const score = i;
      samples.push({ score, replied: rand() < score / 100 });
    }
    const f = fitPlatt(samples);
    const curve = plattCurve(f, 10);
    expect(curve.length).toBe(10);
    for (let i = 1; i < curve.length; i++) {
      // Monotonic non-decreasing (A should fit positive).
      expect(curve[i].p).toBeGreaterThanOrEqual(curve[i - 1].p - 1e-9);
    }
  });
});
