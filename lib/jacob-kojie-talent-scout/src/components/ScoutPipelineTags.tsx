import { useQuery } from "@tanstack/react-query";
import { getScoutTracking, type ScoutTracking } from "@/lib/scout-workspace-api";
import { ownerKey } from "@/lib/recruiting-forward-plan";

export const TRACKING_KEY = "scout-tracking";

export function useScoutTracking() {
  const owner = ownerKey();
  return useQuery({
    queryKey: [TRACKING_KEY, owner],
    queryFn: ({ signal }) => getScoutTracking(signal),
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
}

export function stageClass(stage: string): string {
  const s = stage.toLowerCase();
  if (s === "hired") return "border-emerald-500/50 bg-emerald-500/15 text-emerald-300";
  if (["rejected", "closed", "withdrawn", "lost", "declined"].includes(s)) return "border-border bg-muted text-muted-foreground";
  return "border-sky-500/30 bg-sky-500/10 text-sky-300";
}

export function StageBadge({ stage, count }: { stage: string; count?: number }) {
  return (
    <span data-testid={`stage-badge-${stage}`}
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wide ${stageClass(stage)}`}>
      {stage}{count !== undefined && <span className="tabular-nums opacity-80">{count}</span>}
    </span>
  );
}

export function ScoutPipelineTags({ tracking, loading, detail }: { tracking?: ScoutTracking; loading?: boolean; detail?: boolean }) {
  if (loading) return <div className="mt-1.5 h-4 w-24 rounded bg-muted/60 animate-pulse" aria-hidden />;
  if (!tracking) return null;
  const stages = Object.entries(tracking.stages).filter(([, n]) => n > 0);
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1" data-testid={`scout-tags-${tracking.scoutId}`}
      aria-label="Live candidate pipeline stages (read-only)">
      {stages.map(([stage, n]) => <StageBadge key={stage} stage={stage} count={n} />)}
      {stages.length === 0 && (
        <span className="text-[10px] font-mono text-muted-foreground/70">No candidates in pipeline</span>
      )}
      {tracking.untracked > 0 && (
        <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-mono uppercase text-amber-300">
          Not tracked {tracking.untracked}
        </span>
      )}
      {detail && (
        <span className="text-[10px] font-mono text-muted-foreground/70">
          {tracking.candidateCount} candidate{tracking.candidateCount === 1 ? "" : "s"} · {tracking.resumeCount} resume{tracking.resumeCount === 1 ? "" : "s"} · live tags, separate from Scout active/paused
        </span>
      )}
    </div>
  );
}
