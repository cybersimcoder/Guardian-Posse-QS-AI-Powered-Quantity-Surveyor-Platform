import { API_BASE } from "./recruitingApi";
import { authHeaders } from "./auth";

export type ImportRow = {
  row: number; name: string; roleTitle: string; brief: string; requirements: string;
  vertical: string; status: "paused" | "active" | "archived"; duplicate: boolean; errors: string[];
};
export type ScoutImportResult = {
  rows: ImportRow[]; valid: number; duplicates: number; invalid: number;
  imported: number; committed: boolean; sequences: Array<{ id: number; name: string }>;
};
export type PipelineFact = { id: number; stage: string; jobTitle: string | null; lastActivityAt: string };
export type ScoutTracking = {
  scoutId: number; candidateCount: number; resumeCount: number;
  stages: Record<string, number>; untracked: number;
};
export type VaultCandidateMatch = {
  resumeId: number; scoutId: number; contactId: number | null; candidateName: string;
  filename: string; sourceScoutName: string; skills: string[]; pipeline: PipelineFact[];
  fit: null | { score: number; matched: string[]; missing: string[]; signals: string[] };
};
export type VaultMatchResult = {
  matches: VaultCandidateMatch[]; scanned: number; eligible: number; returned: number;
  excludedClosed: number; truncated: boolean; asOf: string; scoutName: string;
};

async function request<T>(path: string, init: RequestInit = {}, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${API_BASE}/api/recruiter/${path}`, {
    ...init, signal, credentials: "include",
    headers: { ...authHeaders(), "Content-Type": "application/json", ...init.headers },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? `Request failed (${response.status})`);
  return body;
}

export const previewScoutCsv = (csv: string) =>
  request<ScoutImportResult>("scout-import", { method: "POST", body: JSON.stringify({ csv, commit: false }) });
export const importScoutCsv = (csv: string) =>
  request<ScoutImportResult>("scout-import", { method: "POST", body: JSON.stringify({ csv, commit: true }) });
export const getScoutTracking = (signal?: AbortSignal) =>
  request<{ tracking: ScoutTracking[]; asOf: string }>("scout-tracking", {}, signal);
export const matchScoutVault = (scoutId: number, includeClosed = false, signal?: AbortSignal) =>
  request<VaultMatchResult>(`scouts/${scoutId}/vault-matches?includeClosed=${includeClosed}`, {}, signal);

export const SCOUT_CSV_TEMPLATE =
  'name,roleTitle,brief,requirements,vertical,status\r\n' +
  '"Radiation protection search","Radiation Protection Technician","Find technicians with radiation survey experience.","Survey instrumentation; HAZWOPER","nuclear","paused"\r\n';
