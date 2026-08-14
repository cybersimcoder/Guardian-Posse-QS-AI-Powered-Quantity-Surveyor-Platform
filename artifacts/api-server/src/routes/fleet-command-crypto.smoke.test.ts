import { describe, it, expect } from "vitest";

describe("fleet-command-crypto route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./fleet-command-crypto.js");
    expect(typeof mod.default).toBe("function");
  });
});
