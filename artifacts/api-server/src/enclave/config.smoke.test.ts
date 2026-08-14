import { describe, it, expect } from "vitest";

describe("enclave config — module integrity", () => {
  it("exports enclave configuration values without import-time crash", async () => {
    const mod = await import("./config.js");
    // Must export recognisable enclave configuration symbols
    expect(typeof mod).toBe("object");
    expect(Object.keys(mod).length).toBeGreaterThan(0);
    // isEnclaveOffline must be a boolean (or a function returning one)
    const offline = (mod as any).isEnclaveOffline;
    expect(offline === true || offline === false || typeof offline === "function").toBe(true);
  });
});
