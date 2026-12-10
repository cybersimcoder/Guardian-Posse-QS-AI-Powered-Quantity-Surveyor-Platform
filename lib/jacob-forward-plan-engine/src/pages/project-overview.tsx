import { Link, useParams } from 'wouter';
import { useGetFpeProject, useGetFpeBusinessOps } from '@/lib/api';
import { PageHeader } from '@/components/fpe/shell';
import { MetricTile, SectionLabel } from '@/components/fpe/metric-tile';
import { CardGridSkeleton, FpeErrorState } from '@/components/fpe/states';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  ListChecks, TrendingUp, Network, Dices, CalendarClock, FileOutput,
  FolderKanban, ChevronRight, AlertTriangle, CheckCircle2, Zap, BarChart3,
} from 'lucide-react';
import { formatDate, formatCurrency, projectStatusLabel } from '@/lib/fpe-format';

const SECTION_LINKS = [
  { key: 'activities', label: 'Activity Register', desc: 'Browse, filter, and edit PERT three-point estimates.', icon: ListChecks, suffix: '/activities', accent: '191 75% 48%' },
  { key: 'variance', label: 'Variance Analysis', desc: 'SV/CV/SPI/CPI by subproject — EVM heat-map + pattern intelligence.', icon: TrendingUp, suffix: '/variance', accent: '265 55% 66%' },
  { key: 'interrelations', label: 'Interrelation Graph', desc: 'Predecessor/successor network and critical-path topology.', icon: Network, suffix: '/interrelations', accent: '38 95% 56%' },
  { key: 'simulation', label: 'Monte Carlo Simulation', desc: 'PERT Beta 10 k-run P10/P50/P80/P90 probabilistic finish.', icon: Dices, suffix: '/simulation', accent: '24 90% 58%' },
  { key: 'ai-governer', label: 'AI Governer', desc: 'DOE-STD-7101 · ANSI/EIA-748 governance scan with SPIH context.', icon: BarChart3, suffix: '/ai-governer', accent: '191 75% 48%' },
  { key: 'forward-plan', label: 'Forward Plan', desc: 'Milestone fan chart and recommended contract date.', icon: CalendarClock, suffix: '/forward-plan', accent: '150 52% 45%' },
  { key: 'export', label: 'Export Center', desc: 'P6 XER/XML, Cobra CSV/XML, Excel, BOPH-CR weekly report.', icon: FileOutput, suffix: '/export', accent: '220 60% 62%' },
];

