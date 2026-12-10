import { useParams, Link } from 'wouter';
import { useGetFpeVariance, useGetFpeProject, useGetFpePatternIntelligence } from '@/lib/api';
import { PageHeader } from '@/components/fpe/shell';
import { MetricTile, SectionLabel } from '@/components/fpe/metric-tile';
import { CardGridSkeleton, FpeEmptyState, FpeErrorState } from '@/components/fpe/states';
import { Button } from '@/components/ui/button';
import { TrendingUp, TrendingDown, Minus, BarChart3, Dices, AlertTriangle, Activity, Zap, Lock } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, ReferenceLine,
} from 'recharts';
import {
  formatCurrency, formatIndex, HEALTH_HSL, indexTone, toneHsl, healthLabel,
} from '@/lib/fpe-format';

type SubprojectRow = {
  subproject: string;
  activityCount: number;
  sv: number;
  spi: number;
  cv: number;
  cpi: number;
  bac: number;
  eac: number;
  percentComplete: number;
  criticalCount: number;
  healthStatus: 'green' | 'yellow' | 'red';
};

function IndexCell({ value }: { value: number }) {
  const tone = indexTone(value);
  const hsl = toneHsl(tone);
  const Icon = value >= 1 ? TrendingUp : value >= 0.9 ? Minus : TrendingDown;
  return (
    <span className="flex items-center gap-1 font-mono tabular-nums" style={{ color: `hsl(${hsl})` }}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      {formatIndex(value)}
    </span>
  );
}

type RiskLevel = 'HIGH' | 'MEDIUM' | 'LOW';

