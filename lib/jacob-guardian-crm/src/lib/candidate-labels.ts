export const STAGES = ["active", "placed", "on_assignment", "available", "alumni", "archived"] as const;
export const stageLabel = (s: string) => s.replace(/_/g, " ");
export function followUpState(iso: string | null, now = Date.now()): "none" | "overdue" | "scheduled" {
  if (!iso || Number.isNaN(Date.parse(iso))) return "none";
  return Date.parse(iso) < now ? "overdue" : "scheduled";
}
