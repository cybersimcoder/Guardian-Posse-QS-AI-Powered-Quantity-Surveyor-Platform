/**
 * Module-integrity smoke test — guardianposse-grid AiGovernerRtosMaritime
 * Page uses HTMLCanvasElement/async timers that fire post-teardown.
 * Module-integrity-only to avoid unhandled jsdom canvas errors.
 */
import { describe, it, expect } from "vitest";

describe("guardianposse-grid AiGovernerRtosMaritime — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../AiGovernerRtosMaritime");
    expect(typeof mod.default).toBe("function");
  });
});
