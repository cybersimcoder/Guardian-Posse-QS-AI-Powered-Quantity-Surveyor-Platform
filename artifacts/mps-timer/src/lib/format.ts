// Format seconds → HH:MM:SS for display. Negative values clamped at 0
// because they almost always indicate clock skew or a corrupted entry.
export function formatHMS(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

// "2h 34m" — human display where seconds don't matter (project totals, etc.)
export function formatHoursMinutes(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

// "Decimal hours" — for payroll/CSV. Rounded to 2 decimals.
export function decimalHours(seconds: number): number {
  return Math.round((Math.max(0, seconds) / 3600) * 100) / 100;
}

export function todayLocalISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function formatLocalDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" });
}

export function formatLocalDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { dateStyle: "medium" });
}

// Compute live elapsed seconds for an active entry. Mirrors the server-side
// stop computation so the running display ≈ what gets persisted on stop.
export function liveElapsedSeconds(entry: {
  startTime: string;
  breakSeconds: number;
  breakStartTime: string | null;
  isActive: boolean;
  endTime?: string | null;
  durationSeconds?: number | null;
}, now: number = Date.now()): number {
  if (!entry.isActive) return entry.durationSeconds ?? 0;
  const start = new Date(entry.startTime).getTime();
  const openBreak = entry.breakStartTime ? Math.floor((now - new Date(entry.breakStartTime).getTime()) / 1000) : 0;
  const base = Math.floor((now - start) / 1000);
  return Math.max(0, base - entry.breakSeconds - openBreak);
}
