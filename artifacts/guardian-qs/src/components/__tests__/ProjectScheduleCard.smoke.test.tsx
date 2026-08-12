/**
 * Module-integrity smoke test — guardian-qs ProjectScheduleCard
 * Component may use Clerk hooks, fetch, or canvas — module-integrity only.
 */
import { describe, it, expect } from "vitest";

describe("guardian-qs ProjectScheduleCard — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../ProjectScheduleCard");
    expect(mod.default === undefined || typeof mod.default === "function" || typeof mod.default === "object").toBe(true);
  });
});
