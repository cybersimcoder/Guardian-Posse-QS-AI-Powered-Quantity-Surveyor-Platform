import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, RefreshCw, ShieldQuestion } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createCustomerApi,
  CustomerApiError,
  useCustomerSession,
  type PiComplianceIntelligenceEvent,
  type PiComplianceIntelligenceResponse,
} from '@/lib/customer-api';

const formatTime = (value: string | null) => {
  if (!value) return 'Timestamp unavailable';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : 'Timestamp unavailable';
};

const eventSummary = (event: PiComplianceIntelligenceEvent) => {
  if (event.sourceClass === 'pi1_governed_command') {
    return {
      title: `${event.operation} · ${event.status}`,
      timestamp: event.observedAt,
      boundary: `${event.terminalEvidence}. ${event.evidenceBoundary}`,
    };
  }
  if (event.sourceClass === 'pi2_command_lifecycle') {
    return {
      title: `${event.eventType} · ${event.status ?? 'status unavailable'}${event.historicallySignatureVerifiedTerminalResult ? ' · signature-verified at ingress (historical marker)' : ''}`,
      timestamp: event.observedAt,
      boundary: `${event.ledgerIntegrity}; ${event.ledgerVerificationScope}; ${event.verificationStrength}; signature reverified by this projection: no. ${event.ledgerVerificationBoundary}`,
    };
  }
  return {
    title: `${event.evidenceType} · passive evidence`,
    timestamp: event.acceptedAt,
    boundary: `${event.trust}; physical capture origin verified: no; analysis: not performed; execution evidence: no.`,
  };
};

function CoverageCount({ label, value, note }: { label: string; value: string | number; note: string }) {
  return (
    <div className="rounded-lg border border-border bg-background/70 p-3">
      <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold" data-testid="coverage-count">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </div>
  );
}

export default function PiComplianceIntelligence() {
  const session = useCustomerSession();
  const queryClient = useQueryClient();
  const previousUserId = useRef(session.userId);
  useEffect(() => {
    const previous = previousUserId.current;
    if (previous && (previous !== session.userId || !session.isSignedIn)) {
      queryClient.removeQueries({ queryKey: ['pi-compliance-intelligence', previous], exact: true });
    }
    previousUserId.current = session.userId;
  }, [queryClient, session.isSignedIn, session.userId]);
  return <PiComplianceIntelligenceForOwner key={session.userId ?? 'signed-out'} />;
}

