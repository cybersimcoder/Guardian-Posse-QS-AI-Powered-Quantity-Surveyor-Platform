import { API_BASE } from "./api";
import { authHeaders } from "./auth";
import { getRecruitingSessionId } from "./recruitingApi";
import { ownerKey } from "./recruiting-forward-plan";

export type ApplicationStatus = "shortlisted" | "applied" | "interview" | "offer" | "hired" | "rejected" | "withdrawn";
export const APPLICATION_STATUSES: ApplicationStatus[] = ["shortlisted", "applied", "interview", "offer", "hired", "rejected", "withdrawn"];

export interface CareerResume {
  key: string; source: "scout" | "personal"; id: number; scoutId: number | null; contactId: number | null;
  filename: string; skills: string[]; fitScore: number | null; createdAt: string; primary?: boolean; originalAvailable: boolean;
}
export interface CareerKpis { trackedJobs: number; applied: number; interviews: number; offers: number; portalSubmissions: number }
export interface CareerCandidate { candidateKey: string; contactId: number; name: string; email: string | null; resumes: CareerResume[]; kpis: CareerKpis }
export interface CareerOverview { candidates: CareerCandidate[]; personalResumes: CareerResume[] }
export interface CareerApplication {
  id: number; jobId: number | null; jobTitle: string; companyName: string | null; resumeKey: string; resumeFilename: string;
  status: ApplicationStatus; notes: string; appliedAt: string | null; updatedAt: string; source: "operator_recorded" | "portal_submission";
}
export interface CareerMatch {
  jobId: number; title: string; companyName: string | null; location: string | null; status: string;
  visibility: string; applyUrl: string | null; score: number; matched: string[]; missing: string[]; application: CareerApplication | null;
}
export interface CareerResumeDetail {
  resume: CareerResume; candidateKey: string; candidateName: string; versions: CareerResume[]; matches: CareerMatch[];
  scannedJobs: number; applications: CareerApplication[]; kpis: CareerKpis;
}

async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", "X-Recruiting-Session": getRecruitingSessionId(), ...authHeaders(), ...(init.headers ?? {}) },
  });
  let body: any = null;
  try { body = await res.json(); } catch { /* non-json */ }
  if (!res.ok) throw new Error(body?.message ?? body?.error ?? `Request failed (${res.status})`);
  return body as T;
}

export const careerKeys = {
  all: ["career"] as const,
  overview: (scoutId?: number | null) => ["career", "overview", ownerKey(), scoutId ?? null] as const,
  resume: (key: string) => ["career", "resume", ownerKey(), key] as const,
  baseline: () => ["career", "baseline", ownerKey()] as const,
};

export const getCareerOverview = (scoutId?: number | null) =>
  req<CareerOverview>(`recruiting/career${scoutId ? `?scoutId=${encodeURIComponent(String(scoutId))}` : ""}`);
export const getCareerResume = (key: string) => req<CareerResumeDetail>(`recruiting/career/resumes/${encodeURIComponent(key)}`);
export interface ManualApplicationInput { jobTitle: string; companyName: string; jobReference?: string; status: ApplicationStatus; notes: string; appliedAt: string | null }
export const createCareerApplication = (key: string, body: { jobId: number; status: ApplicationStatus; notes?: string; appliedAt?: string | null } | ManualApplicationInput) =>
  req<{ application: CareerApplication }>(`recruiting/career/resumes/${encodeURIComponent(key)}/applications`, { method: "POST", body: JSON.stringify(body) });
export const updateCareerApplication = (id: number, body: { status: ApplicationStatus; notes?: string; appliedAt?: string | null }) =>
  req<{ application: CareerApplication }>(`recruiting/career/applications/${id}`, { method: "PATCH", body: JSON.stringify(body) });
export const deleteCareerApplication = (id: number) =>
  req<{ ok: boolean }>(`recruiting/career/applications/${id}`, { method: "DELETE" });
export const setPrimaryCareerResume = (key: string) =>
  req<unknown>(`recruiting/career/resumes/${encodeURIComponent(key)}/primary`, { method: "POST", body: "{}" });

export async function downloadCareerOriginal(key: string, filename: string): Promise<void> {
  const res = await fetch(`${API_BASE}recruiting/career/resumes/${encodeURIComponent(key)}/original`, {
    credentials: "include",
    headers: { "X-Recruiting-Session": getRecruitingSessionId(), ...authHeaders() },
  });
  if (!res.ok) throw new Error(`Original unavailable (${res.status})`);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface CareerBaseline {
  resumeCount: number; candidateCount: number;
  unlinkedResumes: { resumeKey: string; filename: string; reason: string }[];
  contactsWithoutResume: { contactId: number; name: string }[];
  legacyHistory: { id: number; source: string; candidateKey: string; jobTitle: string; status: string; resumeKey: string | null; recordedAt: string | null }[];
  portalApplications: { id: number; jobTitle: string; status: string; resumeFilename: string; recordedAt: string | null }[];
  note: string;
  receivedApplications?: ReceivedApplicationIntake[];
}
export interface ReceivedApplicationIntake {
  id: number; jobTitle: string; status: string; resumeFilename: string; candidateName: string | null; candidateEmail: string | null;
  recordedAt: string | null; canImport: boolean; resumeKey: string | null;
}
export const applicationSourceLabel = (s: CareerApplication["source"]) => s === "portal_submission" ? "Received platform submission" : "Operator recorded";
export const getCareerBaseline = () => req<CareerBaseline>("recruiting/career/baseline");
export const linkCareerResumeCandidate = (key: string, contactId: number) =>
  req<unknown>(`recruiting/career/resumes/${encodeURIComponent(key)}/candidate`, { method: "POST", body: JSON.stringify({ contactId }) });
export const linkLegacyPipelineResume = (id: number, resumeKey: string) =>
  req<{ linked: true; resumeKey: string }>(`recruiting/career/baseline/pipeline/${id}/resume`, { method: "POST", body: JSON.stringify({ resumeKey }) });
export const importReceivedApplication = (id: number, contactId?: number) =>
  req<{ resumeKey: string; contactId: number; applicationId: number }>(`recruiting/career/received-applications/${id}/intake`, { method: "POST", body: JSON.stringify(contactId ? { contactId } : {}) });
