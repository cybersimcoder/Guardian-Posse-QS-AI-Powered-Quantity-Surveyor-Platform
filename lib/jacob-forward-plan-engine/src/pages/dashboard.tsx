import { Link } from 'wouter';
import { HubToolLink } from '@workspace/brand-tokens/hub-navigation';
import { useEffect, useState } from 'react';
import { useGetFpeDashboard, useGetPiNodeFleet, useGetSignedPiFleet, useGetSignedPi2Evidence } from '@/lib/api';
import type { PiFleetNode, SignedFleet, SignedPi2Evidence } from '@/lib/api';
import { PageHeader } from '@/components/fpe/shell';
import { MetricTile, SectionLabel } from '@/components/fpe/metric-tile';
import { CardGridSkeleton, FpeEmptyState, FpeErrorState } from '@/components/fpe/states';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Activity,
  FolderKanban,
  Gauge,
  ListChecks,
  Dices,
  ArrowUpRight,
  Radar,
  Cpu,
  Radio,
  ShieldAlert,
  Laptop,
  Usb,
  ShieldCheck,
  CircleAlert,
  Clock3,
} from 'lucide-react';
import { formatIndex, formatDate, projectStatusLabel } from '@/lib/fpe-format';
import { HEALTH_HSL } from '@/lib/fpe-format';
import { cn } from '@/lib/utils';

const PI_HEARTBEAT_STALE_MS = 150_000;

function hasRecentPiHeartbeat(node: PiFleetNode) {
  if (!node.lastHeartbeatTs) return false;
  const heartbeatAt = Date.parse(node.lastHeartbeatTs);
  const ageMs = Date.now() - heartbeatAt;
  return Number.isFinite(ageMs) && ageMs >= 0 && ageMs <= PI_HEARTBEAT_STALE_MS;
}

function explainApiError(error: unknown, resource: string) {
  const message = error instanceof Error ? error.message : '';
  const status = Number(message.match(/(?:HTTP|→)\s*(\d{3})/)?.[1]);
  if (status === 401) return `${resource}: authentication required (401). ${message}`;
  if (status === 403) return `${resource}: access forbidden (403). ${message}`;
  if (status >= 500) return `${resource}: server error (${status}). ${message}`;
  if (status >= 400) return `${resource}: request failed (${status}). ${message}`;
  if (error instanceof TypeError || /network|fetch/i.test(message)) {
    return `${resource}: network error; the API could not be reached. ${message}`;
  }
  return `${resource}: request failed; state is unknown. ${message || 'No error details were returned.'}`;
}

const PENTEST_NODE_ID = 'pi2-pentesting';
const SIGNED_FLEET_MAX_FRESHNESS_SECONDS = 150;

function signedPi2Status(fleet: SignedFleet | undefined, now: number) {
  if (!fleet) return 'unknown' as const;
  const node = fleet.nodes.find((entry) => entry.nodeId === PENTEST_NODE_ID);
  if (!node) return 'not-enrolled' as const;
  if (node.role !== 'pentest') return 'role-mismatch' as const;
  if (!node.lastVerifiedAt || !node.lastReceivedAt || !node.receiptHash || node.status === 'enrolled') {
    return 'enrolled' as const;
  }
  const receivedAt = Date.parse(node.lastReceivedAt);
  const verifiedAt = Date.parse(node.lastVerifiedAt);
  const snapshotAt = Date.parse(fleet.capturedAt);
  const freshnessMs = Math.min(fleet.freshnessSeconds, SIGNED_FLEET_MAX_FRESHNESS_SECONDS) * 1000;
  const ages = [now - receivedAt, now - verifiedAt, now - snapshotAt];
  return node.status === 'online'
    && ages.every((age) => Number.isFinite(age) && age >= 0 && age <= freshnessMs)
    ? 'online' as const : 'stale' as const;
}

function signedFleetHttpStatus(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  return Number(message.match(/(?:HTTP|→)\s*(\d{3})/)?.[1]) || 0;
}