function PiComplianceIntelligenceForOwner() {
  const session = useCustomerSession();
  const queryClient = useQueryClient();
  const api = useMemo(
    () => createCustomerApi(session),
    [session.userId, session.getToken, session.currentUserId],
  );
  const [blocked, setBlocked] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const queryKey = useMemo(
    () => ['pi-compliance-intelligence', session.userId] as const,
    [session.userId],
  );
  const query = useQuery<PiComplianceIntelligenceResponse>({
    queryKey,
    queryFn: () => api.piComplianceIntelligence(100),
    enabled: session.isLoaded && session.isSignedIn && !!session.userId && !blocked,
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (query.error) {
      setFailure(query.error);
      setBlocked(true);
      queryClient.removeQueries({ queryKey, exact: true });
    } else if (query.data && !query.isFetching) {
      setFailure(null);
      setBlocked(false);
    }
  }, [query.data, query.error, query.isFetching, queryKey, queryClient]);

  const retry = useCallback(() => {
    setFailure(null);
    setBlocked(false);
    void query.refetch();
  }, [query]);

  if (!session.isLoaded) {
    return (
      <section aria-label="Compliance intelligence coverage" className="rounded-2xl border border-border bg-card p-5 md:p-6 space-y-3">
        <div className="h-5 w-64 rounded bg-muted animate-pulse motion-reduce:animate-none" role="status" aria-label="Loading compliance-intelligence coverage" />
        <div className="h-24 rounded bg-muted animate-pulse motion-reduce:animate-none" />
      </section>
    );
  }

  if (!session.isSignedIn || !session.userId) {
    return (
      <section aria-labelledby="pi-compliance-title" className="rounded-2xl border border-border bg-card p-5 md:p-6 space-y-3">
        <h2 id="pi-compliance-title" className="text-xl font-semibold">Compliance-intelligence coverage</h2>
        <p className="text-sm text-muted-foreground">Sign in with a verified account to view the authenticated, signed-in-owner Pi lifecycle projection. This data is owner-wide and is not scoped to the selected Composer workspace.</p>
      </section>
    );
  }

  const error = failure ?? query.error;
  if (blocked || error) {
    const denied = error instanceof CustomerApiError && [401, 403].includes(error.status);
    return (
      <section aria-labelledby="pi-compliance-title" className="rounded-2xl border border-destructive/40 bg-card p-5 md:p-6 space-y-3" data-testid="pi-compliance-error">
        <h2 id="pi-compliance-title" className="text-xl font-semibold">Compliance-intelligence coverage</h2>
        <p role="alert" className="flex items-start gap-2 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>{denied
            ? 'Owner authorization could not be verified. Cached owner-scoped compliance data has been cleared.'
            : error instanceof Error ? error.message : 'Compliance-intelligence data could not be loaded. Cached data has been cleared.'}</span>
        </p>
        <button type="button" onClick={retry} className="inline-flex min-h-11 items-center gap-2 underline text-sm" data-testid="button-retry-pi-compliance">
          <RefreshCw className="size-3.5" />Retry
        </button>
      </section>
    );
  }

  if (query.isLoading || !query.data) {
    return (
      <section aria-label="Compliance intelligence coverage" className="rounded-2xl border border-border bg-card p-5 md:p-6 space-y-3">
        <div className="h-5 w-64 rounded bg-muted animate-pulse motion-reduce:animate-none" role="status" aria-label="Loading compliance-intelligence coverage" />
        <div className="h-24 rounded bg-muted animate-pulse motion-reduce:animate-none" />
      </section>
    );
  }

  const data = query.data;
  return (
    <section aria-labelledby="pi-compliance-title" className="rounded-2xl border border-border bg-card p-5 md:p-6 space-y-5" data-testid="pi-compliance-coverage">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-widest text-warning">Authenticated owner projection · {data.scope.type.replaceAll('_', ' ')}</p>
          <h2 id="pi-compliance-title" className="mt-1 text-xl font-semibold">Compliance-intelligence coverage</h2>
          <p className="mt-1 text-xs text-muted-foreground">Owner-wide, not selected-workspace scoped · captured {formatTime(data.capturedAt)} · up to {data.limits.recordsPerAdapter} records per adapter</p>
        </div>
        <button type="button" onClick={retry} disabled={query.isFetching} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-3 text-sm disabled:opacity-60" data-testid="button-refresh-pi-compliance">
          <RefreshCw className={`size-3.5 ${query.isFetching ? 'animate-spin' : ''}`} />Refresh
        </button>
      </header>

      <div className="rounded-lg border border-amber-700/30 bg-warning-surface/60 p-3 text-sm dark:bg-warning-surface/20" data-testid="pi-compliance-boundary">
        <p className="font-semibold flex items-center gap-2"><ShieldQuestion className="size-4" />Evidence projection only — not a compliance assessment</p>
        <p className="mt-1 text-xs text-muted-foreground">Draft mappings are provisional and require human review. Satisfaction is not assessed; certification is not claimed. This panel produces no SSP, Security Assessment Tool (SAT) score, or self-assessment result and does not establish control effectiveness.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Observed record counts">
        <CoverageCount label="Pi 1 governed commands" value={`${data.coverage.pi1CommandRecords.observed} observed / ${data.coverage.pi1CommandRecords.totalKnown} known`} note={`${data.coverage.pi1CommandRecords.terminalAcknowledgements} terminal acknowledgements; Pi 1 acknowledgements are credential-authenticated, not node-signed.`} />
        <CoverageCount label="Pi 2 owner-bound campaigns" value={`${data.coverage.pi2OwnerBoundCampaigns.observed} observed / ${data.coverage.pi2OwnerBoundCampaigns.totalKnown} known`} note="Campaign authorization is policy metadata, not an execution result." />
        <CoverageCount label="Pi 2 lifecycle events" value={`${data.coverage.pi2LifecycleEvents.observed} observed`} note={`${data.coverage.pi2LifecycleEvents.historicallySignatureVerifiedTerminalResults} historically signature-verified terminal results (ingress marker; not reverified here); ${data.coverage.pi2LifecycleEvents.otherTerminalEvents} other terminal events.`} />
        <CoverageCount label="Pi 2 signed passive evidence" value={`${data.coverage.pi2SignedPassiveEvidence.observed} observed / ${data.coverage.pi2SignedPassiveEvidence.totalKnown} known`} note="Signature was verified at ingestion, not reverified here; passive evidence is not execution proof." />
        <CoverageCount label="SpiderClaw governed actions" value={`${data.coverage.spiderclawGovernedActions.observed} observed`} note="Unsupported owner binding. No global SpiderClaw receipts are queried to fill this gap." />
        <CoverageCount label="Control mappings" value={`${data.coverage.controlMappings.candidateMappings} candidate / ${data.coverage.controlMappings.approvedMappings} approved`} note="Provisional only; control satisfaction is not assessed." />
      </div>

      <div className="rounded-lg border border-border p-4 space-y-3" data-testid="pi-compliance-catalog">
        <h3 className="font-semibold">{data.catalogBinding.framework} · draft reference registry</h3>
        <p className="text-xs text-muted-foreground">Registry {data.catalogBinding.localRegistry} · {data.catalogBinding.version} · {data.catalogBinding.controlCount} controls. Publisher freshness: {data.catalogBinding.upstreamFreshness.replaceAll('_', ' ')}.</p>
        <p className="text-xs text-muted-foreground">Freshness is based on the latest persisted source-record timestamp (maximum age {data.freshnessPolicy.maxAgeSeconds} seconds), not a device heartbeat or inferred execution time.</p>
        <ul className="list-disc pl-5 text-xs break-all">{data.catalogBinding.sourceUris.map((uri) => <li key={uri}><a href={uri} target="_blank" rel="noreferrer" className="underline">{uri}</a></li>)}</ul>
      </div>

      <div className="space-y-2" data-testid="pi-compliance-sources">
        <h3 className="font-semibold">Source status and freshness</h3>
        <ul className="space-y-2">
          {data.sources.map((source, index) => (
            <li key={`${source.sourceClass}-${index}`} className="rounded-lg border border-border p-3 text-xs">
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                <span className="font-mono">{source.sourceClass}</span>
                <span>{source.status} · {source.observedRecords} observed{source.totalRecords === undefined ? '' : ` / ${source.totalRecords} known`} · {source.freshness.status} freshness</span>
              </div>
              {source.freshness.latestAt && <p className="mt-1 text-muted-foreground">Latest persisted record: {formatTime(source.freshness.latestAt)}</p>}
              {source.ledgerIntegrity && <p className="mt-1 text-muted-foreground">Ledger integrity: {source.ledgerIntegrity}</p>}
              {source.truncated && <p className="mt-1 text-warning">Returned records are truncated by the disclosed adapter limit.</p>}
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-2" data-testid="pi-compliance-mappings">
        <h3 className="font-semibold">Draft control references · {data.mappingStatus.status.replaceAll('_', ' ')}</h3>
        <p className="text-xs text-muted-foreground">{data.mappingStatus.note} Mapping set {data.mappingStatus.mappingSetVersion}; human review required: {data.mappingStatus.humanReviewRequired ? 'yes' : 'no'}; approved mappings: {data.mappingStatus.approvedMappingCount}; satisfaction: {data.mappingStatus.satisfactionStatus}; certification: {data.mappingStatus.certificationStatus}.</p>
        <ul className="space-y-2">
          {data.controlMappings.map((mapping) => (
            <li key={mapping.mappingId} className="rounded-lg border border-border p-3 text-xs">
              <p className="font-mono">{mapping.mappingId} · {mapping.sourceClass}</p>
              <p className="mt-1">{mapping.coverageStatus.replaceAll('_', ' ')} · {mapping.observedRecords} observed candidate records · {mapping.status.replaceAll('_', ' ')}</p>
              <p className="mt-1 text-muted-foreground">{mapping.basis}</p>
              <p className="mt-1">Human review: {mapping.humanReview.status.replaceAll('_', ' ')} (required); satisfaction {mapping.satisfactionStatus}; certification {mapping.certificationStatus}.</p>
              <ul className="mt-1 list-disc pl-5">
                {mapping.controls.map((control) => <li key={`${mapping.mappingId}-${control.framework}-${control.controlId}`}>{control.framework} · {control.controlId} · NIST {control.nistControlId}</li>)}
              </ul>
              {mapping.controls.length === 0 && <p className="mt-1 text-muted-foreground">No canonical control reference was emitted for this draft mapping.</p>}
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-2" data-testid="pi-compliance-gaps">
        <h3 className="font-semibold">Reported gaps · {data.gaps.length}</h3>
        {data.gaps.length === 0
          ? <p className="text-xs text-muted-foreground">No gaps were returned by the endpoint. This does not establish complete coverage.</p>
          : <ul className="space-y-2">
            {data.gaps.map((gap, index) => (
              <li key={`${gap.sourceClass}-${gap.code}-${gap.recordId ?? gap.campaignId ?? gap.mappingId ?? index}`} className="rounded-lg border border-amber-700/20 bg-warning-surface/30 p-3 text-xs dark:bg-warning-surface/10">
                <p className="font-mono">{gap.sourceClass} · {gap.code}</p>
                <p className="mt-1">{gap.detail}</p>
                {(gap.recordId || gap.campaignId || gap.mappingId) && <p className="mt-1 text-muted-foreground">Record: {gap.recordId ?? '—'} · Campaign: {gap.campaignId ?? '—'} · Mapping: {gap.mappingId ?? '—'}</p>}
              </li>
            ))}
          </ul>}
      </div>

      <details className="rounded-lg border border-border p-4" data-testid="pi-compliance-integrity">
        <summary className="cursor-pointer font-semibold min-h-6">Evidence and integrity boundaries</summary>
        <dl className="mt-3 space-y-2 text-xs">
          {Object.entries(data.integrityBoundary).map(([key, detail]) => (
            <div key={key}><dt className="font-mono">{key}</dt><dd className="text-muted-foreground">{detail}</dd></div>
          ))}
        </dl>
      </details>

      <details className="rounded-lg border border-border p-4" data-testid="pi-compliance-observed-events">
        <summary className="cursor-pointer font-semibold min-h-6">Returned owner-bound events · {data.events.length}</summary>
        {data.events.length === 0
          ? <p className="mt-3 text-xs text-muted-foreground">No event rows were returned. Do not infer that an action never occurred or that missing evidence has a known cause.</p>
          : <ul className="mt-3 space-y-2">
            {data.events.map((event) => {
              const summary = eventSummary(event);
              return (
                <li key={`${event.sourceClass}-${event.recordId}`} className="rounded-md border border-border p-3 text-xs">
                  <p className="font-mono">{event.sourceClass} · {event.recordId}</p>
                  <p className="mt-1">{summary.title}</p>
                  <p className="mt-1 text-muted-foreground">Observed: {formatTime(summary.timestamp)} · {summary.boundary}</p>
                </li>
              );
            })}
          </ul>}
      </details>

      <p className="text-[11px] text-muted-foreground">Campaign authorizations ({data.campaigns.length} returned; limit {data.limits.pi2Campaigns}) are policy records, not execution results. Lifecycle windows are limited to {data.limits.pi2LifecycleEventsPerCampaign} events per campaign. The endpoint does not infer absent actions, complete tracing, control satisfaction, or certification.</p>
    </section>
  );
}