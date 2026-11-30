import { API_BASE } from "./api";
import { authHeaders, getSession } from "./auth";
import { getRecruitingSessionId } from "./recruitingApi";
import { ownerKey } from "./recruiting-forward-plan";

export const EMPLOYEES_TIMEOUT_MS = 35_000;
import type { StaffedEmployee, StaffedEmployeeInput, StaffedEmployeeUpdate, StaffedResume, StaffedHistoryEvent, StaffedEmployeeStatus } from "@workspace/api-client-react";

export type EmployeeStatus = StaffedEmployeeStatus;
export const EMPLOYEE_STATUSES: EmployeeStatus[] = ["active", "available", "ended", "needs_review"];
export const STATUS_LABEL: Record<EmployeeStatus, string> = { active: "Active", available: "Available", ended: "Past", needs_review: "Needs review" };

export type Employee = StaffedEmployee;
export type EmployeeResume = StaffedResume;
export type EmployeeHistoryEntry = StaffedHistoryEvent;
export interface EmployeeDetail { employee: Employee; resumes: EmployeeResume[]; history: EmployeeHistoryEntry[] }
export type CreateEmployeeInput = StaffedEmployeeInput;
export type UpdateEmployeeInput = StaffedEmployeeUpdate;
export interface EmployeeScope { owner: string; email: string }
export const currentEmployeeScope = (): EmployeeScope => ({ owner: ownerKey(), email: getSession()?.email ?? "" });
export const sameEmployeeScope = (a: EmployeeScope, b: EmployeeScope) => a.owner === b.owner && a.email === b.email;
export const employeeKeys = {
  all: ["staffed-employees"] as const,
  list: (s: EmployeeScope) => ["staffed-employees", s.owner, s.email, "list"] as const,
  detail: (s: EmployeeScope, id: number) => ["staffed-employees", s.owner, s.email, "detail", id] as const,
};

export class EmployeeStaleError extends Error { constructor() { super("Scope changed; result discarded"); this.name = "EmployeeStaleError"; } }
export class EmployeeTimeoutError extends Error { constructor(mutating: boolean) {
  super(mutating ? "The request timed out after 35 seconds. The server may or may not have saved it; refresh before retrying." : "Request timed out after 35 seconds");
  this.name = "EmployeeTimeoutError"; } }
export class EmployeeHttpError extends Error {
  constructor(message: string, public status: number, public body: any) { super(message); this.name = "EmployeeHttpError"; }
}

async function req<T>(scope: EmployeeScope, path: string, init: RequestInit = {}, external?: AbortSignal): Promise<T> {
  if (external?.aborted || !sameEmployeeScope(scope, currentEmployeeScope())) throw new EmployeeStaleError();
  const mutating = !!init.method && init.method !== "GET";
  const ctl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  const guard = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { reject(new EmployeeTimeoutError(mutating)); ctl.abort(); }, EMPLOYEES_TIMEOUT_MS);
    onAbort = () => { reject(new EmployeeStaleError()); ctl.abort(); };
    external?.addEventListener("abort", onAbort);
  });
  guard.catch(() => undefined);
  const work = (async () => {
    const res = await fetch(`${API_BASE}${path}`, {
      ...init, credentials: "omit", signal: ctl.signal,
      headers: { "Content-Type": "application/json", Authorization: "", ...authHeaders(), "X-Recruiting-Session": getRecruitingSessionId() },
    });
    let body: any = null;
    try { body = await res.json(); } catch { /* non-json */ }
    if (!res.ok) {
      const d = typeof body?.detail === "string" ? body.detail : typeof body?.message === "string" ? body.message : typeof body?.error === "string" ? body.error : "";
      throw new EmployeeHttpError(d ? `${d} (${res.status})` : `Request failed (${res.status})`, res.status, body);
    }
    return body as T;
  })();
  work.catch(() => undefined);
  try {
    const out = await Promise.race([work, guard]);
    if (!sameEmployeeScope(scope, currentEmployeeScope())) throw new EmployeeStaleError();
    return out;
  } catch (e) {
    if (e instanceof EmployeeStaleError || e instanceof EmployeeTimeoutError) throw e;
    if ((e as Error)?.name === "AbortError") throw new EmployeeStaleError();
    throw e;
  } finally {
    if (timer) clearTimeout(timer);
    if (onAbort) external?.removeEventListener("abort", onAbort);
  }
}

