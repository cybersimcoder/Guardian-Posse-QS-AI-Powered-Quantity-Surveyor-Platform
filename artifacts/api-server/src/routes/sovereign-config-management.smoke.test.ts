import { describe, it, expect } from "vitest";

describe("sovereign-config-management route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./sovereign-config-management.js");
    expect(typeof mod.default).toBe("function");
  });
});
