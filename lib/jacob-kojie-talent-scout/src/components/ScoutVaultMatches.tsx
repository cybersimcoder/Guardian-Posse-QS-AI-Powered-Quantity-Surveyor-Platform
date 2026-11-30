import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Loader2 } from "lucide-react";
import { matchScoutVault } from "@/lib/scout-workspace-api";
import { ownerKey } from "@/lib/recruiting-forward-plan";
import { StageBadge } from "@/components/ScoutPipelineTags";

export function ScoutVaultMatches({ scoutId }: { scoutId: number }) {
  const [includeClosed, setIncludeClosed] = useState(false);
  const owner = ownerKey();
  const q = useQuery({
    queryKey: ["scout-vault-matches", owner, scoutId, includeClosed],
    queryFn: ({ signal }) => matchScoutVault(scoutId, includeClosed, signal),
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
  const d = q.data;
  return (
    <section className="rounded-lg border border-border bg-card p-4" aria-labelledby={`vm-${scoutId}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <h3 id={`vm-${scoutId}`} className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Search my resume vault</h3>
        <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" data-testid="toggle-include-closed" checked={includeClosed}
            onChange={(e) => setIncludeClosed(e.target.checked)} className="accent-primary" />
          Include closed pipelines
        </label>
      </div>
      <p className="text-[11px] text-muted-foreground mb-3">
        Scores this brief against resumes you already stored in the vault. Matching runs on the shared server API, not on your device. Nobody is contacted automatically and nothing here trains a model.
      </p>
      {q.isLoading && <div className="text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin inline mr-2" />Searching vault…</div>}
      {q.error && (
        <div role="alert" className="text-sm text-destructive">
          {(q.error as Error).message}{" "}
          <button className="underline" onClick={() => q.refetch()}>Retry</button>
        </div>
      )}
      {d && (
        <>
          <div className="text-[11px] font-mono text-muted-foreground mb-2" data-testid="text-scan-bounds">
            Scanned {d.scanned} resume{d.scanned === 1 ? "" : "s"} · {d.eligible} eligible · {d.returned} record{d.returned === 1 ? "" : "s"} shown
            {d.excludedClosed > 0 && ` · ${d.excludedClosed} closed hidden`}
            {d.truncated && " · scan truncated, results may be incomplete"}
          </div>
          <p className="text-[11px] text-muted-foreground mb-2">One ranked resume per linked candidate. Unlinked documents remain separate.</p>
          {d.matches.length === 0 ? (
            <p className="text-sm text-muted-foreground">No resumes in your vault match this brief{includeClosed ? "" : " (closed pipelines excluded)"}.</p>
          ) : (
            <ul className="divide-y divide-border">
              {d.matches.map((m) => (
                <li key={m.resumeId} className="py-3" data-testid={`vault-match-${m.resumeId}`}>
                  <div className="flex items-start gap-3">
                    <span className="shrink-0 rounded border border-border px-2 py-1 text-xs font-semibold tabular-nums">
                      {m.fit ? `${m.fit.score}%` : "n/a"}
                    </span>
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="text-sm font-medium">{m.candidateName} <span className="text-muted-foreground font-normal font-mono">{m.filename}</span></div>
                      <div className="text-muted-foreground">Source scout: {m.sourceScoutName}</div>
                      {m.fit ? (
                        <>
                          <div className="text-emerald-400">Matched: {m.fit.matched.join(", ") || "none"}</div>
                          {m.fit.missing.length > 0 && <div className="text-muted-foreground">Missing: {m.fit.missing.join(", ")}</div>}
                        </>
                      ) : <div className="text-muted-foreground">Fit unavailable for this resume.</div>}
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        {m.pipeline.length === 0 || m.contactId == null ? (
                          <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-mono uppercase text-amber-300">
                            {m.contactId == null ? "Not tracked / unlinked" : "Not in pipeline"}
                          </span>
                        ) : m.pipeline.map((p) => (
                          <span key={p.id} className="inline-flex items-center gap-1">
                            <StageBadge stage={p.stage} />
                            <span className="text-muted-foreground">{p.jobTitle ?? "No job title"}</span>
                          </span>
                        ))}
                      </div>
                      <div className="mt-1 flex gap-3">
                        <Link href="/app/vault" className="text-primary hover:underline">Open in vault</Link>
                        {m.pipeline.length > 0 && <Link href="/app/pipeline" className="text-primary hover:underline">Open pipeline</Link>}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
