import { describe, it, expect } from "vitest";

describe("gp-home-network route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./gp-home-network.js");
    expect(typeof mod.default).toBe("function");
  });
});
