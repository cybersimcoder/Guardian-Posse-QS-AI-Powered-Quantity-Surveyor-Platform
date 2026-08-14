import { describe, it, expect } from "vitest";

describe("hub-network-control route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./hub-network-control.js");
    expect(typeof mod.default).toBe("function");
  });
});
