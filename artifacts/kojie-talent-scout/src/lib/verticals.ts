// Vertical = the professional discipline a scout sources for (free-form text
// column on the scout, e.g. "nuclear", "medical"). Both the Scouts list and
// the Inbox group cards by vertical, so the display label lives here as the
// single source of truth to keep the two surfaces in lock-step.
// Sentinel bucket for messages whose scout row can't be resolved (scouts
// query still loading, failed, or the scout was archived mid-session). Kept
// explicit and neutral rather than defaulting to a real discipline so the
// Inbox never silently mislabels a message's vertical — STRICT-HONESTY.
export const UNCATEGORIZED_VERTICAL = "__uncategorized__";

export function verticalLabel(v: string): string {
  const key = (v ?? "nuclear").toLowerCase();
  if (key === UNCATEGORIZED_VERTICAL) return "Uncategorized";
  if (key === "nuclear") return "Nuclear";
  if (key === "medical") return "Medical";
  return key.replace(/^./, (c) => c.toUpperCase());
}

// Stable sort key for ordering vertical groups: most-populated first, then
// alphabetical. The Uncategorized sentinel always sinks to the bottom
// regardless of count so a stale-metadata bucket never jumps the queue.
// Shared so Scouts and Inbox order their sections identically.
export function compareVerticalGroups(
  a: [string, number],
  b: [string, number],
): number {
  const aUncat = a[0] === UNCATEGORIZED_VERTICAL;
  const bUncat = b[0] === UNCATEGORIZED_VERTICAL;
  if (aUncat !== bUncat) return aUncat ? 1 : -1;
  return b[1] - a[1] || a[0].localeCompare(b[0]);
}
