import { describe, it, expect } from "vitest";

describe("platform-auth route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./platform-auth.js");
    expect(typeof mod.default).toBe("function");
  });
});
