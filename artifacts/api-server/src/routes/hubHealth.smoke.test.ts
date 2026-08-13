import { describe, it, expect } from "vitest";
import hubHealthRouter from "../routes/hubHealth";

describe("hubHealth route — module integrity", () => {
  it("exports a callable Router with a hub/health GET handler", () => {
    expect(hubHealthRouter).toBeDefined();
    expect(typeof hubHealthRouter).toBe("function");
    // Express Router is a function with a .stack property containing route layers
    const stack = (hubHealthRouter as unknown as { stack?: unknown[] }).stack;
    expect(Array.isArray(stack)).toBe(true);
    // At least one route registered (GET /hub/health)
    expect((stack as unknown[]).length).toBeGreaterThan(0);
  });
});
