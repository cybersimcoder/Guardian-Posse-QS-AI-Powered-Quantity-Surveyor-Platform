/**
 * Module-integrity smoke test — guardian-qs SpiderclawCmmcCoach
 * Page uses HTMLCanvasElement (chart/WebGL) that fires post-teardown async calls.
 * Module-integrity-only to avoid unhandled jsdom canvas errors.
 */
import { describe, it, expect } from "vitest";

describe("SpiderclawCmmcCoach — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../SpiderclawCmmcCoach");
    expect(typeof mod.default).toBe("function");
  });
});
