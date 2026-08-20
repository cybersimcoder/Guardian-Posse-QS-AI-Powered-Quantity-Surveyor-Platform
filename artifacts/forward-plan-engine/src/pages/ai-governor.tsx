import { useState, useCallback, useRef } from 'react';
import { useParams } from 'wouter';
import { PageHeader } from '@/components/fpe/shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Shield, Brain, AlertTriangle, CheckCircle2, XCircle,
  Cpu, Download, RefreshCw, Zap, Radio, Lock,
  Activity, ChevronRight, FileText, Clock,
  TerminalSquare, WifiOff, Wifi, Sparkles, TrendingDown, BarChart3,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  useGetFpeProject, useGetFpeVariance, useListFpeActivities,
  useGetFpeSimulation, useGetFpeForwardPlan, useGetFpePatternIntelligence,
  useGetFpeHarvestDemoStatus,
} from '@/lib/api';

// ── Types ─────────────────────────────────────────────────────────────────────
type Verdict = 'COMPLIANT' | 'AT_RISK' | 'NON_COMPLIANT';
type FlagSeverity = 'info' | 'warn' | 'critical';
type FlagType = 'schedule_risk' | 'estimate_integrity' | 'evms_violation' | 'critical_path' | 'data_quality';

interface GovernanceFlag {
  type: FlagType;
  severity: FlagSeverity;
  activityId: string | null;
  message: string;
  recommendation: string;
}

interface GovernanceAssessment {
  score: number;
  verdict: Verdict;
  summary: string;
  narrative: string;
  flags: GovernanceFlag[];
  governanceActions: string[];
  modelContext: string;
}

interface GovernanceResult {
  ok: boolean;
  assessment: GovernanceAssessment;
  receipt: string;
  modelUsed: string;
  isOffline: boolean;
  inferenceMs: number;
  ts: string;
}

interface OllamaModelEntry {
  name: string;
  size?: number;
}

interface ModelGuideEntry {
  tier: string;
  tierLabel: string;
  model: string;
  pullCommand: string;
  ramRequired: string;
  inferenceTime: string;
  governanceCapability: string;
  recommended: boolean;
}

interface ModelsResponse {
  online: boolean;
  ollamaUrl?: string;
  models: OllamaModelEntry[];
  activeModel?: string;
  recommended: ModelGuideEntry[];
}

// ── Sub-components ────────────────────────────────────────────────────────────

function VerdictBadge({ verdict }: { verdict: Verdict }) {
  if (verdict === 'COMPLIANT') return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-3 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider text-emerald-400">
      <CheckCircle2 className="h-3 w-3" /> Compliant
    </span>
  );
  if (verdict === 'NON_COMPLIANT') return (
    <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 border border-red-500/30 px-3 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider text-red-400">
      <XCircle className="h-3 w-3" /> Non-Compliant
    </span>
  );
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/30 px-3 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider text-amber-400">
      <AlertTriangle className="h-3 w-3" /> At Risk
    </span>
  );
}

function ScoreRing({ score, verdict }: { score: number; verdict: Verdict }) {
  const color = verdict === 'COMPLIANT' ? '#10B981' : verdict === 'NON_COMPLIANT' ? '#EF4444' : '#F59E0B';
  const r = 44;
  const circ = 2 * Math.PI * r;
  const dash = circ * (score / 100);
  return (
    <div className="relative flex h-28 w-28 items-center justify-center">
      <svg className="absolute inset-0 -rotate-90" width="112" height="112" viewBox="0 0 112 112">
        <circle cx="56" cy="56" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="8" />
        <circle
          cx="56" cy="56" r={r} fill="none" stroke={color} strokeWidth="8"
          strokeDasharray={`${dash} ${circ}`} strokeLinecap="round"
          style={{ transition: 'stroke-dasharray 1s ease', filter: `drop-shadow(0 0 6px ${color})` }}
        />
      </svg>
      <div className="text-center">
        <div className="font-mono text-3xl font-black" style={{ color }}>{score}</div>
        <div className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">Gov Score</div>
      </div>
    </div>
  );
}

function SeverityDot({ severity }: { severity: FlagSeverity }) {
  if (severity === 'critical') return <span className="h-2 w-2 rounded-full bg-red-500 shadow-[0_0_6px_#EF4444] inline-block" />;
  if (severity === 'warn') return <span className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_6px_#F59E0B] inline-block" />;
  return <span className="h-2 w-2 rounded-full bg-sky-400 inline-block" />;
}

function FlagTypeLabel({ type }: { type: FlagType }) {
  const map: Record<FlagType, string> = {
    schedule_risk: 'Schedule Risk',
    estimate_integrity: 'Estimate Integrity',
    evms_violation: 'EVMS Violation',
    critical_path: 'Critical Path',
    data_quality: 'Data Quality',
  };
  return <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{map[type] ?? type}</span>;
}

function ReceiptBadge({ receipt }: { receipt: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded bg-cyan-500/10 border border-cyan-500/20 px-2 py-0.5 font-mono text-[10px] text-cyan-400">
      <Lock className="h-2.5 w-2.5" /> {receipt}
    </span>
  );
}

