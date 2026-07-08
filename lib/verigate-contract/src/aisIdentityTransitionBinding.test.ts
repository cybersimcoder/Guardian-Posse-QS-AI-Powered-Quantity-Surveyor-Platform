import { describe, it, expect } from "vitest";
import { aitbTag, aitbVerify, buildAitbInput, NULL_MMSI } from "./aisIdentityTransitionBinding.js";

const KEY = "b".repeat(64);
const base = {
  mmsi: 366123456,
  navStatus: "under_way_using_engine" as const,
  payloadHash: "cafebabe",
  sequence: 1,
};

describe("aitbTag", () => {
  it("is deterministic for identical inputs", () => {
    expect(aitbTag(KEY, base)).toBe(aitbTag(KEY, base));
  });

  it("changes when mmsi changes, all else equal (identity substitution detection)", () => {
    expect(aitbTag(KEY, base)).not.toBe(aitbTag(KEY, { ...base, mmsi: 366654321 }));
  });

  it("changes when navStatus changes, all else equal", () => {
    expect(aitbTag(KEY, base)).not.toBe(aitbTag(KEY, { ...base, navStatus: "at_anchor" }));
  });

  it("rejects the reserved null-MMSI sentinel", () => {
    expect(() => aitbTag(KEY, { ...base, mmsi: NULL_MMSI })).toThrow();
  });

  it("rejects an out-of-range mmsi", () => {
    expect(() => aitbTag(KEY, { ...base, mmsi: -1 })).toThrow();
    expect(() => aitbTag(KEY, { ...base, mmsi: 9_999_999_999 })).toThrow();
  });

  it("chains via prevTag", () => {
    const tag0 = aitbTag(KEY, base);
    const tag1 = aitbTag(KEY, { ...base, sequence: 2, prevTag: tag0 });
    const tag1Broken = aitbTag(KEY, { ...base, sequence: 2, prevTag: "0".repeat(64) });
    expect(tag1).not.toBe(tag1Broken);
  });
});

describe("aitbVerify", () => {
  it("verifies a correctly computed tag and rejects an identity-substituted one", () => {
    const tag = aitbTag(KEY, base);
    expect(aitbVerify(KEY, base, tag)).toBe(true);
    expect(aitbVerify(KEY, { ...base, mmsi: 366654321 }, tag)).toBe(false);
  });

  it("safely returns false (not throw) on a null-MMSI verify attempt", () => {
    expect(aitbVerify(KEY, { ...base, mmsi: NULL_MMSI }, "irrelevant")).toBe(false);
  });
});

describe("buildAitbInput", () => {
  it("builds a valid input and rejects the null sentinel", () => {
    const input = buildAitbInput(base.mmsi, base.navStatus, base.payloadHash, base.sequence);
    expect(input.mmsi).toBe(base.mmsi);
    expect(() => buildAitbInput(NULL_MMSI, base.navStatus, base.payloadHash, base.sequence)).toThrow();
  });
});
