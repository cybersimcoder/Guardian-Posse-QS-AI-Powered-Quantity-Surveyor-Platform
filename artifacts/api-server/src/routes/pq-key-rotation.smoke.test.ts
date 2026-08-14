import { describe, it, expect } from "vitest";

describe("pq-key-rotation route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./pq-key-rotation.js");
    expect(typeof mod.default).toBe("function");
  });
});