function Pi2SignedPresence() {
  const { data, isLoading, isError, error, isFetchedAfterMount, isFetching, refetch } = useGetSignedPiFleet();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => window.clearInterval(timer);
  }, []);

  const showResult = Boolean(isFetchedAfterMount && !isFetching && !isError && data);
  const status = showResult ? signedPi2Status(data, now) : 'unknown';
  const authStatus = isError ? signedFleetHttpStatus(error) : 0;
  const title = isError
    ? authStatus === 401 || authStatus === 403 ? 'Authorized operator access required' : 'Presence unavailable'
    : !showResult ? (isLoading || isFetching ? 'Checking verified presence…' : 'Presence unknown')
      : status === 'online' ? 'Cloud heartbeat fresh · scoped Pi2 identity'
        : status === 'stale' ? 'No fresh verified cloud heartbeat'
          : status === 'enrolled' ? 'Enrolled · no verified cloud heartbeat yet'
            : status === 'role-mismatch' ? 'Node identity role mismatch'
              : 'No signed Pi2 enrollment found for this account';
  const receivedAt = showResult
    ? data?.nodes.find((entry) => entry.nodeId === PENTEST_NODE_ID)?.lastReceivedAt
    : null;
  const ageSeconds = receivedAt ? Math.floor(Math.max(0, now - Date.parse(receivedAt)) / 1000) : null;
  const receivedAtMs = receivedAt ? Date.parse(receivedAt) : NaN;
  const connected = status === 'online';
  const inaccessible = authStatus === 401 || authStatus === 403;

  return (
    <section
      className={cn(
        'flex flex-col gap-3 rounded-lg border px-4 py-3 sm:flex-row sm:items-center sm:justify-between',
        connected ? 'border-emerald-800/60 bg-emerald-950/20' : 'border-border bg-card/60',
      )}
      data-testid="pi2-signed-presence"
      aria-live="polite"
    >
      <div className="flex min-w-0 items-start gap-3">
        {connected
          ? <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          : <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />}
        <div className="min-w-0">
          <div className="text-xs font-semibold text-foreground" data-testid="pi2-signed-presence-status">{title}</div>
          <p className="mt-0.5 text-[10px] leading-relaxed text-muted-foreground">
            Pi2 ({PENTEST_NODE_ID}) · owner-scoped fleet identity; older unscoped nodes are not attributed to this account.
            This account-scoped, server-verified feed confirms only a recent cloud heartbeat (max {showResult ? `${Math.min(data?.freshnessSeconds ?? SIGNED_FLEET_MAX_FRESHNESS_SECONDS, SIGNED_FLEET_MAX_FRESHNESS_SECONDS)}s` : '150s'}).
            It does not establish local Hub connectivity, tool installation, PCAP capture, or testing authorization.
          </p>
          {receivedAt && showResult && (
            <div className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground" data-testid="pi2-signed-presence-age">
              <Clock3 className="h-3 w-3" />
              {receivedAtMs > now
                ? 'Server receipt timestamp is in the future'
                : Number.isFinite(ageSeconds) && `Last server receipt ${ageSeconds}s ago`}
              {receivedAtMs <= now && ` · ${new Date(receivedAt).toLocaleString()}`}
            </div>
          )}
          {isError && (
            <p className="mt-1 text-[10px] text-muted-foreground" role="status" data-testid="pi2-signed-presence-error">
              {inaccessible
                ? authStatus === 401
                  ? 'Sign in to your fleet account to view scoped presence. Presence is unknown, not offline.'
                  : 'Your account cannot access its scoped fleet feed. Presence is unknown, not offline.'
                : `Signed presence could not be verified${authStatus ? ` (HTTP ${authStatus})` : ''}. Device state is unknown.`}
            </p>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          className="rounded-md border border-border px-2 py-1 text-[10px] text-muted-foreground hover:text-foreground"
          onClick={() => { void refetch(); }}
          data-testid="button-refresh-signed-pi2"
        >
          Refresh
        </button>
        <HubToolLink
          href="/pentest-pi"
          className="rounded-md border border-red-800/60 bg-red-950/20 px-2 py-1 text-[10px] text-red-300 hover:bg-red-950/40"
          data-testid="link-pi2-command-center"
        >
          Open command center
        </HubToolLink>
      </div>
    </section>
  );
}

function Pi2EvidenceSummary() {
  const { data, isLoading, isError, error, isFetchedAfterMount, isFetching, refetch } = useGetSignedPi2Evidence();
  const showResult = Boolean(isFetchedAfterMount && !isFetching && !isError && data?.ok);
  const httpStatus = signedFleetHttpStatus(error);
  const restricted = isError && (httpStatus === 401 || httpStatus === 403);
  const evidence: SignedPi2Evidence['evidence'] = showResult ? data!.evidence : [];
  const pcapCount = evidence.filter((item) => item.type === 'pcap').length;
  const findingCount = evidence.filter((item) => item.type === 'finding').length;
  const latest = evidence.reduce<string | null>((current, item) =>
    !current || Date.parse(item.acceptedAt) > Date.parse(current) ? item.acceptedAt : current, null);

  return (
    <section className="rounded-lg border border-border bg-card/60 px-4 py-3" data-testid="pi2-evidence-summary" aria-live="polite">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold text-foreground">Signed Pi2 evidence handoff</h2>
          {!showResult ? (
            <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground" data-testid="pi2-evidence-state">
              {restricted
                ? httpStatus === 401
                  ? 'Sign in to view evidence for your fleet. Evidence state is restricted, not zero.'
                  : 'Your account cannot view this fleet evidence. Evidence state is restricted, not zero.'
                : isError
                  ? `Evidence unavailable${httpStatus ? ` (HTTP ${httpStatus})` : ''}; current evidence state is unknown.`
                  : (isLoading || isFetching)
                    ? 'Checking account-scoped signed evidence…'
                    : 'Evidence state unknown until the current account scope is verified.'}
            </p>
          ) : (
            <>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px]" data-testid="pi2-evidence-counts">
                <span><strong>{pcapCount}</strong> signed PCAP transfer{pcapCount === 1 ? '' : 's'}</span>
                <span><strong>{findingCount}</strong> signed operator observation{findingCount === 1 ? '' : 's'}</span>
              </div>
              {latest && (
                <p className="mt-1 text-[10px] text-muted-foreground" data-testid="pi2-evidence-latest">
                  Latest accepted handoff: {new Date(latest).toLocaleString()}
                </p>
              )}
              {evidence.length === 0 && (
                <p className="mt-1 text-[10px] text-muted-foreground" data-testid="pi2-evidence-empty">
                  No signed Pi2 evidence handoffs have been accepted for this account.
                </p>
              )}
            </>
          )}
          <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
            Signed by an enrolled Pi2 key; this confirms a key-authenticated handoff only. It does not verify physical Packet Squirrel origin, campaign approval for active testing, analysis, compliance, or project association.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" className="rounded-md border border-border px-2 py-1 text-[10px] text-muted-foreground hover:text-foreground"
            onClick={() => { void refetch(); }} data-testid="button-refresh-pi2-evidence">Refresh</button>
          <HubToolLink href="/pentest-pi" className="rounded-md border border-red-800/60 bg-red-950/20 px-2 py-1 text-[10px] text-red-300 hover:bg-red-950/40"
            data-testid="link-pi2-evidence-command-center">Command center</HubToolLink>
        </div>
      </div>
    </section>
  );
}

