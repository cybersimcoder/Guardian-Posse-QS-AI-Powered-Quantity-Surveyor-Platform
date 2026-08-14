import { describe, it, expect } from "vitest";

describe("cmmc-evidence-hub route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./cmmc-evidence-hub.js");
    expect(typeof mod.default).toBe("function");
  });
});
