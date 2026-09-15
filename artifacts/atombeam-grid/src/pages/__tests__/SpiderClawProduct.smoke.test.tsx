import { describe, expect, it } from "vitest";

describe("SpiderClaw Standalone product page — smoke", () => {
  it("loads the public installable-product module", async () => {
    const mod = await import("../SpiderClawProduct");
    expect(typeof mod.default).toBe("function");
  });
});