// ── SovereignPi Mini Strip ────────────────────────────────────────────────────

function PiLed({ online }: { online: boolean }) {
  return (
    <span className="relative inline-flex h-2 w-2">
      <span
        className={cn(
          'absolute inline-flex h-full w-full rounded-full',
          online ? 'bg-emerald-400' : 'bg-slate-600',
        )}
        style={online ? { boxShadow: '0 0 6px #34d399' } : undefined}
      />
      {online && (
        <span
          className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60"
          style={{ animation: 'piDashPulse 2s ease-in-out infinite' }}
        />
      )}
    </span>
  );
}

function PiNodeChip({ node }: { node: PiFleetNode }) {
  const hasHeartbeat = Boolean(node.lastHeartbeatTs);
  const heartbeatFresh = hasRecentPiHeartbeat(node);
  const isOnline = Boolean(node.online && heartbeatFresh);
  const sourceIsVerified = node.source === 'sovereign-telemetry';
  const heartbeatAge = node.lastHeartbeatTs
    ? `${Math.max(0, Math.floor((Date.now() - Date.parse(node.lastHeartbeatTs)) / 1000))}s ago`
    : 'unknown';
  const statusLabel = !hasHeartbeat ? 'Unknown'
    : isOnline ? 'Heartbeat received' : 'Heartbeat stale';
  return (
    <div
      className={cn(
        'flex flex-col items-start gap-0.5 rounded-md border px-2 py-1 transition-all',
        isOnline
          ? 'border-emerald-800/60 bg-emerald-950/30'
          : 'border-border bg-card/50',
      )}
      title={`${statusLabel} · heartbeat ${heartbeatAge} · ${sourceIsVerified ? 'sovereign telemetry' : 'volatile/non-verified status'} · ${node.tier}`}
      data-testid={`pi-node-${node.id}`}
    >
      <div className="flex items-center gap-1.5">
        <PiLed online={isOnline} />
        <span className="font-mono text-[10px] text-muted-foreground truncate max-w-[100px]">
          {node.name.replace('Guardian Posse ', '').replace('-Pi', '')}
        </span>
      </div>
      <span className={cn('text-[8px] leading-tight', sourceIsVerified ? 'text-emerald-500' : 'text-amber-400')}>
        {sourceIsVerified ? 'Receipt-backed' : 'Non-verified demo'} · {heartbeatAge}
      </span>
      <span className="sr-only">{statusLabel}; heartbeat age {heartbeatAge}; source {sourceIsVerified ? 'verified sovereign telemetry' : 'volatile non-verified demo status'}</span>
    </div>
  );
}

