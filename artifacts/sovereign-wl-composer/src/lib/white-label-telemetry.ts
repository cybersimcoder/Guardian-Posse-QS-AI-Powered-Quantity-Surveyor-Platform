import { useQuery } from '@tanstack/react-query';

export type TelemetrySource = {
  id: string;
  label: string;
  sourceType: 'desktop' | 'cloud-edge' | 'cloud-relay' | 'cloud-hub';
  status: 'online' | 'stale' | 'offline' | 'unknown';
  lastSeen: string | null;
  platform?: string;
  role?: string;
};

export type TelemetryEvent = {
  id: string;
  sourceId: string;
  sourceLabel: string;
  sourceType: TelemetrySource['sourceType'];
  eventType: string;
  receivedAt: string;
  accepted: boolean;
  verificationStatus: 'verified' | 'legacy' | 'failed';
  receiptHash?: string;
  summary: string;
};

export type WorkspaceTelemetry = {
  workspace: { slug: string; name: string; tagline: string };
  summary: {
    sourceCount: number;
    onlineCount: number;
    staleCount: number;
    verifiedEventCount: number;
    legacyEventCount: number;
    newestEventAt: string | null;
  };
  sources: TelemetrySource[];
  events: TelemetryEvent[];
  errors: Array<{ source: 'desktop' | 'cloud'; message: string }>;
};

export class TelemetryRequestError extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}

async function fetchTelemetry(slug: string): Promise<WorkspaceTelemetry> {
  const response = await fetch(`/api/white-label-workspaces/${encodeURIComponent(slug)}/telemetry?limit=12`, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  const body = await response.json().catch(() => ({})) as WorkspaceTelemetry & { error?: string };
  if (!response.ok) {
    throw new TelemetryRequestError(response.status, body.error ?? 'workspace_telemetry_unavailable');
  }
  return body;
}

export function useWorkspaceTelemetry(slug: string) {
  return useQuery({
    queryKey: ['white-label-workspace-telemetry', slug],
    queryFn: () => fetchTelemetry(slug),
    retry: (count, error) => error instanceof TelemetryRequestError && error.status >= 500 && count < 1,
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
}