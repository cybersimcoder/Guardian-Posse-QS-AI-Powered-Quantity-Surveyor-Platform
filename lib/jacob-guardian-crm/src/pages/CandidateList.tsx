import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { AlertCircle } from "lucide-react";
import { listCandidateRelationships } from "@/lib/candidate-api";
import { followUpState, stageLabel } from "@/lib/candidate-labels";
import { useCandidateIdentity } from "@/lib/use-candidate-identity";

export default function CandidateList() {
  const { ready, scope } = useCandidateIdentity();
  const q = useInfiniteQuery({
    queryKey: ["crm-candidates", scope, "list"], enabled: ready, refetchInterval: 60_000, refetchOnMount: "always",
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam }) => listCandidateRelationships(pageParam),
    getNextPageParam: (last) => (last.hasMore && last.candidates.length ? last.candidates[last.candidates.length - 1].id : undefined),
  });
  const rows = q.data?.pages.flatMap((p) => p.candidates) ?? [];
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <header>
        <h1 className="text-2xl font-semibold">Candidates</h1>
        <p className="text-xs font-mono text-muted-foreground">Operational candidates bridged from Talent Scout. Visible to every signed-in CRM user. Lifecycle stage is separate from job-specific stages.</p>
      </header>
      {q.isLoading && <div role="status" aria-label="Loading candidates" className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse bg-muted/40" />)}</div>}
      {q.error && (
        <div role="alert" className="flex items-center gap-2 border border-destructive/40 p-3 text-sm text-destructive" data-testid="error-candidates">
          <AlertCircle className="h-4 w-4" /><span className="flex-1">{(q.error as Error).message}</span>
          <button type="button" className="underline" onClick={() => q.refetch()} data-testid="button-retry-candidates">Retry</button>
        </div>
      )}
      {!q.isLoading && !q.error && rows.length === 0 && <p className="border border-dashed border-border p-6 text-center text-sm text-muted-foreground" data-testid="text-no-candidates">No candidates have been bridged yet. Recruiters send them from Talent Scout.</p>}
      {rows.length > 0 && (
        <ul className="divide-y divide-border border border-border" data-testid="list-candidates">
          {rows.map((c) => {
            const f = followUpState(c.nextFollowUpAt);
            return (
              <li key={c.id}>
                <Link href={`/candidates/${c.id}`} className="flex flex-wrap items-center gap-3 p-3 hover:bg-card/60" data-testid={`link-candidate-${c.id}`}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{c.candidateName}</span>
                    <span className="block truncate text-xs text-muted-foreground">{[c.title, c.company, c.email].filter(Boolean).join(" · ") || "No contact details"}</span>
                  </span>
                  <span className="border border-primary/30 px-2 py-0.5 text-[10px] font-mono uppercase text-primary">{stageLabel(c.lifecycleStage)}</span>
                  {f !== "none" && <span className={`text-[10px] font-mono uppercase ${f === "overdue" ? "text-destructive" : "text-muted-foreground"}`}>{f === "overdue" ? "Follow-up overdue " : "Follow-up "}{new Date(c.nextFollowUpAt!).toLocaleDateString()}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {q.hasNextPage && <button type="button" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()} className="border border-border px-3 py-1.5 text-xs" data-testid="button-load-more-candidates">{q.isFetchingNextPage ? "Loading…" : "Load more candidates"}</button>}
      {q.isFetchNextPageError && <p role="alert" className="text-xs text-destructive">{(q.error as Error)?.message ?? "Could not load more."}</p>}
    </div>
  );
}
