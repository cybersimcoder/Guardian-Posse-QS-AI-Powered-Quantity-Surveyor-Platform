/**
 * ClaraNotes Mobile — Thin API layer
 * Constructs absolute URLs from EXPO_PUBLIC_DOMAIN so Expo can reach
 * the shared API server outside the web proxy.
 */

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CnCase {
  id: number;
  userId: string;
  name: string;
  description: string | null;
  outputCount: number;
  pendingApprovals: number;
  createdAt: string;
  updatedAt: string;
}

export interface CnOutput {
  id: number;
  caseId: number;
  userId: string;
  type: 'clinical_note' | 'prior_auth' | 'appeal' | 'summary';
  status: 'draft' | 'approved' | 'exported';
  content: string;
  aiModel: string | null;
  aiDisclosure: string;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CnDashboard {
  totalCases: number;
  totalOutputs: number;
  pendingApprovals: number;
  approvedThisMonth: number;
  usagePercent: number;
  tier: 'free' | 'pro';
  requestsUsed: number;
  requestsCap: number;
  recentOutputs: CnOutput[];
  recentCases: CnCase[];
}

export interface CnAuditEntry {
  id: number;
  userId: string;
  caseId: number | null;
  outputId: number | null;
  action:
    | 'case_created'
    | 'case_updated'
    | 'case_deleted'
    | 'output_generated'
    | 'output_viewed'
    | 'output_edited'
    | 'output_approved'
    | 'output_exported'
    | 'output_deleted';
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface CnGenerateResult {
  content: string;
  outputType: 'clinical_note' | 'prior_auth' | 'appeal' | 'summary';
  aiModel: string;
  aiDisclosure: string;
  uncertaintyFlags: string[];
  generatedAt: string;
}

// ─── Base URL ─────────────────────────────────────────────────────────────────

function getBaseUrl(): string {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  if (domain) return `https://${domain}`;
  return 'http://localhost:3000';
}

// ─── Fetch helpers ────────────────────────────────────────────────────────────

async function get<T>(path: string): Promise<T> {
  const url = `${getBaseUrl()}/api${path}`;
  const res = await fetch(url);
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`API ${res.status}: ${text || res.statusText}`);
  }
  return res.json() as Promise<T>;
}

async function post<T>(path: string, body?: unknown): Promise<T> {
  const url = `${getBaseUrl()}/api${path}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`API ${res.status}: ${text || res.statusText}`);
  }
  if (res.status === 204) return null as unknown as T;
  return res.json() as Promise<T>;
}

async function patch<T>(path: string, body: unknown): Promise<T> {
  const url = `${getBaseUrl()}/api${path}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`API ${res.status}: ${text || res.statusText}`);
  }
  return res.json() as Promise<T>;
}

async function del(path: string): Promise<void> {
  const url = `${getBaseUrl()}/api${path}`;
  const res = await fetch(url, { method: 'DELETE' });
  if (!res.ok && res.status !== 204) {
    const text = await res.text().catch(() => '');
    throw new Error(`API ${res.status}: ${text || res.statusText}`);
  }
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

export const getDashboard = () => get<CnDashboard>('/cn/dashboard');

// ─── Cases ────────────────────────────────────────────────────────────────────

export const listCases = () => get<CnCase[]>('/cn/cases');

export const getCase = (id: number) => get<CnCase>(`/cn/cases/${id}`);

export const createCase = (body: { name: string; description?: string }) =>
  post<CnCase>('/cn/cases', body);

export const updateCase = (id: number, body: { name?: string; description?: string }) =>
  patch<CnCase>(`/cn/cases/${id}`, body);

export const deleteCase = (id: number) => del(`/cn/cases/${id}`);

// ─── Outputs ─────────────────────────────────────────────────────────────────

export const listOutputs = (caseId: number) =>
  get<CnOutput[]>(`/cn/cases/${caseId}/outputs`);

export const createOutput = (
  caseId: number,
  body: { type: CnOutput['type']; content: string; aiModel?: string },
) => post<CnOutput>(`/cn/cases/${caseId}/outputs`, body);

export const approveOutput = (caseId: number, outputId: number) =>
  post<CnOutput>(`/cn/cases/${caseId}/outputs/${outputId}/approve`);

export const deleteOutput = (caseId: number, outputId: number) =>
  del(`/cn/cases/${caseId}/outputs/${outputId}`);

// ─── AI Generation ───────────────────────────────────────────────────────────

export const generateClinicalNote = (body: {
  rawNotes: string;
  patientRef?: string;
  visitType?: string;
}) => post<CnGenerateResult>('/cn/generate/clinical-note', body);

export const generatePriorAuth = (body: {
  procedureDescription: string;
  diagnosis: string;
  clinicalJustification?: string;
  insurerName?: string;
  patientRef?: string;
}) => post<CnGenerateResult>('/cn/generate/prior-auth', body);

export const generateAppeal = (body: {
  denialReason: string;
  procedureDescription: string;
  clinicalJustification?: string;
  additionalEvidence?: string;
  insurerName?: string;
  patientRef?: string;
}) => post<CnGenerateResult>('/cn/generate/appeal', body);

export const generateSummary = (body: {
  documentText: string;
  documentType?: string;
  patientRef?: string;
}) => post<CnGenerateResult>('/cn/generate/summary', body);

// ─── Audit ───────────────────────────────────────────────────────────────────

export const listAudit = (params?: { caseId?: number; limit?: number }) => {
  const qs = new URLSearchParams();
  if (params?.caseId !== undefined) qs.set('caseId', String(params.caseId));
  if (params?.limit !== undefined) qs.set('limit', String(params.limit));
  const q = qs.toString();
  return get<CnAuditEntry[]>(`/cn/audit${q ? `?${q}` : ''}`);
};
