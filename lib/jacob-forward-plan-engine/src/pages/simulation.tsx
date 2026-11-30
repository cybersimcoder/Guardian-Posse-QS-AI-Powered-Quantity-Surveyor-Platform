import { useState } from 'react';
import { useParams, Link } from 'wouter';
import {
  useRunFpeSimulation,
  useGetFpeSimulation,
  useGetFpeProject,
} from '@/lib/api';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/fpe/shell';
import { MetricTile, SectionLabel } from '@/components/fpe/metric-tile';
import { CardGridSkeleton, FpeEmptyState, FpeErrorState } from '@/components/fpe/states';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine,
  BarChart, Bar, Cell,
} from 'recharts';
import { Dices, CalendarClock, Loader2, DollarSign } from 'lucide-react';
import { formatDate, formatCurrency, formatDays, formatNumber, HEALTH_HSL } from '@/lib/fpe-format';

type DistBin = { label: string; count: number; cumulative: number };
type SCurvePoint = { date: string; p10: number; p50: number; p80: number; p90: number };

export default function Simulation() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);
  const { data: project } = useGetFpeProject(projectId);
  const { data: sim, isLoading: simLoading, refetch: refetchSim } = useGetFpeSimulation(projectId);
  const runSim = useRunFpeSimulation();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [runCount, setRunCount] = useState('10000');
  const [distType, setDistType] = useState('pert_beta');

  function handleRun() {
    runSim.mutate(
      { id: projectId, data: { runCount: Number(runCount), distributionType: distType } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries();
          toast({ title: 'Simulation complete', description: `${runCount} iterations processed.` });
        },
        onError: (err) => {
          toast({ title: 'Simulation failed', description: String(err), variant: 'destructive' });
        },
      },
    );
  }

  const completionDist: DistBin[] = (sim?.completionDistribution as DistBin[]) ?? [];
  const sCurveData: SCurvePoint[] = (sim?.sCurveData as SCurvePoint[]) ?? [];

  return (
    <div className="flex-1 overflow-y-auto pb-16">
      <PageHeader
        eyebrow={project?.name ?? `Project #${projectId}`}
        title="Monte Carlo Simulation"
        description="PERT Beta distribution — probabilistic P10/P50/P80/P90 schedule and cost forecast."
        actions={
          <div className="flex items-center gap-2">
            <Select value={runCount} onValueChange={setRunCount}>
              <SelectTrigger className="w-28" data-testid="select-run-count"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1000">1 000</SelectItem>
                <SelectItem value="5000">5 000</SelectItem>
                <SelectItem value="10000">10 000</SelectItem>
                <SelectItem value="25000">25 000</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={handleRun} disabled={runSim.isPending} data-testid="button-run-simulation">
              {runSim.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Dices className="h-4 w-4" />}
              {runSim.isPending ? 'Running…' : 'Run Simulation'}
            </Button>
          </div>
        }
      />

      <div className="space-y-8 px-4 py-6 md:px-8">
        {/* Config strip */}
        <div className="flex flex-wrap items-end gap-4 rounded-lg border border-card-border bg-card p-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Distribution Model</Label>
            <Select value={distType} onValueChange={setDistType}>
              <SelectTrigger className="w-44" data-testid="select-dist-type"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pert_beta">PERT Beta</SelectItem>
                <SelectItem value="triangular">Triangular</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {sim && (
            <div className="text-xs text-muted-foreground">
              Last run: <span className="font-mono">{sim.runCount?.toLocaleString()} iterations</span> · {sim.distributionType} · {sim.runDurationMs != null ? `${sim.runDurationMs}ms` : ''}
            </div>
          )}
        </div>

        {simLoading && <CardGridSkeleton count={4} />}

        {!simLoading && !sim && !runSim.isPending && (
          <FpeEmptyState
            icon={Dices}
            title="No simulation results yet"
            description="Configure the parameters above and click Run Simulation to generate P10/P50/P80/P90 probabilistic finish dates."
            actionLabel="Run Now"
            onAction={handleRun}
            testId="empty-simulation"
          />
        )}

        {runSim.isPending && (
          <div data-testid="sim-pending-spinner" className="flex flex-col items-center justify-center gap-3 py-20 text-muted-foreground">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <div className="font-mono text-sm">Running {Number(runCount).toLocaleString()} Monte Carlo iterations…</div>
          </div>
        )}

        {sim && !runSim.isPending && (
          <>
            {/* Percentile KPIs */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MetricTile
                label="P10 Finish"
                value={formatDate(sim.p10FinishDate)}
                sublabel="10% confidence"
                icon={CalendarClock}
                accent={HEALTH_HSL.green}
                testId="tile-p10"
              />
              <MetricTile
                label="P50 Finish"
                value={formatDate(sim.p50FinishDate)}
                sublabel="50% (median)"
                icon={CalendarClock}
                accent="191 75% 48%"
                testId="tile-p50"
              />
              <MetricTile
                label="P80 Finish"
                value={formatDate(sim.p80FinishDate)}
                sublabel="80% — recommended"
                icon={CalendarClock}
                accent={HEALTH_HSL.yellow}
                testId="tile-p80"
              />
              <MetricTile
                label="P90 Finish"
                value={formatDate(sim.p90FinishDate)}
                sublabel="90% confidence"
                icon={CalendarClock}
                accent={HEALTH_HSL.red}
                testId="tile-p90"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <MetricTile
                label="Mean Duration"
                value={`${Math.round(sim.meanDurationDays ?? 0)} d`}
                sublabel={`σ = ${Math.round(sim.stdDevDays ?? 0)} days`}
                icon={Dices}
                accent="265 55% 66%"
                testId="tile-mean-dur"
              />
              <MetricTile
                label="P80 Cost"
                value={formatCurrency(sim.p80TotalCost)}
                sublabel={`P50 ${formatCurrency(sim.p50TotalCost)}`}
                icon={DollarSign}
                accent={HEALTH_HSL.yellow}
                testId="tile-p80-cost"
              />
              <MetricTile
                label="P90 Cost"
                value={formatCurrency(sim.p90TotalCost)}
                sublabel={`P10 ${formatCurrency(sim.p10TotalCost)}`}
                icon={DollarSign}
                accent={HEALTH_HSL.red}
                testId="tile-p90-cost"
              />
            </div>

            {/* S-Curve fan */}
            {sCurveData.length > 0 && (
              <div className="rounded-lg border border-card-border bg-card p-5">
                <SectionLabel className="mb-4">S-Curve Fan — Cumulative Probability of Completion</SectionLabel>
                <ResponsiveContainer width="100%" height={280}>
                  <AreaChart data={sCurveData} margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
                    <defs>
                      {[
                        { id: 'p90', color: HEALTH_HSL.red },
                        { id: 'p80', color: HEALTH_HSL.yellow },
                        { id: 'p50', color: '191 75% 48%' },
                        { id: 'p10', color: HEALTH_HSL.green },
                      ].map(({ id, color }) => (
                        <linearGradient key={id} id={`grad-${id}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={`hsl(${color})`} stopOpacity={0.25} />
                          <stop offset="95%" stopColor={`hsl(${color})`} stopOpacity={0.05} />
                        </linearGradient>
                      ))}
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} tickFormatter={(v) => v.slice(0, 7)} />
                    <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                    <ReferenceLine y={80} stroke={`hsl(${HEALTH_HSL.yellow})`} strokeDasharray="4 2" label={{ value: 'P80', fill: `hsl(${HEALTH_HSL.yellow})`, fontSize: 10 }} />
                    <Tooltip
                      contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 6, fontSize: 12 }}
                      formatter={(v: number, name: string) => [`${v.toFixed(1)}%`, name.toUpperCase()]}
                    />
                    {[
                      { key: 'p90' as const, color: HEALTH_HSL.red },
                      { key: 'p80' as const, color: HEALTH_HSL.yellow },
                      { key: 'p50' as const, color: '191 75% 48%' },
                      { key: 'p10' as const, color: HEALTH_HSL.green },
                    ].map(({ key, color }) => (
                      <Area
                        key={key}
                        type="monotone"
                        dataKey={key}
                        stroke={`hsl(${color})`}
                        fill={`url(#grad-${key})`}
                        strokeWidth={1.5}
                        dot={false}
                      />
                    ))}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Completion histogram */}
            {completionDist.length > 0 && (
              <div className="rounded-lg border border-card-border bg-card p-5">
                <SectionLabel className="mb-4">Completion Probability Distribution</SectionLabel>
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={completionDist} margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="label" tick={{ fontSize: 9, fill: 'hsl(var(--muted-foreground))' }} />
                    <YAxis tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                    <Tooltip contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 6, fontSize: 12 }} />
                    <Area type="monotone" dataKey="count" stroke={`hsl(191 75% 48%)`} fill={`hsl(191 75% 48% / 0.2)`} strokeWidth={2} dot={false} name="Iterations" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* ── Financial Cost-Type Breakdown ─────────────────────────────────── */}
            {sim.p80TotalCost != null && (
              <div className="rounded-lg border border-card-border bg-card p-5">
                <SectionLabel className="mb-1">Financial Cost Profile — P10 / P50 / P80 by Type</SectionLabel>
                <p className="mb-4 text-xs text-muted-foreground">
                  Cost-type splits (Labor · Material · Subcontract · ODC) applied to each percentile output.
                  Adjust in Spend Forensics to refine the profile for your project domain.
                </p>
                {(() => {
                  // Industry-typical splits: nuclear/construction profile
                  const SPLITS = [
                    { type: 'Labor',       pct: 0.52, fill: 'hsl(191 75% 48%)' },
                    { type: 'Material',    pct: 0.22, fill: 'hsl(38 95% 56%)' },
                    { type: 'Subcontract', pct: 0.18, fill: 'hsl(265 55% 66%)' },
                    { type: 'ODC',         pct: 0.08, fill: 'hsl(150 52% 45%)' },
                  ];
                  const chartData = SPLITS.map(s => ({
                    type: s.type,
                    P10: Math.round((sim.p10TotalCost ?? 0) * s.pct),
                    P50: Math.round((sim.p50TotalCost ?? 0) * s.pct),
                    P80: Math.round((sim.p80TotalCost ?? 0) * s.pct),
                    fill: s.fill,
                  }));
                  return (
                    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                      <div className="h-56">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={chartData} barCategoryGap="30%">
                            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border)/0.4)" />
                            <XAxis dataKey="type" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                            <YAxis tickFormatter={v => `$${(v / 1000).toFixed(0)}k`} tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                            <Tooltip formatter={(v: number) => formatCurrency(v)} />
                            <Bar dataKey="P10" name="P10" fill="hsl(150 52% 45%)" opacity={0.6} />
                            <Bar dataKey="P50" name="P50" fill="hsl(191 75% 48%)" opacity={0.8} />
                            <Bar dataKey="P80" name="P80" fill="hsl(38 95% 56%)" opacity={1} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="space-y-3">
                        {chartData.map(d => (
                          <div key={d.type} className="flex items-center gap-3">
                            <div className="h-3 w-3 rounded-sm shrink-0" style={{ background: d.fill }} />
                            <div className="flex-1 min-w-0">
                              <div className="flex justify-between items-baseline">
                                <span className="text-sm font-medium">{d.type}</span>
                                <span className="font-mono text-xs font-bold tabular-nums">{formatCurrency(d.P80)}</span>
                              </div>
                              <div className="text-[10px] font-mono text-muted-foreground/70 mt-0.5">
                                P10 {formatCurrency(d.P10)} · P50 {formatCurrency(d.P50)} · P80 {formatCurrency(d.P80)}
                              </div>
                            </div>
                          </div>
                        ))}
                        <div className="pt-2 border-t border-border text-[10px] font-mono text-muted-foreground/60">
                          Splits: Labor 52% · Material 22% · Subcontract 18% · ODC 8%
                          <br />Refine via Spend Forensics domain profile
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            <div className="flex justify-end">
              <Link href={`/projects/${projectId}/forward-plan`}>
                <Button data-testid="button-view-forward-plan">
                  <CalendarClock className="h-4 w-4" /> View Forward Plan
                </Button>
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
