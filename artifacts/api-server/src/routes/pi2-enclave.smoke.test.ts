import { describe, it, expect } from "vitest";

describe("pi2-enclave route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./pi2-enclave.js");
    expect(typeof mod.default).toBe("function");
  });
});
