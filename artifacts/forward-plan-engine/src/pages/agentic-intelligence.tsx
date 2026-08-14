/**
 * Agentic Intelligence — FAM-SACL Sovereign Command Loop Dashboard
 *
 * Real-time view of the closed agentic loop:
 *   • Live SSE feed of agent reports (Pi1 / Zapier / SpiderClaw / Relay)
 *   • GPT-4o synthesized forward-plan recommendations
 *   • Command dispatch to field agents
 *   • 30-day metrics time-series by source
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/fpe/shell';
import { MetricTile, SectionLabel } from '@/components/fpe/metric-tile';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import {
  useGetAgenticStatus,
  useGetAgenticReports,
  useGetAgenticMetrics,
  useGetAgenticIntelligence,
  useSynthesizeAgentic,
  useDispatchAgenticCommand,
  type AgenticReport,
  type AgenticRecommendation,
} from '@/lib/api';
import {
  Bot, Radio, Zap, Shield, RefreshCw, Loader2, Send,
  AlertTriangle, Info, CheckCircle2, Clock, Wifi,
  BarChart3, Activity, ChevronRight, Terminal,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// ── Source config ─────────────────────────────────────────────────────────────

const SOURCE_META: Record<string, { label: string; color: string; icon: React.ComponentType<any> }> = {
  pi:         { label: 'Pi1',        color: 'hsl(150 52% 45%)', icon: Radio },
  zapier:     { label: 'Zapier',     color: 'hsl(38 95% 56%)',  icon: Zap },
  spiderclaw: { label: 'SpiderClaw', color: 'hsl(265 55% 66%)', icon: Shield },
  relay:      { label: 'GP Relay',   color: 'hsl(191 75% 48%)', icon: Wifi },
  manual:     { label: 'Manual',     color: 'hsl(220 9% 46%)',   icon: Terminal },
};

function sourceMeta(source: string) {
  return SOURCE_META[source] ?? { label: source, color: 'hsl(220 9% 46%)', icon: Bot };
}

// ── Severity config ───────────────────────────────────────────────────────────

const SEV_META: Record<string, { stripe: string; badge: string; icon: React.ComponentType<any> }> = {
  critical: { stripe: 'bg-red-500',   badge: 'bg-red-500/10 border-red-500/40 text-red-400',    icon: AlertTriangle },
  warning:  { stripe: 'bg-amber-400', badge: 'bg-amber-400/10 border-amber-400/40 text-amber-400', icon: AlertTriangle },
  info:     { stripe: 'bg-blue-400',  badge: 'bg-blue-400/10 border-blue-400/40 text-blue-400', icon: Info },
};

function sevMeta(sev: string) {
  return SEV_META[sev] ?? SEV_META.info;
}

// ── Live feed event card ──────────────────────────────────────────────────────

function FeedCard({ report, isNew }: { report: AgenticReport; isNew?: boolean }) {
  const { label, color, icon: Icon } = sourceMeta(report.source);
  return (
    <div className={cn(
      'flex gap-3 rounded-md border border-card-border bg-card px-3 py-2.5 text-xs transition-all',
      isNew && 'ring-1 ring-primary/40 animate-pulse-once',
    )}>
      <div className="mt-0.5 shrink-0">
        <Icon className="h-3.5 w-3.5" style={{ color }} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-mono font-bold text-[10px] uppercase tracking-wider" style={{ color }}>
            {label}
          </span>
          <span className="text-muted-foreground font-mono text-[10px]">{report.nodeId}</span>
          <span className="ml-auto text-muted-foreground/50 font-mono text-[9px] shrink-0">
            {new Date(report.ts).toLocaleTimeString()}
          </span>
        </div>
        <div className="mt-0.5 font-mono text-[10px] font-semibold text-foreground">{report.type}</div>
        {report.payload && Object.keys(report.payload).length > 0 && (
          <div className="mt-1 text-[9px] text-muted-foreground font-mono truncate">
            {Object.entries(report.payload).slice(0, 3).map(([k, v]) => `${k}:${JSON.stringify(v)}`).join(' · ')}
          </div>
        )}
        <div className="mt-1 font-mono text-[8px] text-muted-foreground/30 truncate">
          CRTA {report.crtaHash?.slice(0, 12)}…
        </div>
      </div>
    </div>
  );
}

// ── AI recommendation card ────────────────────────────────────────────────────

function RecommendationCard({ rec }: { rec: AgenticRecommendation }) {
  const s = sevMeta(rec.severity);
  const SevIcon = s.icon;
  return (
    <div className="relative flex overflow-hidden rounded-lg border border-card-border bg-card">
      <div className={cn('w-1 shrink-0', s.stripe)} />
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={cn('text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border', s.badge)}>
            {rec.severity.toUpperCase()}
          </span>
          <span className="text-[9px] font-mono text-muted-foreground/60 uppercase tracking-wider">
            {rec.category}
          </span>
        </div>
        <div className="text-xs font-semibold text-foreground">{rec.title}</div>
        <p className="text-[11px] text-muted-foreground leading-relaxed">{rec.description}</p>
        {rec.action && (
          <div className="flex items-start gap-1.5 rounded bg-primary/5 border border-primary/15 px-2 py-1.5">
            <ChevronRight className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
            <span className="text-[11px] text-foreground/80">{rec.action}</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Mini bar chart for daily metrics ─────────────────────────────────────────

function MetricsBar({ dailyBySource }: { dailyBySource: Array<{ date: string; pi: number; zapier: number; spiderclaw: number; relay: number; manual: number; total: number }> }) {
  const last14 = dailyBySource.slice(-14);
  const maxTotal = Math.max(...last14.map(d => d.total), 1);

  if (last14.length === 0) {
    return (
      <div className="flex items-center justify-center py-8 text-xs text-muted-foreground">
        No telemetry data yet — reports will appear here once agents start posting.
      </div>
    );
  }

  return (
    <div className="flex items-end gap-1 h-20">
      {last14.map((day) => (
        <div key={day.date} className="flex-1 flex flex-col items-center gap-1 group">
          <div className="w-full flex flex-col justify-end rounded-sm overflow-hidden" style={{ height: `${Math.max((day.total / maxTotal) * 64, day.total > 0 ? 4 : 0)}px` }}>
            <div className="w-full" style={{ height: `${(day.pi          / maxTotal) * 64}px`, background: 'hsl(150 52% 45%)' }} />
            <div className="w-full" style={{ height: `${(day.zapier      / maxTotal) * 64}px`, background: 'hsl(38 95% 56%)' }} />
            <div className="w-full" style={{ height: `${(day.spiderclaw  / maxTotal) * 64}px`, background: 'hsl(265 55% 66%)' }} />
            <div className="w-full" style={{ height: `${(day.relay       / maxTotal) * 64}px`, background: 'hsl(191 75% 48%)' }} />
            <div className="w-full" style={{ height: `${(day.manual      / maxTotal) * 64}px`, background: 'hsl(220 9% 46%)' }} />
          </div>
          <span className="font-mono text-[7px] text-muted-foreground/40 hidden group-hover:block absolute -bottom-3">
            {day.date.slice(5)}
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function AgenticIntelligence() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // API data
  const { data: status,        isLoading: statusLoading }  = useGetAgenticStatus();
  const { data: reportsData,   isLoading: reportsLoading } = useGetAgenticReports({ limit: 30 });
  const { data: metrics,       isLoading: metricsLoading } = useGetAgenticMetrics();
  const { data: intelData,     isLoading: intelLoading }   = useGetAgenticIntelligence();
  const intelligence = intelData?.intelligence ?? null;

  const synthesize = useSynthesizeAgentic();
  const dispatch   = useDispatchAgenticCommand();

  // SSE live feed state
  const [liveFeed, setLiveFeed]   = useState<AgenticReport[]>([]);
  const [newIds,   setNewIds]     = useState<Set<number>>(new Set());
  const [sseState, setSseState]   = useState<'connecting' | 'live' | 'disconnected'>('connecting');
  const esRef = useRef<EventSource | null>(null);

  // Command dispatch state
  const [cmdTarget,  setCmdTarget]  = useState("pi1-node");
  const [cmdCommand, setCmdCommand] = useState("status-check");

  // Build API base (must use same origin pattern as api.ts)
  const apiBase = useCallback(() => `${window.location.origin}/api`, []);

  // SSE connection
  useEffect(() => {
    const es = new EventSource(`${apiBase()}/agentic/stream`);
    esRef.current = es;

    es.addEventListener("connected", () => setSseState('live'));
    es.onerror = () => setSseState('disconnected');

    es.addEventListener("report", (e: MessageEvent) => {
      try {
        const report = JSON.parse(e.data) as AgenticReport;
        setLiveFeed(prev => [report, ...prev].slice(0, 50));
        setNewIds(prev => new Set([...prev, report.id]));
        setTimeout(() => setNewIds(prev => { const n = new Set(prev); n.delete(report.id); return n; }), 3000);
        // Invalidate reports query so paginated history stays fresh
        queryClient.invalidateQueries({ queryKey: ['agenticReports'] });
      } catch {}
    });

    es.addEventListener("intelligence", () => {
      queryClient.invalidateQueries({ queryKey: ['agenticIntelligence'] });
      queryClient.invalidateQueries({ queryKey: ['agenticStatus'] });
    });

    return () => es.close();
  }, [apiBase, queryClient]);

  // Merge SSE live feed with paginated history on first load
  const historicReports: AgenticReport[] = reportsData?.reports ?? [];
  const allReportIds = new Set(liveFeed.map(r => r.id));
  const mergedFeed = [
    ...liveFeed,
    ...historicReports.filter(r => !allReportIds.has(r.id)),
  ].slice(0, 50);

  const isAllLoading = statusLoading || reportsLoading || metricsLoading || intelLoading;
  const recommendations: AgenticRecommendation[] = intelligence?.recommendations ?? [];

  async function handleSynthesize() {
    try {
      await synthesize.mutateAsync({});
      toast({ title: 'Intelligence synthesis complete', description: 'GPT-4o analyzed all telemetry and updated recommendations.' });
      queryClient.invalidateQueries({ queryKey: ['agenticIntelligence'] });
      queryClient.invalidateQueries({ queryKey: ['agenticStatus'] });
    } catch (e: any) {
      toast({ title: 'Synthesis failed', description: e.message, variant: 'destructive' });
    }
  }

  async function handleDispatch() {
    if (!cmdTarget || !cmdCommand) return;
    try {
      await dispatch.mutateAsync({ targetNodeId: cmdTarget, command: cmdCommand });
      toast({ title: `Command dispatched → ${cmdTarget}`, description: `${cmdCommand} · CRTA-sealed via GP Relay` });
    } catch (e: any) {
      toast({ title: 'Dispatch failed', description: e.message, variant: 'destructive' });
    }
  }

  return (
    <div className="flex-1 overflow-y-auto pb-16">
      <PageHeader
        eyebrow="FAM-SACL · GP-#2240–#2249"
        title="Agentic Intelligence"
        description="Sovereign Agentic Command Loop — real-time field telemetry from Pi1, Zapier, SpiderClaw, and GP Relay, synthesized by GPT-4o into forward-plan recommendations."
        actions={
          <div className="flex items-center gap-2">
            <div className={cn(
              'flex items-center gap-1.5 font-mono text-[10px] px-2 py-1 rounded border',
              sseState === 'live'         ? 'border-[hsl(150_52%_45%/0.4)] text-[hsl(150_52%_55%)] bg-[hsl(150_52%_45%/0.08)]' :
              sseState === 'disconnected' ? 'border-red-500/40 text-red-400 bg-red-500/5' :
                                            'border-muted-foreground/20 text-muted-foreground',
            )}>
              <span className={cn(
                'h-1.5 w-1.5 rounded-full',
                sseState === 'live'         ? 'bg-[hsl(150_52%_45%)] animate-pulse' :
                sseState === 'disconnected' ? 'bg-red-500' : 'bg-muted-foreground/40 animate-pulse',
              )} />
              {sseState === 'live' ? 'LIVE' : sseState === 'disconnected' ? 'DISCONNECTED' : 'CONNECTING…'}
            </div>
            <Button
              variant="outline" size="sm"
              onClick={() => { queryClient.invalidateQueries(); toast({ title: 'Refreshing…' }); }}
              disabled={isAllLoading}
            >
              {isAllLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Refresh
            </Button>
          </div>
        }
      />

      <div className="space-y-6 px-4 py-6 md:px-8">

        {/* ── Summary metrics ───────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <MetricTile
            label="Total Reports"
            value={String(status?.totalReports ?? 0)}
            accent="150 52% 45%"
            icon={Activity}
          />
          <MetricTile
            label="Active Sources"
            value={String(status?.activeSources?.length ?? 0)}
            accent="191 75% 48%"
            icon={Radio}
          />
          <MetricTile
            label="SSE Clients"
            value={String(status?.sseClients ?? 0)}
            accent="265 55% 66%"
            icon={Wifi}
          />
          <MetricTile
            label="Open Commands"
            value={String(status?.openCommands ?? 0)}
            accent="38 95% 56%"
            icon={Send}
          />
        </div>

        {/* ── Main two-column layout ────────────────────────────────────── */}
        <div className="grid gap-6 lg:grid-cols-[1fr_380px]">

          {/* Left: Live feed */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <SectionLabel className="flex items-center gap-2">
                <Bot className="h-3.5 w-3.5 text-primary" />
                Live Agent Feed
                <span className="inline-flex h-4 items-center rounded-sm bg-primary/15 px-1 font-mono text-[8px] font-bold uppercase tracking-wider text-primary">
                  SACLA-CR
                </span>
              </SectionLabel>
              <span className="font-mono text-[9px] text-muted-foreground/50">
                {mergedFeed.length} events
              </span>
            </div>

            <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
              {mergedFeed.length === 0 && (
                <div className="flex flex-col items-center gap-3 py-12 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border border-muted-foreground/20 bg-muted/20">
                    <Radio className="h-5 w-5 text-muted-foreground/40" />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-foreground">Waiting for agents</div>
                    <p className="mt-1 text-xs text-muted-foreground max-w-xs">
                      POST to <code className="font-mono">/api/agentic/report</code> from Pi1, Zapier, or SpiderClaw to start the feed.
                    </p>
                  </div>
                  <code className="rounded bg-muted/40 border border-border px-3 py-2 font-mono text-[10px] text-foreground/70">
                    {`{"source":"pi","nodeId":"pi1","type":"heartbeat","payload":{}}`}
                  </code>
                </div>
              )}
              {mergedFeed.map(report => (
                <FeedCard key={report.id} report={report} isNew={newIds.has(report.id)} />
              ))}
            </div>
          </div>

          {/* Right: AI recommendations + command dispatch */}
          <div className="flex flex-col gap-5">

            {/* AI Recommendations */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <SectionLabel className="flex items-center gap-2">
                  <BarChart3 className="h-3.5 w-3.5 text-primary" />
                  Forward Intelligence
                  <span className="inline-flex h-4 items-center rounded-sm bg-primary/15 px-1 font-mono text-[8px] font-bold uppercase tracking-wider text-primary">
                    SACLG-CR
                  </span>
                </SectionLabel>
                <Button
                  size="sm" variant="outline"
                  onClick={handleSynthesize}
                  disabled={synthesize.isPending}
                  className="font-mono text-xs"
                >
                  {synthesize.isPending
                    ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    : <Bot className="h-3.5 w-3.5" />
                  }
                  Synthesize
                </Button>
              </div>

              {intelligence && (
                <div className="rounded-md border border-primary/20 bg-primary/5 px-3 py-2 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    Last synthesis: {new Date(intelligence.ts).toLocaleString()}
                  </div>
                  <span className="font-mono text-[9px] text-muted-foreground/50">
                    {intelligence.reportCount} reports · {intelligence.model}
                  </span>
                </div>
              )}

              {intelLoading && (
                <div className="space-y-2">
                  {[1,2,3].map(i => <div key={i} className="h-16 animate-pulse rounded-lg bg-muted/30 border border-card-border" />)}
                </div>
              )}

              {!intelLoading && recommendations.length === 0 && (
                <div className="flex items-center gap-3 rounded-lg border border-dashed border-border bg-muted/10 px-4 py-5">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-muted-foreground/30" />
                  <p className="text-xs text-muted-foreground">
                    No recommendations yet. Click <strong>Synthesize</strong> to run GPT-4o analysis on the current telemetry history.
                  </p>
                </div>
              )}

              <div className="space-y-2">
                {recommendations.map((rec, i) => (
                  <RecommendationCard key={i} rec={rec} />
                ))}
              </div>
            </div>

            {/* Command Dispatch */}
            <div className="flex flex-col gap-3 rounded-lg border border-card-border bg-card p-4">
              <SectionLabel className="flex items-center gap-2">
                <Send className="h-3.5 w-3.5 text-primary" />
                Command Dispatch
                <span className="inline-flex h-4 items-center rounded-sm bg-primary/15 px-1 font-mono text-[8px] font-bold uppercase tracking-wider text-primary">
                  SACLI-CR
                </span>
              </SectionLabel>
              <div className="space-y-2">
                <div>
                  <label className="font-mono text-[10px] text-muted-foreground uppercase tracking-wider">Target Node</label>
                  <input
                    value={cmdTarget}
                    onChange={e => setCmdTarget(e.target.value)}
                    placeholder="pi1-node"
                    className="mt-1 w-full rounded border border-border bg-background px-2 py-1.5 font-mono text-xs text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-primary/40"
                  />
                </div>
                <div>
                  <label className="font-mono text-[10px] text-muted-foreground uppercase tracking-wider">Command</label>
                  <select
                    value={cmdCommand}
                    onChange={e => setCmdCommand(e.target.value)}
                    className="mt-1 w-full rounded border border-border bg-background px-2 py-1.5 font-mono text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
                  >
                    <option value="status-check">status-check</option>
                    <option value="posture-report">posture-report</option>
                    <option value="wg-status">wg-status</option>
                    <option value="crta-seal">crta-seal</option>
                    <option value="restart-agent">restart-agent</option>
                    <option value="flush-queue">flush-queue</option>
                  </select>
                </div>
                <Button
                  size="sm" className="w-full gap-1.5 font-mono text-xs"
                  onClick={handleDispatch}
                  disabled={dispatch.isPending || !cmdTarget}
                >
                  {dispatch.isPending
                    ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    : <Send className="h-3.5 w-3.5" />
                  }
                  Dispatch via GP Relay
                </Button>
              </div>
              <p className="text-[10px] text-muted-foreground/50 font-mono">
                Commands are HMAC-signed (SACLB-CR) and CRTA-sealed (SACLQ-CR).
              </p>
            </div>
          </div>
        </div>

        {/* ── Metrics time-series ───────────────────────────────────────── */}
        <div className="rounded-lg border border-card-border bg-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <SectionLabel className="flex items-center gap-2">
              <BarChart3 className="h-3.5 w-3.5 text-primary" />
              30-Day Telemetry Volume
              <span className="inline-flex h-4 items-center rounded-sm bg-primary/15 px-1 font-mono text-[8px] font-bold uppercase tracking-wider text-primary">
                SACLF-CR
              </span>
            </SectionLabel>
          </div>

          {metricsLoading ? (
            <div className="h-20 animate-pulse rounded bg-muted/30" />
          ) : (
            <MetricsBar dailyBySource={metrics?.dailyBySource ?? []} />
          )}

          <div className="mt-4 flex flex-wrap gap-4">
            {Object.entries(SOURCE_META).map(([key, { label, color }]) => (
              <div key={key} className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <span className="h-2 w-2 rounded-sm shrink-0" style={{ backgroundColor: color }} />
                {label}
              </div>
            ))}
          </div>

          {metrics && (
            <div className="mt-4 border-t border-border pt-3 flex flex-wrap gap-6 text-[10px] font-mono text-muted-foreground">
              <span>Total: <strong className="text-foreground">{metrics.totalReports}</strong></span>
              {metrics.activeSources.length > 0 && (
                <span>Active: <strong className="text-foreground">{metrics.activeSources.join(' · ')}</strong></span>
              )}
              {metrics.lastSynthesisTs && (
                <span>Last synthesis: <strong className="text-foreground">{new Date(metrics.lastSynthesisTs).toLocaleString()}</strong></span>
              )}
            </div>
          )}
        </div>

        {/* ── SACL inventory ─────────────────────────────────────────────── */}
        <div className="rounded-lg border border-primary/15 bg-primary/5 px-4 py-4">
          <div className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-primary">
            FAM-SACL Invention Inventory · GP-#2240–#2249
          </div>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {[
              ['SACLA-CR', 'Agentic Report Ingest — SSE + CRTA per message'],
              ['SACLB-CR', 'Secure Agent Channel — ML-KEM-768 + HMAC bootstrap'],
              ['SACLC-CR', 'Zapier→Agent Normalizer — webhook → agentic schema'],
              ['SACLD-CR', 'SpiderClaw→Agent Bridge — compliance events → stream'],
              ['SACLE-CR', 'Pi Telemetry Aggregator — Pi heartbeats → feed'],
              ['SACLF-CR', 'Metrics Time-Series Store — 90-day compressed history'],
              ['SACLG-CR', 'Intelligence Synthesizer — GPT-4o → forward plan'],
              ['SACLH-CR', 'FPE Action Queue Bridge — AI → action injection'],
              ['SACLI-CR', 'Agent Command Dispatch — hub → Pi via GP Relay'],
              ['SACLQ-CR', 'Sovereign Command Seal — CRTA-chained audit log'],
            ].map(([code, desc]) => (
              <div key={code} className="flex items-start gap-2 text-[10px]">
                <span className="font-mono font-bold text-primary shrink-0">{code}</span>
                <span className="text-muted-foreground">{desc}</span>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}
