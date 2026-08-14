import { describe, it, expect } from "vitest";

describe("hub-integrity route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./hub-integrity.js");
    expect(typeof mod.default).toBe("function");
  });
});
