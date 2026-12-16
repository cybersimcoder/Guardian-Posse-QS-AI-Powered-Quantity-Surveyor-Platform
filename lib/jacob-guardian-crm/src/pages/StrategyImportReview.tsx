import { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  useGetCrmStrategyImportReview, getGetCrmStrategyImportReviewQueryKey,
  type CrmStrategyReviewEntry, type CrmStrategyReviewEntryMatchStatus, type CrmLeadStrategyPriority,
} from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { StageBadge } from "@/components/ui/StageBadge";
import { PriorityBadge, StrategyFields, priorityOf, relLabel, PRIORITIES, strategyDiff } from "@/components/LeadStrategy";
import { Eye, Search, ChevronDown, ChevronUp, ShieldAlert } from "lucide-react";
import { errStatus } from "@/lib/crm-review-helpers";
import { StrategyApprovalForm } from "@/components/StrategyApprovalForm";
import type { CrmContact } from "@workspace/api-client-react";

const MATCH: Record<CrmStrategyReviewEntryMatchStatus, { label: string; hint: string; cls: string }> = {
  matched: { label: "Exact email match", hint: "Source email equals the CRM contact email.", cls: "border-emerald-500/50 text-emerald-400 bg-emerald-500/10" },
  suggested: { label: "Name-only suggestion", hint: "Name matched without email confirmation. Verify identity first.", cls: "border-amber-500/50 text-amber-400 bg-amber-500/10" },
  ambiguous: { label: "Ambiguous", hint: "Several CRM contacts could be this person. Do not assume any.", cls: "border-red-500/50 text-red-400 bg-red-500/10" },
  unmatched: { label: "No CRM match", hint: "No existing contact found. Nothing will be created.", cls: "border-border text-muted-foreground bg-muted/30" },
};


