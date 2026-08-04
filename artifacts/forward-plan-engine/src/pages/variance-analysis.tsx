import { useParams, Link } from 'wouter';
import { useGetFpeVariance, useGetFpeProject } from '@/lib/api';
import { PageHeader } from '@/components/fpe/shell';
import { MetricTile, SectionLabel } from '@/components/fpe/metric-tile';
import { CardGridSkeleton, FpeEmptyState, FpeErrorState } from '@/components/fpe/states';
import { Button } from '@/components/ui/button';
import { TrendingUp, TrendingDown, Minus, BarChart3, Dices } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, ReferenceLine,
} from 'recharts';
import {
  formatCurrency, formatIndex, formatDays, HEALTH_HSL, indexTone, toneHsl, healthLabel,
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

export default function VarianceAnalysis() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);
  const { data: project } = useGetFpeProject(projectId);
  const { data, isLoading, isError, refetch } = useGetFpeVariance(projectId);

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
          </>
        )}
      </div>
    </div>
  );
}
