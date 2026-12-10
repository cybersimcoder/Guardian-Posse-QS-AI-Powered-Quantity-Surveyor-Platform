import { useParams, Link } from 'wouter';
import { useGetFpeForwardPlan, useGetFpeProject } from '@/lib/api';
import { PageHeader } from '@/components/fpe/shell';
import { MetricTile, SectionLabel } from '@/components/fpe/metric-tile';
import { CardGridSkeleton, FpeEmptyState, FpeErrorState } from '@/components/fpe/states';
import { CriticalBadge } from '@/components/fpe/badges';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CalendarClock, FileOutput, Dices, Activity } from 'lucide-react';
import { formatDate, HEALTH_HSL } from '@/lib/fpe-format';

type Milestone = {
  activityId: string;
  name: string;
  subproject?: string | null;
  baselineDate?: string | null;
  p10Date?: string | null;
  p50Date?: string | null;
  p80Date?: string | null;
  p90Date?: string | null;
  floatDays?: number | null;
  isCritical: boolean;
  riskLevel?: string | null;
};

type GanttBand = {
  subproject: string;
  p10Finish?: string | null;
  p50Finish?: string | null;
  p80Finish?: string | null;
  activityCount: number;
  healthStatus: 'green' | 'yellow' | 'red';
  criticalCount: number;
};

export default function ForwardPlan() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);
  const { data: project } = useGetFpeProject(projectId);
  const { data, isLoading, isError, refetch } = useGetFpeForwardPlan(projectId);

  const milestones: Milestone[] = (data?.milestones as Milestone[]) ?? [];
  const ganttBands: GanttBand[] = (data?.ganttBands as GanttBand[]) ?? [];

  return (
    <div className="flex-1 overflow-y-auto pb-16">
      <PageHeader
        eyebrow={project?.name ?? `Project #${projectId}`}
        title="Forward Plan"
        description="Probabilistic milestone fan and recommended contract finish date."
        actions={
          <div className="flex items-center gap-2">
            <Link href={`/projects/${projectId}/simulation`}>
              <Button variant="outline" size="sm"><Dices className="h-4 w-4" /> Re-Simulate</Button>
            </Link>
            <Link href={`/projects/${projectId}/export`}>
              <Button size="sm"><FileOutput className="h-4 w-4" /> Export</Button>
            </Link>
          </div>
        }
      />

      <div className="space-y-8 px-4 py-6 md:px-8">
        {isError && <FpeErrorState testId="error-forward-plan" onRetry={() => refetch()} />}
        {isLoading && <CardGridSkeleton count={3} />}

        {!isError && !isLoading && data && (
          <>
            {/* Recommended finish */}
            {data.recommendedFinishDate && (
              <div className="rounded-lg border border-card-border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="font-mono text-[11px] font-bold uppercase tracking-widest text-primary">Recommended Contract Date (P80)</div>
                    <div className="mt-2 text-3xl font-bold tracking-tight text-foreground" data-testid="recommended-date">
                      {formatDate(data.recommendedFinishDate as string)}
                    </div>
                  </div>
                  <div className="max-w-md text-sm text-muted-foreground" data-testid="confidence-statement">
                    {data.confidenceStatement as string}
                  </div>
                </div>
              </div>
            )}

            {/* Subproject Gantt bands */}
            {ganttBands.length > 0 && (
              <div>
                <SectionLabel className="mb-3">Subproject Schedule Bands</SectionLabel>
                <div className="overflow-hidden rounded-lg border border-card-border bg-card">
                  {ganttBands.map((band, i) => (
                    <div
                      key={band.subproject}
                      className={`flex flex-wrap items-center gap-4 px-4 py-3 ${i !== ganttBands.length - 1 ? 'border-b border-border' : ''}`}
                      data-testid={`band-${band.subproject}`}
                    >
                      <div className="w-40 shrink-0">
                        <div className="truncate text-sm font-semibold text-foreground">{band.subproject}</div>
                        <div className="text-xs text-muted-foreground">{band.activityCount} acts · {band.criticalCount} critical</div>
                      </div>
                      <div className="flex flex-1 flex-wrap gap-3">
                        {[
                          { label: 'P10', date: band.p10Finish, accent: HEALTH_HSL.green },
                          { label: 'P50', date: band.p50Finish, accent: '191 75% 48%' },
                          { label: 'P80', date: band.p80Finish, accent: HEALTH_HSL.yellow },
                        ].map(({ label, date, accent }) => (
                          <div key={label} className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] font-bold" style={{ color: `hsl(${accent})` }}>{label}</span>
                            <span className="font-mono text-xs text-foreground">{formatDate(date)}</span>
                          </div>
                        ))}
                      </div>
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white"
                        style={{ backgroundColor: `hsl(${HEALTH_HSL[band.healthStatus]})` }}
                      >
                        {band.healthStatus === 'green' ? 'On Track' : band.healthStatus === 'yellow' ? 'At Risk' : 'Critical'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Milestone table */}
            <div>
              <SectionLabel className="mb-3">Key Milestones ({milestones.length})</SectionLabel>
              {milestones.length === 0 ? (
                <FpeEmptyState
                  icon={Activity}
                  title="No milestone data"
                  description="Run the Monte Carlo simulation to generate probabilistic forward plan dates."
                  actionLabel="Run Simulation"
                  testId="empty-milestones"
                />
              ) : (
                <div className="overflow-x-auto rounded-lg border border-card-border bg-card">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                        <th className="px-3 py-2.5 font-semibold">Milestone</th>
                        <th className="px-3 py-2.5 font-semibold">Subproject</th>
                        <th className="px-3 py-2.5 font-semibold">Baseline</th>
                        <th className="px-3 py-2.5 font-semibold" style={{ color: `hsl(${HEALTH_HSL.green})` }}>P10</th>
                        <th className="px-3 py-2.5 font-semibold" style={{ color: 'hsl(191 75% 48%)' }}>P50</th>
                        <th className="px-3 py-2.5 font-semibold" style={{ color: `hsl(${HEALTH_HSL.yellow})` }}>P80</th>
                        <th className="px-3 py-2.5 font-semibold" style={{ color: `hsl(${HEALTH_HSL.red})` }}>P90</th>
                        <th className="px-3 py-2.5 font-semibold text-right">Float</th>
                      </tr>
                    </thead>
                    <tbody>
                      {milestones.map((m) => (
                        <tr key={m.activityId} className="border-b border-border last:border-0 hover:bg-muted/30" data-testid={`row-milestone-${m.activityId}`}>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-1.5">
                              {m.isCritical && <CriticalBadge />}
                              <div>
                                <div className="truncate max-w-[180px] font-medium text-foreground">{m.name}</div>
                                <div className="font-mono text-[10px] text-muted-foreground">{m.activityId}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-xs text-muted-foreground">{m.subproject ?? '—'}</td>
                          <td className="px-3 py-2.5 font-mono text-xs">{formatDate(m.baselineDate)}</td>
                          <td className="px-3 py-2.5 font-mono text-xs">{formatDate(m.p10Date)}</td>
                          <td className="px-3 py-2.5 font-mono text-xs">{formatDate(m.p50Date)}</td>
                          <td className="px-3 py-2.5 font-mono text-xs">{formatDate(m.p80Date)}</td>
                          <td className="px-3 py-2.5 font-mono text-xs">{formatDate(m.p90Date)}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-xs"
                            style={{ color: (m.floatDays ?? 0) < 0 ? `hsl(${HEALTH_HSL.red})` : undefined }}>
                            {m.floatDays != null ? `${m.floatDays}d` : '—'}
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
