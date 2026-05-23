import type { Stage, StageId } from "./types";

// MUST stay in lockstep with `STAGES` in pages/app/Pipeline.tsx — same
// ids, same order. Adding a stage here without wiring Pipeline.tsx is
// safe; renaming or removing one would corrupt saved pipeline rows.
//
// Order field is explicit (not array-index-derived) so a future
// reorder/insert in the middle of the pipeline doesn't silently flip
// downstream funnel math.
export const STAGES: readonly Stage[] = [
  { id: "new",          label: "Sourced",      order: 1, kind: "active",   accent: "slate"   },
  { id: "contacted",    label: "Contacted",    order: 2, kind: "active",   accent: "sky"     },
  { id: "replied",      label: "Replied",      order: 3, kind: "active",   accent: "violet"  },
  { id: "qualified",    label: "Qualified",    order: 4, kind: "active",   accent: "indigo"  },
  { id: "interview",    label: "Interviewing", order: 5, kind: "active",   accent: "amber"   },
  { id: "offer",        label: "Offer",        order: 6, kind: "active",   accent: "lime"    },
  { id: "hired",        label: "Hired",        order: 7, kind: "terminal", accent: "emerald" },
  { id: "rejected",     label: "Rejected",     order: 8, kind: "terminal", accent: "rose"    },
];

export function findStage(id: string): Stage | undefined {
  return STAGES.find((s) => s.id === id);
}

/** Active stages, in display order — useful for funnel/conversion math. */
export function activeStages(): readonly Stage[] {
  return STAGES.filter((s) => s.kind === "active");
}
