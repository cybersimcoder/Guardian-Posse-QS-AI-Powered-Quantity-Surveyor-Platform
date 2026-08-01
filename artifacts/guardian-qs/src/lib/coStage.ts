// coStage.ts — Pure helpers for CO stage resolution (FAM-SCO / FAM-WLG)
//
// Extracted from SovereignComposer.tsx so the logic can be unit-tested
// independently of the React component tree.

// ── Types ─────────────────────────────────────────────────────────────────────

// StageEvent matches the JSONB objects written by appendStageEvent() in wlg.ts
export type StageEvent = { stage: string; at: string; actor?: string; hash?: string };

export type CoRecord = {
  id: number;
  co_number: string;
  change_type: string;
  change_title: string;
  deployment_id: string;
  status: string;
  stage_events: StageEvent[];
  receipt_hash: string | null;
  reviewer_note: string | null;
  created_at: string;
  reviewed_at: string | null;
};

// ── Stage index constants ─────────────────────────────────────────────────────
// Matches the STAGES array order in SovereignComposer.tsx:
//   0=Draft  1=Submitted(in transit)  2=Under Review  3=Approved/Denied
//   4=Patch Issued  5=Verified  6=Archived
//
// Note: "submitted" in stage_events means the CO has left the partner's hands
// and is now under review — so we return 2 (Under Review), not 1 (Submitted).

export const STAGE_DRAFT         = 0;
export const STAGE_SUBMITTED     = 1; // used when no stage_events present
export const STAGE_UNDER_REVIEW  = 2;
export const STAGE_REVIEWED      = 3; // approved OR denied
export const STAGE_PATCH_ISSUED  = 4;
export const STAGE_VERIFIED      = 5;
export const STAGE_ARCHIVED      = 6;

// ── resolveCurrentStage ───────────────────────────────────────────────────────
// Maps a single CO's status + stage_events to the 0-based STAGES array index.
// Each CoRecord is independent — only its own stage_events are consulted.
//
// Design guarantee: COs are separate DB rows with separate stage_events arrays.
// A denied CO's events cannot bleed into a resubmitted CO for the same
// change_type because the resubmission creates a brand-new row.
export function resolveCurrentStage(co: CoRecord): number {
  const stages = (co.stage_events ?? []).map(e => e.stage);

  if (stages.includes("archived"))                                          return STAGE_ARCHIVED;
  if (stages.includes("verified"))                                          return STAGE_VERIFIED;
  if (stages.includes("patch_issued") || co.status === "patch_issued")     return STAGE_PATCH_ISSUED;
  if (
    stages.includes("approved") || stages.includes("denied") ||
    co.status === "approved"    || co.status === "denied"
  )                                                                         return STAGE_REVIEWED;
  if (stages.includes("submitted"))                                         return STAGE_UNDER_REVIEW;

  return STAGE_DRAFT;
}

// ── getStageEventForName ──────────────────────────────────────────────────────
// Returns the first event in stage_events whose stage name matches `name`,
// or undefined if not present.
export function getStageEventForName(co: CoRecord, name: string): StageEvent | undefined {
  return (co.stage_events ?? []).find(e => e.stage === name);
}
