import { useState, useMemo } from 'react';
import { useParams, Link } from 'wouter';
import {
  useListFpeActivities,
  useUpdateFpeActivity,
  useGetFpeProject,
} from '@/lib/api';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/fpe/shell';
import { SectionLabel } from '@/components/fpe/metric-tile';
import { TableSkeleton, FpeEmptyState, FpeErrorState } from '@/components/fpe/states';
import { RiskBadge, CriticalMarker } from '@/components/fpe/badges';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { Search, ListChecks, SlidersHorizontal, Loader2, Cpu } from 'lucide-react';
import {
  formatDate, formatDays, formatCurrency, formatPercent, formatIndex,
  HEALTH_HSL, indexTone, toneHsl,
} from '@/lib/fpe-format';

type Activity = {
  id: number;
  activityId: string;
  activityName: string;
  wbsCode?: string | null;
  subproject?: string | null;
  plannedStart?: string | null;
  plannedFinish?: string | null;
  originalDuration?: number | null;
  remainingDuration?: number | null;
  percentComplete?: number | null;
  budgetedCost?: number | null;
  earnedValue?: number | null;
  actualCost?: number | null;
  optimisticDuration?: number | null;
  mostLikelyDuration?: number | null;
  pessimisticDuration?: number | null;
  riskLevel?: string | null;
  totalFloat?: number | null;
  isCritical: boolean;
  dataSource?: string | null;
  piNodeId?: string | null;
};

function HarvestedBadge({ piNodeId }: { piNodeId?: string | null }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-[hsl(150_52%_45%/0.4)] bg-[hsl(150_52%_45%/0.12)] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[hsl(150_52%_50%)]"
      title={piNodeId ? `Harvested by ${piNodeId}` : 'Harvested by Pi sensor'}
    >
      <Cpu className="h-2.5 w-2.5 shrink-0" />
      Harvested
    </span>
  );
}

