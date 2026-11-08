import { describe, expect, it } from "vitest";
import { collectedCmmcControls } from "./cmmcCollectionCoverage.js";

describe("project CMMC collection coverage", () => {
  it("counts L1 and L2 references once per canonical requirement", () => {
    expect(collectedCmmcControls([
      { controlId: "AC.L1-3.1.1", state: "accepted" },
      { controlId: "AC.L2-3.1.1", state: "suggested" },
      { controlId: "CMMC:3.1.1", state: "suggested" },
      { controlId: " au.l2-3.3.1 ", state: "suggested" },
    ])).toBe(2);
  });
  it("excludes rejected links and identifiers outside the 110 baseline", () => {
    expect(collectedCmmcControls([
      { controlId: "3.1.1", state: "rejected" },
      { controlId: "3.1.999", state: "suggested" },
      { controlId: "AC.L3-3.1.1", state: "suggested" },
      { controlId: "unmapped", state: "accepted" },
    ])).toBe(0);
    expect(collectedCmmcControls([])).toBe(0);
  });
});
