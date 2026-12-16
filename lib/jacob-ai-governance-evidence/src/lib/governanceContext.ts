import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { customFetch, getGetGovernanceContextUrl, type GovernanceContext } from '@workspace/api-client-react';
import { apiHeaders, getApiBase } from '@/lib/api';
import { useSessionScope } from '@/lib/cyberSourcesApi';
import { useEvidenceProjectScope } from '@/lib/evidenceProjectScope';

export const GOVERNANCE_CONTEXT_STALE_MS = 30_000;
export const governanceContextKey = (scope: string) => ['governance-context', scope] as const;

export function fetchGovernanceContext(signal?: AbortSignal) {
  return customFetch<GovernanceContext>(`${getApiBase()}${getGetGovernanceContextUrl()}`, {
    method: 'GET', credentials: 'include', headers: apiHeaders(), signal,
  });
}

/** Actor-bound governance context (authorized projects, qualified super-admin approvers). */
export function useGovernanceContext() {
  const scope = useSessionScope();
  const query = useQuery({
    queryKey: governanceContextKey(scope),
    queryFn: ({ signal }) => fetchGovernanceContext(signal),
    enabled: scope !== 'anonymous',
    staleTime: GOVERNANCE_CONTEXT_STALE_MS,
    refetchInterval: GOVERNANCE_CONTEXT_STALE_MS,
  });
  return { ...query, scope };
}

const storageKey = (surface: string, scope: string) => `gp-governance-project:${surface}:${scope}`;

/** Pure resolution: restored id only if still authorized; else first authorized project. */
export function resolveProjectSelection(
  restored: number | null,
  projects: { id: number; name: string }[],
): { projectId: number | null; restoredDenied: boolean } {
  if (restored !== null && projects.some(p => p.id === restored)) return { projectId: restored, restoredDenied: false };
  return { projectId: projects[0]?.id ?? null, restoredDenied: restored !== null };
}

function readStored(key: string): number | null {
  try { const v = Number(localStorage.getItem(key)); return Number.isInteger(v) && v > 0 ? v : null; } catch { return null; }
}

/**
 * Read-only project scope selection over the authorized list. Persisted per actor;
 * an unauthorized or stale restored id is denied and replaced; cleared on actor change.
 */
export function useGovernanceProjectScope(surface: string, ctx: GovernanceContext | undefined, scope: string) {
  const key = storageKey(surface, scope);
  const [selected, setSelected] = useState<number | null>(null);
  const [restoredDenied, setRestoredDenied] = useState(false);
  const shared = useEvidenceProjectScope(ctx?.projects, selected);

  useEffect(() => { setSelected(null); setRestoredDenied(false); }, [scope]);

  useEffect(() => {
    if (!ctx) return;
    if (selected !== null && ctx.projects.some(p => p.id === selected)) return;
    const r = resolveProjectSelection(selected ?? readStored(key), ctx.projects);
    setSelected(r.projectId);
    if (r.restoredDenied) {
      setRestoredDenied(true);
      try { localStorage.removeItem(key); } catch { /* ignore */ }
    }
  }, [ctx, selected, key]);

  const select = (id: number | null) => {
    if (id !== null && !ctx?.projects.some(p => p.id === id)) return;
    shared.select(id);
    setSelected(id); setRestoredDenied(false);
    try { if (id === null) localStorage.removeItem(key); else localStorage.setItem(key, String(id)); } catch { /* ignore */ }
  };

  const project = useMemo(() => ctx?.projects.find(p => p.id === shared.projectId) ?? null, [ctx, shared.projectId]);
  return { projectId: project ? project.id : null, project, select, restoredDenied: restoredDenied || shared.restoredDenied };
}

/** Approval is only possible as yourself, and only if the server qualifies you live. */
export function approvalEligibility(ctx: GovernanceContext | undefined, approverEmail: string) {
  if (!ctx) return { allowed: false, reason: 'Approver context is still loading.' };
  if (!approverEmail) return { allowed: false, reason: 'Select an approver.' };
  const self = approverEmail.toLowerCase() === ctx.actorEmail.toLowerCase();
  if (!self) return { allowed: false, reason: 'Only the selected approver can approve, signed in as themselves. No request or notification is sent to them from here.' };
  if (!ctx.canApprove) return { allowed: false, reason: 'Your account is not currently a qualified super admin, so you cannot approve.' };
  return { allowed: true, reason: null as string | null };
}

export function defaultApprover(ctx: GovernanceContext | undefined): string {
  if (!ctx) return '';
  const self = ctx.approvers.find(a => a.email.toLowerCase() === ctx.actorEmail.toLowerCase());
  return ctx.canApprove && self ? self.email : '';
}
