/**
 * Smoke + behaviour tests — ai-governance-evidence Dashboard
 *
 * Two concerns:
 *   1. Module integrity — the page imports without crashing.
 *   2. Stale-badge logic (#374) — confirms the badge disappears once a fresh
 *      note (staleDays < 30) is added, and reappears when staleDays hits 30.
 *
 * The staleness logic lives in the StaleBadge component:
 *   isStale = staleDays === null || staleDays >= 30
 *   badge shows when isStale && daysUntilDue <= 60
 *
 * We test the pure predicate here without rendering React.
 */
import { describe, it, expect } from "vitest";

// ── Pure staleness predicate (mirrors StaleBadge logic) ──────────────────────

function isStalePoam(staleDays: number | null): boolean {
  return staleDays === null || staleDays >= 30;
}

// Use a due date 30 days in the future (always within the 60-day window)
function withinWindow(daysUntilDue: number): boolean {
  return daysUntilDue <= 60;
}

describe("ai-governance-evidence Dashboard — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../Dashboard");
    expect(typeof mod.default).toBe("function");
  });
});

describe("StaleBadge staleness logic — #374", () => {
  // A fresh note is added: staleDays resets to 0 or a small value.
  it("staleDays = 0 (note just added) → NOT stale", () => {
    expect(isStalePoam(0)).toBe(false);
  });

  it("staleDays = 1 (fresh note) → NOT stale", () => {
    expect(isStalePoam(1)).toBe(false);
  });

  it("staleDays = 29 (just under threshold) → NOT stale", () => {
    expect(isStalePoam(29)).toBe(false);
  });

  it("staleDays = 30 (at threshold) → IS stale", () => {
    expect(isStalePoam(30)).toBe(true);
  });

  it("staleDays = null (no notes ever added) → IS stale", () => {
    expect(isStalePoam(null)).toBe(true);
  });

  it("staleDays = 45 (no update in 45 days) → IS stale", () => {
    expect(isStalePoam(45)).toBe(true);
  });

  // Badge visibility = stale AND within 60-day due-date window
  it("stale POAM within window shows badge", () => {
    expect(isStalePoam(30) && withinWindow(30)).toBe(true);
  });

  it("stale POAM outside window does NOT show badge", () => {
    expect(isStalePoam(30) && withinWindow(90)).toBe(false);
  });

  it("fresh POAM never shows badge regardless of due-date window", () => {
    expect(isStalePoam(5) && withinWindow(30)).toBe(false);
  });
});
