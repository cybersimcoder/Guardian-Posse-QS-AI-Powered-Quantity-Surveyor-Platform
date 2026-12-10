import { useMemo, useState } from 'react';
import { Link, useParams } from 'wouter';
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  FileKey2,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  ScanSearch,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { PageHeader } from '@/components/fpe/shell';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  type FpeHarvestDemoAction,
  type FpeHarvestDemoActionName,
  getFpeHarvestDemoStatusQueryKey,
  useDecideFpeHarvestDemoAction,
  useGetFpeHarvestDemoStatus,
  useRequestFpeHarvestDemoAction,
} from '@/lib/api';
import { useQueryClient } from '@tanstack/react-query';

const ACTION_ICONS: Record<FpeHarvestDemoActionName, React.ElementType> = {
  start_collection: Play,
  pause_collection: Pause,
  request_sanitized_snapshot: FileKey2,
  run_governance_analysis: ScanSearch,
};

const ACTION_HELP: Record<FpeHarvestDemoActionName, string> = {
  start_collection: 'Simulated collection state only. No command is sent to a Pi.',
  pause_collection: 'Simulated pause state only. No command is sent to a Pi.',
  request_sanitized_snapshot: 'Creates only a deliberately minimized advisory evidence context after approval.',
  run_governance_analysis: 'Authorizes advisory review of an approved sanitized snapshot; it cannot mutate project controls.',
};

function actionLabel(action: string) {
  return action.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function Receipt({ value }: { value: string | null }) {
  if (!value) return <span className="font-mono text-[10px] text-muted-foreground">Awaiting receipt</span>;
  return <code className="block max-w-full break-all font-mono text-[10px] text-primary/85">{value}</code>;
}

function StatusBadge({ status }: { status: string }) {
  const style = status === 'approved' || status === 'simulated_collecting'
    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
    : status === 'pending'
      ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
      : status === 'denied' || status === 'expired'
        ? 'border-red-500/40 bg-red-500/10 text-red-300'
        : 'border-border bg-muted/40 text-muted-foreground';
  return <span className={cn('rounded border px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-wider', style)}>{status.replaceAll('_', ' ')}</span>;
}

function DecisionPanel({
  item,
  onDecide,
  pending,
}: {
  item: FpeHarvestDemoAction;
  onDecide: (decision: 'approved' | 'denied', reason: string) => void;
  pending: boolean;
}) {
  const [reason, setReason] = useState('');
  if (item.status !== 'pending') return null;
  return (
    <div className="mt-3 rounded border border-amber-500/20 bg-amber-500/5 p-3">
      <p className="mb-2 font-mono text-[10px] text-amber-200">Human decision record required — authenticated administrator only</p>
      <input
        aria-label={`Decision reason for ${item.id}`}
        className="w-full rounded border border-border bg-background px-2 py-1.5 text-xs outline-none focus:border-primary"
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        placeholder="Decision reason (required)"
      />
      <div className="mt-2 flex gap-2">
        <Button size="sm" disabled={pending || !reason.trim()} onClick={() => onDecide('approved', reason)} className="gap-1.5 font-mono text-xs">
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />} Approve
        </Button>
        <Button size="sm" variant="outline" disabled={pending || !reason.trim()} onClick={() => onDecide('denied', reason)} className="gap-1.5 font-mono text-xs">
          <XCircle className="h-3.5 w-3.5" /> Deny
        </Button>
      </div>
    </div>
  );
}

