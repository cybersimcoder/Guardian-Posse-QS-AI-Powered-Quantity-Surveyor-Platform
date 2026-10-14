import type { CrmCandidate, CrmCandidateList, CrmCandidateDetail, CrmCandidateUpdate } from "@workspace/api-client-react";
import { crmFetch } from "./crm-api";

// crmFetch only authorizes canonical same-origin /api/crm routes. The existing
// CRM Vite proxy handles those paths in preview as well as production.
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await crmFetch(`/api/crm/candidates${path}`, {
    ...init, headers: { "Content-Type": "application/json", ...init?.headers },
  });
  let body: any;
  try { body = await response.json(); }
  catch { throw new Error("Candidate API returned no usable result."); }
  if (!response.ok) throw new Error(body?.error ?? `Candidate request failed (${response.status}).`);
  return body as T;
}
export function listCandidateRelationships(beforeId?: number): Promise<CrmCandidateList> {
  return request(beforeId ? `?beforeId=${beforeId}` : "");
}
export function getCandidateRelationship(id: number, beforeEventId?: number): Promise<CrmCandidateDetail> {
  return request(`/${id}${beforeEventId ? `?beforeEventId=${beforeEventId}` : ""}`);
}
export function updateCandidateRelationship(id: number, input: CrmCandidateUpdate): Promise<CrmCandidate> {
  return request(`/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}
