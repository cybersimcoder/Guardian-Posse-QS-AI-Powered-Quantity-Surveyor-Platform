import { describe, it, expect } from "vitest";

describe("pi-identity-attestation route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./pi-identity-attestation.js");
    expect(typeof mod.default).toBe("function");
  });
});