function BopSignalRow({ bop }: { bop: any }) {
  const milestoneCount: number = bop?.bopm?.count ?? 0;
  const varianceTriggered: boolean = bop?.bopv?.triggered ?? false;
  const budgetTriggered: boolean = bop?.bopb?.triggered ?? false;
  const receipt: string = bop?.boph?.receipt ?? '';
  const eacDivPct: number = bop?.bopb?.divergencePct ?? 0;

  return (
    <div className="rounded-lg border border-card-border bg-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <SectionLabel>Business Operations Signals — BOPH</SectionLabel>
        {receipt && (
          <span className="font-mono text-[10px] text-cyan-400 border border-cyan-500/20 bg-cyan-500/10 rounded px-2 py-0.5">
            {receipt}
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {/* BOPM */}
        <div className="flex flex-col gap-1 rounded-md border border-border/40 bg-muted/20 px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className={`h-3.5 w-3.5 ${milestoneCount > 0 ? 'text-emerald-400' : 'text-muted-foreground'}`} />
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">BOPM</span>
          </div>
          <div className="font-mono text-xl font-black text-foreground">{milestoneCount}</div>
          <div className="font-mono text-[10px] text-muted-foreground">billing triggers</div>
          {milestoneCount > 0 && (
            <span className="mt-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0 font-mono text-[9px] text-emerald-400 self-start">INVOICE READY</span>
          )}
        </div>

        {/* BOPV */}
        <div className={`flex flex-col gap-1 rounded-md border px-3 py-2.5 ${varianceTriggered ? 'border-amber-500/30 bg-amber-500/5' : 'border-border/40 bg-muted/20'}`}>
          <div className="flex items-center gap-1.5">
            <AlertTriangle className={`h-3.5 w-3.5 ${varianceTriggered ? 'text-amber-400' : 'text-muted-foreground'}`} />
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">BOPV</span>
          </div>
          <div className="font-mono text-xl font-black text-foreground">{bop?.bopv?.triggers?.length ?? 0}</div>
          <div className="font-mono text-[10px] text-muted-foreground">variance actions</div>
          {varianceTriggered && (
            <span className="mt-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 px-1.5 py-0 font-mono text-[9px] text-amber-400 self-start">ACTION REQUIRED</span>
          )}
        </div>

        {/* BOPB */}
        <div className={`flex flex-col gap-1 rounded-md border px-3 py-2.5 ${budgetTriggered ? 'border-red-500/30 bg-red-500/5' : 'border-border/40 bg-muted/20'}`}>
          <div className="flex items-center gap-1.5">
            <BarChart3 className={`h-3.5 w-3.5 ${budgetTriggered ? 'text-red-400' : 'text-muted-foreground'}`} />
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">BOPB</span>
          </div>
          <div className="font-mono text-xl font-black text-foreground">
            {eacDivPct >= 0 ? '+' : ''}{eacDivPct}%
          </div>
          <div className="font-mono text-[10px] text-muted-foreground">EAC vs BAC</div>
          {budgetTriggered && (
            <span className="mt-0.5 rounded-full bg-red-500/10 border border-red-500/20 px-1.5 py-0 font-mono text-[9px] text-red-400 self-start">REFORECAST</span>
          )}
        </div>

        {/* BOPH summary */}
        <div className="flex flex-col gap-1 rounded-md border border-border/40 bg-muted/20 px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <Zap className="h-3.5 w-3.5 text-primary" />
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">BOPH</span>
          </div>
          <div className="font-mono text-[10px] text-foreground leading-relaxed mt-1">
            {bop?.boph?.actionsRequired?.[0] ?? 'Computing…'}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ProjectOverview() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);
  const { data, isLoading, isError, refetch } = useGetFpeProject(projectId);
  const { data: bop } = useGetFpeBusinessOps(projectId);

  return (
    <div className="flex-1 overflow-y-auto pb-16">
      <PageHeader
        eyebrow="Project"
        title={isLoading ? 'Loading…' : (data?.name ?? 'Unknown Project')}
        description={data?.description ?? undefined}
        actions={
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono text-[10px] uppercase">
              {projectStatusLabel(data?.status)}
            </Badge>
            <Link href="/projects">
              <Button variant="ghost" size="sm">
                <FolderKanban className="h-4 w-4" />
                All Projects
              </Button>
            </Link>
          </div>
        }
      />

      <div className="space-y-8 px-4 py-6 md:px-8">
        {isError && <FpeErrorState testId="error-project-overview" onRetry={() => refetch()} />}
        {isLoading && <CardGridSkeleton count={3} />}

        {!isError && !isLoading && data && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MetricTile
                label="Activities"
                value={data.totalActivities.toLocaleString()}
                sublabel="in register"
                icon={ListChecks}
                accent="191 75% 48%"
                testId="tile-activity-count"
              />
              <MetricTile
                label="Subprojects"
                value={String((data.subprojects as string[]).length)}
                sublabel={(data.subprojects as string[]).slice(0, 1).join(', ') || 'none'}
                icon={Network}
                accent="265 55% 66%"
                testId="tile-subproject-count"
              />
              <MetricTile
                label="Data Date"
                value={formatDate(data.dataDate)}
                sublabel="schedule cutoff"
                icon={CalendarClock}
                accent="38 95% 56%"
                testId="tile-data-date"
              />
              <MetricTile
                label="Simulation"
                value={data.hasSimulation ? 'Run' : 'Pending'}
                sublabel={data.hasSimulation ? 'P10–P90 available' : 'no simulation yet'}
                icon={Dices}
                accent={data.hasSimulation ? '150 52% 45%' : '220 15% 55%'}
                testId="tile-simulation-status"
              />
            </div>

            {/* Business Operations Signals */}
            {bop && <BopSignalRow bop={bop} />}

            <div>
              <SectionLabel className="mb-3">Controls Modules</SectionLabel>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {SECTION_LINKS.map((s) => {
                  const Icon = s.icon;
                  return (
                    <Link key={s.key} href={`/projects/${projectId}${s.suffix}`}>
                      <div
                        className="group flex cursor-pointer flex-col gap-3 rounded-lg border border-card-border bg-card p-4 hover-elevate"
                        data-testid={`card-module-${s.key}`}
                      >
                        <div className="flex items-center justify-between">
                          <div
                            className="flex h-9 w-9 items-center justify-center rounded-md border"
                            style={{
                              borderColor: `hsl(${s.accent} / 0.3)`,
                              backgroundColor: `hsl(${s.accent} / 0.12)`,
                            }}
                          >
                            <Icon className="h-4 w-4" style={{ color: `hsl(${s.accent})` }} />
                          </div>
                          <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                        </div>
                        <div>
                          <div className="font-semibold text-foreground">{s.label}</div>
                          <div className="mt-0.5 text-xs text-muted-foreground">{s.desc}</div>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>

            {(data.subprojects as string[]).length > 0 && (
              <div>
                <SectionLabel className="mb-3">Subprojects</SectionLabel>
                <div className="flex flex-wrap gap-2">
                  {(data.subprojects as string[]).map((sp) => (
                    <Badge key={sp} variant="secondary" className="font-mono text-xs" data-testid={`badge-subproject-${sp}`}>
                      {sp}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