function StreamingText({ text, done }: { text: string; done: boolean }) {
  return (
    <div className="prose prose-sm prose-invert max-w-none font-mono text-[12px] leading-relaxed text-muted-foreground">
      <div dangerouslySetInnerHTML={{ __html: text.replace(/\n/g, '<br/>').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/`(.*?)`/g, '<code style="background:rgba(0,229,255,0.1);padding:1px 4px;border-radius:3px">$1</code>') }} />
      {!done && <span className="inline-block w-1.5 h-3.5 bg-cyan-400 ml-0.5 animate-pulse align-middle" />}
    </div>
  );
}

// ── Tabs ──────────────────────────────────────────────────────────────────────
type Tab = 'brief' | 'flags' | 'spih' | 'pi-setup' | 'receipts';

// ── Main Component ────────────────────────────────────────────────────────────
export default function AiGovernor() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);

  const { data: project } = useGetFpeProject(projectId);
  const { data: variance } = useGetFpeVariance(projectId);
  const { data: activitiesData } = useListFpeActivities(projectId);
  const { data: simulation } = useGetFpeSimulation(projectId);
  const { data: forwardPlan } = useGetFpeForwardPlan(projectId);
  const { data: pi, isLoading: piLoading } = useGetFpePatternIntelligence(projectId);
  const { data: harvestDemo } = useGetFpeHarvestDemoStatus(projectId);

  const [tab, setTab] = useState<Tab>('brief');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<GovernanceResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<GovernanceResult[]>([]);
  const [models, setModels] = useState<ModelsResponse | null>(null);
  const [loadingModels, setLoadingModels] = useState(false);
  const runCountRef = useRef(0);

  const apiBase = typeof window !== 'undefined' ? `${window.location.origin}/api` : '/api';

  const runGovernance = useCallback(async () => {
    setRunning(true);
    setError(null);
    runCountRef.current += 1;
    try {
      const r = await fetch(`${apiBase}/fpe/govern`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName: project?.name ?? `Project #${projectId}`,
          variance,
          activities: activitiesData,
          simulation,
          forwardPlan,
          // This evidence can only be populated by the separate human-approved
          // demo control flow, and remains advisory input rather than approval.
          harvestDemoEvidence: harvestDemo?.governance.authorized
            ? harvestDemo.latestSanitizedSnapshot
            : undefined,
        }),
      });
      const data = await r.json() as GovernanceResult & { error?: string };
      if (!r.ok) throw new Error(data.error ?? `HTTP ${r.status}`);
      setResult(data);
      setReceipts((prev) => [data, ...prev].slice(0, 20));
      setTab('brief');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  }, [apiBase, project, projectId, variance, activitiesData, simulation, forwardPlan, harvestDemo]);

  const loadModels = useCallback(async () => {
    setLoadingModels(true);
    try {
      const r = await fetch(`${apiBase}/fpe/govern/models`);
      const d = await r.json() as ModelsResponse;
      setModels(d);
    } catch { /* ignore */ } finally {
      setLoadingModels(false);
    }
  }, [apiBase]);

  const TABS: { key: Tab; label: string; icon: React.ElementType }[] = [
    { key: 'brief', label: 'Governance Brief', icon: FileText },
    { key: 'flags', label: `Flags${result ? ` (${result.assessment.flags.length})` : ''}`, icon: AlertTriangle },
    { key: 'spih', label: 'Pattern Intelligence', icon: Activity },
    { key: 'pi-setup', label: 'Pi Model Setup', icon: Cpu },
    { key: 'receipts', label: `Receipts (${receipts.length})`, icon: Lock },
  ];

  return (
    <div className="flex flex-col gap-0">
      <PageHeader
        title="AI Governer"
        eyebrow={project?.name ?? `Project #${projectId}`}
        description="Governance Intelligence · DOE-STD-7101 · ANSI/EIA-748 · NRC IP 88100"
        actions={
          <Button
            onClick={runGovernance}
            disabled={running}
            className="gap-2 bg-primary/90 hover:bg-primary font-mono text-xs"
          >
            {running
              ? <><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Governing…</>
              : <><Sparkles className="h-3.5 w-3.5" /> Run Governance Scan</>}
          </Button>
        }
      />

      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">

        {/* ── Model status bar ──────────────────────────────────────────── */}
        <div className="flex items-center gap-3 rounded-lg border border-border/40 bg-card/40 px-4 py-2.5">
          <div className={cn('flex items-center gap-1.5 font-mono text-[11px]', result?.isOffline ? 'text-emerald-400' : 'text-sky-400')}>
            {result?.isOffline
              ? <><WifiOff className="h-3 w-3" /> Offline · Ollama Local</>
              : result
              ? <><Wifi className="h-3 w-3" /> Hosted AI · Cloud</>
              : <><Radio className="h-3 w-3 animate-pulse" /> Model not yet selected</>}
          </div>
          {result && (
            <>
              <span className="h-3 w-px bg-border" />
              <span className="font-mono text-[11px] text-muted-foreground">{result.modelUsed}</span>
              <span className="h-3 w-px bg-border" />
              <span className="font-mono text-[11px] text-muted-foreground">{result.inferenceMs.toLocaleString()} ms</span>
              <span className="ml-auto">
                <ReceiptBadge receipt={result.receipt} />
              </span>
            </>
          )}
        </div>

        {/* ── Hero row: score + actions ─────────────────────────────────── */}
        {result && (
          <div className="grid grid-cols-[auto_1fr_auto] items-center gap-6 rounded-xl border border-border/40 bg-card/50 px-6 py-5">
            <ScoreRing score={result.assessment.score} verdict={result.assessment.verdict} />
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2.5">
                <VerdictBadge verdict={result.assessment.verdict} />
                <span className="font-mono text-[10px] text-muted-foreground">
                  {new Date(result.ts).toLocaleString()}
                </span>
              </div>
              <p className="text-sm text-foreground/80 leading-relaxed">{result.assessment.summary}</p>
              <p className="font-mono text-[10px] text-muted-foreground italic">{result.assessment.modelContext}</p>
            </div>
            <div className="flex flex-col gap-2 self-start">
              <div className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
                <Activity className="h-3 w-3" />
                {result.assessment.flags.filter(f => f.severity === 'critical').length} critical
              </div>
              <div className="flex items-center gap-1.5 font-mono text-[10px] text-amber-400">
                <AlertTriangle className="h-3 w-3" />
                {result.assessment.flags.filter(f => f.severity === 'warn').length} warnings
              </div>
              <div className="flex items-center gap-1.5 font-mono text-[10px] text-sky-400">
                <Activity className="h-3 w-3" />
                {result.assessment.flags.filter(f => f.severity === 'info').length} info
              </div>
            </div>
          </div>
        )}

        {/* ── Empty state ───────────────────────────────────────────────── */}
        {!result && !running && (
          <div className="flex flex-col items-center justify-center gap-5 rounded-xl border border-dashed border-border/40 py-16 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full border border-primary/20 bg-primary/5">
              <Brain className="h-8 w-8 text-primary/60" />
            </div>
            <div>
              <div className="font-mono text-sm font-bold text-foreground">No Governance Assessment Yet</div>
              <div className="mt-1 text-xs text-muted-foreground">Run a scan to get an AI-powered governance brief,<br />activity risk flags, and CRTA-sealed receipts.</div>
            </div>
            <div className="flex gap-2 flex-wrap justify-center">
              {['DOE-STD-7101', 'ANSI/EIA-748', 'NRC IP 88100', 'PERT Integrity', 'EVM Compliance'].map(f => (
                <span key={f} className="rounded-full bg-primary/8 border border-primary/20 px-2.5 py-0.5 font-mono text-[10px] text-primary/70">{f}</span>
              ))}
            </div>
            <Button onClick={runGovernance} className="gap-2 font-mono text-xs">
              <Sparkles className="h-3.5 w-3.5" /> Run Governance Scan
            </Button>
          </div>
        )}

        {running && (
          <div className="flex flex-col items-center gap-4 rounded-xl border border-border/40 bg-card/30 py-12">
            <div className="relative flex h-14 w-14 items-center justify-center">
              <div className="absolute inset-0 rounded-full border border-primary/30 animate-ping" />
              <Brain className="h-7 w-7 text-primary animate-pulse" />
            </div>
            <div className="font-mono text-sm text-muted-foreground">AI Governer analyzing project…</div>
            <div className="flex gap-2 text-[10px] font-mono text-muted-foreground/60">
              {['Parsing EVM metrics', 'Scanning PERT estimates', 'Checking critical path', 'Writing governance brief', 'Sealing CRTA receipt'].map((s, i) => (
                <span key={s} className="animate-pulse" style={{ animationDelay: `${i * 0.3}s` }}>→ {s}</span>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-4">
            <div className="flex items-start gap-2.5">
              <XCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-mono text-[11px] font-bold text-red-400 uppercase tracking-wider mb-1">Governance Scan Failed</div>
                <div className="font-mono text-[11px] text-red-300/80">{error}</div>
                <div className="mt-2 font-mono text-[10px] text-muted-foreground">
                  On a Pi: ensure <code className="text-cyan-400">ollama serve</code> is running, then retry.
                  Cloud fallback requires AI API keys to be configured.
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Tabs ─────────────────────────────────────────────────────── */}
        {(result || tab === 'pi-setup' || tab === 'receipts' || tab === 'spih') && (
          <>
            <div className="flex gap-1 border-b border-border/40">
              {TABS.map((t) => (
                <button
                  key={t.key}
                  onClick={() => {
                    setTab(t.key);
                    if (t.key === 'pi-setup' && !models) loadModels();
                  }}
                  className={cn(
                    'flex items-center gap-1.5 border-b-2 px-3 py-2 font-mono text-[11px] font-medium transition-colors',
                    tab === t.key
                      ? 'border-primary text-primary'
                      : 'border-transparent text-muted-foreground hover:text-foreground',
                  )}
                >
                  <t.icon className="h-3 w-3" />
                  {t.label}
                </button>
              ))}
              <button
                onClick={() => { setTab('pi-setup'); if (!models) loadModels(); }}
                className={cn(
                  'ml-auto flex items-center gap-1.5 border-b-2 px-3 py-2 font-mono text-[11px] font-medium transition-colors',
                  tab === 'pi-setup'
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {/* duplicate handled above — hidden */}
              </button>
            </div>

            {/* ── Brief tab ─────────────────────────────────────────────── */}
            {tab === 'brief' && result && (
              <div className="grid gap-4 md:grid-cols-2">
                {/* Narrative */}
                <div className="rounded-xl border border-border/40 bg-card/40 p-5 md:col-span-2">
                  <div className="mb-3 flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary" />
                    <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-primary">Governance Narrative</span>
                  </div>
                  <StreamingText text={result.assessment.narrative} done={!running} />
                </div>
                {/* Required actions */}
                {result.assessment.governanceActions.length > 0 && (
                  <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5">
                    <div className="mb-3 flex items-center gap-2">
                      <Zap className="h-4 w-4 text-amber-400" />
                      <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-amber-400">Required Actions</span>
                    </div>
                    <ol className="flex flex-col gap-2">
                      {result.assessment.governanceActions.map((action, i) => (
                        <li key={i} className="flex items-start gap-2 text-xs text-foreground/70">
                          <span className="font-mono text-amber-500 font-bold shrink-0">{i + 1}.</span>
                          {action}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
                {/* Summary stats */}
                <div className="rounded-xl border border-border/40 bg-card/40 p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <Activity className="h-4 w-4 text-primary" />
                    <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-primary">Assessment Summary</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { label: 'Gov Score', value: `${result.assessment.score}/100`, color: result.assessment.score >= 80 ? 'text-emerald-400' : result.assessment.score >= 60 ? 'text-amber-400' : 'text-red-400' },
                      { label: 'Total Flags', value: String(result.assessment.flags.length), color: 'text-foreground' },
                      { label: 'Critical', value: String(result.assessment.flags.filter(f => f.severity === 'critical').length), color: 'text-red-400' },
                      { label: 'Inference', value: `${result.inferenceMs.toLocaleString()} ms`, color: 'text-muted-foreground' },
                    ].map(s => (
                      <div key={s.label} className="flex flex-col gap-0.5">
                        <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">{s.label}</span>
                        <span className={cn('font-mono text-sm font-bold', s.color)}>{s.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ── Flags tab ─────────────────────────────────────────────── */}
            {tab === 'flags' && result && (
              <div className="flex flex-col gap-2">
                {result.assessment.flags.length === 0 ? (
                  <div className="flex flex-col items-center gap-3 py-10 text-center">
                    <CheckCircle2 className="h-10 w-10 text-emerald-400" />
                    <div className="font-mono text-sm text-emerald-400">No governance flags raised</div>
                    <div className="text-xs text-muted-foreground">All assessed criteria passed review</div>
                  </div>
                ) : (
                  result.assessment.flags
                    .sort((a, b) => {
                      const order: Record<FlagSeverity, number> = { critical: 0, warn: 1, info: 2 };
                      return order[a.severity] - order[b.severity];
                    })
                    .map((flag, i) => (
                      <div key={i} className={cn(
                        'rounded-lg border p-4',
                        flag.severity === 'critical' ? 'border-red-500/30 bg-red-500/5' :
                        flag.severity === 'warn' ? 'border-amber-500/30 bg-amber-500/5' :
                        'border-sky-500/20 bg-sky-500/5',
                      )}>
                        <div className="flex items-start gap-3">
                          <SeverityDot severity={flag.severity} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1 flex-wrap">
                              <FlagTypeLabel type={flag.type} />
                              {flag.activityId && (
                                <span className="font-mono text-[10px] text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 px-1.5 rounded">
                                  {flag.activityId}
                                </span>
                              )}
                            </div>
                            <div className="text-sm text-foreground/80 mb-1.5">{flag.message}</div>
                            <div className="flex items-start gap-1.5">
                              <ChevronRight className="h-3 w-3 text-primary shrink-0 mt-0.5" />
                              <div className="text-xs text-muted-foreground">{flag.recommendation}</div>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))
                )}
              </div>
            )}

            {/* ── Pattern Intelligence (SPIH) tab ──────────────────────── */}
            {tab === 'spih' && (
              <div className="flex flex-col gap-4">
                {piLoading && (
                  <div className="flex items-center justify-center gap-3 rounded-xl border border-border/40 bg-card/30 py-10">
                    <RefreshCw className="h-4 w-4 animate-spin text-primary" />
                    <span className="font-mono text-[11px] text-muted-foreground">Computing pattern intelligence…</span>
                  </div>
                )}

                {!piLoading && !pi && (
                  <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border/40 py-12 text-center">
                    <Activity className="h-8 w-8 text-muted-foreground/30" />
                    <div className="font-mono text-sm text-muted-foreground">No activities loaded</div>
                    <div className="text-xs text-muted-foreground">Import a schedule file to compute FAM-SPI pattern indicators.</div>
                  </div>
                )}

                {pi && (
                  <>
                    {/* SPIH receipt banner */}
                    <div className={cn(
                      'flex items-center gap-3 rounded-lg border px-4 py-3',
                      pi.spih?.overallRisk === 'HIGH' ? 'border-red-500/30 bg-red-500/5' :
                      pi.spih?.overallRisk === 'MEDIUM' ? 'border-amber-500/30 bg-amber-500/5' :
                      'border-emerald-500/30 bg-emerald-500/5',
                    )}>
                      <Activity className={cn('h-5 w-5 shrink-0',
                        pi.spih?.overallRisk === 'HIGH' ? 'text-red-400' :
                        pi.spih?.overallRisk === 'MEDIUM' ? 'text-amber-400' : 'text-emerald-400'
                      )} />
                      <div className="flex-1 min-w-0">
                        <div className="font-mono text-[11px] font-bold text-foreground">{pi.spih?.summary}</div>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <Lock className="h-3 w-3 text-cyan-400" />
                          <span className="font-mono text-[10px] text-cyan-400">{pi.spih?.receipt}</span>
                        </div>
                      </div>
                      <span className={cn(
                        'rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider',
                        pi.spih?.overallRisk === 'HIGH' ? 'border-red-500/30 bg-red-500/10 text-red-400' :
                        pi.spih?.overallRisk === 'MEDIUM' ? 'border-amber-500/30 bg-amber-500/10 text-amber-400' :
                        'border-emerald-500/30 bg-emerald-500/10 text-emerald-400',
                      )}>
                        {pi.spih?.overallRisk}
                      </span>
                    </div>

                    {/* Recommendations */}
                    {(pi.spih?.recommendations as string[])?.length > 0 && (
                      <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5">
                        <div className="mb-3 flex items-center gap-2">
                          <Zap className="h-4 w-4 text-amber-400" />
                          <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-amber-400">Pattern-Derived Actions</span>
                          <span className="ml-auto font-mono text-[10px] text-muted-foreground">→ FGOV-CR structured context</span>
                        </div>
                        <ol className="flex flex-col gap-2">
                          {(pi.spih.recommendations as string[]).map((rec, i) => (
                            <li key={i} className="flex items-start gap-2 text-xs text-foreground/70">
                              <span className="font-mono text-amber-500 font-bold shrink-0">{i + 1}.</span>
                              {rec}
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {/* Signal grid: SPIF / SPIS / SPIP / SPIV */}
                    <div className="grid gap-3 md:grid-cols-2">
                      {/* SPIF */}
                      <div className="rounded-xl border border-border/40 bg-card/40 p-5">
                        <div className="mb-3 flex items-center gap-2">
                          <AlertTriangle className="h-4 w-4 text-amber-400" />
                          <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">SPIF · Float Erosion Velocity</span>
                        </div>
                        <div className="grid grid-cols-3 gap-3 mb-3">
                          <div><div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">Zero Float</div><div className="font-mono text-xl font-black text-foreground">{pi.spif?.zeroFloatCount ?? 0}</div></div>
                          <div><div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">Avg Float</div><div className="font-mono text-xl font-black text-foreground">{pi.spif?.avgFloat ?? 0}d</div></div>
                          <div><div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">Velocity</div>
                            <span className={cn('inline-block mt-1 rounded-full border px-2 py-0 font-mono text-[10px] font-bold uppercase',
                              pi.spif?.velocity === 'HIGH' ? 'border-red-500/30 bg-red-500/10 text-red-400' :
                              pi.spif?.velocity === 'MEDIUM' ? 'border-amber-500/30 bg-amber-500/10 text-amber-400' :
                              'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                            )}>{pi.spif?.velocity}</span>
                          </div>
                        </div>
                        {(pi.spif?.atRiskActivities as Array<{ id: string; name: string; float: number; pct: number }>)?.length > 0 && (
                          <div className="flex flex-col gap-1">
                            <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-1">At-Risk Activities</div>
                            {(pi.spif.atRiskActivities as Array<{ id: string; name: string; float: number; pct: number }>).map(a => (
                              <div key={a.id} className="flex items-center gap-2 rounded bg-muted/20 px-2 py-1">
                                <span className="font-mono text-[10px] text-cyan-400 shrink-0">{a.id}</span>
                                <span className="flex-1 truncate font-mono text-[10px] text-foreground/70">{a.name}</span>
                                <span className="font-mono text-[10px] tabular-nums text-amber-400">{a.float}d · {a.pct}%</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* SPIS */}
                      <div className="rounded-xl border border-border/40 bg-card/40 p-5">
                        <div className="mb-3 flex items-center gap-2">
                          <Zap className="h-4 w-4 text-red-400" />
                          <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">SPIS · Slip Predictor</span>
                        </div>
                        <div className="grid grid-cols-2 gap-3 mb-3">
                          <div>
                            <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">Portfolio Slip</div>
                            <div className="font-mono text-3xl font-black text-foreground">{pi.spis?.portfolioSlipProbability ?? 0}%</div>
                          </div>
                          <div>
                            <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">Prediction</div>
                            <span className={cn('inline-block mt-1 rounded-full border px-2 py-0 font-mono text-[10px] font-bold uppercase',
                              pi.spis?.prediction === 'HIGH' ? 'border-red-500/30 bg-red-500/10 text-red-400' :
                              pi.spis?.prediction === 'MEDIUM' ? 'border-amber-500/30 bg-amber-500/10 text-amber-400' :
                              'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                            )}>{pi.spis?.prediction}</span>
                          </div>
                        </div>
                        <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-muted/40">
                          <div className="h-full rounded-full" style={{
                            width: `${Math.min(100, pi.spis?.portfolioSlipProbability ?? 0)}%`,
                            backgroundColor: (pi.spis?.portfolioSlipProbability ?? 0) > 60 ? '#EF4444' : (pi.spis?.portfolioSlipProbability ?? 0) > 30 ? '#F59E0B' : '#10B981',
                          }} />
                        </div>
                        {(pi.spis?.atRiskActivities as Array<{ id: string; name: string; slipProbability: number; float: number }>)?.length > 0 && (
                          <div className="flex flex-col gap-1">
                            <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground mb-1">Highest Risk Activities</div>
                            {(pi.spis.atRiskActivities as Array<{ id: string; name: string; slipProbability: number; float: number }>).map(a => (
                              <div key={a.id} className="flex items-center gap-2 rounded bg-muted/20 px-2 py-1">
                                <span className="font-mono text-[10px] text-cyan-400 shrink-0">{a.id}</span>
                                <span className="flex-1 truncate font-mono text-[10px] text-foreground/70">{a.name}</span>
                                <span className="font-mono text-[10px] tabular-nums text-red-400">{a.slipProbability}%</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* SPIP + SPID */}
                      <div className="rounded-xl border border-border/40 bg-card/40 p-5">
                        <div className="mb-3 flex items-center gap-2">
                          <TrendingDown className="h-4 w-4 text-muted-foreground" />
                          <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">SPIP · Productivity · SPID · Accuracy</span>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">Current SPI</div>
                            <div className="font-mono text-2xl font-black text-foreground">{pi.spip?.currentSpi?.toFixed(3) ?? '—'}</div>
                            <div className="font-mono text-[9px] text-muted-foreground mt-0.5">Productivity decay</div>
                            <span className={cn('inline-block mt-1 rounded-full border px-2 py-0 font-mono text-[10px] font-bold uppercase',
                              pi.spip?.decay === 'HIGH' ? 'border-red-500/30 bg-red-500/10 text-red-400' :
                              pi.spip?.decay === 'MEDIUM' ? 'border-amber-500/30 bg-amber-500/10 text-amber-400' :
                              'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                            )}>{pi.spip?.decay}</span>
                          </div>
                          <div>
                            <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">Duration Accuracy</div>
                            <div className="font-mono text-2xl font-black text-foreground">{pi.spid?.dai?.toFixed(2) ?? '—'}×</div>
                            <div className="font-mono text-[9px] text-muted-foreground mt-0.5">{pi.spid?.completedCount ?? 0} completed activities</div>
                            <span className={cn('inline-block mt-1 rounded-full border px-2 py-0 font-mono text-[10px] font-bold uppercase',
                              pi.spid?.integrity === 'HIGH' ? 'border-red-500/30 bg-red-500/10 text-red-400' :
                              pi.spid?.integrity === 'MEDIUM' ? 'border-amber-500/30 bg-amber-500/10 text-amber-400' :
                              'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                            )}>{pi.spid?.integrity} error</span>
                          </div>
                        </div>
                      </div>

                      {/* SPIV + SPIC */}
                      <div className="rounded-xl border border-border/40 bg-card/40 p-5">
                        <div className="mb-3 flex items-center gap-2">
                          <BarChart3 className="h-4 w-4 text-sky-400" />
                          <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">SPIV · Variance Trend · SPIC · Critical Path</span>
                        </div>
                        <div className="grid grid-cols-2 gap-4 mb-3">
                          <div>
                            <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">Trend</div>
                            <div className={cn('font-mono text-lg font-black',
                              pi.spiv?.trend === 'DEGRADING' ? 'text-red-400' :
                              pi.spiv?.trend === 'IMPROVING' ? 'text-emerald-400' : 'text-amber-400'
                            )}>{pi.spiv?.trend}</div>
                            <div className="font-mono text-[9px] text-muted-foreground">SPI {pi.spiv?.currentSpi?.toFixed(3)} · CPI {pi.spiv?.currentCpi?.toFixed(3)}</div>
                            <div className="font-mono text-[9px] text-muted-foreground mt-0.5">EAC {pi.spiv?.eacDivergencePct >= 0 ? '+' : ''}{pi.spiv?.eacDivergencePct ?? 0}% vs BAC</div>
                          </div>
                          <div>
                            <div className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">Critical Path</div>
                            <div className="font-mono text-2xl font-black text-foreground">{pi.spic?.criticalCount ?? 0}</div>
                            <div className="font-mono text-[9px] text-muted-foreground">activities ({pi.spic?.criticalPct ?? 0}% of register)</div>
                          </div>
                        </div>
                        {(pi.spic?.criticalActivities as Array<{ id: string; name: string }>)?.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {(pi.spic.criticalActivities as Array<{ id: string; name: string }>).map(a => (
                              <span key={a.id} className="rounded bg-red-500/10 border border-red-500/20 px-1.5 py-0 font-mono text-[9px] text-red-400">{a.id}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* SPIB — Bottleneck Predecessors */}
                    {(pi.spib?.bottlenecks as Array<{ id: string; name: string; downstreamCount: number; isCritical: boolean }>)?.length > 0 && (
                      <div className="rounded-xl border border-border/40 bg-card/40 p-5">
                        <div className="mb-3 flex items-center gap-2">
                          <AlertTriangle className="h-4 w-4 text-amber-400" />
                          <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">SPIB · Bottleneck Predecessors</span>
                          <span className="ml-auto font-mono text-[10px] text-muted-foreground">activities blocking most downstream work</span>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          {(pi.spib.bottlenecks as Array<{ id: string; name: string; downstreamCount: number; isCritical: boolean }>).map(b => (
                            <div key={b.id} className="flex items-center gap-3 rounded-lg border border-border/30 bg-muted/20 px-3 py-2">
                              <span className="font-mono text-[10px] text-cyan-400 shrink-0">{b.id}</span>
                              <span className="flex-1 truncate font-mono text-[11px] text-foreground">{b.name}</span>
                              <span className="font-mono text-[10px] text-muted-foreground">{b.downstreamCount} downstream</span>
                              {b.isCritical && <span className="rounded-full bg-red-500/10 border border-red-500/20 px-1.5 py-0 font-mono text-[9px] text-red-400">CRITICAL</span>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* SPIH → FGOV-CR context note */}
                    <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-5">
                      <div className="mb-2 flex items-center gap-2">
                        <Lock className="h-4 w-4 text-cyan-400" />
                        <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-cyan-400">SPIH-CR → FGOV-CR Structured Context</span>
                      </div>
                      <p className="text-xs text-foreground/60 leading-relaxed">
                        This SPIH payload is the structured context input to the AI Governer before it writes its governance narrative. 
                        Running a Governance Scan now incorporates these leading indicators — slip probability, float erosion velocity, 
                        duration accuracy index, and variance trend — into the FGOV-CR assessment. Without SPIH context, 
                        the governer works from lagging EVM metrics only.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {['SPIF-CR', 'SPIP-CR', 'SPID-CR', 'SPIB-CR', 'SPIS-CR', 'SPIC-CR', 'SPIV-CR', 'SPIH-CR'].map(r => (
                          <span key={r} className="rounded-full border border-cyan-500/20 bg-cyan-500/10 px-2 py-0 font-mono text-[9px] text-cyan-400">{r}</span>
                        ))}
                        <span className="rounded-full border border-primary/20 bg-primary/10 px-2 py-0 font-mono text-[9px] text-primary">→ FGOV-CR</span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* ── Pi Setup tab ──────────────────────────────────────────── */}
            {tab === 'pi-setup' && (
              <div className="flex flex-col gap-5">
                {/* Ollama status */}
                <div className={cn(
                  'flex items-center gap-3 rounded-lg border p-4',
                  models?.online ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-amber-500/30 bg-amber-500/5',
                )}>
                  {models?.online
                    ? <><Wifi className="h-5 w-5 text-emerald-400 shrink-0" />
                      <div>
                        <div className="font-mono text-[11px] font-bold text-emerald-400">Ollama Running · {models.ollamaUrl}</div>
                        <div className="font-mono text-[10px] text-muted-foreground mt-0.5">
                          Active model: <span className="text-cyan-400">{models.activeModel}</span> · {models.models.length} model{models.models.length !== 1 ? 's' : ''} installed
                        </div>
                      </div></>
                    : <><WifiOff className="h-5 w-5 text-amber-400 shrink-0" />
                      <div>
                        <div className="font-mono text-[11px] font-bold text-amber-400">Ollama Not Detected</div>
                        <div className="font-mono text-[10px] text-muted-foreground mt-0.5">
                          Install on Pi: <code className="text-cyan-400">curl -fsSL https://ollama.ai/install.sh | sh</code>
                        </div>
                      </div></>}
                  <Button
                    variant="outline" size="sm"
                    className="ml-auto font-mono text-[10px] gap-1.5"
                    onClick={loadModels}
                    disabled={loadingModels}
                  >
                    <RefreshCw className={cn('h-3 w-3', loadingModels && 'animate-spin')} />
                    Refresh
                  </Button>
                </div>

                {/* Installed models */}
                {models?.online && models.models.length > 0 && (
                  <div>
                    <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                      Installed Models
                    </div>
                    <div className="flex flex-col gap-1">
                      {models.models.map((m) => (
                        <div key={m.name} className="flex items-center gap-3 rounded-md border border-border/30 bg-card/30 px-3 py-2">
                          <span className="h-2 w-2 rounded-full bg-emerald-400" />
                          <span className="font-mono text-[11px] text-foreground">{m.name}</span>
                          {m.size && <span className="ml-auto font-mono text-[10px] text-muted-foreground">{(m.size / 1e9).toFixed(1)} GB</span>}
                          {m.name === models.activeModel && (
                            <Badge variant="outline" className="font-mono text-[9px] text-primary border-primary/30 px-1.5 py-0">active</Badge>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Model guide */}
                <div>
                  <div className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    Recommended Models by Pi Tier
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    {(models?.recommended ?? FALLBACK_MODEL_GUIDE).map((entry) => (
                      <div
                        key={entry.tier}
                        className={cn(
                          'rounded-xl border p-4 flex flex-col gap-3',
                          entry.recommended
                            ? 'border-primary/40 bg-primary/5'
                            : 'border-border/40 bg-card/30',
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{entry.tierLabel}</div>
                            <div className="font-mono text-[13px] font-bold text-foreground">{entry.model}</div>
                          </div>
                          {entry.recommended && (
                            <Badge className="font-mono text-[9px] bg-primary/20 text-primary border-primary/30 px-2">Recommended</Badge>
                          )}
                        </div>
                        <div className="flex gap-3 text-[10px] font-mono text-muted-foreground">
                          <span className="flex items-center gap-1"><Cpu className="h-3 w-3" /> {entry.ramRequired}</span>
                          <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {entry.inferenceTime}</span>
                        </div>
                        <div className="text-[11px] text-foreground/70">{entry.governanceCapability}</div>
                        <div className="rounded-md bg-black/40 border border-border/30 px-3 py-2 flex items-center justify-between gap-2">
                          <code className="font-mono text-[11px] text-cyan-400">{entry.pullCommand}</code>
                          <button
                            onClick={() => navigator.clipboard?.writeText(entry.pullCommand)}
                            className="shrink-0 text-muted-foreground hover:text-foreground transition-colors"
                            title="Copy command"
                          >
                            <Download className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Pi launch guide */}
                <div className="rounded-xl border border-border/40 bg-card/30 p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <TerminalSquare className="h-4 w-4 text-primary" />
                    <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-primary">Pi Governance Quick Start</span>
                  </div>
                  <div className="flex flex-col gap-2">
                    {[
                      { step: '1', cmd: 'curl -fsSL https://ollama.ai/install.sh | sh', label: 'Install Ollama on Pi' },
                      { step: '2', cmd: 'ollama pull llama3.1:8b', label: 'Pull the governance model' },
                      { step: '3', cmd: 'ollama serve &', label: 'Start Ollama in background' },
                      { step: '4', cmd: 'bash scripts/offline/start.sh', label: 'Start GP services' },
                    ].map(({ step, cmd, label }) => (
                      <div key={step} className="flex items-center gap-3">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-primary/30 font-mono text-[9px] font-bold text-primary">{step}</span>
                        <div className="flex-1 rounded bg-black/40 border border-border/20 px-2.5 py-1.5 flex items-center justify-between gap-2">
                          <code className="font-mono text-[11px] text-emerald-400">{cmd}</code>
                          <span className="shrink-0 font-mono text-[9px] text-muted-foreground">{label}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ── Receipts tab ──────────────────────────────────────────── */}
            {tab === 'receipts' && (
              <div className="flex flex-col gap-2">
                {receipts.length === 0 ? (
                  <div className="flex flex-col items-center gap-3 py-10 text-center">
                    <Lock className="h-8 w-8 text-muted-foreground/30" />
                    <div className="font-mono text-sm text-muted-foreground">No receipts yet</div>
                    <div className="text-xs text-muted-foreground">Each governance scan generates a CRTA-sealed receipt</div>
                  </div>
                ) : (
                  receipts.map((r, i) => (
                    <div key={i} className="rounded-lg border border-border/40 bg-card/30 p-4">
                      <div className="flex items-center gap-3 mb-2 flex-wrap">
                        <ReceiptBadge receipt={r.receipt} />
                        <VerdictBadge verdict={r.assessment.verdict} />
                        <span className="font-mono text-[11px] font-bold text-foreground">{r.assessment.score}/100</span>
                        <span className="ml-auto font-mono text-[10px] text-muted-foreground">{new Date(r.ts).toLocaleString()}</span>
                      </div>
                      <div className="text-xs text-foreground/70">{r.assessment.summary}</div>
                      <div className="mt-1.5 flex gap-2 font-mono text-[10px] text-muted-foreground">
                        <span>{r.modelUsed}</span>
                        <span>·</span>
                        <span>{r.inferenceMs.toLocaleString()} ms</span>
                        <span>·</span>
                        <span>{r.assessment.flags.length} flag{r.assessment.flags.length !== 1 ? 's' : ''}</span>
                        <span>·</span>
                        <span className={r.isOffline ? 'text-emerald-400' : 'text-sky-400'}>{r.isOffline ? 'Offline' : 'Cloud'}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ── Fallback model guide (before /models loads) ────────────────────────────────
const FALLBACK_MODEL_GUIDE: ModelGuideEntry[] = [
  {
    tier: 'home', tierLabel: 'Home Network', model: 'llama3.2:3b',
    pullCommand: 'ollama pull llama3.2:3b', ramRequired: '2 GB', inferenceTime: '~8–15 s on Pi 5',
    governanceCapability: 'Schedule narrative, EVM flags, basic PERT review', recommended: false,
  },
  {
    tier: 'enterprise', tierLabel: 'Enterprise LAN', model: 'llama3.1:8b',
    pullCommand: 'ollama pull llama3.1:8b', ramRequired: '5 GB', inferenceTime: '~25–45 s on Pi 5',
    governanceCapability: 'Full EVM analysis, ANSI/EIA-748 compliance scan, critical path governance', recommended: true,
  },
  {
    tier: 'ot', tierLabel: 'OT / Industrial', model: 'deepseek-r1:7b',
    pullCommand: 'ollama pull deepseek-r1:7b', ramRequired: '5 GB', inferenceTime: '~30–60 s on Pi 5',
    governanceCapability: 'Reasoning model — deep schedule risk analysis, DOE-STD-7101 full compliance', recommended: false,
  },
  {
    tier: 'nuclear', tierLabel: 'Nuclear DMZ', model: 'deepseek-r1:7b',
    pullCommand: 'ollama pull deepseek-r1:7b', ramRequired: '5 GB', inferenceTime: '~30–60 s on Pi 5',
    governanceCapability: 'DOE Order 413.3B + NRC IP 88100 compliance, MARSSIM schedule review', recommended: false,
  },
];
