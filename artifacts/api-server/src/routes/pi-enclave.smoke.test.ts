import { describe, it, expect } from "vitest";

describe("pi-enclave route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./pi-enclave.js");
    expect(typeof mod.piEnclaveRouter).toBe("function");
  });
});
