import { useQuery, useMutation } from '@tanstack/react-query';
import { ownerSessionSnapshot, useOwnerSessionScope } from './owner-session';

// ─────────────────────────────────────────────────────────────────────────────
// Base fetch helper
// ─────────────────────────────────────────────────────────────────────────────

function apiBase(): string {
  if (typeof window === 'undefined') return '/api';
  return `${window.location.origin}/api`;
}

/** Read the GP platform session token from localStorage (same key as guardian-qs). */
function getStoredToken(): string | null {
  try { return typeof localStorage !== 'undefined' ? localStorage.getItem('gp_token') : null; }
  catch { return null; }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const authHeader: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetch(`${apiBase()}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...authHeader, ...init?.headers },
    ...init,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`API ${path} → ${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export type PiNodeStatus = {
  ok: boolean;
  generatedAt: string;
  hardware: {
    tier: string | null;
    totalRamMb: number | null;
    boardModel: string | null;
    cryptoOffload: boolean | null;
    profiledAt: string | null;
  };
  codebook: {
    tier: string | null;
    hash: string | null;
    adaptedAt: string | null;
  };
  patch: {
    currentVersion: string | null;
    lastPatchTs: string | null;
    lastPatchStatus: string | null;
    recencyStatus: 'green' | 'amber' | 'red' | 'unknown';
  };
  network: { deviceCount: number };
  dataQuality: {
    hwProfile: boolean;
    codebookProfile: boolean;
    patchState: boolean;
    sdepReceipt: boolean;
  };
};

export type PiFleetNode = {
  id: string;
  name: string;
  tier: string;
  firmwareVersion: string | null;
  lastHeartbeatTs: string | null;
  online: boolean;
  reportedNodeId?: string | null;
  receiptType?: string | null;
  source?: 'volatile' | 'sovereign-telemetry';
};

export type PiFleet = {
  ok: boolean;
  generatedAt: string;
  nodes: PiFleetNode[];
};

export type SignedFleetNode = {
  nodeId: string;
  role: string | null;
  keyId?: string;
  epochSeq?: number | null;
  payload?: Record<string, unknown> | null;
  lastVerifiedAt: string | null;
  lastReceivedAt: string | null;
  receiptHash: string | null;
  status: 'online' | 'stale' | 'enrolled';
};

export type SignedFleet = {
  nodes: SignedFleetNode[];
  freshnessSeconds: number;
  capturedAt: string;
};

export type SignedPi2EvidenceRecord = {
  id: string;
  type: 'pcap' | 'finding';
  nodeId: string;
  campaignId: string;
  sha256: string;
  receiptHash: string;
  metadata: Record<string, unknown> | null;
  acceptedAt: string;
  physicalCaptureOriginVerified: false;
  analysis: 'not_performed';
};

export type SignedPi2Evidence = { ok: true; evidence: SignedPi2EvidenceRecord[] };

function parseSignedPi2Evidence(value: unknown): SignedPi2Evidence {
  if (!value || typeof value !== 'object') throw new Error('Invalid signed Pi2 evidence response');
  const body = value as Record<string, unknown>;
  if (body.ok !== true || !Array.isArray(body.evidence)) {
    throw new Error('Invalid signed Pi2 evidence response');
  }
  const valid = body.evidence.every((item: unknown) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
    const record = item as Record<string, unknown>;
    return typeof record.id === 'string' && record.id.length > 0
      && (record.type === 'pcap' || record.type === 'finding')
      && typeof record.nodeId === 'string' && record.nodeId.length > 0
      && typeof record.campaignId === 'string' && record.campaignId.length > 0
      && typeof record.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(record.sha256)
      && typeof record.receiptHash === 'string' && /^[a-f0-9]{64}$/i.test(record.receiptHash)
      && (record.metadata === null || (!!record.metadata && typeof record.metadata === 'object' && !Array.isArray(record.metadata)))
      && typeof record.acceptedAt === 'string' && Number.isFinite(Date.parse(record.acceptedAt))
      && record.physicalCaptureOriginVerified === false
      && record.analysis === 'not_performed';
  });
  if (!valid) throw new Error('Invalid signed Pi2 evidence record');
  return body as unknown as SignedPi2Evidence;
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function parseSignedFleet(value: unknown): SignedFleet {
  if (!value || typeof value !== 'object') throw new Error('Invalid signed Pi fleet response');
  const fleet = value as Record<string, unknown>;
  if (!Array.isArray(fleet.nodes) || !isTimestamp(fleet.capturedAt)
    || typeof fleet.freshnessSeconds !== 'number'
    || !Number.isFinite(fleet.freshnessSeconds) || fleet.freshnessSeconds <= 0
    || !fleet.nodes.every((item: unknown) => {
      if (!item || typeof item !== 'object') return false;
      const node = item as Record<string, unknown>;
      return typeof node.nodeId === 'string'
        && (node.role == null || typeof node.role === 'string')
        && (node.lastVerifiedAt == null || isTimestamp(node.lastVerifiedAt))
        && (node.lastReceivedAt == null || isTimestamp(node.lastReceivedAt))
        && (node.receiptHash == null || typeof node.receiptHash === 'string')
        && ['online', 'stale', 'enrolled'].includes(String(node.status));
    })) {
    throw new Error('Invalid signed Pi fleet response');
  }
  return fleet as unknown as SignedFleet;
}

export const getSignedPiFleetQueryKey = () => ['signedPiFleet'];

/** A session discriminator prevents a previously signed-in owner's response from being displayed
 * after a token switch. Never place the bearer token itself in React Query devtools. */
async function scopedFetch<T>(scope: string, path: string): Promise<T> {
  // A stale gp_token must not override a newer Clerk user in server owner resolution.
  const result = await apiFetch<T>(path, {
    cache: 'no-store',
    ...(scope.startsWith('clerk') ? { headers: { Authorization: '' } } : {}),
  });
  if (ownerSessionSnapshot() !== scope) throw new Error('Owner session changed during request');
  return result;
}

/** Admin-gated signed evidence, separate from the volatile/demo Pi fleet feed. */
export function useGetSignedPiFleet() {
  const scope = useOwnerSessionScope();
  const result = useQuery<SignedFleet>({
    queryKey: [...getSignedPiFleetQueryKey(), scope],
    queryFn: async () => parseSignedFleet(await scopedFetch<unknown>(scope, '/telemetry/signed-fleet/mine')),
    enabled: scope !== 'unavailable',
    refetchInterval: 30_000,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    staleTime: 0,
    gcTime: 0,
    retry: 1,
  });
  return { ...result, scopeUnavailable: scope === 'unavailable' };
}

export type HubLocalFleet = {
  hub: { hubId: string; observedAt: string; source: string };
  nodes: SignedFleetNode[];
};
export type EscapeGate = { id: string; name: string; attackVector: string; defense: string; cweId?: string };
export type EscapeGateResult = { gateId: string; name: string; attackVector: string; defense: string; verdict: 'PASS' | 'FAIL' | 'WARN'; evidence: string; durationMs: number; recommendation?: string };
export type EscapeReport = { runId: string; ts: string; scenario: string; platform: string; totalGates: number; passed: number; failed: number; warned: number; overallVerdict: 'PASS' | 'FAIL' | 'WARN'; gates: EscapeGateResult[]; enclaveMode: boolean; honesty: string };
export type EscapeSealReceipt = { merkleRoot: string; aigpTag: string; issuedAt: string };
export type EscapeStatus = {
  ran: boolean; persisted?: boolean; lastReport?: EscapeReport | null; message?: string;
  lastRun?: { runId: string; submittedBy: string; startedAt: string; completedAt: string; reportSha256: string; sealStatus: 'sealed' | 'failed'; sealFailure: string | null; sealReceipt: EscapeSealReceipt | null };
};

export function parseEscapeStatus(value: unknown): EscapeStatus {
  if (!value || typeof value !== 'object') throw new Error('Invalid test status response');
  const status = value as Record<string, unknown>;
  if (typeof status.ran !== 'boolean') throw new Error('Invalid test status response');
  if (!status.ran) return status as EscapeStatus;
  const run = status.lastRun as Record<string, unknown> | undefined;
  const receipt = run?.sealReceipt as Record<string, unknown> | null | undefined;
  if (status.persisted !== true || !run || typeof run.runId !== 'string'
    || typeof run.reportSha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(run.reportSha256)
    || (run.sealStatus !== 'sealed' && run.sealStatus !== 'failed')
    || (receipt != null && (typeof receipt.merkleRoot !== 'string'
      || typeof receipt.aigpTag !== 'string' || !isTimestamp(receipt.issuedAt)))) {
    throw new Error('Invalid persisted test status response');
  }
  return status as EscapeStatus;
}

export function parseHubLocal(value: unknown): HubLocalFleet {
  if (!value || typeof value !== 'object') throw new Error('Invalid Mac Hub observation');
  const body = value as Record<string, unknown>;
  const hub = body.hub as Record<string, unknown> | undefined;
  if (!hub || typeof hub.hubId !== 'string' || !hub.hubId
    || !isTimestamp(hub.observedAt) || typeof hub.source !== 'string'
    || !Array.isArray(body.nodes) || !body.nodes.every((entry: unknown) => {
      if (!entry || typeof entry !== 'object') return false;
      const node = entry as Record<string, unknown>;
      return typeof node.nodeId === 'string' && node.nodeId.length > 0
        && ['online', 'stale', 'enrolled'].includes(String(node.status))
        && (node.lastReceivedAt == null || isTimestamp(node.lastReceivedAt));
    })) throw new Error('Invalid Mac Hub observation');
  return body as HubLocalFleet;
}

export function useGetHubLocalFleet() {
  const scope = useOwnerSessionScope();
  const result = useQuery<HubLocalFleet>({
    queryKey: ['hubLocalSignedFleet', scope],
    queryFn: async () => parseHubLocal(await scopedFetch<unknown>(scope, '/telemetry/hub-local/signed-fleet/mine')),
    enabled: scope !== 'unavailable',
    refetchInterval: 30_000, refetchOnMount: 'always', refetchOnWindowFocus: true,
    staleTime: 0, gcTime: 0, retry: 0,
  });
  return { ...result, scopeUnavailable: scope === 'unavailable' };
}

export type Pi2CampaignPosture = {
  ok: true;
  capturedAt: string;
  activeExecution: { state: 'not_established' | 'key_bound'; actionAllowed: false; reason: string };
  activeBindings: Array<{
    campaignId: string; nodeId: string; keyId: string; state: 'bound' | 'stale' | 'blocked';
    targetHostnames: string[]; approvedTechniques: string[];
    windowStart: string | null; windowEnd: string | null;
    authorizationHash: string; actionAllowed: false;
  }>;
  passiveCampaigns: Array<{
    campaignId: string;
    state: 'approved_for_passive_evidence' | 'stopped' | 'approval_incomplete' | 'outside_window' | 'binding_invalid';
    targetHostnames: string[];
    windowStart: string | null;
    windowEnd: string | null;
    authorizationHash: string | null;
  }>;
};

export function parsePi2CampaignPosture(value: unknown): Pi2CampaignPosture {
  if (!value || typeof value !== 'object') throw new Error('Invalid Pi 2 campaign posture');
  const body = value as Record<string, unknown>;
  const execution = body.activeExecution as Record<string, unknown> | undefined;
  if (body.ok !== true || !isTimestamp(body.capturedAt)
    || !['not_established', 'key_bound'].includes(String(execution?.state))
    || execution?.actionAllowed !== false || typeof execution.reason !== 'string'
    || !Array.isArray(body.activeBindings)
    || !body.activeBindings.every((entry: unknown) => {
      if (!entry || typeof entry !== 'object') return false;
      const binding = entry as Record<string, unknown>;
      return typeof binding.campaignId === 'string' && binding.campaignId.length > 0
        && typeof binding.nodeId === 'string' && binding.nodeId.length > 0
        && typeof binding.keyId === 'string' && binding.keyId.length > 0
        && ['bound', 'stale', 'blocked'].includes(String(binding.state))
        && Array.isArray(binding.targetHostnames) && binding.targetHostnames.every((host: unknown) => typeof host === 'string')
        && Array.isArray(binding.approvedTechniques) && binding.approvedTechniques.every((tech: unknown) => typeof tech === 'string')
        && (binding.windowStart === null || isTimestamp(binding.windowStart))
        && (binding.windowEnd === null || isTimestamp(binding.windowEnd))
        && typeof binding.authorizationHash === 'string' && /^[a-f0-9]{64}$/i.test(binding.authorizationHash)
        && binding.actionAllowed === false;
    })
    || !(body.passiveCampaigns as unknown[]).every((entry: unknown) => {
      if (!entry || typeof entry !== 'object') return false;
      const campaign = entry as Record<string, unknown>;
      return typeof campaign.campaignId === 'string' && campaign.campaignId.length > 0
        && ['approved_for_passive_evidence', 'stopped', 'approval_incomplete', 'outside_window', 'binding_invalid'].includes(String(campaign.state))
        && Array.isArray(campaign.targetHostnames) && campaign.targetHostnames.every((host: unknown) => typeof host === 'string')
        && (campaign.windowStart === null || isTimestamp(campaign.windowStart))
        && (campaign.windowEnd === null || isTimestamp(campaign.windowEnd))
        && (campaign.authorizationHash === null || (typeof campaign.authorizationHash === 'string' && /^[a-f0-9]{64}$/i.test(campaign.authorizationHash)));
    })) throw new Error('Invalid Pi 2 campaign posture');
  return body as Pi2CampaignPosture;
}

/** Owner-only campaign context; a key binding is not a signed command or execution grant. */
export function useGetPi2CampaignPosture() {
  const scope = useOwnerSessionScope();
  const result = useQuery<Pi2CampaignPosture>({
    queryKey: ['pi2CampaignPosture', scope],
    queryFn: async () => parsePi2CampaignPosture(await scopedFetch<unknown>(scope, '/telemetry/pi2/campaign-posture/mine')),
    enabled: scope !== 'unavailable',
    refetchInterval: 30_000,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    staleTime: 0,
    gcTime: 0,
    retry: 0,
  });
  return { ...result, scopeUnavailable: scope === 'unavailable' };
}

export function useGetEscapeGates() {
  return useQuery<{ scenario: string; gates: EscapeGate[] }>({
    queryKey: ['escapeGateCatalogue'],
    queryFn: () => apiFetch('/ai-escape-pentest/gates', { cache: 'no-store' }),
    refetchOnMount: 'always', retry: 0,
  });
}

export function useGetEscapeStatus() {
  const scope = useOwnerSessionScope();
  const result = useQuery<EscapeStatus>({
    queryKey: ['escapeStatus', scope],
    queryFn: async () => parseEscapeStatus(await scopedFetch<unknown>(scope, '/ai-escape-pentest/status')),
    enabled: scope !== 'unavailable',
    refetchOnMount: 'always', refetchOnWindowFocus: true,
    refetchInterval: 60_000, staleTime: 0, gcTime: 0, retry: 0,
  });
  return { ...result, scopeUnavailable: scope === 'unavailable' };
}

export const getSignedPi2EvidenceQueryKey = () => ['signedPi2Evidence'];

/** Account-scoped evidence; never render cached records while revalidating auth. */
export function useGetSignedPi2Evidence() {
  const scope = useOwnerSessionScope();
  return useQuery<SignedPi2Evidence>({
    queryKey: [...getSignedPi2EvidenceQueryKey(), scope],
    queryFn: async () => parseSignedPi2Evidence(
      await scopedFetch<unknown>(scope, '/telemetry/pi2/evidence/mine'),
    ),
    enabled: scope !== 'unavailable',
    refetchInterval: 60_000,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    staleTime: 0,
    gcTime: 0,
    retry: 0,
  });
}

export type FpeDashboard = {
  totalProjects: number;
  activeProjects: number;
  totalActivities: number;
  projectsWithSimulation: number;
  portfolioHealthSummary: { green: number; yellow: number; red: number };
  recentProjects: FpeProject[];
  avgSpi: number;
  avgCpi: number;
};

export type FpeProject = {
  id: number;
  name: string;
  description?: string;
  dataDate: string;
  status: string;
  totalActivities: number;
  subprojects: string[];
  hasSimulation: boolean;
};

export type FpeActivity = {
  id: number;
  projectId: number;
  activityId: string;
  wbsCode?: string;
  activityName: string;
  subproject?: string;
  percentComplete?: number;
  optimisticDuration?: number;
  mostLikelyDuration?: number;
  pessimisticDuration?: number;
  riskLevel?: string;
  totalFloat?: number;
  isCritical: boolean;
  dataSource?: string | null;
  piNodeId?: string | null;
  budgetedCost?: number | null;
  actualCost?: number | null;
};

export type FpeActivityUpdateRiskLevel = 'low' | 'medium' | 'high' | 'critical';
export type FpeHarvestSensorType = 'rfid_badge' | 'weather' | 'current_clamp' | 'vibration';
export type ImportFpeFileBodyFileType = 'xer' | 'p6xml' | 'csv_schedule' | 'csv_cost' | 'excel' | 'json' | 'wbs';
export type FpeExportRequestFormat = string;
export type FpeExportRequestConfidenceLevel = string;
export type FpeInterrelationNode = {
  id: string; label: string; subproject?: string;
  isCritical: boolean; totalFloat: number; uncertaintyScore: number; riskLevel?: string;
};
export type FpeSimulationRequestDistributionType = string;

export type FpeHarvestPayload = {
  projectId: number;
  activityId: string;
  sensorType: FpeHarvestSensorType;
  reading: {
    laborHours?: number; laborRate?: number; workerCount?: number;
    weatherEvent?: string; delayHours?: number;
    powerKw?: number; runtimeHours?: number; plannedKwh?: number;
    cureComplete?: boolean; vibrationMs2?: number;
  };
  piNodeId?: string;
  timestamp?: string;
};

export type FpeHarvestResult = {
  ok: boolean;
  activity: FpeActivity;
  harvest: Record<string, unknown>;
};

// ─────────────────────────────────────────────────────────────────────────────
// Governed FPE-HARVEST-Pi demo controls
// ─────────────────────────────────────────────────────────────────────────────

export type FpeHarvestDemoActionName =
  | 'start_collection'
  | 'pause_collection'
  | 'request_sanitized_snapshot'
  | 'run_governance_analysis';

export type FpeHarvestDemoActionStatus = 'pending' | 'approved' | 'denied' | 'expired';

export type FpeHarvestDemoAction = {
  id: number;
  projectId: number;
  nodeId: string;
  action: FpeHarvestDemoActionName;
  status: FpeHarvestDemoActionStatus;
  requestedBy: string;
  requestReason: string;
  requestReceipt: string;
  requestedAt: string;
  expiresAt: string;
  decidedBy: string | null;
  decision: 'approved' | 'denied' | null;
  decisionReason: string | null;
  decidedAt: string | null;
  decisionReceipt: string | null;
};

export type FpeHarvestDemoStatus = {
  ok: boolean;
  project: { id: number; name: string };
  controls: {
    mode: string;
    execution: string;
    forbidden: string[];
    allowedActions: Array<{ action: FpeHarvestDemoActionName; label: string }>;
  };
  collection: { state: 'simulated_collecting' | 'simulated_paused'; actionId: number | null; approvedAt: string | null };
  latestSanitizedSnapshot: null | {
    id: number;
    nodeId: string;
    createdAt: string;
    payload: Record<string, unknown>;
    payloadHash: string;
    receipt: string;
  };
  governance: { authorized: boolean; approvalReceipt: string | null; note: string };
  actions: FpeHarvestDemoAction[];
};

export const getFpeHarvestDemoStatusQueryKey = (projectId: number) => ['fpeHarvestDemoStatus', projectId];

export function useGetFpeHarvestDemoStatus(projectId: number) {
  return useQuery<FpeHarvestDemoStatus>({
    queryKey: getFpeHarvestDemoStatusQueryKey(projectId),
    queryFn: () => apiFetch<FpeHarvestDemoStatus>(`/fpe/harvest-demo/projects/${projectId}/status`),
    enabled: Number.isSafeInteger(projectId) && projectId > 0,
    refetchInterval: 15_000,
    retry: 1,
  });
}

export function useRequestFpeHarvestDemoAction() {
  return useMutation<
    { ok: boolean; action: FpeHarvestDemoAction; note: string },
    Error,
    { projectId: number; nodeId: string; action: FpeHarvestDemoActionName; reason: string }
  >({
    mutationFn: ({ projectId, ...body }) =>
      apiFetch(`/fpe/harvest-demo/projects/${projectId}/actions`, { method: 'POST', body: JSON.stringify(body) }),
  });
}

export function useDecideFpeHarvestDemoAction() {
  return useMutation<
    { ok: boolean; action: FpeHarvestDemoAction; note: string },
    Error,
    { actionId: number; decision: 'approved' | 'denied'; reason: string }
  >({
    mutationFn: ({ actionId, ...body }) =>
      apiFetch(`/fpe/harvest-demo/actions/${actionId}/decision`, { method: 'POST', body: JSON.stringify(body) }),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Pi Node hooks (live)
// ─────────────────────────────────────────────────────────────────────────────

export const getPiNodeStatusQueryKey = () => ['piNodeStatus'];

export function useGetPiNodeStatus(options?: { query?: Record<string, unknown> }) {
  return useQuery<PiNodeStatus>({
    queryKey: getPiNodeStatusQueryKey(),
    queryFn: async () => {
      const res = await fetch('/api/pi-node/status');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<PiNodeStatus>;
    },
    refetchInterval: 30_000,
    retry: 1,
    ...options?.query,
  });
}

export const getPiNodeFleetQueryKey = () => ['piNodeFleet'];

export function useGetPiNodeFleet(options?: { query?: Record<string, unknown> }) {
  return useQuery<PiFleet>({
    queryKey: getPiNodeFleetQueryKey(),
    queryFn: async () => {
      const res = await fetch('/api/pi-node/fleet');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<PiFleet>;
    },
    refetchInterval: 30_000,
    retry: 1,
    ...options?.query,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Dashboard — LIVE
// ─────────────────────────────────────────────────────────────────────────────

export const getGetFpeDashboardQueryKey = () => ['fpeDashboard'];

export function useGetFpeDashboard(options?: any) {
  return useQuery<FpeDashboard>({
    queryKey: getGetFpeDashboardQueryKey(),
    queryFn: () => apiFetch<FpeDashboard>('/fpe/dashboard'),
    refetchInterval: 60_000,
    retry: 1,
    ...options?.query,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Projects — LIVE
// ─────────────────────────────────────────────────────────────────────────────

export const getListFpeProjectsQueryKey = () => ['fpeProjects'];

export function useListFpeProjects(options?: any) {
  return useQuery<FpeProject[]>({
    queryKey: getListFpeProjectsQueryKey(),
    queryFn: () => apiFetch<FpeProject[]>('/fpe/projects'),
    retry: 1,
    ...options?.query,
  });
}

export const getGetFpeProjectQueryKey = (id: number) => ['fpeProject', id];

export function useGetFpeProject(id: number, options?: any) {
  return useQuery<FpeProject>({
    queryKey: getGetFpeProjectQueryKey(id),
    queryFn: () => apiFetch<FpeProject>(`/fpe/projects/${id}`),
    enabled: !!id && !isNaN(id) && id > 0,
    retry: 1,
    ...options?.query,
  });
}

export function useCreateFpeProject() {
  return useMutation<FpeProject, Error, { data: Partial<FpeProject> }>({
    mutationFn: ({ data }) =>
      apiFetch<FpeProject>('/fpe/projects', { method: 'POST', body: JSON.stringify(data) }),
  });
}

export function useDeleteFpeProject() {
  return useMutation<void, Error, { id: number }>({
    mutationFn: ({ id }) =>
      apiFetch<void>(`/fpe/projects/${id}`, { method: 'DELETE' }),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// File Import — LIVE (multipart)
// ─────────────────────────────────────────────────────────────────────────────

export function useImportFpeFile() {
  return useMutation<any, Error, { id: number; data: { file: File; fileType: ImportFpeFileBodyFileType } }>({
    mutationFn: async ({ id, data }) => {
      const form = new FormData();
      form.append('file', data.file);
      form.append('fileType', data.fileType);
      const res = await fetch(`${apiBase()}/fpe/projects/${id}/import`, {
        method: 'POST',
        body: form,
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Import failed: ${res.status} ${text}`);
      }
      return res.json();
    },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Activities — LIVE
// ─────────────────────────────────────────────────────────────────────────────

export const getListFpeActivitiesQueryKey = (id: number, params?: any) => ['fpeActivities', id, params];

export function useListFpeActivities(id: number, params?: any, options?: any) {
  return useQuery<FpeActivity[]>({
    queryKey: getListFpeActivitiesQueryKey(id, params),
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (params?.subproject) qs.set('subproject', params.subproject);
      if (params?.criticalOnly) qs.set('criticalOnly', 'true');
      const suffix = qs.toString() ? `?${qs}` : '';
      return apiFetch<FpeActivity[]>(`/fpe/projects/${id}/activities${suffix}`);
    },
    enabled: !!id && !isNaN(id) && id > 0,
    retry: 1,
    ...options?.query,
  });
}

export function useUpdateFpeActivity() {
  return useMutation<any, Error, { id: number; actId: number; data: any }>({
    mutationFn: ({ id, actId, data }) =>
      apiFetch(`/fpe/projects/${id}/activities/${actId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
  });
}

export function useHarvestFpeActivity() {
  return useMutation<FpeHarvestResult, Error, FpeHarvestPayload>({
    mutationFn: (payload) =>
      apiFetch<FpeHarvestResult>('/fpe/harvest', { method: 'POST', body: JSON.stringify(payload) }),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Variance — LIVE
// ─────────────────────────────────────────────────────────────────────────────

export const getGetFpeVarianceQueryKey = (id: number) => ['fpeVariance', id];

export function useGetFpeVariance(id: number, options?: any) {
  return useQuery<any>({
    queryKey: getGetFpeVarianceQueryKey(id),
    queryFn: () => apiFetch<any>(`/fpe/projects/${id}/variance`),
    enabled: !!id && !isNaN(id) && id > 0,
    retry: 1,
    ...options?.query,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Interrelations — LIVE
// ─────────────────────────────────────────────────────────────────────────────

export const getGetFpeInterrelationsQueryKey = (id: number) => ['fpeInterrelations', id];

export function useGetFpeInterrelations(id: number, options?: any) {
  return useQuery<any>({
    queryKey: getGetFpeInterrelationsQueryKey(id),
    queryFn: () => apiFetch<any>(`/fpe/projects/${id}/interrelations`),
    enabled: !!id && !isNaN(id) && id > 0,
    retry: 1,
    ...options?.query,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Simulation — LIVE
// ─────────────────────────────────────────────────────────────────────────────

export const getGetFpeSimulationQueryKey = (id: number) => ['fpeSimulation', id];

export function useGetFpeSimulation(id: number, options?: any) {
  return useQuery<any>({
    queryKey: getGetFpeSimulationQueryKey(id),
    queryFn: () => apiFetch<any>(`/fpe/projects/${id}/simulation`),
    enabled: !!id && !isNaN(id) && id > 0,
    retry: 1,
    ...options?.query,
  });
}

export function useRunFpeSimulation() {
  return useMutation<any, Error, { id: number; data: { runCount: number; distributionType: string } }>({
    mutationFn: ({ id, data }) =>
      apiFetch<any>(`/fpe/projects/${id}/simulate`, { method: 'POST', body: JSON.stringify(data) }),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Tornado — LIVE
// ─────────────────────────────────────────────────────────────────────────────

export const getGetFpeTornadoQueryKey = (id: number) => ['fpeTornado', id];

export function useGetFpeTornado(id: number, options?: any) {
  return useQuery<any>({
    queryKey: getGetFpeTornadoQueryKey(id),
    queryFn: () => apiFetch<any>(`/fpe/projects/${id}/tornado`),
    enabled: !!id && !isNaN(id) && id > 0,
    retry: 1,
    ...options?.query,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Forward Plan — LIVE
// ─────────────────────────────────────────────────────────────────────────────

export const getGetFpeForwardPlanQueryKey = (id: number) => ['fpeForwardPlan', id];

export function useGetFpeForwardPlan(id: number, options?: any) {
  return useQuery<any>({
    queryKey: getGetFpeForwardPlanQueryKey(id),
    queryFn: () => apiFetch<any>(`/fpe/projects/${id}/forward-plan`),
    enabled: !!id && !isNaN(id) && id > 0,
    retry: 1,
    ...options?.query,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Export — LIVE
// ─────────────────────────────────────────────────────────────────────────────

export function useExportFpeProject() {
  return useMutation<any, Error, { id: number; data: any }>({
    mutationFn: ({ id, data }) =>
      apiFetch<any>(`/fpe/projects/${id}/export`, { method: 'POST', body: JSON.stringify(data) }),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Pattern Intelligence — LIVE
// ─────────────────────────────────────────────────────────────────────────────

export const getGetFpePatternIntelligenceQueryKey = (id: number) => ['fpePatternIntelligence', id];

export function useGetFpePatternIntelligence(id: number, options?: any) {
  return useQuery<any>({
    queryKey: getGetFpePatternIntelligenceQueryKey(id),
    queryFn: () => apiFetch<any>(`/fpe/projects/${id}/pattern-intelligence`),
    enabled: !!id && !isNaN(id) && id > 0,
    retry: 1,
    ...options?.query,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Business Ops — LIVE
// ─────────────────────────────────────────────────────────────────────────────

export const getGetFpeBusinessOpsQueryKey = (id: number) => ['fpeBusinessOps', id];

export function useGetFpeBusinessOps(id: number, options?: any) {
  return useQuery<any>({
    queryKey: getGetFpeBusinessOpsQueryKey(id),
    queryFn: () => apiFetch<any>(`/fpe/projects/${id}/business-ops`),
    enabled: !!id && !isNaN(id) && id > 0,
    retry: 1,
    ...options?.query,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Weekly Report — LIVE
// ─────────────────────────────────────────────────────────────────────────────

export function useGenerateFpeWeeklyReport() {
  return useMutation<any, Error, { id: number }>({
    mutationFn: ({ id }) =>
      apiFetch<any>(`/fpe/projects/${id}/weekly-report`, { method: 'POST' }),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Spend Forensics — LIVE
// ─────────────────────────────────────────────────────────────────────────────

export type ForensicsRunResult = {
  ok: boolean;
  runId: string;
  projectId: number;
  domain: string;
  generatedAt: string;
  totalAnomalies: number;
  totalAtRisk: number;
  cdcrReceipts: Array<{
    cdcrId: string; checkName: string; anomalies: number;
    valueAtRisk: number; status: 'clean' | 'flagged' | 'sealed'; sealedAt: string;
  }>;
  anomalyRows: Array<{
    id: string; wbs: string; activityName: string; issue: string;
    rawAmount: number; delta: number; status: 'held' | 'corrected' | 'escalated';
  }>;
};

export const getGetFpeForensicsQueryKey = (id: number) => ['fpeForensics', id];

export function useGetFpeForensics(id: number, options?: any) {
  return useQuery<ForensicsRunResult | null>({
    queryKey: getGetFpeForensicsQueryKey(id),
    queryFn: async () => {
      try {
        return await apiFetch<ForensicsRunResult>(`/fpe/projects/${id}/spend-forensics/latest`);
      } catch {
        return null;
      }
    },
    enabled: !!id && !isNaN(id) && id > 0,
    ...options?.query,
  });
}

export function useRunFpeForensics() {
  return useMutation<ForensicsRunResult, Error, { id: number; domain: string }>({
    mutationFn: ({ id, domain }) =>
      apiFetch<ForensicsRunResult>(`/fpe/projects/${id}/spend-forensics/run`, {
        method: 'POST',
        body: JSON.stringify({ domain }),
      }),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Action Queue — derived from live data (no new backend endpoint needed)
// The action queue page composes data from variance, simulation, activities,
// and forward-plan into a unified list of actionable items.
// ─────────────────────────────────────────────────────────────────────────────

export type ActionSeverity = 'critical' | 'warning' | 'info';
export type ActionCategory = 'schedule' | 'cost' | 'simulation' | 'data' | 'milestone' | 'forensics';

export type FpeActionItem = {
  id: string;
  severity: ActionSeverity;
  category: ActionCategory;
  title: string;
  description: string;
  source: string;
  resolveHref?: string;
  resolveLabel: string;
  metric?: string;
};

/** Derives action items from live FPE data — pure client-side synthesis */
export function deriveActionItems(opts: {
  variance: any;
  simulation: any;
  activities: FpeActivity[];
  forwardPlan: any;
  forensics: ForensicsRunResult | null;
  projectId: number;
}): FpeActionItem[] {
  const { variance, simulation, activities, forwardPlan, forensics, projectId } = opts;
  const base = `/projects/${projectId}`;
  const items: FpeActionItem[] = [];

  // ── Simulation age / missing ─────────────────────────────────────────────
  if (!simulation) {
    items.push({
      id: 'sim-missing',
      severity: 'warning',
      category: 'simulation',
      title: 'No Monte Carlo simulation on record',
      description: 'No probabilistic forecast has been run for this project. P10/P50/P80/P90 schedule and cost outputs are unavailable.',
      source: 'Simulation Engine',
      resolveHref: `${base}/simulation`,
      resolveLabel: 'Run Simulation',
    });
  } else if (simulation?.createdAt) {
    const ageMs = Date.now() - Date.parse(simulation.createdAt);
    const ageDays = Math.floor(ageMs / 86_400_000);
    if (ageDays > 30) {
      items.push({
        id: 'sim-stale-critical',
        severity: 'critical',
        category: 'simulation',
        title: `Simulation data is ${ageDays} days old`,
        description: 'Stale simulation results may mask schedule drift. Re-run Monte Carlo against current activity data.',
        source: 'Simulation Engine',
        metric: `${ageDays}d old`,
        resolveHref: `${base}/simulation`,
        resolveLabel: 'Re-Run',
      });
    } else if (ageDays > 7) {
      items.push({
        id: 'sim-stale',
        severity: 'warning',
        category: 'simulation',
        title: `Simulation ${ageDays} days since last run`,
        description: 'Monte Carlo results are approaching staleness. Re-run recommended after any significant schedule update.',
        source: 'Simulation Engine',
        metric: `${ageDays}d`,
        resolveHref: `${base}/simulation`,
        resolveLabel: 'Re-Run',
      });
    }
    // Wide fan check
    const p80 = simulation.p80TotalCost ?? 0;
    const p50 = simulation.p50TotalCost ?? 0;
    if (p80 > 0 && p50 > 0 && (p80 - p50) / p50 > 0.25) {
      items.push({
        id: 'sim-wide-fan',
        severity: 'warning',
        category: 'simulation',
        title: 'Wide cost confidence interval — high uncertainty',
        description: `P80/P50 cost spread is ${Math.round(((p80 - p50) / p50) * 100)}%. High uncertainty in duration estimates driving cost band. Review three-point estimates on critical activities.`,
        source: 'Monte Carlo',
        metric: `${Math.round(((p80 - p50) / p50) * 100)}% spread`,
        resolveHref: `${base}/activities`,
        resolveLabel: 'Review Activities',
      });
    }
  }

  // ── Variance alerts ───────────────────────────────────────────────────────
  if (variance) {
    const overallSpi = variance.overallSpi ?? 1;
    const overallCpi = variance.overallCpi ?? 1;

    if (overallSpi < 0.8) {
      items.push({
        id: 'spi-critical',
        severity: 'critical',
        category: 'schedule',
        title: 'Portfolio SPI critically behind schedule',
        description: `Overall SPI = ${overallSpi.toFixed(2)}. Project is significantly behind earned schedule. Immediate recovery action required.`,
        source: 'EVM / Variance',
        metric: `SPI ${overallSpi.toFixed(2)}`,
        resolveHref: `${base}/variance`,
        resolveLabel: 'View Variance',
      });
    } else if (overallSpi < 0.95) {
      items.push({
        id: 'spi-warning',
        severity: 'warning',
        category: 'schedule',
        title: 'Schedule performance index below threshold',
        description: `Overall SPI = ${overallSpi.toFixed(2)}. Schedule is slipping. Review critical path activities and float consumption.`,
        source: 'EVM / Variance',
        metric: `SPI ${overallSpi.toFixed(2)}`,
        resolveHref: `${base}/variance`,
        resolveLabel: 'View Variance',
      });
    }

    if (overallCpi < 0.85) {
      items.push({
        id: 'cpi-critical',
        severity: 'critical',
        category: 'cost',
        title: 'Cost performance critically over budget',
        description: `Overall CPI = ${overallCpi.toFixed(2)}. EAC is materially exceeding BAC. Forensic cost review recommended.`,
        source: 'EVM / Variance',
        metric: `CPI ${overallCpi.toFixed(2)}`,
        resolveHref: `${base}/spend-forensics`,
        resolveLabel: 'Run Forensics',
      });
    } else if (overallCpi < 0.95) {
      items.push({
        id: 'cpi-warning',
        severity: 'warning',
        category: 'cost',
        title: 'Cost performance index under pressure',
        description: `Overall CPI = ${overallCpi.toFixed(2)}. Spending is trending ahead of earned value. Review spend forensics for anomalies.`,
        source: 'EVM / Variance',
        metric: `CPI ${overallCpi.toFixed(2)}`,
        resolveHref: `${base}/spend-forensics`,
        resolveLabel: 'Review Spend',
      });
    }

    if (variance.overallEac > variance.overallBac && variance.overallBac > 0) {
      const pct = Math.round(((variance.overallEac - variance.overallBac) / variance.overallBac) * 100);
      items.push({
        id: 'eac-over-bac',
        severity: pct > 10 ? 'critical' : 'warning',
        category: 'cost',
        title: `EAC exceeds BAC by ${pct}%`,
        description: `Estimate at completion (${variance.overallEac?.toLocaleString()}) exceeds budget at completion (${variance.overallBac?.toLocaleString()}). Change control or scope reduction required.`,
        source: 'EVM / Variance',
        metric: `+${pct}%`,
        resolveHref: `${base}/variance`,
        resolveLabel: 'View EAC Detail',
      });
    }

    // Per-subproject alerts
    const bySubproject: any[] = variance.bySubproject ?? [];
    for (const sp of bySubproject) {
      if (sp.spi < 0.85) {
        items.push({
          id: `spi-sub-${sp.subproject}`,
          severity: 'warning',
          category: 'schedule',
          title: `Subproject "${sp.subproject}" SPI = ${sp.spi.toFixed(2)}`,
          description: `${sp.criticalCount ?? 0} critical activities behind in subproject ${sp.subproject}. ${sp.percentComplete ?? 0}% complete.`,
          source: `EVM · ${sp.subproject}`,
          metric: `SPI ${sp.spi.toFixed(2)}`,
          resolveHref: `${base}/variance`,
          resolveLabel: 'View Subproject',
        });
      }
    }
  }

  // ── Activity data quality ─────────────────────────────────────────────────
  if (activities.length > 0) {
    const missingDur = activities.filter(a =>
      !a.optimisticDuration && !a.mostLikelyDuration && !a.pessimisticDuration && !a.isCritical
    );
    if (missingDur.length > 5) {
      items.push({
        id: 'missing-durations',
        severity: 'info',
        category: 'data',
        title: `${missingDur.length} activities missing duration estimates`,
        description: 'Activities without three-point estimates (optimistic / most-likely / pessimistic) produce zero uncertainty in Monte Carlo — biasing the simulation toward overconfidence.',
        source: 'Activity Register',
        metric: `${missingDur.length} activities`,
        resolveHref: `${base}/activities`,
        resolveLabel: 'Update Activities',
      });
    }

    const zeroFloat = activities.filter(a =>
      (a.totalFloat ?? 1) <= 0 && (a.percentComplete ?? 0) < 100 && !a.isCritical
    );
    if (zeroFloat.length > 0) {
      items.push({
        id: 'zero-float',
        severity: 'warning',
        category: 'schedule',
        title: `${zeroFloat.length} non-critical activities have consumed all float`,
        description: 'These activities are now on the critical path by float. Any further delay will impact the project finish date.',
        source: 'Activity Register',
        metric: `${zeroFloat.length} activities`,
        resolveHref: `${base}/activities`,
        resolveLabel: 'Review Float',
      });
    }

    const highRiskCritical = activities.filter(a =>
      a.isCritical && a.riskLevel === 'high' && (a.percentComplete ?? 0) < 100
    );
    if (highRiskCritical.length > 0) {
      items.push({
        id: 'high-risk-critical',
        severity: 'critical',
        category: 'schedule',
        title: `${highRiskCritical.length} critical activities rated HIGH risk`,
        description: `${highRiskCritical.slice(0, 3).map(a => a.activityName).join(', ')}${highRiskCritical.length > 3 ? '…' : ''}. These activities sit on the critical path with high uncertainty — immediate attention required.`,
        source: 'Activity Register',
        metric: `${highRiskCritical.length} critical`,
        resolveHref: `${base}/activities`,
        resolveLabel: 'Review Activities',
      });
    }
  } else {
    items.push({
      id: 'no-activities',
      severity: 'warning',
      category: 'data',
      title: 'No schedule data imported yet',
      description: 'Import an XER, P6 XML, or cost CSV to begin schedule analysis. All downstream modules — simulation, variance, forward plan — depend on this data.',
      source: 'Activity Register',
      resolveHref: `/projects`,
      resolveLabel: 'Import Schedule',
    });
  }

  // ── Milestone at-risk ─────────────────────────────────────────────────────
  if (forwardPlan?.milestones) {
    const atRisk = (forwardPlan.milestones as any[]).filter(m =>
      m.p80Date && m.baselineDate && m.p80Date > m.baselineDate
    );
    for (const ms of atRisk.slice(0, 3)) {
      const baselineDays = ms.baselineDate
        ? Math.floor((Date.parse(ms.p80Date) - Date.parse(ms.baselineDate)) / 86_400_000)
        : 0;
      items.push({
        id: `ms-risk-${ms.activityId}`,
        severity: baselineDays > 30 ? 'critical' : 'warning',
        category: 'milestone',
        title: `Milestone "${ms.name}" P80 slippage`,
        description: `P80 forecast (${ms.p80Date}) is ${baselineDays} days after baseline (${ms.baselineDate}). ${ms.isCritical ? 'This is a contract milestone.' : ''}`,
        source: 'Forward Plan',
        metric: `+${baselineDays}d`,
        resolveHref: `/projects/${projectId}/forward-plan`,
        resolveLabel: 'View Forward Plan',
      });
    }
  }

  // ── Forensics ─────────────────────────────────────────────────────────────
  if (forensics && forensics.totalAnomalies > 0) {
    const unresolved = forensics.cdcrReceipts.filter(r => r.status === 'flagged');
    if (unresolved.length > 0) {
      items.push({
        id: 'forensics-unresolved',
        severity: 'warning',
        category: 'forensics',
        title: `${unresolved.length} spend forensics checks need resolution`,
        description: `${forensics.totalAnomalies} anomalies detected · $${forensics.totalAtRisk.toLocaleString()} at risk. ${unresolved.length} CDCR receipts are in FLAGGED state pending audit action.`,
        source: 'Spend Forensics',
        metric: `$${(forensics.totalAtRisk / 1000).toFixed(0)}k at risk`,
        resolveHref: `${base}/spend-forensics`,
        resolveLabel: 'Review Forensics',
      });
    }
  } else if (!forensics) {
    items.push({
      id: 'forensics-not-run',
      severity: 'info',
      category: 'forensics',
      title: 'Spend forensics pipeline not yet run',
      description: 'Run the CDP (Clean Data Pipeline) to detect duplicate payments, WBS mis-classifications, rate integrity issues, and change order alignment gaps before the next projection.',
      source: 'Spend Forensics',
      resolveHref: `${base}/spend-forensics`,
      resolveLabel: 'Run CDP Pipeline',
    });
  }

  // Sort: critical first, then warning, then info
  const order: Record<ActionSeverity, number> = { critical: 0, warning: 1, info: 2 };
  return items.sort((a, b) => order[a.severity] - order[b.severity]);
}

// ─────────────────────────────────────────────────────────────────────────────
// FAM-SACL — Sovereign Agentic Command Loop (GP-#2240–#2249)
// ─────────────────────────────────────────────────────────────────────────────

export type AgenticReport = {
  id: number;
  source: 'pi' | 'zapier' | 'spiderclaw' | 'relay' | 'manual';
  nodeId: string;
  type: string;
  payload: Record<string, unknown>;
  crtaHash: string;
  prevHash: string;
  epochSeq: number;
  ts: string;
};

export type AgenticRecommendation = {
  severity: 'critical' | 'warning' | 'info';
  category: 'schedule' | 'cost' | 'compliance' | 'security' | 'operational' | 'agentic';
  title: string;
  description: string;
  action: string;
};

export type AgenticIntelligenceResult = {
  id: number;
  model: string;
  reportCount: number;
  recommendations: AgenticRecommendation[];
  crtaHash: string;
  ts: string;
};

export type AgenticMetrics = {
  dailyBySource: Array<{
    date: string;
    pi: number;
    zapier: number;
    spiderclaw: number;
    relay: number;
    manual: number;
    total: number;
  }>;
  totalReports: number;
  activeSources: string[];
  lastSynthesisTs: string | null;
  openCommands: number;
};

export type AgenticStatus = {
  ok: boolean;
  totalReports: number;
  activeSources: string[];
  lastSynthesisTs: string | null;
  openCommands: number;
  sseClients: number;
};

export type AgenticReportsResponse = {
  ok: boolean;
  reports: AgenticReport[];
};

// ── Hooks ─────────────────────────────────────────────────────────────────────

export const getAgenticStatusQueryKey   = () => ['agenticStatus'];
export const getAgenticReportsQueryKey  = (params?: any) => ['agenticReports', params];
export const getAgenticMetricsQueryKey  = () => ['agenticMetrics'];
export const getAgenticIntelQueryKey    = () => ['agenticIntelligence'];

export function useGetAgenticStatus(options?: any) {
  return useQuery<AgenticStatus>({
    queryKey: getAgenticStatusQueryKey(),
    queryFn: () => apiFetch<AgenticStatus>('/agentic/status'),
    refetchInterval: 30_000,
    retry: 1,
    ...options?.query,
  });
}

export function useGetAgenticReports(params?: { limit?: number; source?: string; type?: string }, options?: any) {
  return useQuery<AgenticReportsResponse>({
    queryKey: getAgenticReportsQueryKey(params),
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (params?.limit)  qs.set('limit',  String(params.limit));
      if (params?.source) qs.set('source', params.source);
      if (params?.type)   qs.set('type',   params.type);
      const suffix = qs.toString() ? `?${qs}` : '';
      return apiFetch<AgenticReportsResponse>(`/agentic/reports${suffix}`);
    },
    refetchInterval: 15_000,
    retry: 1,
    ...options?.query,
  });
}

export function useGetAgenticMetrics(options?: any) {
  return useQuery<AgenticMetrics>({
    queryKey: getAgenticMetricsQueryKey(),
    queryFn: () => apiFetch<AgenticMetrics>('/agentic/metrics'),
    refetchInterval: 60_000,
    retry: 1,
    ...options?.query,
  });
}

export function useGetAgenticIntelligence(options?: any) {
  return useQuery<{ ok: boolean; intelligence: AgenticIntelligenceResult | null }>({
    queryKey: getAgenticIntelQueryKey(),
    queryFn: () => apiFetch<{ ok: boolean; intelligence: AgenticIntelligenceResult | null }>('/agentic/intelligence'),
    refetchInterval: 60_000,
    retry: 1,
    ...options?.query,
  });
}

export function useSynthesizeAgentic() {
  return useMutation<{ ok: boolean; intelligence: AgenticIntelligenceResult }, Error, Record<string, never>>({
    mutationFn: () =>
      apiFetch<{ ok: boolean; intelligence: AgenticIntelligenceResult }>('/agentic/synthesize', { method: 'POST', body: '{}' }),
  });
}

export function useDispatchAgenticCommand() {
  return useMutation<{ ok: boolean; command: any }, Error, { targetNodeId: string; command: string; payload?: Record<string, unknown> }>({
    mutationFn: (data) =>
      apiFetch<{ ok: boolean; command: any }>('/agentic/command', { method: 'POST', body: JSON.stringify(data) }),
  });
}

export function useIngestAgenticReport() {
  return useMutation<{ ok: boolean; report: AgenticReport }, Error, { source: string; nodeId: string; type: string; payload?: Record<string, unknown> }>({
    mutationFn: (data) =>
      apiFetch<{ ok: boolean; report: AgenticReport }>('/agentic/report', { method: 'POST', body: JSON.stringify(data) }),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Pi Connect — install command + demo heartbeat
// ─────────────────────────────────────────────────────────────────────────────

export type PiConnectCommand = {
  ok:       boolean;
  command:  string;
  domain:   string;
  relayId:  string | null;
};

export function useGetPiConnectCommand() {
  return useQuery<PiConnectCommand>({
    queryKey: ['piConnectCommand'],
    queryFn:  () => apiFetch<PiConnectCommand>('/pi-node/connect-command'),
    staleTime: 300_000,
    retry: 1,
  });
}

export function useSimulatePiHeartbeat() {
  return useMutation<{ ok: boolean; node: PiFleetNode; demo: boolean }, Error, void>({
    mutationFn: () =>
      apiFetch<{ ok: boolean; node: PiFleetNode; demo: boolean }>(
        '/pi-node/demo-heartbeat',
        { method: 'POST', body: '{}' },
      ),
  });
}

// ─── Baseline Studio (FAM-FBS) ────────────────────────────────────────────────

export function useGetBsBaselines() {
  return useQuery<{ ok: boolean; baselines: unknown[] }>({
    queryKey: ['bs-baselines'],
    queryFn:  () => apiFetch('/fpe/baseline-studio/baselines'),
    staleTime: 60_000,
  });
}

export function useGetBsBaseline(id: number) {
  return useQuery<{
    ok: boolean;
    baseline: unknown;
    generated: { result_json: unknown } | null;
    risks: { result_json: unknown } | null;
    qa_history: unknown[];
    documents: unknown[];
  }>({
    queryKey: ['bs-baseline', id],
    queryFn:  () => apiFetch(`/fpe/baseline-studio/baselines/${id}`),
    enabled:  !!id,
    staleTime: 10_000,
  });
}

export function useBsUpload() {
  return useMutation<unknown, Error, FormData>({
    mutationFn: (fd: FormData) => {
      const token = getStoredToken();
      const authHeader: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
      return fetch(`${apiBase()}/fpe/baseline-studio/upload`, {
        method: 'POST',
        credentials: 'include',
        headers: authHeader,
        body: fd,
      }).then(async r => {
        if (!r.ok) { const t = await r.text(); throw new Error(t); }
        return r.json();
      });
    },
  });
}

export function useBsGenerate() {
  return useMutation<unknown, Error, number>({
    mutationFn: (id: number) =>
      apiFetch(`/fpe/baseline-studio/baselines/${id}/generate`, { method: 'POST', body: '{}' }),
  });
}

export function useBsAsk() {
  return useMutation<unknown, Error, { baselineId: number; question: string }>({
    mutationFn: ({ baselineId, question }) =>
      apiFetch(`/fpe/baseline-studio/baselines/${baselineId}/ask`, {
        method: 'POST',
        body: JSON.stringify({ question }),
      }),
  });
}

export function useBsGenerateRisks() {
  return useMutation<unknown, Error, number>({
    mutationFn: (id: number) =>
      apiFetch(`/fpe/baseline-studio/baselines/${id}/risks`, { method: 'POST', body: '{}' }),
  });
}

export function useBsDeleteBaseline() {
  return useMutation<unknown, Error, number>({
    mutationFn: (id: number) =>
      apiFetch(`/fpe/baseline-studio/baselines/${id}`, { method: 'DELETE' }),
  });
}

export function useBsGenerateSchedule() {
  return useMutation<
    unknown,
    Error,
    { baselineId: number; project_start_date: string; project_type?: string }
  >({
    mutationFn: ({ baselineId, project_start_date, project_type }) =>
      apiFetch(`/fpe/baseline-studio/baselines/${baselineId}/schedule`, {
        method: 'POST',
        body: JSON.stringify({ project_start_date, project_type }),
      }),
  });
}

export function useBsIndexCorpus() {
  return useMutation<unknown, Error, number>({
    mutationFn: (id: number) =>
      apiFetch(`/fpe/baseline-studio/baselines/${id}/index-corpus`, { method: 'POST', body: '{}' }),
  });
}

export function useGetBsDocument(id: number) {
  return useQuery<{ ok: boolean; document: { content_json: unknown; [k: string]: unknown } | null }>({
    queryKey: ['bs-document', id],
    queryFn:  () => apiFetch(`/fpe/baseline-studio/documents/${id}`),
    enabled:  !!id,
    staleTime: 30_000,
  });
}

export function useBsUpdateDocument() {
  return useMutation<unknown, Error, { id: number; title?: string; user_notes?: string }>({
    mutationFn: ({ id, ...body }) =>
      apiFetch(`/fpe/baseline-studio/documents/${id}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
  });
}

export function useBsDeleteDocument() {
  return useMutation<unknown, Error, number>({
    mutationFn: (id: number) =>
      apiFetch(`/fpe/baseline-studio/documents/${id}`, { method: 'DELETE' }),
  });
}

export function useGetAiConfig() {
  return useQuery<{ isLocal: boolean }>({
    queryKey: ['ai-config'],
    queryFn:  () => apiFetch('/ai-config'),
    staleTime: 120_000,
  });
}
