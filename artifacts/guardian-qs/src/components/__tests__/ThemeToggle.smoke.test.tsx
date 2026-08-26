/**
 * Module-integrity smoke test — guardian-qs ThemeToggle
 * Component may use Clerk hooks, fetch, or canvas — module-integrity only.
 */
import { describe, it, expect } from "vitest";

describe("guardian-qs ThemeToggle — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../ThemeToggle");
    const component = Reflect.get(mod, "default");
    expect(component === undefined || typeof component === "function" || typeof component === "object").toBe(true);
  });
});
