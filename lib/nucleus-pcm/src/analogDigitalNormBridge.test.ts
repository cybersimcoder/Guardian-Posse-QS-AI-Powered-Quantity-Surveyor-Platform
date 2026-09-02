import { describe, it, expect } from "vitest";
import {
  levelIndex,
  computeAdnbBinding,
  quantizationStepBound,
  withinQuantizationBound,
  buildAdnbMaterial,
  computeAdnbTag,
  verifyAdnbTag,
} from "./analogDigitalNormBridge.js";
import { NormBinder } from "./innovations.js";
import type { AnalogCodeword, NucleusCodeword, NormBinding } from "./types.js";

const CODEWORD: Omit<NucleusCodeword, "crtaTag"> = {
  codebookId: "cb-1",
  version: 3,
  bits: "100000000",
  sequence: 42,
};

const NORM: NormBinding = { hammingWeight: 12, geometricNorm: 12, includedInCrta: true };

function analog(overrides: Partial<AnalogCodeword> = {}): AnalogCodeword {
  return {
    bracketIndex: 7,
    alpha: 0.5,
    quantizedAlpha: 0.5,
    mlcLevels: 32,
    reconstructionError: 0.001,
    ...overrides,
  };
}

describe("levelIndex (ADNB.1)", () => {
  it("is bounded within [0, mlcLevels - 1] for boundary quantizedAlpha values", () => {
    expect(levelIndex(analog({ quantizedAlpha: 0, mlcLevels: 32 }))).toBe(0);
    expect(levelIndex(analog({ quantizedAlpha: 1, mlcLevels: 32 }))).toBe(31);
  });

  it("resolves a mid-range quantizedAlpha to a mid-range level deterministically", () => {
    const a = analog({ quantizedAlpha: 0.5, mlcLevels: 33 });
    expect(levelIndex(a)).toBe(16);
    expect(levelIndex(a)).toBe(levelIndex(a));
  });

  it("collapses to level 0 for a single-level codec (mlcLevels = 1)", () => {
    expect(levelIndex(analog({ mlcLevels: 1, quantizedAlpha: 0.9 }))).toBe(0);
  });

  it("rejects a non-positive mlcLevels", () => {
    expect(() => levelIndex(analog({ mlcLevels: 0 }))).toThrow();
  });
});

describe("computeAdnbBinding", () => {
  it("carries bracketIndex and mlcLevels through unchanged", () => {
    const a = analog({ bracketIndex: 9, mlcLevels: 16, quantizedAlpha: 1 });
    const binding = computeAdnbBinding(a);
    expect(binding).toEqual({ levelIndex: 15, mlcLevels: 16, bracketIndex: 9 });
  });
});

describe("quantizationStepBound / withinQuantizationBound (ADNB.2)", () => {
  it("shrinks as mlcLevels grows", () => {
    expect(quantizationStepBound(32)).toBeGreaterThan(quantizationStepBound(64));
  });

  it("is zero for a degenerate single-level codec", () => {
    expect(quantizationStepBound(1)).toBe(0);
  });

  it("accepts an alpha within half a level step of quantizedAlpha", () => {
    const step = quantizationStepBound(32);
    expect(withinQuantizationBound(0.5, 0.5 + step * 0.99, 32)).toBe(true);
  });

  it("rejects an alpha further than half a level step from quantizedAlpha", () => {
    const step = quantizationStepBound(32);
    expect(withinQuantizationBound(0.5, 0.5 + step * 5, 32)).toBe(false);
  });
});

describe("buildAdnbMaterial (ADNB.3 — non-invasive extension)", () => {
  it("is byte-identical to NormBinder.buildCRTAMaterial when analog is omitted", () => {
    const prevTag = "a".repeat(64);
    expect(buildAdnbMaterial(CODEWORD, NORM, prevTag)).toBe(
      NormBinder.buildCRTAMaterial(CODEWORD, NORM, prevTag),
    );
  });

  it("appends analog fields without disturbing the digital fields when analog is present", () => {
    const prevTag = "b".repeat(64);
    const withAnalog = JSON.parse(buildAdnbMaterial(CODEWORD, NORM, prevTag, analog()));
    const withoutAnalog = JSON.parse(NormBinder.buildCRTAMaterial(CODEWORD, NORM, prevTag));
    for (const key of Object.keys(withoutAnalog)) {
      expect(withAnalog[key]).toEqual(withoutAnalog[key]);
    }
    expect(withAnalog.analogLevel).toBe(16);
    expect(withAnalog.analogLevels).toBe(32);
    expect(withAnalog.analogBracket).toBe(7);
  });

  it("produces a different material (and therefore a different tag) when the analog rung changes", () => {
    const prevTag = "c".repeat(64);
    const m1 = buildAdnbMaterial(CODEWORD, NORM, prevTag, analog({ quantizedAlpha: 0.5 }));
    const m2 = buildAdnbMaterial(CODEWORD, NORM, prevTag, analog({ quantizedAlpha: 0.9 }));
    expect(m1).not.toBe(m2);
  });
});

describe("computeAdnbTag / verifyAdnbTag", () => {
  const KEY = "d".repeat(64);

  it("round-trips: a tag computed over material verifies against that same material", () => {
    const material = buildAdnbMaterial(CODEWORD, NORM, "e".repeat(64), analog());
    const tag = computeAdnbTag(KEY, material);
    expect(verifyAdnbTag(KEY, material, tag)).toBe(true);
  });

  it("fails verification when the analog rung is tampered with after tagging", () => {
    const material = buildAdnbMaterial(CODEWORD, NORM, "f".repeat(64), analog({ quantizedAlpha: 0.5 }));
    const tag = computeAdnbTag(KEY, material);
    const tampered = buildAdnbMaterial(CODEWORD, NORM, "f".repeat(64), analog({ quantizedAlpha: 0.9 }));
    expect(verifyAdnbTag(KEY, tampered, tag)).toBe(false);
  });
});
