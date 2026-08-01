// coStage.test.ts — unit tests for resolveCurrentStage
//
// Covers:
//   1. Fresh CO (no stage_events)           → Draft (0) or Submitted (1-before-send)
//   2. Submitted CO (under review)           → Under Review (2)
//   3. Denied CO                             → Reviewed (3)
//   4. Approved CO                           → Reviewed (3)
//   5. Patch-issued CO                       → Patch Issued (4)
//   6. Verified CO                           → Verified (5)
//   7. Archived CO                           → Archived (6)
//   8. Resubmit scenario: original denied CO resolves to 3, new submitted CO
//      resolves to 2 — each resolves independently from its own stage_events.
//   9. Paranoia: denied events from CO#1 are never mixed into CO#2's events
//      (each CoRecord carries only its own stage_events array).

import { describe, it, expect } from "vitest";
import {
  resolveCurrentStage,
  getStageEventForName,
  type CoRecord,
  STAGE_DRAFT,
  STAGE_UNDER_REVIEW,
  STAGE_REVIEWED,
  STAGE_PATCH_ISSUED,
  STAGE_VERIFIED,
  STAGE_ARCHIVED,
} from "./coStage.js";

// ── Minimal CoRecord factory ──────────────────────────────────────────────────

function makeCo(overrides: Partial<CoRecord> = {}): CoRecord {
  return {
    id: 1,
    co_number: "WLG-2026-00001",
    change_type: "patch",
    change_title: "Test CO",
    deployment_id: "DEPLOY-001",
    status: "pending",
    stage_events: [],
    receipt_hash: null,
    reviewer_note: null,
    created_at: new Date().toISOString(),
    reviewed_at: null,
    ...overrides,
  };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("resolveCurrentStage", () => {

  // 1. No stage events yet — CO is a bare shell (Draft)
  it("returns Draft (0) when stage_events is empty and status is pending", () => {
    const co = makeCo({ status: "pending", stage_events: [] });
    expect(resolveCurrentStage(co)).toBe(STAGE_DRAFT);
  });

  // 2. Submitted event present → Under Review
  it("returns Under Review (2) when stage_events contains 'submitted'", () => {
    const co = makeCo({
      status: "pending",
      stage_events: [{ stage: "submitted", at: new Date().toISOString(), actor: "partner@example.com" }],
    });
    expect(resolveCurrentStage(co)).toBe(STAGE_UNDER_REVIEW);
  });

  // 3. Denied CO
  it("returns Reviewed (3) for a denied CO (stage_events includes 'denied')", () => {
    const co = makeCo({
      status: "denied",
      stage_events: [
        { stage: "submitted", at: "2026-08-01T10:00:00Z" },
        { stage: "denied",    at: "2026-08-01T11:00:00Z" },
      ],
    });
    expect(resolveCurrentStage(co)).toBe(STAGE_REVIEWED);
  });

  // 3b. Denied via status column alone (no 'denied' event yet written)
  it("returns Reviewed (3) when status='denied' even if stage_events only has 'submitted'", () => {
    const co = makeCo({
      status: "denied",
      stage_events: [{ stage: "submitted", at: "2026-08-01T10:00:00Z" }],
    });
    expect(resolveCurrentStage(co)).toBe(STAGE_REVIEWED);
  });

  // 4. Approved CO
  it("returns Reviewed (3) for an approved CO", () => {
    const co = makeCo({
      status: "approved",
      stage_events: [
        { stage: "submitted", at: "2026-08-01T10:00:00Z" },
        { stage: "approved",  at: "2026-08-01T12:00:00Z", hash: "abc123" },
      ],
    });
    expect(resolveCurrentStage(co)).toBe(STAGE_REVIEWED);
  });

  // 5. Patch issued
  it("returns Patch Issued (4) when stage_events includes 'patch_issued'", () => {
    const co = makeCo({
      status: "patch_issued",
      stage_events: [
        { stage: "submitted",    at: "2026-08-01T10:00:00Z" },
        { stage: "approved",     at: "2026-08-01T12:00:00Z" },
        { stage: "patch_issued", at: "2026-08-01T14:00:00Z" },
      ],
    });
    expect(resolveCurrentStage(co)).toBe(STAGE_PATCH_ISSUED);
  });

  // 5b. Patch issued via status column
  it("returns Patch Issued (4) when status='patch_issued' even with no patch_issued event", () => {
    const co = makeCo({
      status: "patch_issued",
      stage_events: [
        { stage: "submitted", at: "2026-08-01T10:00:00Z" },
        { stage: "approved",  at: "2026-08-01T12:00:00Z" },
      ],
    });
    expect(resolveCurrentStage(co)).toBe(STAGE_PATCH_ISSUED);
  });

  // 6. Verified
  it("returns Verified (5) when stage_events includes 'verified'", () => {
    const co = makeCo({
      status: "verified",
      stage_events: [
        { stage: "submitted",    at: "2026-08-01T10:00:00Z" },
        { stage: "approved",     at: "2026-08-01T12:00:00Z" },
        { stage: "patch_issued", at: "2026-08-01T14:00:00Z" },
        { stage: "verified",     at: "2026-08-01T16:00:00Z" },
      ],
    });
    expect(resolveCurrentStage(co)).toBe(STAGE_VERIFIED);
  });

  // 7. Archived
  it("returns Archived (6) when stage_events includes 'archived'", () => {
    const co = makeCo({
      status: "archived",
      stage_events: [
        { stage: "submitted",    at: "2026-08-01T10:00:00Z" },
        { stage: "denied",       at: "2026-08-01T11:00:00Z" },
        { stage: "archived",     at: "2026-08-01T12:00:00Z" },
      ],
    });
    expect(resolveCurrentStage(co)).toBe(STAGE_ARCHIVED);
  });

  // ── 8. Resubmit scenario (core regression for task #705) ─────────────────────
  // A partner submits CO#1, it gets denied, then they submit CO#2 for the same
  // change_type. The two COs are separate DB rows with independent stage_events.
  // resolveCurrentStage must return the correct stage for each CO independently.

  describe("resubmit after denial", () => {
    const co1Denied = makeCo({
      id: 1,
      co_number: "WLG-2026-00001",
      change_type: "patch",
      status: "denied",
      stage_events: [
        { stage: "submitted", at: "2026-08-01T09:00:00Z", actor: "partner@example.com" },
        { stage: "denied",    at: "2026-08-01T10:00:00Z" },
      ],
      reviewed_at: "2026-08-01T10:00:00Z",
      reviewer_note: "Out of scope — please revise",
    });

    // CO#2: brand-new row created after the denial; only its own events present
    const co2Resubmitted = makeCo({
      id: 2,
      co_number: "WLG-2026-00002",
      change_type: "patch",       // same change_type as CO#1
      status: "pending",
      stage_events: [
        { stage: "submitted", at: "2026-08-01T11:00:00Z", actor: "partner@example.com" },
      ],
      reviewed_at: null,
      reviewer_note: null,
    });

    it("denied original CO (CO#1) resolves to Reviewed (3)", () => {
      expect(resolveCurrentStage(co1Denied)).toBe(STAGE_REVIEWED);
    });

    it("resubmitted CO (CO#2) resolves to Under Review (2)", () => {
      expect(resolveCurrentStage(co2Resubmitted)).toBe(STAGE_UNDER_REVIEW);
    });

    it("resolving CO#2 is unaffected by CO#1's denied event", () => {
      // Paranoia check: if someone accidentally merged CO#1's events into CO#2,
      // the stage would jump to 3 (Reviewed) instead of 2 (Under Review).
      // Confirm CO#2's clean stage_events prevents that.
      const contaminated = {
        ...co2Resubmitted,
        // Simulate the bug: CO#1's denied event somehow appears in CO#2
        stage_events: [
          ...co1Denied.stage_events,
          ...co2Resubmitted.stage_events,
        ],
      };
      // The contaminated record WOULD resolve to Reviewed (3) — demonstrating
      // the bug that row-isolation prevents.
      expect(resolveCurrentStage(contaminated)).toBe(STAGE_REVIEWED);

      // The real CO#2 (clean) correctly resolves to Under Review (2)
      expect(resolveCurrentStage(co2Resubmitted)).toBe(STAGE_UNDER_REVIEW);
    });

    it("both COs can be resolved in a list without cross-contamination", () => {
      const orders = [co1Denied, co2Resubmitted];
      const stages = orders.map(resolveCurrentStage);
      expect(stages).toEqual([STAGE_REVIEWED, STAGE_UNDER_REVIEW]);
    });
  });

  // ── 9. getStageEventForName helper ───────────────────────────────────────────

  it("getStageEventForName returns the matching event by stage name", () => {
    const co = makeCo({
      stage_events: [
        { stage: "submitted", at: "2026-08-01T09:00:00Z" },
        { stage: "denied",    at: "2026-08-01T10:00:00Z" },
      ],
    });
    const event = getStageEventForName(co, "denied");
    expect(event).toBeDefined();
    expect(event!.stage).toBe("denied");
  });

  it("getStageEventForName returns undefined for a missing stage name", () => {
    const co = makeCo({
      stage_events: [{ stage: "submitted", at: "2026-08-01T09:00:00Z" }],
    });
    expect(getStageEventForName(co, "approved")).toBeUndefined();
  });
});