function RiskPill({ level }: { level: RiskLevel }) {
  const colors: Record<RiskLevel, string> = {
    HIGH: 'bg-red-500/10 border-red-500/30 text-red-400',
    MEDIUM: 'bg-amber-500/10 border-amber-500/30 text-amber-400',
    LOW: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400',
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${colors[level]}`}>
      {level}
    </span>
  );
}

function SpiSignalBar({ value }: { value: number }) {
  const pct = Math.min(100, Math.max(0, Math.round(value)));
  const color = pct > 60 ? '#EF4444' : pct > 30 ? '#F59E0B' : '#10B981';
  return (
    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted/40">
      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: color }} />
    </div>
  );
}

export default function VarianceAnalysis() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);
  const { data: project } = useGetFpeProject(projectId);
  const { data, isLoading, isError, refetch } = useGetFpeVariance(projectId);
  const { data: pi } = useGetFpePatternIntelligence(projectId);

  const bySubproject: SubprojectRow[] = (data?.bySubproject as SubprojectRow[]) ?? [];

  return (
    <div className="flex-1 overflow-y-auto pb-16">
      <PageHeader
        eyebrow={project?.name ?? `Project #${projectId}`}
        title="Variance Analysis"
        description="Earned Value Management — schedule and cost performance by subproject."
        actions={
          <Link href={`/projects/${projectId}/simulation`}>
            <Button variant="outline" size="sm">
              <Dices className="h-4 w-4" /> Monte Carlo
            </Button>
          </Link>
        }
      />

      <div className="space-y-8 px-4 py-6 md:px-8">
        {isError && <FpeErrorState testId="error-variance" onRetry={() => refetch()} />}
        {isLoading && <CardGridSkeleton count={4} />}

        {!isError && !isLoading && data && (
          <>
            {/* Portfolio KPIs */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MetricTile
                label="SPI"
                value={formatIndex(data.overallSpi)}
                sublabel={data.overallSpi >= 1 ? 'ahead of schedule' : 'behind schedule'}
                icon={TrendingUp}
                accent={toneHsl(indexTone(data.overallSpi))}
                testId="tile-spi"
              />
              <MetricTile
                label="CPI"
                value={formatIndex(data.overallCpi)}
                sublabel={data.overallCpi >= 1 ? 'under budget' : 'over budget'}
                icon={BarChart3}
                accent={toneHsl(indexTone(data.overallCpi))}
                testId="tile-cpi"
              />
              <MetricTile
                label="BAC"
                value={formatCurrency(data.overallBac)}
                sublabel="budget at completion"
                icon={TrendingUp}
                accent="191 75% 48%"
                testId="tile-bac"
              />
              <MetricTile
                label="EAC"
                value={formatCurrency(data.overallEac)}
                sublabel={`ETC ${formatCurrency(data.overallEtc)}`}
                icon={BarChart3}
                accent={data.overallEac > data.overallBac ? HEALTH_HSL.red : HEALTH_HSL.green}
                testId="tile-eac"
              />
            </div>

            {/* SPI bar chart */}
            {bySubproject.length > 0 && (
              <div className="rounded-lg border border-card-border bg-card p-5">
                <SectionLabel className="mb-4">SPI by Subproject</SectionLabel>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={bySubproject} margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="subproject" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                    <YAxis domain={[0, 'auto']} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                    <ReferenceLine y={1} stroke={`hsl(${HEALTH_HSL.green})`} strokeDasharray="4 2" label={{ value: '1.0', fill: `hsl(${HEALTH_HSL.green})`, fontSize: 10 }} />
                    <Tooltip
                      contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 6, fontSize: 12 }}
                      formatter={(v: number) => [v.toFixed(3), 'SPI']}
                    />
                    <Bar dataKey="spi" radius={[3, 3, 0, 0]} name="SPI">
                      {bySubproject.map((row) => (
                        <Cell key={row.subproject} fill={`hsl(${toneHsl(indexTone(row.spi))})`} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* By-subproject table */}
            <div>
              <SectionLabel className="mb-3">Subproject Breakdown</SectionLabel>
              {bySubproject.length === 0 ? (
                <FpeEmptyState icon={TrendingUp} title="No subproject data" description="Import a schedule file to populate variance metrics." testId="empty-variance" />
              ) : (
                <div className="overflow-x-auto rounded-lg border border-card-border bg-card">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                        <th className="px-3 py-2.5 font-semibold">Subproject</th>
                        <th className="px-3 py-2.5 font-semibold text-right">Acts</th>
                        <th className="px-3 py-2.5 font-semibold text-right">% Done</th>
                        <th className="px-3 py-2.5 font-semibold text-right">SPI</th>
                        <th className="px-3 py-2.5 font-semibold text-right">CPI</th>
                        <th className="px-3 py-2.5 font-semibold text-right">BAC</th>
                        <th className="px-3 py-2.5 font-semibold text-right">EAC</th>
                        <th className="px-3 py-2.5 font-semibold text-right">Crit</th>
                        <th className="px-3 py-2.5 font-semibold">Health</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bySubproject.map((row) => (
                        <tr key={row.subproject} className="border-b border-border last:border-0 hover:bg-muted/30" data-testid={`row-variance-${row.subproject}`}>
                          <td className="px-3 py-2.5 font-semibold text-foreground">{row.subproject}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">{row.activityCount}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">{row.percentComplete.toFixed(1)}%</td>
                          <td className="px-3 py-2.5 text-right"><IndexCell value={row.spi} /></td>
                          <td className="px-3 py-2.5 text-right"><IndexCell value={row.cpi} /></td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-xs">{formatCurrency(row.bac)}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-xs">{formatCurrency(row.eac)}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">{row.criticalCount}</td>
                          <td className="px-3 py-2.5">
                            <span
                              className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white"
                              style={{ backgroundColor: `hsl(${HEALTH_HSL[row.healthStatus]})` }}
                              data-testid={`badge-health-${row.subproject}`}
                            >
                              {healthLabel(row.healthStatus)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* ── Pattern Intelligence — SPIH Context ─────────────────────── */}
            {pi && (
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <SectionLabel>Pattern Intelligence — SPIH Context</SectionLabel>
                  <span className="inline-flex items-center gap-1 rounded bg-cyan-500/10 border border-cyan-500/20 px-2 py-0.5 font-mono text-[10px] text-cyan-400">
                    <Lock className="h-2.5 w-2.5" /> {pi.spih?.receipt}
                  </span>
                </div>

                {/* SPIH summary banner */}
                <div className={`mb-4 flex items-center gap-3 rounded-lg border px-4 py-3 ${
                  pi.spih?.overallRisk === 'HIGH' ? 'border-red-500/30 bg-red-500/5' :
                  pi.spih?.overallRisk === 'MEDIUM' ? 'border-amber-500/30 bg-amber-500/5' :
                  'border-emerald-500/30 bg-emerald-500/5'
                }`}>
                  <Activity className={`h-5 w-5 shrink-0 ${
                    pi.spih?.overallRisk === 'HIGH' ? 'text-red-400' :
                    pi.spih?.overallRisk === 'MEDIUM' ? 'text-amber-400' : 'text-emerald-400'
                  }`} />
                  <div className="flex-1">
                    <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-foreground">
                      {pi.spih?.summary}
                    </div>
                    <div className="mt-1 flex flex-col gap-0.5">
                      {(pi.spih?.recommendations as string[])?.map((rec, i) => (
                        <div key={i} className="flex items-start gap-1.5 font-mono text-[10px] text-muted-foreground">
                          <span className="mt-0.5 shrink-0 text-primary">›</span> {rec}
                        </div>
                      ))}
                    </div>
                  </div>
                  <RiskPill level={pi.spih?.overallRisk as RiskLevel} />
                </div>

                {/* Signal cards: SPIF / SPIS / SPIP / SPIV */}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {/* SPIF — Float Erosion */}
                  <div className="rounded-lg border border-card-border bg-card p-4">
                    <div className="mb-2 flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">SPIF · Float Erosion</span>
                    </div>
                    <div className="font-mono text-2xl font-black text-foreground">{pi.spif?.zeroFloatCount ?? 0}</div>
                    <div className="font-mono text-[10px] text-muted-foreground">zero-float activities</div>
                    <div className="mt-2 font-mono text-[10px] text-muted-foreground">Avg float: {pi.spif?.avgFloat ?? 0} days</div>
                    <div className="mt-2">
                      <RiskPill level={pi.spif?.velocity as RiskLevel} />
                    </div>
                    {(pi.spif?.atRiskActivities as Array<{ id: string; name: string; float: number }>)?.length > 0 && (
                      <div className="mt-3 flex flex-col gap-1">
                        {(pi.spif.atRiskActivities as Array<{ id: string; name: string; float: number }>).slice(0, 3).map((a) => (
                          <div key={a.id} className="flex items-center justify-between">
                            <span className="truncate font-mono text-[10px] text-foreground/70">{a.name}</span>
                            <span className="ml-2 shrink-0 font-mono text-[10px] tabular-nums text-amber-400">{a.float}d</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* SPIS — Slip Predictor */}
                  <div className="rounded-lg border border-card-border bg-card p-4">
                    <div className="mb-2 flex items-center gap-1.5">
                      <Zap className="h-3.5 w-3.5 text-red-400" />
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">SPIS · Slip Predictor</span>
                    </div>
                    <div className="font-mono text-2xl font-black text-foreground">{pi.spis?.portfolioSlipProbability ?? 0}%</div>
                    <div className="font-mono text-[10px] text-muted-foreground">portfolio slip probability</div>
                    <SpiSignalBar value={pi.spis?.portfolioSlipProbability ?? 0} />
                    <div className="mt-2">
                      <RiskPill level={pi.spis?.prediction as RiskLevel} />
                    </div>
                    {(pi.spis?.atRiskActivities as Array<{ id: string; name: string; slipProbability: number }>)?.length > 0 && (
                      <div className="mt-3 flex flex-col gap-1">
                        {(pi.spis.atRiskActivities as Array<{ id: string; name: string; slipProbability: number }>).slice(0, 3).map((a) => (
                          <div key={a.id} className="flex items-center justify-between">
                            <span className="truncate font-mono text-[10px] text-foreground/70">{a.name}</span>
                            <span className="ml-2 shrink-0 font-mono text-[10px] tabular-nums text-red-400">{a.slipProbability}%</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* SPIP — Productivity Decay */}
                  <div className="rounded-lg border border-card-border bg-card p-4">
                    <div className="mb-2 flex items-center gap-1.5">
                      <TrendingDown className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">SPIP · Productivity</span>
                    </div>
                    <div className="font-mono text-2xl font-black text-foreground">{pi.spip?.currentSpi?.toFixed(3) ?? '—'}</div>
                    <div className="font-mono text-[10px] text-muted-foreground">current SPI</div>
                    <div className="mt-2 font-mono text-[10px] text-muted-foreground">
                      SPID accuracy: {pi.spid?.dai?.toFixed(2) ?? '—'}× · {pi.spid?.completedCount ?? 0} completed
                    </div>
                    <div className="mt-2">
                      <RiskPill level={pi.spip?.decay as RiskLevel} />
                    </div>
                  </div>

                  {/* SPIV — Variance Trend */}
                  <div className="rounded-lg border border-card-border bg-card p-4">
                    <div className="mb-2 flex items-center gap-1.5">
                      <Activity className="h-3.5 w-3.5 text-sky-400" />
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">SPIV · Trend</span>
                    </div>
                    <div className={`font-mono text-lg font-black ${
                      pi.spiv?.trend === 'DEGRADING' ? 'text-red-400' :
                      pi.spiv?.trend === 'IMPROVING' ? 'text-emerald-400' : 'text-amber-400'
                    }`}>{pi.spiv?.trend ?? '—'}</div>
                    <div className="font-mono text-[10px] text-muted-foreground">SPI {pi.spiv?.currentSpi?.toFixed(3)} · CPI {pi.spiv?.currentCpi?.toFixed(3)}</div>
                    <div className="mt-2 font-mono text-[10px] text-muted-foreground">
                      EAC vs BAC: {pi.spiv?.eacDivergencePct >= 0 ? '+' : ''}{pi.spiv?.eacDivergencePct ?? 0}%
                    </div>
                    <div className="mt-2 font-mono text-[10px] text-muted-foreground">
                      Critical path: {pi.spic?.criticalCount ?? 0} acts ({pi.spic?.criticalPct ?? 0}%)
                    </div>
                  </div>
                </div>

                {/* Bottleneck predecessors */}
                {(pi.spib?.bottlenecks as Array<{ id: string; name: string; downstreamCount: number; isCritical: boolean }>)?.length > 0 && (
                  <div className="mt-4 rounded-lg border border-card-border bg-card p-4">
                    <div className="mb-3 flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                      <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground">SPIB · Bottleneck Predecessors</span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {(pi.spib.bottlenecks as Array<{ id: string; name: string; downstreamCount: number; isCritical: boolean }>).map((b) => (
                        <div key={b.id} className="flex items-center gap-3 rounded-md border border-border/30 bg-muted/20 px-3 py-2">
                          <span className="font-mono text-[10px] text-cyan-400">{b.id}</span>
                          <span className="flex-1 truncate font-mono text-[11px] text-foreground">{b.name}</span>
                          <span className="font-mono text-[10px] text-muted-foreground">{b.downstreamCount} downstream</span>
                          {b.isCritical && (
                            <span className="rounded-full bg-red-500/10 border border-red-500/20 px-1.5 py-0 font-mono text-[9px] text-red-400">CRITICAL</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
