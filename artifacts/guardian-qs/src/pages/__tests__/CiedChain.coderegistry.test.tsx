/**
 * CODE_REGISTRY integrity tests for CiedChain.tsx.
 *
 * Validates that every entry in CiedChain's CODE_REGISTRY has:
 *  - a non-empty color field
 *  - a color that starts with "#" (hex)
 *  - at least one ICD-10, CPT, and HCPCS code
 *  - a non-empty chain description
 *
 * A blank or non-hex color would make the family label invisible in the
 * Medical Code Registry UI — these assertions catch that before CI ships it.
 */

import { describe, it, expect } from "vitest";
import { CODE_REGISTRY } from "../CiedChain";

describe("CiedChain CODE_REGISTRY — structural integrity", () => {
  it("CODE_REGISTRY is non-empty", () => {
    expect(CODE_REGISTRY.length).toBeGreaterThan(0);
  });

  for (const entry of CODE_REGISTRY) {
    const label = entry.family;

    it(`${label}: has a non-empty color field`, () => {
      expect(typeof entry.color).toBe("string");
      expect(entry.color.trim().length).toBeGreaterThan(0);
    });

    it(`${label}: color field is a valid hex color string (starts with #)`, () => {
      expect(entry.color.trim().startsWith("#")).toBe(true);
    });

    it(`${label}: has at least one ICD-10 code`, () => {
      expect(entry.icd10.length).toBeGreaterThan(0);
    });

    it(`${label}: has at least one CPT code`, () => {
      expect(entry.cpt.length).toBeGreaterThan(0);
    });

    it(`${label}: has at least one HCPCS code`, () => {
      expect(entry.hcpcs.length).toBeGreaterThan(0);
    });

    it(`${label}: has a non-empty chain description`, () => {
      expect(typeof entry.chain).toBe("string");
      expect(entry.chain.trim().length).toBeGreaterThan(0);
    });
  }
});