function SovereignPiStrip() {
  const { data, isLoading, isError, error } = useGetPiNodeFleet();
  const nodes = data?.nodes;
  const onlineCount = nodes?.filter((n) => n.online && hasRecentPiHeartbeat(n)).length ?? 0;
  const fleetError = explainApiError(error, 'Pi fleet status');

  return (
    <>
      <style>{`@keyframes piDashPulse { 0%,100%{opacity:.6;transform:scale(1)} 50%{opacity:.1;transform:scale(2)} }`}</style>
      <div>
        <div className="mb-2 flex items-center gap-2">
          <SectionLabel>SovereignPi Intelligence Feed</SectionLabel>
          {!isLoading && nodes && (
            <span className="font-mono text-[9px] text-muted-foreground/50">
              {onlineCount}/{nodes.length} with recent heartbeat
            </span>
          )}
          <Link href="/pi-connect" className="ml-auto">
            <Button variant="outline" size="sm" className="h-6 gap-1.5 px-2 text-[10px]">
              <Radio className="h-3 w-3" />
              {onlineCount > 0 ? 'Manage Nodes' : 'Connect Pi'}
            </Button>
          </Link>
          <HubToolLink href="/pentest-pi">
            <Button variant="outline" size="sm" className="h-6 gap-1.5 border-red-800/60 bg-red-950/20 px-2 text-[10px] text-red-300 hover:bg-red-950/40">
              <ShieldAlert className="h-3 w-3" />
              Pen Testing Pi
            </Button>
          </HubToolLink>
        </div>

        <div className="rounded-lg border border-card-border bg-card px-4 py-3">
          {isLoading && (
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="h-6 w-24 animate-pulse rounded-md bg-muted" />
              ))}
            </div>
          )}

          {isError && (
            <div className="space-y-1 text-xs text-destructive" role="alert" data-testid="pi-fleet-error">
              <div>Pi fleet status unavailable; node state is unknown.</div>
              <div className="break-all text-[10px] text-muted-foreground">{fleetError}</div>
            </div>
          )}

          {!isLoading && !isError && nodes?.length === 0 && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Cpu className="h-3.5 w-3.5 shrink-0" />
              No Pi nodes registered — run an installer to enroll your first node.
              <Link href="/pi-connect">
                <span className="text-primary underline underline-offset-2 cursor-pointer">Connect →</span>
              </Link>
            </div>
          )}

          {!isLoading && !isError && nodes && nodes.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {nodes.map((node) => (
                <PiNodeChip key={node.id} node={node} />
              ))}
            </div>
          )}
          {!isLoading && data && (
            <div className="mt-2 text-[10px] text-muted-foreground" data-testid="pi-fleet-freshness">
              Source: authenticated Pi fleet API · last successful server snapshot {new Date(data.generatedAt).toLocaleString()}{isError ? ' (latest refresh failed; showing last successful snapshot)' : ''}.
              Status source: nodes with sovereign-telemetry receipts are receipt-backed; volatile/in-memory statuses are non-verified demo state.
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function LiveDemoConnections() {
  return (
    <section className="rounded-lg border border-amber-700/35 bg-gradient-to-r from-amber-950/25 via-card to-red-950/20 p-4" data-testid="live-demo-connections">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <span className="inline-flex h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_#fbbf24]" />
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Supporting access · optional</span>
          </div>
          <h2 className="text-base font-semibold text-foreground">Pi connectivity and retained evidence</h2>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-muted-foreground">
            Connect project inputs and retained Pi evidence to planning workflows. Active testing requires an authorized engagement scope; a connected workflow is not proof of device readiness or approval.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <HubToolLink href="/pentest-pi">
            <Button className="gap-2 bg-red-700 text-white hover:bg-red-600" data-testid="button-open-pentest-pi">
              <Usb className="h-4 w-4" />
              Open Pen Testing Pi
            </Button>
          </HubToolLink>
          <Link href="/pi-connect">
            <Button variant="outline" className="gap-2" data-testid="button-connect-sovereign-pi">
              <Radio className="h-4 w-4" />
              Connect Sovereign Pi
            </Button>
          </Link>
          <Link href="/projects">
            <Button variant="outline" className="gap-2" data-testid="button-open-forward-plans">
              <Laptop className="h-4 w-4" />
              Open Forward Plans
            </Button>
          </Link>
        </div>
      </div>
    </section>
  );
}

const WORKFLOW_STEPS = [
  { n: '01', title: 'Inputs', body: 'Import XER, P6 XML, CSV, Excel or JSON into a project; build baselines from documents in Baseline Studio.', href: '/projects', cta: 'Projects' },
  { n: '02', title: 'Analysis', body: 'Inside each project: activity register, variance, interrelations, and Monte Carlo simulation when you run it on imported data.', href: '/projects', cta: 'Open a project' },
  { n: '03', title: 'Plan', body: 'Review the forward plan computed from the project data on record; output is only as complete as the inputs imported.', href: '/projects', cta: 'Open a project' },
  { n: '04', title: 'Deliverables', body: 'Work the action queue and export reviewable outputs from each project Export Center.', href: '/projects', cta: 'Open a project' },
];

function PlanningWorkflow() {
  return (
    <section data-testid="planning-workflow">
      <SectionLabel className="mb-3">Planning workflow</SectionLabel>
      <ol className="grid gap-px overflow-hidden rounded-lg border border-card-border bg-border sm:grid-cols-2 lg:grid-cols-4">
        {WORKFLOW_STEPS.map((step) => (
          <li key={step.n} className="flex flex-col bg-card p-4">
            <span className="gp-forest-gold font-mono text-[11px] font-bold">{step.n}</span>
            <h3 className="gp-forest-display mt-1 text-lg font-bold text-foreground">{step.title}</h3>
            <p className="mt-1 flex-1 text-xs leading-relaxed text-muted-foreground">{step.body}</p>
            <Link href={step.href} className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary" data-testid={`link-workflow-${step.n}`}>
              {step.cta} <ArrowUpRight className="h-3 w-3" />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function Dashboard() {
  const { data, isLoading, isError, refetch, error, dataUpdatedAt } = useGetFpeDashboard();
  const dashboardError = explainApiError(error, 'Portfolio telemetry');

  const total = data
    ? data.portfolioHealthSummary.green + data.portfolioHealthSummary.yellow + data.portfolioHealthSummary.red
    : 0;

  return (
    <div className="flex-1 overflow-y-auto pb-16">
      <PageHeader
        eyebrow="Guardian Posse · AI Governance & AI Cybersecurity"
        title="Forward Plan Engine"
        description="Turn project inputs into governed forward plans: import schedules and baselines, analyse variance, interrelations and simulated risk, then queue actions and export reviewable deliverables. Commercially licensed."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/projects">
              <Button data-testid="button-view-projects">
                <FolderKanban className="h-4 w-4" />
                All Projects
              </Button>
            </Link>
          </div>
        }
      />

      <div className="space-y-8 px-4 py-6 md:px-8">
        {isError && (
          <FpeErrorState
            testId="error-dashboard"
            onRetry={() => refetch()}
            description={`Unable to retrieve portfolio telemetry; current portfolio state is unknown. ${dashboardError}${data && dataUpdatedAt ? ` Last successful response: ${new Date(dataUpdatedAt).toLocaleString()}.` : ''}`}
          />
        )}

        {!isError && isLoading && <CardGridSkeleton count={4} />}

        {!isError && !isLoading && data && (
          <>
            <div className="text-[10px] text-muted-foreground" data-testid="dashboard-freshness">
              Source: Forward Plan Engine API · last successful response {dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleString() : 'unknown'}.
            </div>
            <PlanningWorkflow />

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MetricTile
                label="Total Projects"
                value={String(data.totalProjects)}
                sublabel={`${data.activeProjects} active`}
                icon={FolderKanban}
                accent="38 95% 56%"
                testId="tile-total-projects"
              />
              <MetricTile
                label="Total Activities"
                value={data.totalActivities.toLocaleString()}
                sublabel="parsed across portfolio"
                icon={ListChecks}
                accent="191 75% 48%"
                testId="tile-total-activities"
              />
              <MetricTile
                label="Simulated Projects"
                value={String(data.projectsWithSimulation)}
                sublabel="Monte Carlo run complete"
                icon={Dices}
                accent="265 55% 66%"
                testId="tile-simulated"
              />
              <MetricTile
                label="Avg SPI / CPI"
                value={`${formatIndex(data.avgSpi)} / ${formatIndex(data.avgCpi)}`}
                sublabel="portfolio weighted"
                icon={Gauge}
                accent={
                  (data.avgSpi ?? 1) >= 1 && (data.avgCpi ?? 1) >= 1
                    ? HEALTH_HSL.green
                    : HEALTH_HSL.yellow
                }
                testId="tile-avg-indices"
              />
            </div>

            <div>
              <SectionLabel className="mb-3">Portfolio Health Distribution</SectionLabel>
              <div className="rounded-lg border border-card-border bg-card p-5">
                <div className="flex h-4 w-full overflow-hidden rounded-full border border-border">
                  {(['green', 'yellow', 'red'] as const).map((k) => {
                    const pct = total > 0 ? (data.portfolioHealthSummary[k] / total) * 100 : 0;
                    if (pct === 0) return null;
                    return (
                      <div
                        key={k}
                        style={{ width: `${pct}%`, backgroundColor: `hsl(${HEALTH_HSL[k]})` }}
                        data-testid={`bar-health-${k}`}
                      />
                    );
                  })}
                  {total === 0 && <div className="w-full bg-muted" />}
                </div>
                <div className="mt-4 flex flex-wrap gap-6">
                  {(['green', 'yellow', 'red'] as const).map((k) => (
                    <div key={k} className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: `hsl(${HEALTH_HSL[k]})` }}
                      />
                      <span className="font-mono text-sm font-semibold">
                        {data.portfolioHealthSummary[k]}
                      </span>
                      <span className="text-xs uppercase tracking-wide text-muted-foreground">
                        {k === 'green' ? 'On Track' : k === 'yellow' ? 'At Risk' : 'Critical'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>


            <div>
              <SectionLabel className="mb-3">Recent Projects</SectionLabel>
              {data.recentProjects.length === 0 ? (
                <FpeEmptyState
                  icon={Radar}
                  title="No projects on the board"
                  description="Stand up your first Forward Plan Engine project to begin tracking schedule and cost intelligence."
                  actionLabel="Create Project"
                  testId="empty-recent-projects"
                />
              ) : (
                <div className="overflow-hidden rounded-lg border border-card-border bg-card">
                  {data.recentProjects.map((p: any, i: number) => (
                    <Link
                      key={p.id}
                      href={`/projects/${p.id}`}
                      className={`flex items-center justify-between gap-4 px-4 py-3.5 hover-elevate ${
                        i !== data.recentProjects.length - 1 ? 'border-b border-border' : ''
                      }`}
                      data-testid={`link-project-${p.id}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-primary/25 bg-primary/10">
                          <Activity className="h-4 w-4 text-primary" />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-foreground">{p.name}</div>
                          <div className="truncate text-xs text-muted-foreground">
                            {p.totalActivities.toLocaleString()} activities · Data date {formatDate(p.dataDate)}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <Badge variant="outline" className="font-mono text-[10px] uppercase">
                          {projectStatusLabel(p.status)}
                        </Badge>
                        {p.hasSimulation && (
                          <Badge variant="secondary" className="hidden text-[10px] uppercase sm:inline-flex">
                            Simulated
                          </Badge>
                        )}
                        <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        <section className="space-y-3 border-t border-border pt-6" data-testid="supporting-access">
          <SectionLabel>Supporting access</SectionLabel>
          <div className="space-y-2" data-testid="pi2-presence-on-load">
            <Pi2SignedPresence />
            <Pi2EvidenceSummary />
          </div>
          <LiveDemoConnections />
          <SovereignPiStrip />
        </section>
      </div>
    </div>
  );
}
