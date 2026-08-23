import { describe, it, expect } from "vitest";
import { fpeBaselineStudioRouter } from "./fpe-baseline-studio.js";

describe("fpe-baseline-studio — module integrity", () => {
  it("exports fpeBaselineStudioRouter without import-time crash", () => {
    expect(fpeBaselineStudioRouter).toBeDefined();
    expect(typeof fpeBaselineStudioRouter).toBe("function");
  });
});
