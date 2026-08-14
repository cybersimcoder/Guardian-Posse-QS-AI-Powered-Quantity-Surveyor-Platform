import { describe, it, expect } from "vitest";

describe("mcp-intelligence route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./mcp-intelligence.js");
    expect(typeof mod.default).toBe("function");
  });
});
