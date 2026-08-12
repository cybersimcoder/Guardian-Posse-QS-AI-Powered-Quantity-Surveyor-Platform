/**
 * Module-integrity smoke test — guardian-qs SpiderclawJobs
 * Page uses HTMLCanvasElement (chart/WebGL) that fires post-teardown async calls.
 * Module-integrity-only to avoid unhandled jsdom canvas errors.
 */
import { describe, it, expect } from "vitest";

describe("SpiderclawJobs — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../SpiderclawJobs");
    expect(typeof mod.default).toBe("function");
  });
});
