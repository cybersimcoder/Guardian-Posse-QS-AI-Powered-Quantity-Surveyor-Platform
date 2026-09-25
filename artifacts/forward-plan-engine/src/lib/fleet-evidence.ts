import type { SignedFleet, SignedFleetNode, EscapeStatus } from './api';

export function httpStatus(error: unknown): number {
  return Number((error instanceof Error ? error.message : '').match(/(?:HTTP|→)\s*(\d{3})/)?.[1]) || 0;
}

export function fleetNodeState(node: SignedFleetNode, fleet: SignedFleet, now = Date.now()): 'online' | 'stale' | 'enrolled' {
  if (node.status === 'enrolled' || !node.lastReceivedAt || !node.lastVerifiedAt || !node.receiptHash) return 'enrolled';
  const limit = Math.min(Math.max(fleet.freshnessSeconds, 1), 150) * 1000;
  const ages = [node.lastReceivedAt, node.lastVerifiedAt, fleet.capturedAt].map(value => now - Date.parse(value!));
  return node.status === 'online' && ages.every(age => Number.isFinite(age) && age >= 0 && age <= limit) ? 'online' : 'stale';
}

export type PiRole = 'sovereign' | 'pentest';
export type RoleObservation = {
  state: 'unknown' | 'missing' | 'ambiguous' | 'enrolled' | 'stale' | 'online';
  nodeId?: string;
  count: number;
};

/** Exact signed roles only: names, volatile demo nodes and other roles cannot stand in for either Pi. */
export function roleObservation(fleet: SignedFleet | null, role: PiRole, now = Date.now()): RoleObservation {
  if (!fleet) return { state: 'unknown', count: 0 };
  const matches = fleet.nodes.filter(node => node.role === role);
  if (matches.length === 0) return { state: 'missing', count: 0 };
  if (matches.length > 1) return { state: 'ambiguous', count: matches.length };
  return { state: fleetNodeState(matches[0], fleet, now), nodeId: matches[0].nodeId, count: 1 };
}

export function verifiedReport(status?: EscapeStatus, fresh = false) {
  const report = fresh && status?.ran && status.persisted && status.lastReport;
  const run = status?.lastRun;
  return report && run && run.runId === report.runId && /^[a-f0-9]{64}$/i.test(run.reportSha256)
    && Array.isArray(report.gates) && report.runId && Number.isFinite(Date.parse(report.ts)) ? report : null;
}

export function stateMessage(error: unknown, context: 'fleet' | 'hub' | 'results'): string {
  const code = httpStatus(error);
  if (code === 401) return 'Sign in required. State is restricted, not offline.';
  if (code === 403) return 'Access restricted for this account. State is unknown, not empty.';
  if (context === 'hub' && code === 409) return 'Mac Hub required. This cloud session cannot observe the local Hub; this does not mean the Hub is offline.';
  if (context === 'hub' && code === 404) return 'Mac Hub observation endpoint is not available on this server yet. Local Hub state is unknown.';
  return `Unable to verify ${context === 'results' ? 'test results' : context === 'hub' ? 'Hub observation' : 'fleet presence'}${code ? ` (HTTP ${code})` : ''}. State is unknown; retry when available.`;
}