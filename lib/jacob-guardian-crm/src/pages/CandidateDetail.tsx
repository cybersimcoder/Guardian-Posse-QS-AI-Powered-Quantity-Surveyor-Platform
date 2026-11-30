import { useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "wouter";
import { AlertCircle } from "lucide-react";
import type { CrmCandidate, CrmCandidateUpdate } from "@workspace/api-client-react";
import { getCandidateRelationship, updateCandidateRelationship } from "@/lib/candidate-api";
import { STAGES, followUpState, stageLabel } from "@/lib/candidate-labels";
import { useCandidateIdentity } from "@/lib/use-candidate-identity";
import { EventList } from "@/components/candidates/EventList";

const toLocal = (iso: string | null) => { if (!iso) return ""; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const cls = "mt-1 w-full border border-border bg-input px-2 py-1.5 text-sm";

function UpdateForm({ c, onSaved, scope }: { c: CrmCandidate; onSaved: () => void; scope: string }) {
  const [notes, setNotes] = useState("");
  // null = pristine: the field follows refreshed server data. Only explicit edits are sent.
  const [stageEdit, setStageEdit] = useState<string | null>(null);
  const [whenEdit, setWhenEdit] = useState<string | null>(null);
  const stage = stageEdit ?? c.lifecycleStage;
  const when = whenEdit ?? toLocal(c.nextFollowUpAt);
  const [clear, setClear] = useState(false);
  const m = useMutation({
    mutationFn: () => {
      const input: CrmCandidateUpdate = { notes: notes.trim() };
      if (stageEdit !== null && stageEdit !== c.lifecycleStage) input.lifecycleStage = stage as CrmCandidateUpdate["lifecycleStage"];
      if (clear) input.nextFollowUpAt = null;
      else if (whenEdit && whenEdit !== toLocal(c.nextFollowUpAt)) input.nextFollowUpAt = new Date(when).toISOString();
      return updateCandidateRelationship(c.id, input);
    },
    onSuccess: () => { setNotes(""); setStageEdit(null); setWhenEdit(null); setClear(false); onSaved(); },
  });
  const tooLong = notes.length > 4000;
  return (
    <form className="grid gap-3 border border-border bg-card/40 p-4 sm:grid-cols-2" aria-label="Update candidate" data-scope={scope}
      onSubmit={(e) => { e.preventDefault(); if (notes.trim() && !tooLong) m.mutate(); }}>
      <label className="text-xs">Lifecycle stage
        <select value={stage} onChange={(e) => setStageEdit(e.target.value)} className={cls} data-testid="select-stage">{STAGES.map((s) => <option key={s} value={s}>{stageLabel(s)}</option>)}</select>
      </label>
      <label className="text-xs">Next follow-up (reminder only; nothing is sent)
        <input type="datetime-local" value={clear ? "" : when} disabled={clear} onChange={(e) => setWhenEdit(e.target.value)} className={cls} data-testid="input-follow-up" />
        <span className="mt-1 flex items-center gap-1"><input type="checkbox" checked={clear} onChange={(e) => setClear(e.target.checked)} data-testid="checkbox-clear-follow-up" />Clear follow-up</span>
      </label>
      <label className="text-xs sm:col-span-2">Note (required, {notes.length}/4000)
        <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className={cls} data-testid="input-notes" />
      </label>
      {m.error && <div role="alert" className="flex gap-2 text-sm text-destructive sm:col-span-2" data-testid="error-update"><AlertCircle className="h-4 w-4" />{(m.error as Error).message}</div>}
      <div className="sm:col-span-2"><button type="submit" disabled={m.isPending || !notes.trim() || tooLong} className="bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50" data-testid="button-save-update">{m.isPending ? "Saving…" : "Save update"}</button></div>
    </form>
  );
}

export default function CandidateDetail() {
  const id = Number(useParams<{ id: string }>().id);
  const { ready, scope } = useCandidateIdentity();
  const qc = useQueryClient();
  const valid = Number.isSafeInteger(id) && id > 0;
  const q = useInfiniteQuery({
    queryKey: ["crm-candidates", scope, "detail", id], enabled: ready && valid, refetchInterval: 60_000, refetchOnMount: "always",
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam }) => getCandidateRelationship(id, pageParam),
    getNextPageParam: (last) => (last.hasMore && last.events.length ? last.events[last.events.length - 1].id : undefined),
  });
  if (!valid) return <p role="alert">Invalid candidate id.</p>;
  const first = q.data?.pages[0];
  const c = first?.candidate;
  const events = q.data?.pages.flatMap((p) => p.events) ?? [];
  const limitations = Array.from(new Set(q.data?.pages.flatMap((p) => p.limitations) ?? []));
  const f = followUpState(c?.nextFollowUpAt ?? null);
  const saved = () => qc.invalidateQueries({ queryKey: ["crm-candidates", scope] });
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link href="/candidates" className="text-xs font-mono text-primary" data-testid="link-back-candidates">Back to candidates</Link>
      {q.isLoading && <div role="status" aria-label="Loading candidate" className="h-32 animate-pulse bg-muted/40" />}
      {q.error && !c && <div role="alert" className="flex items-center gap-2 border border-destructive/40 p-3 text-sm text-destructive" data-testid="error-candidate"><AlertCircle className="h-4 w-4" /><span className="flex-1">{(q.error as Error).message}</span><button type="button" className="underline" onClick={() => q.refetch()} data-testid="button-retry-candidate">Retry</button></div>}
      {c && (
        <>
          <header className="space-y-1">
            <h1 className="text-2xl font-semibold" data-testid="text-candidate-name">{c.candidateName}</h1>
            <p className="text-sm text-muted-foreground">{[c.title, c.company, c.email, c.phone].filter(Boolean).join(" · ")}</p>
            <p className="flex flex-wrap gap-3 text-xs font-mono">
              <span className="border border-primary/30 px-2 py-0.5 uppercase text-primary" data-testid="text-stage">{stageLabel(c.lifecycleStage)}</span>
              {f !== "none" && <span className={f === "overdue" ? "text-destructive" : "text-muted-foreground"} data-testid="text-follow-up">{f === "overdue" ? "Follow-up overdue since " : "Follow-up due "}{new Date(c.nextFollowUpAt!).toLocaleString()}</span>}
              <Link href={`/contacts/${c.crmContactId}`} className="underline" data-testid="link-crm-contact">CRM contact</Link>
              {!c.sourceAvailable && <span className="text-muted-foreground">Source record no longer available</span>}
            </p>
          </header>
          <UpdateForm key={`${c.id}:${scope}`} c={c} scope={scope} onSaved={saved} />
          {limitations.length > 0 && <ul className="space-y-1 text-[11px] font-mono text-muted-foreground" data-testid="list-limitations">{limitations.map((l) => <li key={l}>{l}</li>)}</ul>}
          <h2 className="text-sm font-mono uppercase tracking-wide text-muted-foreground">Lifecycle history</h2>
          {q.error && <div role="alert" className="text-xs text-destructive" data-testid="error-history">{(q.error as Error).message} <button type="button" className="underline" onClick={() => q.refetch()}>Retry</button></div>}
          <EventList events={events} />
          {q.hasNextPage && <button type="button" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()} className="border border-border px-3 py-1.5 text-xs" data-testid="button-load-older">{q.isFetchingNextPage ? "Loading…" : "Load older history"}</button>}
        </>
      )}
    </div>
  );
}
