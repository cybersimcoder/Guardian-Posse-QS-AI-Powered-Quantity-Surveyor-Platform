import {
  customFetch,
  getGetProjectFileGovernanceUrl,
  getCreateGovernedProjectUrl,
  getCaptureGovernedFileUrl,
  getGetGovernedAssetUrl,
  getReviewGovernedAssetUrl,
  getVerifyGovernedFileUrl,
  getRecaptureGovernedProjectUrl,
  getExportGovernedAssetUrl,
  type PfDetail,
  type PfRegister,
  type PfProjectInput,
  type PfReviewInputDecision,
} from '@workspace/api-client-react';
import { apiHeaders, getApiBase } from '@/lib/api';
import { decodeTokenPayload, getToken } from '@/lib/auth';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** Auth headers without a JSON Content-Type, so the browser sets the multipart boundary. */
export function multipartHeaders(): Record<string, string> {
  const headers = { ...apiHeaders() };
  for (const key of Object.keys(headers)) if (key.toLowerCase() === 'content-type') delete headers[key];
  return headers;
}

const url = (path: string) => `${getApiBase()}${path}`;
const json = { credentials: 'include' as const };

/** Stable per-principal cache scope; never sent to the server. */
export function sessionScope(): string {
  const token = getToken();
  if (!token) return 'anonymous';
  const c = decodeTokenPayload(token) as Record<string, unknown> | null;
  return String(c?.sub ?? c?.clerkUserId ?? c?.email ?? 'session');
}

export const pfKeys = {
  all: ['project-file-governance'] as const,
  register: (scope: string) => ['project-file-governance', scope, 'register'] as const,
  detail: (scope: string, assetId: string) => ['project-file-governance', scope, 'asset', assetId] as const,
};

export function fetchRegister(signal?: AbortSignal) {
  return customFetch<PfRegister>(url(getGetProjectFileGovernanceUrl()), { ...json, method: 'GET', headers: apiHeaders(), signal });
}
export function fetchDetail(assetId: string, signal?: AbortSignal) {
  return customFetch<PfDetail>(url(getGetGovernedAssetUrl(encodeURIComponent(assetId))), { ...json, method: 'GET', headers: apiHeaders(), signal });
}
export function registerProject(input: PfProjectInput) {
  return customFetch<PfDetail>(url(getCreateGovernedProjectUrl()), {
    ...json, method: 'POST', headers: apiHeaders(), body: JSON.stringify(input),
  });
}
export function captureFile(file: File, target: { projectId?: string; assetId?: string }) {
  if (file.size > MAX_UPLOAD_BYTES) return Promise.reject(new Error('File exceeds the 10 MiB limit.'));
  const fd = new FormData();
  fd.append('file', file);
  fd.append('authorized', 'true');
  if (target.projectId) fd.append('projectId', target.projectId);
  if (target.assetId) fd.append('assetId', target.assetId);
  return customFetch<PfDetail>(url(getCaptureGovernedFileUrl()), { ...json, method: 'POST', headers: multipartHeaders(), body: fd });
}
export function verifyFile(assetId: string, versionId: string, file: File) {
  if (file.size > MAX_UPLOAD_BYTES) return Promise.reject(new Error('File exceeds the 10 MiB limit.'));
  const fd = new FormData();
  fd.append('file', file);
  fd.append('authorized', 'true');
  fd.append('versionId', versionId);
  return customFetch<PfDetail>(url(getVerifyGovernedFileUrl(encodeURIComponent(assetId))), { ...json, method: 'POST', headers: multipartHeaders(), body: fd });
}
export function reviewAsset(assetId: string, versionId: string, decision: PfReviewInputDecision) {
  return customFetch<PfDetail>(url(getReviewGovernedAssetUrl(encodeURIComponent(assetId))), {
    ...json, method: 'POST', headers: apiHeaders(), body: JSON.stringify({ versionId, decision, attestation: true }),
  });
}
export function recaptureProject(assetId: string) {
  return customFetch<PfDetail>(url(getRecaptureGovernedProjectUrl(encodeURIComponent(assetId))), { ...json, method: 'POST', headers: multipartHeaders() });
}
export function exportAsset(assetId: string) {
  return customFetch<PfDetail>(url(getExportGovernedAssetUrl(encodeURIComponent(assetId))), { ...json, method: 'GET', headers: apiHeaders() });
}

export function describeError(error: unknown): string {
  const e = error as { status?: number; message?: string } | null;
  if (e?.status === 409) return `Stale or conflicting state (409): ${e.message ?? 'the record changed'}. Refresh and retry against the current version.`;
  if (e?.status === 401) return 'Sign in again to continue.';
  if (e?.status === 403) return /verified cloud API session/i.test(e.message ?? '')
    ? 'A verified cloud API session (Clerk sign-in exchanged for an API session) is required. Local or email-only sessions cannot use this register. Sign in with your cloud account and retry.'
    : 'This record or source project is not authorized for your verified cloud account.';
  if (e?.status === 404) return 'Record not found for your account.';
  if (e?.status === 413) return 'File exceeds the 10 MiB upload limit.';
  return e?.message ?? 'Request failed.';
}

export const fmtBytes = (n: number) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KiB` : `${(n / 1048576).toFixed(2)} MiB`;
