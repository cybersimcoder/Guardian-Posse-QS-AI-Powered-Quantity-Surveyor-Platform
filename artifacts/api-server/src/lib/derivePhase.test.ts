import { describe, expect, it } from "vitest";
import { deriveActivePhase, type PhaseInput } from "./derivePhase";

// ─────────────────────────────────────────────────────────────────────────────
// Pure unit tests for active-phase derivation. Covers the four edge cases
// that the /api/projects/:id/phase-context route depends on:
//
//   1. No phases at all              → null
//   2. Every phase is 100% complete  → null (rule: incomplete-only)
//   3. Today falls inside an incomplete phase's range → that phase, inDateRange=true
//   4. Today is before/after all in-range candidates → first incomplete by sortOrder,
//                                                      inDateRange=false (overdue case)
//
// The function also must not mutate its input (defensive sort) and must not
// assume input is pre-sorted.
// ─────────────────────────────────────────────────────────────────────────────

const phase = (over: Partial<PhaseInput> = {}): PhaseInput => ({
  sortOrder: 1,
  plannedStart: "2026-01-01",
  plannedEnd:   "2026-12-31",
  completionPct: 0,
  ...over,
});

describe("deriveActivePhase", () => {
  it("returns null when there are no phases", () => {
    expect(deriveActivePhase([], "2026-05-16")).toBeNull();
  });

  it("returns null when every phase is 100% complete", () => {
    const phases = [
      phase({ sortOrder: 1, completionPct: 100 }),
      phase({ sortOrder: 2, completionPct: 100 }),
    ];
    expect(deriveActivePhase(phases, "2026-05-16")).toBeNull();
  });

  it("picks the in-range incomplete phase and flags inDateRange=true", () => {
    const phases = [
      phase({ sortOrder: 1, plannedStart: "2025-01-01", plannedEnd: "2025-12-31", completionPct: 100 }),
      phase({ sortOrder: 2, plannedStart: "2026-01-01", plannedEnd: "2026-12-31", completionPct: 25 }),
      phase({ sortOrder: 3, plannedStart: "2027-01-01", plannedEnd: "2027-12-31", completionPct: 0 }),
    ];
    const result = deriveActivePhase(phases, "2026-05-16");
    expect(result).not.toBeNull();
    expect(result!.inDateRange).toBe(true);
    expect(result!.phase.sortOrder).toBe(2);
  });

  it("falls back to first incomplete phase when no phase contains today (early)", () => {
    // Today is BEFORE every phase's range → no in-range match; falls back
    // to the first incomplete by sort_order.
    const phases = [
      phase({ sortOrder: 1, plannedStart: "2027-01-01", plannedEnd: "2027-06-30", completionPct: 0 }),
      phase({ sortOrder: 2, plannedStart: "2027-07-01", plannedEnd: "2027-12-31", completionPct: 0 }),
    ];
    const result = deriveActivePhase(phases, "2026-05-16");
    expect(result).not.toBeNull();
    expect(result!.inDateRange).toBe(false);
    expect(result!.phase.sortOrder).toBe(1);
  });

  it("falls back to first incomplete phase when today is past every range (overdue)", () => {
    // Today is AFTER every phase's range; phase 1 is overdue and incomplete →
    // it is returned with inDateRange=false to surface the slip.
    const phases = [
      phase({ sortOrder: 1, plannedStart: "2025-01-01", plannedEnd: "2025-06-30", completionPct: 40 }),
      phase({ sortOrder: 2, plannedStart: "2025-07-01", plannedEnd: "2025-12-31", completionPct: 0 }),
    ];
    const result = deriveActivePhase(phases, "2026-05-16");
    expect(result).not.toBeNull();
    expect(result!.inDateRange).toBe(false);
    expect(result!.phase.sortOrder).toBe(1);
  });

  it("skips complete phases even when today is inside their range", () => {
    // A 100% phase that happens to contain today must NOT be selected.
    const phases = [
      phase({ sortOrder: 1, plannedStart: "2026-01-01", plannedEnd: "2026-12-31", completionPct: 100 }),
      phase({ sortOrder: 2, plannedStart: "2027-01-01", plannedEnd: "2027-12-31", completionPct: 0 }),
    ];
    const result = deriveActivePhase(phases, "2026-05-16");
    expect(result).not.toBeNull();
    expect(result!.inDateRange).toBe(false);
    expect(result!.phase.sortOrder).toBe(2);
  });

  it("respects sortOrder rather than input order", () => {
    // Pass phases in reverse to ensure the function sorts defensively.
    const phases = [
      phase({ sortOrder: 3, plannedStart: "2027-01-01", plannedEnd: "2027-12-31", completionPct: 0 }),
      phase({ sortOrder: 1, plannedStart: "2025-01-01", plannedEnd: "2025-12-31", completionPct: 0 }),
      phase({ sortOrder: 2, plannedStart: "2026-01-01", plannedEnd: "2026-06-30", completionPct: 0 }),
    ];
    const result = deriveActivePhase(phases, "2024-01-01"); // before all ranges
    expect(result!.phase.sortOrder).toBe(1);
  });

  it("treats boundary dates as inclusive (start == today and end == today)", () => {
    const startBoundary = deriveActivePhase(
      [phase({ plannedStart: "2026-05-16", plannedEnd: "2026-12-31", completionPct: 0 })],
      "2026-05-16",
    );
    expect(startBoundary!.inDateRange).toBe(true);

    const endBoundary = deriveActivePhase(
      [phase({ plannedStart: "2026-01-01", plannedEnd: "2026-05-16", completionPct: 0 })],
      "2026-05-16",
    );
    expect(endBoundary!.inDateRange).toBe(true);
  });

  it("does not mutate input array", () => {
    const phases = [
      phase({ sortOrder: 3 }),
      phase({ sortOrder: 1 }),
      phase({ sortOrder: 2 }),
    ];
    const snapshot = phases.map((p) => p.sortOrder);
    deriveActivePhase(phases, "2026-05-16");
    expect(phases.map((p) => p.sortOrder)).toEqual(snapshot);
  });
});
