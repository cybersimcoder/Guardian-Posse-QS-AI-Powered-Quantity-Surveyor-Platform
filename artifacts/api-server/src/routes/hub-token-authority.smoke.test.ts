import { describe, it, expect } from "vitest";

describe("hub-token-authority route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./hub-token-authority.js");
    expect(typeof mod.default).toBe("function");
  });
});
