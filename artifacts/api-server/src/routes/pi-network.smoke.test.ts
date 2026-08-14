import { describe, it, expect } from "vitest";

describe("pi-network route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./pi-network.js");
    expect(typeof mod.default).toBe("function");
  });
});