export default function HarvestDemo() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);
  const queryClient = useQueryClient();
  const status = useGetFpeHarvestDemoStatus(projectId);
  const requestAction = useRequestFpeHarvestDemoAction();
  const decideAction = useDecideFpeHarvestDemoAction();
  const [nodeId, setNodeId] = useState('FPE-HARVEST-DEMO-01');
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const allowed = status.data?.controls.allowedActions ?? [];
  const pendingActions = useMemo(() => status.data?.actions.filter((item) => item.status === 'pending') ?? [], [status.data?.actions]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: getFpeHarvestDemoStatusQueryKey(projectId) });
  const submit = async (action: FpeHarvestDemoActionName) => {
    setFeedback(null);
    try {
      const result = await requestAction.mutateAsync({ projectId, nodeId: nodeId.trim(), action, reason: reason.trim() });
      setReason('');
      setFeedback(`${actionLabel(action)} queued as approval record #${result.action.id}. ${result.note}`);
      await refresh();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Unable to queue the governed demo action.');
    }
  };
  const decide = async (actionId: number, decision: 'approved' | 'denied', decisionReason: string) => {
    setFeedback(null);
    try {
      const result = await decideAction.mutateAsync({ actionId, decision, reason: decisionReason.trim() });
      setFeedback(result.note);
      await refresh();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Unable to record the human decision.');
    }
  };

  if (!Number.isSafeInteger(projectId) || projectId < 1) {
    return <div className="p-6 font-mono text-sm text-destructive">A valid project ID is required for the governed demo.</div>;
  }

  return (
    <div className="flex min-h-full flex-col">
      <PageHeader
        eyebrow={status.data?.project.name ?? `Project #${projectId}`}
        title="FPE-HARVEST-Pi Governed Launch Console"
        description="Operator-approved demonstration controls · active Ed25519 trust · sanitized advisory evidence only"
        actions={
          <Button size="sm" variant="outline" onClick={() => void refresh()} className="gap-1.5 font-mono text-xs">
            <RefreshCw className={cn('h-3.5 w-3.5', status.isFetching && 'animate-spin')} /> Refresh
          </Button>
        }
      />

      <main className="flex flex-1 flex-col gap-5 p-4 md:p-6">
        <section className="grid gap-3 lg:grid-cols-3">
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-primary"><ShieldCheck className="h-3.5 w-3.5" /> Control boundary</div>
            <p className="mt-2 text-sm font-semibold">{status.data?.controls.mode ?? 'Loading governed boundary…'}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{status.data?.controls.execution ?? 'No control path available until status loads.'}</p>
          </div>
          <div className="rounded-lg border border-border bg-card/60 p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Collection state</div>
            <div className="mt-2"><StatusBadge status={status.data?.collection.state ?? 'unavailable'} /></div>
            <p className="mt-2 text-xs text-muted-foreground">{status.data?.collection.approvedAt ? `Human decision ${new Date(status.data.collection.approvedAt).toLocaleString()}` : 'No approved collection-state decision.'}</p>
          </div>
          <div className="rounded-lg border border-border bg-card/60 p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Governance hand-off</div>
            <div className="mt-2"><StatusBadge status={status.data?.governance.authorized ? 'authorized' : 'not authorized'} /></div>
            <p className="mt-2 text-xs text-muted-foreground">{status.data?.governance.note ?? 'A snapshot and explicit approval are required.'}</p>
          </div>
        </section>

        <section className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div>
              <h2 className="text-sm font-semibold">Human approval is a hard gate</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Requests and decisions require a verified administrator session. Approval changes only the simulated demo record; it does not execute remotely, open a shell, run a script, control plant/OT equipment, mutate cost or schedule data, authorize a release, determine dose, or certify compliance.</p>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card/60 p-4">
          <div className="mb-3 flex items-center gap-2"><Clock3 className="h-4 w-4 text-primary" /><h2 className="font-semibold">Queue a narrow demo action</h2></div>
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <label className="text-xs text-muted-foreground">Enrolled node ID
              <input value={nodeId} onChange={(event) => setNodeId(event.target.value)} className="mt-1 w-full rounded border border-border bg-background px-2 py-2 font-mono text-xs text-foreground outline-none focus:border-primary" />
            </label>
            <label className="text-xs text-muted-foreground">Operator request reason
              <input value={reason} onChange={(event) => setReason(event.target.value)} className="mt-1 w-full rounded border border-border bg-background px-2 py-2 text-xs text-foreground outline-none focus:border-primary" placeholder="Why is this limited demo action needed?" />
            </label>
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {allowed.map((item) => {
              const Icon = ACTION_ICONS[item.action];
              return (
                <Button key={item.action} variant="outline" disabled={requestAction.isPending || !reason.trim() || !nodeId.trim()} onClick={() => void submit(item.action)} className="h-auto min-h-20 items-start justify-start gap-2 whitespace-normal p-3 text-left">
                  {requestAction.isPending ? <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" /> : <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />}
                  <span><span className="block text-xs font-semibold">{item.label}</span><span className="mt-1 block text-[10px] font-normal leading-relaxed text-muted-foreground">{ACTION_HELP[item.action]}</span></span>
                </Button>
              );
            })}
          </div>
          {feedback && <p role="status" className="mt-3 rounded border border-border bg-background/60 p-2 font-mono text-[11px] leading-relaxed text-muted-foreground">{feedback}</p>}
        </section>

        <section className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
          <div className="rounded-xl border border-border bg-card/60 p-4">
            <h2 className="mb-3 flex items-center gap-2 font-semibold"><ShieldCheck className="h-4 w-4 text-primary" /> Approval & receipt ledger</h2>
            {status.isLoading ? <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading ledger…</div>
              : status.isError ? <p className="text-sm text-destructive">Unable to load the governed demo ledger. Refresh when the API is available.</p>
              : status.data?.actions.length ? (
                <div className="space-y-3">
                  {status.data.actions.map((item) => (
                    <article key={item.id} className="rounded-lg border border-border/70 bg-background/40 p-3">
                      <div className="flex flex-wrap items-center gap-2"><StatusBadge status={item.status} /><span className="text-sm font-medium">{actionLabel(item.action)}</span><span className="ml-auto font-mono text-[10px] text-muted-foreground">#{item.id} · {item.nodeId}</span></div>
                      <p className="mt-2 text-xs text-muted-foreground">Requested by {item.requestedBy} · {new Date(item.requestedAt).toLocaleString()} · {item.requestReason}</p>
                      <div className="mt-2"><Receipt value={item.requestReceipt} /></div>
                      {item.decision && <p className="mt-2 text-xs text-muted-foreground">{item.decision} by {item.decidedBy} · {item.decisionReason}</p>}
                      {item.decisionReceipt && <div className="mt-2"><Receipt value={item.decisionReceipt} /></div>}
                      <DecisionPanel item={item} pending={decideAction.isPending} onDecide={(decision, decisionReason) => void decide(item.id, decision, decisionReason)} />
                    </article>
                  ))}
                </div>
              ) : <p className="py-8 text-sm text-muted-foreground">No actions have been queued. A verified human must request and decide each operational demo action.</p>}
            {pendingActions.length > 0 && <p className="mt-3 font-mono text-[10px] text-amber-300">{pendingActions.length} pending human decision{pendingActions.length === 1 ? '' : 's'}.</p>}
          </div>

          <div className="rounded-xl border border-border bg-card/60 p-4">
            <h2 className="mb-3 flex items-center gap-2 font-semibold"><FileKey2 className="h-4 w-4 text-primary" /> Sanitized advisory evidence</h2>
            {status.data?.latestSanitizedSnapshot ? (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-muted-foreground">Snapshot #{status.data.latestSanitizedSnapshot.id} is receipt-linked and excludes raw sensor values, identifiers, OT data, and mutation instructions.</p>
                <Receipt value={status.data.latestSanitizedSnapshot.receipt} />
                <p className="break-all font-mono text-[10px] text-muted-foreground">SHA-256: {status.data.latestSanitizedSnapshot.payloadHash}</p>
                {status.data.governance.authorized ? (
                  <Link href={`/projects/${projectId}/ai-governer`}>
                    <Button size="sm" className="w-full gap-1.5 font-mono text-xs"><ScanSearch className="h-3.5 w-3.5" /> Open authorized advisory analysis</Button>
                  </Link>
                ) : <p className="rounded border border-amber-500/25 bg-amber-500/5 p-2 text-xs text-amber-200">Request and approve “Run advisory governance analysis” before using this snapshot in AI Governer.</p>}
              </div>
            ) : <p className="text-sm text-muted-foreground">No approved sanitized snapshot. The snapshot action produces a minimized advisory record only after a human decision.</p>}
          </div>
        </section>
      </main>
    </div>
  );
}