/**
 * Action Queue — Live Mission-Control Board
 *
 * Synthesises live data from all FPE sub-systems into a single prioritised
 * list of actions that need human attention, each with a one-click resolution.
 *
 * Data sources (all live API):
 *   • GET /fpe/projects/:id/variance        — SPI / CPI / EAC alerts
 *   • GET /fpe/projects/:id/simulation      — age / uncertainty flags
 *   • GET /fpe/projects/:id/activities      — data quality / float / risk
 *   • GET /fpe/projects/:id/forward-plan    — milestone slippage
 *   • GET /fpe/projects/:id/spend-forensics — cost anomaly state
 */

import { useMemo } from 'react';
import { useParams, Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/fpe/shell';
import { SectionLabel } from '@/components/fpe/metric-tile';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import {
  useGetFpeProject,
  useGetFpeVariance,
  useGetFpeSimulation,
  useListFpeActivities,
  useGetFpeForwardPlan,
  useGetFpeForensics,
  deriveActionItems,
  type FpeActionItem,
  type ActionSeverity,
} from '@/lib/api';
import {
  AlertTriangle, CheckCircle2, Info, RefreshCw, Loader2,
  TrendingDown, Dices, ListChecks, Flag, DollarSign, CalendarClock,
  ArrowRight, Search, Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// ── Severity config ───────────────────────────────────────────────────────────

const SEV: Record<ActionSeverity, {
  label: string;
  stripe: string;
  badge: string;
  Icon: React.ComponentType<any>;
}> = {
  critical: {
    label: 'CRITICAL',
    stripe: 'bg-red-500',
    badge: 'bg-red-500/10 border-red-500/40 text-red-400',
    Icon: AlertTriangle,
  },
  warning: {
    label: 'WARNING',
    stripe: 'bg-amber-400',
    badge: 'bg-amber-400/10 border-amber-400/40 text-amber-400',
    Icon: AlertTriangle,
  },
  info: {
    label: 'INFO',
    stripe: 'bg-blue-400',
    badge: 'bg-blue-400/10 border-blue-400/40 text-blue-400',
    Icon: Info,
  },
};

const CAT_ICON: Record<string, React.ComponentType<any>> = {
  schedule:   CalendarClock,
  cost:       DollarSign,
  simulation: Dices,
  data:       ListChecks,
  milestone:  Flag,
  forensics:  Search,
};

// ── Action Card ───────────────────────────────────────────────────────────────

function ActionCard({ item }: { item: FpeActionItem }) {
  const s = SEV[item.severity];
  const CatIcon = CAT_ICON[item.category] ?? Info;

  return (
    <div className="relative flex overflow-hidden rounded-lg border border-card-border bg-card hover-elevate transition-shadow">
      {/* severity stripe */}
      <div className={cn('w-1 shrink-0', s.stripe)} />

      <div className="flex flex-1 items-start gap-4 p-4">
        <div className="mt-0.5 shrink-0">
          <CatIcon className="h-5 w-5 text-muted-foreground/70" />
        </div>

        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn('text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border', s.badge)}>
              {s.label}
            </span>
            <span className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-wider">
              {item.category} · {item.source}
            </span>
            {item.metric && (
              <span className="ml-auto font-mono text-xs font-bold text-foreground">{item.metric}</span>
            )}
          </div>
          <div className="text-sm font-semibold text-foreground">{item.title}</div>
          <p className="text-xs text-muted-foreground leading-relaxed">{item.description}</p>
        </div>

        <div className="shrink-0 pl-2">
          {item.resolveHref && (
            <Link href={item.resolveHref}>
              <Button size="sm" variant={item.severity === 'critical' ? 'default' : 'outline'} className="gap-1.5 whitespace-nowrap">
                {item.resolveLabel}
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

// ── All-Clear state ───────────────────────────────────────────────────────────

function AllClear({ projectId }: { projectId: number }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-20 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-[hsl(150_52%_45%)] bg-[hsl(150_52%_45%/0.1)]">
        <CheckCircle2 className="h-8 w-8 text-[hsl(150_52%_45%)]" />
      </div>
      <div>
        <div className="text-xl font-bold text-foreground">All clear</div>
        <p className="mt-1 text-sm text-muted-foreground max-w-xs">
          No actions flagged. The project schedule, cost, and data quality are within normal operating parameters.
        </p>
      </div>
      <Link href={`/projects/${projectId}/simulation`}>
        <Button variant="outline" size="sm">
          <Dices className="h-4 w-4" /> Run Simulation to Verify
        </Button>
      </Link>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function ActionQueue() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: project } = useGetFpeProject(projectId);
  const { data: variance, isLoading: varLoading } = useGetFpeVariance(projectId);
  const { data: simulation, isLoading: simLoading } = useGetFpeSimulation(projectId);
  const { data: activities = [], isLoading: actLoading } = useListFpeActivities(projectId);
  const { data: forwardPlan, isLoading: fpLoading } = useGetFpeForwardPlan(projectId);
  const { data: forensics, isLoading: forensicsLoading } = useGetFpeForensics(projectId);

  const isLoading = varLoading || simLoading || actLoading || fpLoading || forensicsLoading;

  const actions = useMemo(
    () =>
      !isLoading
        ? deriveActionItems({ variance, simulation, activities, forwardPlan, forensics: forensics ?? null, projectId })
        : [],
    [isLoading, variance, simulation, activities, forwardPlan, forensics, projectId]
  );

  const criticalCount = actions.filter(a => a.severity === 'critical').length;
  const warningCount  = actions.filter(a => a.severity === 'warning').length;
  const infoCount     = actions.filter(a => a.severity === 'info').length;

  function refreshAll() {
    queryClient.invalidateQueries();
    toast({ title: 'Refreshing all live data…' });
  }

  return (
    <div className="flex-1 overflow-y-auto pb-16">
      <PageHeader
        eyebrow={project?.name ?? `Project #${projectId}`}
        title="Action Queue"
        description="Live mission-control board — all flagged conditions across schedule, cost, simulation, and spend forensics in one place."
        actions={
          <div className="flex items-center gap-2">
            {!isLoading && actions.length > 0 && (
              <div className="flex items-center gap-2 text-xs font-mono">
                {criticalCount > 0 && (
                  <span className="bg-red-500/10 border border-red-500/40 text-red-400 px-2 py-0.5 rounded-full font-bold">
                    {criticalCount} critical
                  </span>
                )}
                {warningCount > 0 && (
                  <span className="bg-amber-400/10 border border-amber-400/40 text-amber-400 px-2 py-0.5 rounded-full font-bold">
                    {warningCount} warning
                  </span>
                )}
                {infoCount > 0 && (
                  <span className="bg-blue-400/10 border border-blue-400/40 text-blue-400 px-2 py-0.5 rounded-full font-bold">
                    {infoCount} info
                  </span>
                )}
              </div>
            )}
            <Button variant="outline" size="sm" onClick={refreshAll} disabled={isLoading}>
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Refresh All
            </Button>
          </div>
        }
      />

      <div className="space-y-6 px-4 py-6 md:px-8">

        {/* Loading skeleton */}
        {isLoading && (
          <div className="space-y-3">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-24 animate-pulse rounded-lg bg-muted/30 border border-card-border" />
            ))}
          </div>
        )}

        {/* Actions */}
        {!isLoading && actions.length === 0 && <AllClear projectId={projectId} />}

        {!isLoading && actions.length > 0 && (
          <>
            {/* Critical */}
            {criticalCount > 0 && (
              <div>
                <SectionLabel className="mb-3 flex items-center gap-2 text-red-400">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Critical — Immediate Action Required
                </SectionLabel>
                <div className="space-y-2">
                  {actions.filter(a => a.severity === 'critical').map(a => (
                    <ActionCard key={a.id} item={a} />
                  ))}
                </div>
              </div>
            )}

            {/* Warning */}
            {warningCount > 0 && (
              <div>
                <SectionLabel className="mb-3 flex items-center gap-2 text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Warnings — Action Recommended
                </SectionLabel>
                <div className="space-y-2">
                  {actions.filter(a => a.severity === 'warning').map(a => (
                    <ActionCard key={a.id} item={a} />
                  ))}
                </div>
              </div>
            )}

            {/* Info */}
            {infoCount > 0 && (
              <div>
                <SectionLabel className="mb-3 flex items-center gap-2 text-blue-400">
                  <Info className="h-3.5 w-3.5" />
                  Informational
                </SectionLabel>
                <div className="space-y-2">
                  {actions.filter(a => a.severity === 'info').map(a => (
                    <ActionCard key={a.id} item={a} />
                  ))}
                </div>
              </div>
            )}

            {/* Summary footer */}
            <div className="rounded-lg border border-card-border bg-muted/20 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-muted-foreground font-mono">
                {actions.length} action{actions.length !== 1 ? 's' : ''} across {new Set(actions.map(a => a.category)).size} domains ·
                Live from {' '}
                <span className="text-foreground font-bold">EVM · Monte Carlo · Activities · Forward Plan · Forensics · SACL</span>
              </div>
              <div className="flex gap-2">
                <Link href={`/projects/${projectId}/simulation`}>
                  <Button size="sm" variant="outline">
                    <Dices className="h-3.5 w-3.5" /> Run Simulation
                  </Button>
                </Link>
                <Link href={`/projects/${projectId}/spend-forensics`}>
                  <Button size="sm" variant="outline">
                    <Zap className="h-3.5 w-3.5" /> Run CDP
                  </Button>
                </Link>
              </div>
            </div>
          </>
        )}

      </div>
    </div>
  );
}
