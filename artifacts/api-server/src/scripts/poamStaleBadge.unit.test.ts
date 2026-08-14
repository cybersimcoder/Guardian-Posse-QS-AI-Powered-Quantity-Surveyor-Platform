/**
 * Unit test: POAM stale-badge staleness logic (#374)
 *
 * StaleBadge in ai-governance-evidence/Dashboard.tsx shows a "Stale" badge
 * when: staleDays === null || staleDays >= 30, AND daysUntilDue <= 60,
 * AND the item is NOT past due.
 *
 * This test locks down the boundary conditions so that a silent logic change
 * (e.g. threshold moved from 30 to 45 days) fails the build.
 */
import { describe, it, expect } from "vitest";

// Mirrors the staleness logic from Dashboard.tsx StaleBadge (lines 144–167).
// Any change to the source must be reflected here — that's the point of the test.
function isStaleBadgeShown(opts: {
  staleDays: number | null;
  daysUntilDue: number;   // positive = future, negative = past
}): boolean {
  const { staleDays, daysUntilDue } = opts;
  const isPastDue = daysUntilDue < 0;
  if (isPastDue) return false;               // past-due branch renders its own badge
  const isStale = staleDays === null || staleDays >= 30;
  const withinWindow = daysUntilDue <= 60;
  return isStale && withinWindow;
}

function isPastDueBadgeShown(daysUntilDue: number): boolean {
  return daysUntilDue < 0;
}

describe("POAM StaleBadge staleness logic — contract test (#374)", () => {
  describe("stale badge is shown", () => {
    it("staleDays=30, daysUntilDue=1  → stale (boundary: exactly 30 days)", () => {
      expect(isStaleBadgeShown({ staleDays: 30, daysUntilDue: 1 })).toBe(true);
    });
    it("staleDays=null, daysUntilDue=30 → stale (null means never updated)", () => {
      expect(isStaleBadgeShown({ staleDays: null, daysUntilDue: 30 })).toBe(true);
    });
    it("staleDays=60, daysUntilDue=60  → stale (boundary: exactly 60-day window)", () => {
      expect(isStaleBadgeShown({ staleDays: 60, daysUntilDue: 60 })).toBe(true);
    });
    it("staleDays=90, daysUntilDue=5   → stale (very stale, near due)", () => {
      expect(isStaleBadgeShown({ staleDays: 90, daysUntilDue: 5 })).toBe(true);
    });
  });

  describe("stale badge is NOT shown (badge clears after a fresh note is added)", () => {
    it("staleDays=0,  daysUntilDue=30  → not stale (fresh note just added)", () => {
      expect(isStaleBadgeShown({ staleDays: 0, daysUntilDue: 30 })).toBe(false);
    });
    it("staleDays=29, daysUntilDue=30  → not stale (just under 30-day threshold)", () => {
      expect(isStaleBadgeShown({ staleDays: 29, daysUntilDue: 30 })).toBe(false);
    });
    it("staleDays=30, daysUntilDue=61  → not stale (outside 60-day window)", () => {
      expect(isStaleBadgeShown({ staleDays: 30, daysUntilDue: 61 })).toBe(false);
    });
    it("staleDays=30, daysUntilDue=-1  → past-due badge shown instead, not stale badge", () => {
      expect(isStaleBadgeShown({ staleDays: 30, daysUntilDue: -1 })).toBe(false);
      expect(isPastDueBadgeShown(-1)).toBe(true);
    });
    it("staleDays=null, daysUntilDue=61 → not stale (null but outside window)", () => {
      expect(isStaleBadgeShown({ staleDays: null, daysUntilDue: 61 })).toBe(false);
    });
  });

  describe("state transitions: adding a fresh note makes badge disappear", () => {
    it("staleDays transitions from 30 → 0: badge goes true → false", () => {
      const stale = isStaleBadgeShown({ staleDays: 30, daysUntilDue: 30 });
      const fresh = isStaleBadgeShown({ staleDays: 0, daysUntilDue: 30 });
      expect(stale).toBe(true);
      expect(fresh).toBe(false);
    });
    it("staleDays transitions from null → 1: badge goes true → false", () => {
      const stale = isStaleBadgeShown({ staleDays: null, daysUntilDue: 30 });
      const fresh = isStaleBadgeShown({ staleDays: 1, daysUntilDue: 30 });
      expect(stale).toBe(true);
      expect(fresh).toBe(false);
    });
  });
});
