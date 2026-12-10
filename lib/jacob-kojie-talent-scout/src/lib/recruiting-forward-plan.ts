import { API_BASE } from "./api";
import { authHeaders, getSession } from "./auth";

export type Decision = "pursue" | "dismiss" | "defer";
export type ScoutPriority = {
  priorityId: string; candidateKey: string;
  scout: { id: number; name: string; roleTitle: string };
  candidate: { contactId: number; fullName: string; title: string | null; companyName: string | null; location: string | null; profileUrl: string | null };
  sources: Array<{ kind: "discovery" | "candidate_upload" | "application_snapshot"; ref: string; basis: string; capturedAt: string }>;
  resumeState: "available" | "profile_only" | "unavailable" | "unusable";
  fit: null | { score: number; matched: string[]; missing: string[]; basis: "candidate_upload" | "retained_application_snapshot" | "stored_sourced_profile_score" };
  evidenceHash: string;
  decision: null | { decision: Decision; actor: string; decidedAt: string; evidenceHash: string };
  linked: boolean; planIds: string[];
};
export type ResumeUsability = "available" | "missing" | "invalid" | "unusable";
export type ApplicationRecord = {
  candidateKey: string; applicationId: number; candidateName: string | null; jobTitle: string | null; companyName: string | null;
  origin: "candidate_self_application"; excludedFromProspects: true; exclusionReason: string;
  linked: false; contactId: null; scoutId: number | null;
  source: null | { kind: "application_snapshot"; ref: string; basis: "retained_application_snapshot"; capturedAt: string; hash: string };
  resumeState: ResumeUsability; linkReason: string;
};
export type ScoutSelfApplication = {
  candidateKey: string; applicationId: number; scoutId: number; origin: "scout_self_application";
  excludedFromProspects: true; exclusionReason: string; resumeState: "available" | "unusable"; createdAt: string;
};
export type PrimaryResume = {
  candidateKey: "primary-resume"; origin: "primary_personal_resume"; excludedFromProspects: true;
  exclusionReason?: string; resumeState: "available" | "unusable" | "missing"; updatedAt?: string;
};
export type ScoutPrioritiesResponse = {
  scouts: Array<{ id: number; name: string; roleTitle: string; priorities: ScoutPriority[] }>;
  applications?: ApplicationRecord[];
  excludedApplications?: Array<ApplicationRecord | ScoutSelfApplication>;
  primaryResume?: PrimaryResume;
  coverage: {
    scouts: number; findings: number; priorities: number;
    retainedApplications?: { checked: number; available: number; missing: number; invalid: number; unusable?: number; linked: number; unlinked: number; excluded?: number };
    excludedSelfApplications?: { candidateJobApplications: number; scoutApplications: number; primaryResume: "available" | "unusable" | "missing" };
  };
  truncated: boolean; evidenceHash: string; sourceBasis: string[];
};
export type MilestoneState = "proposed" | "accepted" | "completed" | "cancelled";
export type Milestone = { id: string; what: string; why: string; evidenceRefs: string[]; proposedDueAt: string | null; ownerAction: string; state: MilestoneState; notes: string | null };
export type PlanStatus = "proposed" | "approved" | "rejected" | "revision_requested" | "stale";
export type CandidatePlan = {
  id: string; generation?: number; revision?: number; version: number; candidateKey: string; scoutId: number; evidenceHash: string; rationale: string;
  status: PlanStatus;
  decision: null | { decision: "approved" | "rejected" | "revision_requested"; actor: string; decidedAt: string; version: number; evidenceHash: string };
  milestones: Milestone[];
};
export type TimelineEvent = { id: string; kind: "stage" | "message_sent" | "message_reply"; from: string | null; to: string; actor: string | null; occurredAt: string; sourceRef: string | null; subject?: string };

export type TimelineResponse = {
  events: TimelineEvent[]; truncated: boolean; asOf: string;
  currentPipeline: null | { id: number; stage: string; lastActivityAt: string };
  linkedScouts: Array<{ id: number; name: string; roleTitle: string }>; hasLinkedScout: boolean;
};

