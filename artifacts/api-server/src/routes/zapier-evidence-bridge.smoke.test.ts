import { describe, it, expect } from "vitest";

describe("zapier-evidence-bridge route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./zapier-evidence-bridge.js");
    expect(typeof mod.default).toBe("function");
  });
});
