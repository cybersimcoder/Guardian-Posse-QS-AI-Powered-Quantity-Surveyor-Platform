import { useEffect, useState } from 'react';
import {
  customFetch,
  getGetCybersecuritySourcesUrl,
  getCreateAssessmentPilotUrl,
  type CybersecuritySources,
  type AssessmentPilotInput,
  type AssessmentPilotResult,
} from '@workspace/api-client-react';
import { apiHeaders, getApiBase } from '@/lib/api';
import { sessionScope } from '@/lib/projectGovernanceApi';

export const SOURCES_POLL_MS = 30_000;

/** Actor-bound cache keys. The scope string never leaves the browser. */
export const cyberKeys = {
  all: ['cybersecurity-sources'] as const,
  sources: (scope: string, projectId: number | null, pilotId: number | null) =>
    ['cybersecurity-sources', scope, projectId, pilotId] as const,
};

export function fetchCyberSources(projectId: number | null, pilotId: number | null, signal?: AbortSignal) {
  const params: { projectId?: number; pilotId?: number } = {};
  if (projectId !== null) params.projectId = projectId;
  if (projectId !== null && pilotId !== null) params.pilotId = pilotId;
  return customFetch<CybersecuritySources>(`${getApiBase()}${getGetCybersecuritySourcesUrl(params)}`, {
    method: 'GET', credentials: 'include', headers: apiHeaders(), signal,
  });
}

export function createPilot(input: AssessmentPilotInput) {
  return customFetch<AssessmentPilotResult>(`${getApiBase()}${getCreateAssessmentPilotUrl()}`, {
    method: 'POST', credentials: 'include', headers: apiHeaders(), body: JSON.stringify(input),
  });
}

export function describeSourceError(error: unknown): string {
  const e = error as { status?: number; message?: string } | null;
  if (e?.status === 401) return 'Sign in is required to view the cybersecurity source inventory.';
  if (e?.status === 403) return 'You are not authorized for the requested project or pilot.';
  if (e?.status === 400) return 'The selected project or pilot is not valid for your account.';
  if (e?.status === 404) return 'The selected project or pilot is unavailable or no longer exists for your account. Choose another scope.';
  if (e?.status === 409) return 'A conflicting record already exists. Refresh to see the current state.';
  return 'The request could not be completed. Check your connection and retry.';
}

/** Re-renders when the signed-in identity changes; returns the actor scope. */
export function useSessionScope(): string {
  const [scope, setScope] = useState(() => sessionScope());
  useEffect(() => {
    const update = () => setScope(sessionScope());
    window.addEventListener('gp-auth-changed', update);
    window.addEventListener('storage', update);
    return () => { window.removeEventListener('gp-auth-changed', update); window.removeEventListener('storage', update); };
  }, []);
  return scope;
}
