import { describe, it, expect } from "vitest";

describe("govrnd-chain-relay route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./govrnd-chain-relay.js");
    expect(typeof mod.default).toBe("function");
  });
});
