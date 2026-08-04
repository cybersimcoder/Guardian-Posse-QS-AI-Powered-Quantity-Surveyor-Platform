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
          <div className="flex flex-col items-center justify-center gap-3 py-20 text-muted-foreground">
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
