/**
 * Module-integrity smoke test — guardianposse-grid FullChainAudit
 * Page uses HTMLCanvasElement/async timers that fire post-teardown.
 * Module-integrity-only to avoid unhandled jsdom canvas errors.
 */
import { describe, it, expect } from "vitest";

describe("guardianposse-grid FullChainAudit — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../FullChainAudit");
    expect(typeof mod.default).toBe("function");
  });
});
