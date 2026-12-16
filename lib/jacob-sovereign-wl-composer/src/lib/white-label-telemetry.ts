import { useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createCustomerApi, CustomerApiError, useCustomerSession } from './customer-api';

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

/** Authenticated, owner-scoped telemetry. Disabled unless a verified Clerk session exists. */
export function useWorkspaceTelemetry(slug: string) {
  const session = useCustomerSession();
  const queryClient = useQueryClient();
  const owner = session.isSignedIn ? session.userId : null;
  const api = useMemo(() => createCustomerApi(session), [session.userId, session.getToken, session.currentUserId]);
  // Discard any cached telemetry belonging to another account.
  useEffect(() => {
    queryClient.removeQueries({
      queryKey: ['white-label-workspace-telemetry'],
      predicate: (q) => q.queryKey[1] !== owner,
    });
  }, [owner, queryClient]);
  return useQuery({
    queryKey: ['white-label-workspace-telemetry', owner, slug],
    enabled: !!owner && !!slug && session.isLoaded,
    queryFn: async () => {
      try { return await api.telemetry(slug); }
      catch (e) {
        if (e instanceof CustomerApiError) throw new TelemetryRequestError(e.status, e.message);
        throw e;
      }
    },
    retry: (count, error) => error instanceof TelemetryRequestError && error.status >= 500 && count < 1,
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
}
