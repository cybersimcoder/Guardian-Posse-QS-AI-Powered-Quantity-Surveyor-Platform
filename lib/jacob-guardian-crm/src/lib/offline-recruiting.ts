import { getGpSessionToken } from "./gp-auth";
export type RecruitingKind = "resume" | "match" | "outreach";
export interface RecruitingTaskInput {
  kind: RecruitingKind; label: string; resumeText: string; jobText: string;
}
export interface RecruitingTask {
  id: string; label: string; kind: RecruitingKind; input: RecruitingTaskInput;
  result: Record<string, unknown> | null;
  status: "queued" | "running" | "needs_review" | "approved" | "failed" | "cancelled";
  model: string | null; error: string | null; createdAt: string; updatedAt: string;
}
async function request(path = "", body?: unknown): Promise<any> {
  const token = await getGpSessionToken();
  if (!token) throw new Error("The local Hub operator session is unavailable.");
  const response = await fetch(`${import.meta.env.VITE_API_BASE ?? ""}/api/crm/offline-recruiting${path}`, {
    method: body === undefined ? "GET" : "POST", cache: "no-store", credentials: "omit",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? `Local CRM request failed (HTTP ${response.status}).`);
  return data;
}
export const listOfflineRecruitingTasks = (): Promise<RecruitingTask[]> => request();
export const createOfflineRecruitingTask = (input: RecruitingTaskInput): Promise<RecruitingTask> => request("", input);
export const reviewOfflineRecruitingTask = (id: string, result: Record<string, unknown>): Promise<RecruitingTask> =>
  request(`/${encodeURIComponent(id)}/review`, { reviewed: true, result });
export const cancelOfflineRecruitingTask = (id: string): Promise<RecruitingTask> =>
  request(`/${encodeURIComponent(id)}/cancel`, {});