function Row({ r, contacts, sha }: { r: CrmStrategyReviewEntry; contacts: CrmContact[]; sha: string }) {
  const [open, setOpen] = useState(false);
  const [approving, setApproving] = useState(false);
  const m = MATCH[r.matchStatus];
  const excluded = r.disposition === "excluded";
  return (
    <li className={`border border-border/50 bg-card/30 ${excluded ? "opacity-70" : ""}`} data-testid={`row-review-${r.id}`}>
      <button type="button" onClick={() => setOpen(o => !o)} className="w-full text-left p-3 flex flex-wrap items-center gap-3 hover:bg-sidebar-accent/30" data-testid={`button-toggle-review-${r.id}`} aria-expanded={open}>
        <span className="font-mono text-xs text-muted-foreground w-8">{r.rank ?? "--"}</span>
        <PriorityBadge priority={r.proposedStrategy.priority} />
        <div className="flex-1 min-w-[10rem]">
          <div className="font-medium">{r.name}</div>
          <div className="text-xs text-muted-foreground">{[r.title, r.company].filter(Boolean).join(" at ")}{r.email ? ` · ${r.email}` : " · no confirmed source email"}</div>
        </div>
        {excluded && <span className="text-[10px] font-mono uppercase border border-border px-1.5 py-0.5" data-testid={`text-excluded-${r.id}`}>Excluded from plan</span>}
        {r.appliedContactId != null && <span className="text-[10px] font-mono uppercase border border-emerald-500/50 text-emerald-400 px-1.5 py-0.5" data-testid={`status-applied-${r.id}`}>Applied</span>}
        <span className={`text-[10px] font-mono uppercase border px-1.5 py-0.5 ${m.cls}`} data-testid={`status-match-${r.id}`}>{m.label}</span>
        {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>
      {open && (
        <div className="border-t border-border/50 p-4 grid gap-4 lg:grid-cols-2">
          <section>
            <h3 className="text-[10px] font-mono uppercase tracking-wider text-primary mb-2">Proposed strategy (draft only)</h3>
            {excluded && (
              <p className="text-xs mb-2 border-l-2 border-border pl-2" data-testid={`text-exclusion-reason-${r.id}`}>
                Excluded: {r.exclusionReason || "no reason given"}. Exclusion never deletes or changes a CRM contact.
              </p>
            )}
            <StrategyFields s={r.proposedStrategy} />
            <div className="mt-4 space-y-2">
              {r.appliedContactId != null ? (
                <p className="text-xs" data-testid={`text-applied-${r.id}`}>Applied to <Link href={`/contacts/${r.appliedContactId}`} className="text-primary hover:underline" data-testid={`link-applied-${r.id}`}>contact #{r.appliedContactId}</Link>. No further applies from this row.</p>
              ) : excluded ? (
                <p className="text-xs font-mono text-muted-foreground" data-testid={`text-apply-blocked-${r.id}`}>Excluded rows cannot be applied.</p>
              ) : approving ? (
                <StrategyApprovalForm row={r} contacts={contacts} sourceSha256={sha} />
              ) : (
                <Button variant="outline" size="sm" className="rounded-none font-mono h-7" onClick={() => setApproving(true)} data-testid={`button-open-approval-${r.id}`}>Review for approval</Button>
              )}
            </div>
          </section>
          <section>
            <h3 className="text-[10px] font-mono uppercase tracking-wider text-primary mb-1">CRM candidates ({r.candidates.length})</h3>
            <p className="text-xs text-muted-foreground mb-2">{m.hint}</p>
            {r.candidates.length === 0 ? (
              <p className="text-xs font-mono text-muted-foreground border border-dashed border-border/60 p-3">No candidate contacts.</p>
            ) : (
              <ul className="space-y-2">
                {r.candidates.map(c => {
                  const cur = c.leadStrategy;
                  const diff = cur ? strategyDiff(cur, r.proposedStrategy) : [];
                  const conflict = diff.length > 0;
                  return (
                    <li key={c.id} className="border border-border/50 bg-background/50 p-3 space-y-1.5 text-xs" data-testid={`candidate-${r.id}-${c.id}`}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-sm">{c.firstName} {c.lastName}</span>
                        <StageBadge stage={c.stage} />
                      </div>
                      <div className="text-muted-foreground">{c.email || "no email"}{c.company ? ` · ${c.company}` : ""}</div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-muted-foreground">Current:</span>
                        <PriorityBadge priority={priorityOf(c)} testId={`text-candidate-priority-${r.id}-${c.id}`} />
                        {cur && <span className="font-mono uppercase text-[10px]">{relLabel(cur.relationshipType)}</span>}
                        {!cur && <span className="text-muted-foreground">no saved strategy</span>}
                        {conflict && <span className="text-[10px] font-mono uppercase text-amber-400 border border-amber-500/40 px-1" data-testid={`text-conflict-${r.id}-${c.id}`}>Differs from proposal: {diff.join(", ")}</span>}
                      </div>
                      {cur && (
                        <details className="border-t border-border/40 pt-1.5" data-testid={`details-candidate-strategy-${r.id}-${c.id}`}>
                          <summary className="cursor-pointer font-mono text-[10px] uppercase text-muted-foreground">Saved strategy (all fields)</summary>
                          <div className="pt-2"><StrategyFields s={cur} /></div>
                        </details>
                      )}
                      <Link href={`/contacts/${c.id}`} className="text-primary hover:underline inline-block" data-testid={`link-candidate-${r.id}-${c.id}`}>Open contact</Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </li>
  );
}

export default function StrategyImportReview() {
  const { data, isLoading, isError, error, refetch, isFetching } = useGetCrmStrategyImportReview({
    query: { queryKey: getGetCrmStrategyImportReviewQueryKey(), staleTime: 0, refetchOnMount: "always" },
  });
  const [q, setQ] = useState("");
  const [prio, setPrio] = useState<"" | CrmLeadStrategyPriority>("");
  const [match, setMatch] = useState<"" | CrmStrategyReviewEntryMatchStatus>("");
  const [disp, setDisp] = useState<"" | "included" | "excluded">("");

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (data?.rows ?? []).filter(r =>
      (!prio || r.proposedStrategy.priority === prio) && (!match || r.matchStatus === match) && (!disp || r.disposition === disp) &&
      (!t || [r.name, r.company, r.title, r.email ?? ""].some(v => v.toLowerCase().includes(t))));
  }, [data, q, prio, match, disp]);

  const header = (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2"><Eye className="w-5 h-5 text-primary" /> Strategy Import Review</h1>
        <p className="text-sm text-muted-foreground font-mono">REVIEW FIRST · APPLY ONLY BY EXPLICIT PER-ROW APPROVAL · NOTHING IS SENT</p>
      </div>
      <div className="flex gap-3 text-sm">
        <Link href="/contacts" className="text-primary hover:underline" data-testid="link-review-contacts">Contacts</Link>
        <Link href="/sales-ai" className="text-primary hover:underline" data-testid="link-review-sales-ai">Sales AI</Link>
      </div>
    </div>
  );

  if (isLoading) {
    return <div className="space-y-4">{header}<div className="space-y-2" data-testid="status-review-loading" aria-busy="true">
      {[0, 1, 2, 3].map(i => <div key={i} className="h-14 border border-border/40 bg-card/30 animate-pulse" />)}</div></div>;
  }
  if (isError || !data) {
    const s = errStatus(error);
    return (
      <div className="space-y-4">{header}
        <div role="alert" className="border border-red-700/40 bg-red-900/10 p-4 text-sm space-y-2" data-testid="error-review">
          <p>{s === 401 ? "Your session is not authorized. Sign in again, then retry." : s === 404 ? "No strategy import source is prepared on this server." : "Unable to load the import review."}</p>
          <Button variant="outline" onClick={() => void refetch()} disabled={isFetching} data-testid="button-retry-review">Retry</Button>
        </div>
      </div>
    );
  }

  const s = data.summary;
  const tiles: [string, number][] = [["Total", s.total], ["Tier A", s.A], ["Tier B", s.B], ["Tier C", s.C], ["Excluded", s.excluded],
    ["Email matched", s.matched], ["Name suggested", s.suggested], ["Ambiguous", s.ambiguous], ["Unmatched", s.unmatched]];
  const sel = "w-full border border-border bg-background p-2 text-sm";

  return (
    <div className="space-y-5">
      {header}
      <div className="border border-amber-500/40 bg-amber-500/5 p-3 text-xs flex gap-2" data-testid="notice-review-only">
        <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
        <p>Mode: <b className="font-mono">{data.mode}</b>. Loading this page changes nothing. Proposed strategies are drafts: no outreach has been completed, no reminders or due tasks are created, and excluded rows never delete contacts. A row is applied only when you choose the identity, tick the exact fields and confirm.</p>
      </div>
      <dl className="grid gap-2 text-xs font-mono border border-border/50 bg-card/30 p-3 sm:grid-cols-2" data-testid="panel-review-source">
        <div><dt className="text-muted-foreground uppercase">Source</dt><dd data-testid="text-source-name">{data.sourceName} <span className="text-muted-foreground">({data.sourceId})</span></dd></div>
        <div><dt className="text-muted-foreground uppercase">Prepared</dt><dd>{new Date(data.preparedAt).toLocaleString()}</dd></div>
        <div className="sm:col-span-2"><dt className="text-muted-foreground uppercase">SHA-256 checksum (integrity only, not a signature)</dt><dd className="break-all" data-testid="text-source-sha">{data.sourceSha256}</dd></div>
      </dl>
      <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2" data-testid="panel-review-summary">
        {tiles.map(([k, v]) => <div key={k} className="border border-border/50 bg-card/30 p-2"><div className="text-lg font-bold font-mono">{v}</div><div className="text-[10px] uppercase text-muted-foreground font-mono">{k}</div></div>)}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <label htmlFor="review-search" className="text-xs font-mono">Search</label>
          <Search className="absolute left-2 bottom-2.5 w-4 h-4 text-muted-foreground" aria-hidden="true" />
          <Input id="review-search" className="pl-8" placeholder="Name, company, title, email" value={q} onChange={e => setQ(e.target.value)} data-testid="input-review-search" />
        </div>
        <div><label htmlFor="review-prio" className="text-xs font-mono">Proposed priority</label>
          <select id="review-prio" className={sel} value={prio} onChange={e => setPrio(e.target.value as typeof prio)} data-testid="select-review-priority">
            <option value="">All</option>{PRIORITIES.map(p => <option key={p} value={p}>{p === "unrated" ? "Unrated" : p}</option>)}
          </select></div>
        <div><label htmlFor="review-match" className="text-xs font-mono">Match</label>
          <select id="review-match" className={sel} value={match} onChange={e => setMatch(e.target.value as typeof match)} data-testid="select-review-match">
            <option value="">All</option>{(Object.keys(MATCH) as CrmStrategyReviewEntryMatchStatus[]).map(k => <option key={k} value={k}>{MATCH[k].label}</option>)}
          </select></div>
        <div><label htmlFor="review-disp" className="text-xs font-mono">Disposition</label>
          <select id="review-disp" className={sel} value={disp} onChange={e => setDisp(e.target.value as typeof disp)} data-testid="select-review-disposition">
            <option value="">All</option><option value="included">Included</option><option value="excluded">Excluded</option>
          </select></div>
      </div>
      <p role="status" className="text-sm" data-testid="text-review-count">{rows.length} of {data.rows.length} rows shown</p>
      {data.rows.length === 0 ? (
        <div className="border border-dashed border-border/60 p-8 text-center font-mono text-sm text-muted-foreground" data-testid="text-review-empty">The prepared source has no rows.</div>
      ) : rows.length === 0 ? (
        <div className="border border-dashed border-border/60 p-8 text-center font-mono text-sm text-muted-foreground" data-testid="text-review-no-match">No rows match these filters.</div>
      ) : (
        <ul className="space-y-2">{rows.map(r => <Row key={r.id} r={r} contacts={data.contacts ?? []} sha={data.sourceSha256} />)}</ul>
      )}
    </div>
  );
}