export default function ActivityRegister() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);
  const [search, setSearch] = useState('');
  const [critFilter, setCritFilter] = useState('all');
  const [riskFilter, setRiskFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [editAct, setEditAct] = useState<Activity | null>(null);
  const [pertO, setPertO] = useState('');
  const [pertM, setPertM] = useState('');
  const [pertP, setPertP] = useState('');
  const [riskLevel, setRiskLevel] = useState('');
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: project } = useGetFpeProject(projectId);
  const { data, isLoading, isError, refetch } = useListFpeActivities(projectId, {});
  const updateAct = useUpdateFpeActivity();

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return (data as Activity[]).filter((a) => {
      if (q && !a.activityId.toLowerCase().includes(q) && !a.activityName.toLowerCase().includes(q) && !((a.subproject ?? '').toLowerCase().includes(q))) return false;
      if (critFilter === 'critical' && !a.isCritical) return false;
      if (critFilter === 'non-critical' && a.isCritical) return false;
      if (riskFilter !== 'all' && a.riskLevel !== riskFilter) return false;
      if (sourceFilter === 'harvested' && a.dataSource !== 'harvested') return false;
      if (sourceFilter === 'manual' && a.dataSource === 'harvested') return false;
      return true;
    });
  }, [data, search, critFilter, riskFilter, sourceFilter]);

  function openEdit(act: Activity) {
    setEditAct(act);
    setPertO(String(act.optimisticDuration ?? act.originalDuration ?? ''));
    setPertM(String(act.mostLikelyDuration ?? act.originalDuration ?? ''));
    setPertP(String(act.pessimisticDuration ?? act.originalDuration ?? ''));
    setRiskLevel(act.riskLevel ?? '');
  }

  function saveEdit() {
    if (!editAct) return;
    updateAct.mutate(
      {
        id: projectId,
        actId: editAct.id,
        data: {
          optimisticDuration: pertO ? Number(pertO) : undefined,
          mostLikelyDuration: pertM ? Number(pertM) : undefined,
          pessimisticDuration: pertP ? Number(pertP) : undefined,
          riskLevel: riskLevel || undefined,
        },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries();
          toast({ title: 'Activity updated' });
          setEditAct(null);
        },
        onError: () => toast({ title: 'Update failed', variant: 'destructive' }),
      },
    );
  }

  const cpi = useMemo(() => {
    if (!data) return null;
    const d = data as Activity[];
    const ev = d.reduce((s, a) => s + (a.earnedValue ?? 0), 0);
    const ac = d.reduce((s, a) => s + (a.actualCost ?? 0), 0);
    return ac > 0 ? ev / ac : null;
  }, [data]);

  return (
    <div className="flex-1 overflow-y-auto pb-16">
      <PageHeader
        eyebrow={project?.name ?? `Project #${projectId}`}
        title="Activity Register"
        description={`${(data as Activity[] | undefined)?.length ?? 0} activities · Edit PERT three-point estimates to refine Monte Carlo confidence bounds.`}
        actions={
          <Link href={`/projects/${projectId}/simulation`}>
            <Button variant="outline" size="sm" data-testid="button-go-simulate">
              Run Simulation
            </Button>
          </Link>
        }
      />

      <div className="space-y-4 px-4 py-6 md:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search activities…" className="pl-9" data-testid="input-search-activities" />
          </div>
          <Select value={critFilter} onValueChange={setCritFilter}>
            <SelectTrigger className="w-40" data-testid="select-crit-filter">
              <SlidersHorizontal className="h-3.5 w-3.5 text-muted-foreground" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Activities</SelectItem>
              <SelectItem value="critical">Critical Only</SelectItem>
              <SelectItem value="non-critical">Non-Critical</SelectItem>
            </SelectContent>
          </Select>
          <Select value={riskFilter} onValueChange={setRiskFilter}>
            <SelectTrigger className="w-36" data-testid="select-risk-filter">
              <SelectValue placeholder="Risk" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Risk</SelectItem>
              <SelectItem value="low">Low</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="critical">Critical</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sourceFilter} onValueChange={setSourceFilter}>
            <SelectTrigger className="w-36" data-testid="select-source-filter">
              <SelectValue placeholder="Source" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Sources</SelectItem>
              <SelectItem value="harvested">Pi Harvested</SelectItem>
              <SelectItem value="manual">Manual Only</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {isError && <FpeErrorState testId="error-activities" onRetry={() => refetch()} />}
        {isLoading && <TableSkeleton rows={8} cols={9} />}

        {!isError && !isLoading && filtered.length === 0 && (
          <FpeEmptyState icon={ListChecks} title="No activities match" description="Adjust search or filters, or import a schedule file from the Projects list." testId="empty-activities" />
        )}

        {!isError && !isLoading && filtered.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-card-border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-3 py-2.5 font-semibold">ID</th>
                  <th className="px-3 py-2.5 font-semibold">Activity</th>
                  <th className="px-3 py-2.5 font-semibold">Subproject</th>
                  <th className="px-3 py-2.5 font-semibold">Finish</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Dur (d)</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Float</th>
                  <th className="px-3 py-2.5 font-semibold text-right">%</th>
                  <th className="px-3 py-2.5 font-semibold">PERT O/M/P</th>
                  <th className="px-3 py-2.5 font-semibold">Risk</th>
                  <th className="px-3 py-2.5 font-semibold"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => {
                  const floatBad = (a.totalFloat ?? 0) < 0;
                  return (
                    <tr key={a.id} className="border-b border-border last:border-0 hover:bg-muted/30" data-testid={`row-act-${a.id}`}>
                      <td className="px-3 py-2.5 font-mono text-xs text-muted-foreground">{a.activityId}</td>
                      <td className="px-3 py-2.5 max-w-[260px]">
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5">
                            {a.isCritical && <CriticalMarker isCritical={true} />}
                            <span className="truncate font-medium text-foreground">{a.activityName}</span>
                          </div>
                          {a.dataSource === 'harvested' && (
                            <HarvestedBadge piNodeId={a.piNodeId} />
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-muted-foreground">{a.subproject ?? '—'}</td>
                      <td className="px-3 py-2.5 font-mono text-xs">{formatDate(a.plannedFinish)}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{a.originalDuration ?? '—'}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums" style={{ color: floatBad ? `hsl(${HEALTH_HSL.red})` : undefined }}>
                        {a.totalFloat != null ? a.totalFloat : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatPercent(a.percentComplete)}</td>
                      <td className="px-3 py-2.5 font-mono text-xs text-muted-foreground tabular-nums">
                        {a.optimisticDuration != null ? `${a.optimisticDuration} / ${a.mostLikelyDuration} / ${a.pessimisticDuration}` : '—'}
                      </td>
                      <td className="px-3 py-2.5"><RiskBadge level={a.riskLevel} /></td>
                      <td className="px-3 py-2.5">
                        <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" onClick={() => openEdit(a)} data-testid={`button-edit-act-${a.id}`}>Edit</Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit dialog */}
      <Dialog open={!!editAct} onOpenChange={(open) => { if (!open) setEditAct(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit PERT Estimates — {editAct?.activityId}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">{editAct?.activityName}</p>
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: 'Optimistic (O)', val: pertO, set: setPertO, id: 'pert-o' },
                { label: 'Most Likely (M)', val: pertM, set: setPertM, id: 'pert-m' },
                { label: 'Pessimistic (P)', val: pertP, set: setPertP, id: 'pert-p' },
              ].map(({ label, val, set, id }) => (
                <div key={id} className="space-y-1.5">
                  <Label htmlFor={id} className="text-xs">{label}</Label>
                  <Input id={id} type="number" value={val} onChange={(e) => set(e.target.value)} placeholder="days" data-testid={`input-${id}`} />
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              <Label>Risk Level</Label>
              <Select value={riskLevel} onValueChange={setRiskLevel}>
                <SelectTrigger data-testid="select-risk-level"><SelectValue placeholder="Unrated" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">Unrated</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="critical">Critical</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditAct(null)}>Cancel</Button>
            <Button onClick={saveEdit} disabled={updateAct.isPending} data-testid="button-save-edit">
              {updateAct.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
