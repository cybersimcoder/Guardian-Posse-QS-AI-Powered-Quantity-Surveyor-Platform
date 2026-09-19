import { describe, expect, it } from "vitest";
import {
  NIST_800_160_SOURCES,
  VOLUME_1_PROCESS_GROUPS,
  VOLUME_2_GOALS,
  VOLUME_2_OBJECTIVES,
  VOLUME_2_TECHNIQUES,
  validateNist800160Catalog,
} from "./nist800160Catalog.js";

describe("NIST SP 800-160 Rev. 1 alignment catalogs", () => {
  it("pins both official source URLs and supplied SHA-256 digests", () => {
    expect(NIST_800_160_SOURCES.v1.url).toMatch(/^https:\/\/nvlpubs\.nist\.gov\//);
    expect(NIST_800_160_SOURCES.v2.url).toMatch(/^https:\/\/nvlpubs\.nist\.gov\//);
    expect(NIST_800_160_SOURCES.v1.sha256).toBe("eced250e47e542698ddfd5e72bd7feae14268e72a1e9ea49af9984c0e01ff7b8");
    expect(NIST_800_160_SOURCES.v2.sha256).toBe("d3e9830faadfd1e7a43392194320c5203935c3d7f30f78896b55a8a53e0f0b15");
  });

  it("contains all Vol 1 groups, lifecycle processes, and appendix locators", () => {
    expect(VOLUME_1_PROCESS_GROUPS).toHaveLength(4);
    expect(VOLUME_1_PROCESS_GROUPS.map(group => group.locator)).toEqual([
      "Appendix H", "Appendix I", "Appendix J", "Appendix K",
    ]);
    expect(VOLUME_1_PROCESS_GROUPS.flatMap(group => group.processes)).toHaveLength(30);
    expect(VOLUME_1_PROCESS_GROUPS.every(group => group.processes.every(process => process.locator === group.locator))).toBe(true);
    expect(VOLUME_1_PROCESS_GROUPS.flatMap(group => group.processes).map(process => process.id)).toEqual([
      ...Array.from({ length: 14 }, (_, index) => `H.${index + 1}`),
      ...Array.from({ length: 8 }, (_, index) => `I.${index + 1}`),
      ...Array.from({ length: 6 }, (_, index) => `J.${index + 1}`),
      "K.1", "K.2",
    ]);
  });

  it("contains the four goals, objectives, and all 14 techniques from Vol 2", () => {
    expect(VOLUME_2_GOALS.map(goal => goal.name)).toEqual(["Anticipate", "Withstand", "Recover", "Adapt"]);
    expect(VOLUME_2_OBJECTIVES).toHaveLength(8);
    expect(VOLUME_2_TECHNIQUES).toHaveLength(14);
    expect(VOLUME_2_TECHNIQUES).toContain("Contextual Awareness");
  });

  it("rejects drift into fake SP 800-53 controls", () => {
    expect(validateNist800160Catalog()).toEqual([]);
    const serialized = JSON.stringify({ ...NIST_800_160_SOURCES, fake: "AC-2" });
    expect(serialized).toContain("AC-2");
    expect(JSON.stringify(VOLUME_2_TECHNIQUES)).not.toMatch(/\b[A-Z]{2}-\d+\b/);
  });
});