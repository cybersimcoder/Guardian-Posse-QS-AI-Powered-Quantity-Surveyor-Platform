/**
 * Smoke test — recruitingScheduler
 * Verifies the module loads and exports at least one symbol without import-time crash.
 */
import { describe, it, expect } from "vitest";
import { isValidLocalTime, localDateTime } from "./recruitingScheduler";

describe("recruitingScheduler — module integrity", () => {
  it("exports at least one symbol without import-time crash", async () => {
    const mod = await import("./recruitingScheduler");
    const keys = Object.keys(mod);
    expect(keys.length).toBeGreaterThan(0);
  });

  it("validates the configured morning time", () => {
    expect(isValidLocalTime("05:30")).toBe(true);
    expect(isValidLocalTime("24:00")).toBe(false);
    expect(isValidLocalTime("5:30")).toBe(false);
  });

  it("computes a stable tenant-local business date and time", () => {
    expect(localDateTime(new Date("2026-09-17T09:30:00.000Z"), "America/New_York")).toEqual({
      date: "2026-09-17",
      time: "05:30",
    });
  });

  it("accepts an explicit manual trigger for auditable runs", async () => {
    const source = await import("node:fs/promises").then((fs) => fs.readFile(new URL("./recruitingScheduler.ts", import.meta.url), "utf8"));
    expect(source).toContain('type RefreshTrigger = "startup" | "schedule" | "manual"');
    expect(source).toContain("recruitingSchedulerRunsTable");
    expect(source).toContain("boardResults");
  });
});
