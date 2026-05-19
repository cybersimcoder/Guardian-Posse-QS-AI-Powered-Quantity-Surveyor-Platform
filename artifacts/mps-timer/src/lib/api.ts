// Thin fetch wrapper for MPS endpoints under /api/mps/*.
// Auth is owned by Clerk (cookies) — no token handling here. `credentials:
// "include"` ensures the Clerk session cookie is sent on same-origin requests.

export interface MpsUser { id: string; email: string; name: string; role: "admin" | "employee" }
export interface MpsEmployee { id: string; name: string; email: string }
export interface MpsProject {
  id: number;
  name: string;
  description: string | null;
  completed: boolean;
  completedAt: string | null;
  createdAt: string;
}
export interface MpsTimeEntry {
  id: number;
  employeeId: string;
  projectId: number;
  startTime: string;
  endTime: string | null;
  breakSeconds: number;
  breakStartTime: string | null;
  durationSeconds: number | null;
  notes: string | null;
  isActive: boolean;
  date: string;
  project?: MpsProject;
  employee?: MpsEmployee;
}
export interface MpsStats {
  totalSeconds: number;
  totalEntries: number;
  activeCount: number;
  byProject: { project: string; seconds: number }[];
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const API_BASE = "/api";

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? safeJson(text) : null;
  if (!res.ok) {
    const msg = (data && (data.message || data.error)) || `HTTP ${res.status}`;
    throw new ApiError(msg, res.status, data?.error);
  }
  return data as T;
}

function safeJson(text: string): any { try { return JSON.parse(text); } catch { return null; } }

export const api = {
  me: () => request<{ user: MpsUser; employee: MpsEmployee }>("GET", "/mps/me"),

  employees: () => request<MpsEmployee[]>("GET", "/mps/employees"),

  projects: (includeCompleted = false) =>
    request<MpsProject[]>("GET", `/mps/projects${includeCompleted ? "?includeCompleted=1" : ""}`),
  createProject: (b: { name: string; description?: string }) =>
    request<MpsProject>("POST", "/mps/projects", b),
  completeProject: (id: number) => request<MpsProject>("POST", `/mps/projects/${id}/complete`),
  uncompleteProject: (id: number) => request("DELETE", `/mps/projects/${id}/complete`),
  deleteProject: (id: number) => request("DELETE", `/mps/projects/${id}`),

  timeEntries: (q?: { from?: string; to?: string }) => {
    const params = new URLSearchParams();
    if (q?.from) params.set("from", q.from);
    if (q?.to) params.set("to", q.to);
    const qs = params.toString();
    return request<MpsTimeEntry[]>("GET", `/mps/time-entries${qs ? `?${qs}` : ""}`);
  },
  startTimer: (b: { projectId?: number; projectName?: string; notes?: string; localDate?: string }) =>
    request<MpsTimeEntry>("POST", "/mps/time-entries", b),
  patchEntry: (id: number, b: { action?: "pause" | "resume" | "stop" | "edit"; notes?: string | null; startTime?: string; endTime?: string; breakSeconds?: number }) =>
    request<MpsTimeEntry>("PATCH", `/mps/time-entries/${id}`, b),
  deleteEntry: (id: number) => request("DELETE", `/mps/time-entries/${id}`),

  stats: () => request<MpsStats>("GET", "/mps/stats"),
};
