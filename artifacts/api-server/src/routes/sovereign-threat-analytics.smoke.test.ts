import { describe, it, expect } from "vitest";

describe("sovereign-threat-analytics route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./sovereign-threat-analytics.js");
    expect(typeof mod.default).toBe("function");
  });
});