const BASE = "recruiting/employees";
const eid = (id: number) => `${BASE}/${encodeURIComponent(String(id))}`;
export const listEmployees = (s: EmployeeScope, signal?: AbortSignal) => req<{ employees: Employee[] }>(s, BASE, {}, signal).then((r) => r.employees);
export const getEmployee = (s: EmployeeScope, id: number, signal?: AbortSignal) => req<EmployeeDetail>(s, eid(id), {}, signal);
export const createEmployee = (s: EmployeeScope, input: CreateEmployeeInput, signal?: AbortSignal) =>
  req<{ employee: Employee }>(s, BASE, { method: "POST", body: JSON.stringify(input) }, signal).then((r) => r.employee);
export const updateEmployee = (s: EmployeeScope, id: number, input: UpdateEmployeeInput, signal?: AbortSignal) =>
  req<{ employee: Employee }>(s, eid(id), { method: "PATCH", body: JSON.stringify(input) }, signal).then((r) => r.employee);
export const archiveEmployee = (s: EmployeeScope, id: number, version: number, archived: boolean, signal?: AbortSignal) =>
  req<{ employee: Employee }>(s, `${eid(id)}/archive`, { method: "POST", body: JSON.stringify({ version, archived }) }, signal).then((r) => r.employee);

export interface DuplicateCandidate { id: number; fullName: string; email: string | null }
export function duplicateCandidates(e: unknown): DuplicateCandidate[] | null {
  if (e instanceof EmployeeHttpError && e.status === 409 && e.body?.error === "candidate_confirmation_required" && Array.isArray(e.body.candidates)) return e.body.candidates;
  return null;
}
export function existingAssignmentId(e: unknown): number | null {
  if (e instanceof EmployeeHttpError && e.status === 409 && e.body?.error === "employee_assignment_exists" && typeof e.body.employeeId === "number") return e.body.employeeId;
  return null;
}
export const isVersionConflict = (e: unknown) => e instanceof EmployeeHttpError && e.status === 409 && !duplicateCandidates(e) && existingAssignmentId(e) === null;

// ---- pure helpers ----
export const isCurrentlyStaffed = (e: Employee) => !e.archivedAt && e.status === "active";
export type EmployeeView = "active" | "needs_review" | "available" | "past" | "archived";
export function inView(e: Employee, v: EmployeeView): boolean {
  if (v === "archived") return !!e.archivedAt;
  if (e.archivedAt) return false;
  return v === "past" ? e.status === "ended" : e.status === v;
}
export function filterEmployees(list: Employee[], view: EmployeeView, q: string, status: EmployeeStatus | "all"): Employee[] {
  const n = q.trim().toLowerCase();
  return list.filter((e) => inView(e, view) && (status === "all" || e.status === status) &&
    (!n || [e.fullName, e.clientName, e.roleTitle].some((x) => x.toLowerCase().includes(n))));
}
/** Date-only strings are formatted by parsing the text, never via Date, so no timezone shift. */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function fmtDate(v: string | null | undefined): string {
  if (!v) return "Not recorded";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (!m) return v;
  return `${MONTHS[Number(m[2]) - 1] ?? m[2]} ${Number(m[3])}, ${m[1]}`;
}
export function validateAssignment(f: { status: EmployeeStatus; clientName: string; roleTitle: string; startDate: string; endDate: string }): string | null {
  if (!f.clientName.trim()) return "Client is required.";
  if (!f.roleTitle.trim()) return "Role title is required.";
  if (f.status === "active" && f.endDate) return "An active assignment cannot have an end date. Mark it Past or clear the end date.";
  if (f.startDate && f.endDate && f.endDate < f.startDate) return "End date is before start date.";
  return null;
}
const FIELD_LABEL: Record<string, string> = { clientName: "Client", roleTitle: "Role", location: "Location", startDate: "Start date", endDate: "End date", status: "Status", notes: "Notes", preferredResumeId: "Current resume", archivedAt: "Archived" };
function show(k: string, v: unknown): string {
  if (v === null || v === undefined || v === "") return "Not recorded";
  if (k === "startDate" || k === "endDate") return fmtDate(String(v));
  if (k === "status") return STATUS_LABEL[v as EmployeeStatus] ?? String(v);
  if (k === "preferredResumeId") return `Resume #${v}`;
  if (k === "archivedAt") return fmtDate(String(v));
  return String(v);
}
export function describeHistory(h: EmployeeHistoryEntry): string[] {
  const keys = Object.keys(FIELD_LABEL);
  if (!h.before) return keys.filter((k) => k in h.after && h.after[k] !== "" && h.after[k] != null).map((k) => `${FIELD_LABEL[k]}: ${show(k, h.after[k])}`);
  return keys.filter((k) => k in h.after && h.before![k] !== h.after[k]).map((k) => `${FIELD_LABEL[k]}: ${show(k, h.before![k])} to ${show(k, h.after[k])}`);
}