export const planRevision = (p: { revision?: number; version: number }) => p.revision ?? p.version;

export class PlanApiError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); }
}

async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init, credentials: "include",
    headers: { "Content-Type": "application/json", ...authHeaders(), ...(init.headers ?? {}) },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new PlanApiError(body?.message ?? body?.error ?? `Request failed (${res.status})`, res.status, body?.error);
  return body as T;
}

// Cache isolation only; never used for authorization. Namespace comes from the
// verified-session claims the API issues (clerkUserId / verifiedClerkUserId /
// canonicalId). Email-OTP tokens carry no id, so they namespace by email.
// A token we cannot recognise gets an ephemeral random namespace held in
// memory only; no token fragments or digests reach query keys.
let opaqueToken: string | null = null;
let opaqueNs = "";
export function ownerKey(): string {
  const sess = getSession();
  if (!sess) return "anonymous";
  try {
    const raw = sess.token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(raw));
    const id = payload.clerkUserId ?? payload.verifiedClerkUserId ?? payload.canonicalId ?? payload.id;
    if (typeof id === "string" && id) return `${payload.source ?? "session"}:${id}`;
    if (typeof payload.email === "string") return `email:${payload.email.toLowerCase()}`;
  } catch { /* fall through */ }
  if (opaqueToken !== sess.token) {
    opaqueToken = sess.token;
    opaqueNs = `opaque:${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  }
  return opaqueNs;
}
export const planKeys = {
  board: (o: string) => ["recruiting", "forward-plan", o, "board"] as const,
  plans: (o: string, c: string, s: number) => ["recruiting", "forward-plan", o, "plans", c, s] as const,
  timeline: (o: string, c: string, s: number | null) => ["recruiting", "forward-plan", o, "timeline", c, s] as const,
  all: (o: string) => ["recruiting", "forward-plan", o] as const,
};

export const getScoutPriorities = (signal?: AbortSignal) =>
  req<ScoutPrioritiesResponse>("recruiting/agent/scout-priorities", { signal });
export const decidePriority = (priorityId: string, decision: Decision, evidenceHash: string) =>
  req<{ priority: ScoutPriority }>(`recruiting/agent/scout-priorities/${encodeURIComponent(priorityId)}/decision`, { method: "POST", body: JSON.stringify({ decision, evidenceHash }) });
export const generatePlan = (candidateKey: string, input: { scoutId: number; priorityId: string; evidenceHash: string }) =>
  req<{ plan: CandidatePlan }>(`recruiting/agent/candidates/${encodeURIComponent(candidateKey)}/scout-plans`, { method: "POST", body: JSON.stringify(input) });
export const getPlans = (candidateKey: string, scoutId: number, signal?: AbortSignal) =>
  req<{ plans: CandidatePlan[]; evidenceHash: string }>(`recruiting/agent/candidates/${encodeURIComponent(candidateKey)}/scout-plans?scoutId=${scoutId}`, { signal });
export const decidePlan = (planId: string, input: { decision: "approved" | "rejected" | "revision_requested"; generation?: number; revision: number; evidenceHash: string }) =>
  req<{ plan: CandidatePlan }>(`recruiting/agent/scout-plans/${encodeURIComponent(planId)}/decision`, { method: "POST", body: JSON.stringify(input) });
export const patchMilestone = (planId: string, milestoneId: string, input: { generation?: number; revision: number; state?: MilestoneState; proposedDueAt?: string | null; notes?: string | null }) =>
  req<{ plan: CandidatePlan }>(`recruiting/agent/scout-plans/${encodeURIComponent(planId)}/milestones/${encodeURIComponent(milestoneId)}`, { method: "PATCH", body: JSON.stringify(input) });
export const getTimeline = (candidateKey: string, scoutId: number | null, signal?: AbortSignal) =>
  req<TimelineResponse>(`recruiting/agent/candidates/${encodeURIComponent(candidateKey)}/timeline${scoutId == null ? "" : `?scoutId=${scoutId}`}`, { signal });
