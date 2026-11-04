import type { QueryClient } from "@tanstack/react-query";

/** HTTP status from a generated-client error, if any. */
export function errStatus(e: unknown): number | undefined {
  if (e && typeof e === "object" && "status" in e) {
    const n = Number((e as { status: unknown }).status);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

/** Server error message text, if the generated client attached one. */
export function errMessage(e: unknown): string {
  if (e && typeof e === "object") {
    const d = (e as { data?: unknown }).data;
    if (d && typeof d === "object" && "error" in d && typeof (d as { error: unknown }).error === "string") return (d as { error: string }).error;
  }
  return "";
}

/**
 * A definite rejection (4xx) means the server refused the request; anything else
 * (network failure, 5xx, unknown) is uncertain and must be retried with the same key/body.
 */
export function isUncertain(e: unknown): boolean {
  const s = errStatus(e);
  return s === undefined || s >= 500 || s === 408 || s === 429;
}

export function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // RFC 4122 v4 fallback
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

const CRM_PREFIXES = ["/api/crm/contacts", "/api/crm/strategy-import-review", "/api/crm/meetings", "/api/crm/deals", "/api/crm/follow-ups"];

/** Invalidate contact lists/detail, review, journey (meetings/deals) and follow-up caches. */
export function invalidateCrmContactData(qc: QueryClient) {
  return qc.invalidateQueries({
    predicate: q => {
      const k = q.queryKey[0];
      return typeof k === "string" && CRM_PREFIXES.some(p => k.startsWith(p));
    },
  });
}

/** ISO -> value for <input type="datetime-local"> in the browser's zone. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function fromLocalInput(v: string): string | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function validTimeZone(tz: string): boolean {
  if (!tz) return false;
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; }
}

export function formatInZone(iso: string, tz: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" }).format(new Date(iso));
  } catch { return new Date(iso).toLocaleString(); }
}
