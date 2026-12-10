import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ExternalLink } from "lucide-react";
import type { CrmCandidate, CrmCandidateDetail, CrmCandidateEvent } from "@workspace/api-client-react";
import { bridgeCandidateToCrm, getCandidateCrmHistory, getCandidateCrmLink } from "@/lib/api";
import { ownerKey } from "@/lib/recruiting-forward-plan";

const MAX_RETAINED = 500;
const msg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
export const crmCandidatePath = (id: number) => `/guardian-crm/candidates/${id}`;
const fmt = (s: string | null) => (s && !Number.isNaN(Date.parse(s)) ? new Date(s).toLocaleString() : "unknown");
const cls = "mt-1 w-full rounded-md border border-border bg-input px-2 py-1.5 text-sm";

function Err({ m, retry, id }: { m: string; retry?: () => void; id: string }) {
  return (
    <div role="alert" data-testid={id} className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-2 text-xs text-destructive">
      <AlertCircle className="h-4 w-4 shrink-0" /><span className="flex-1">{m}</span>
      {retry && <button type="button" onClick={retry} className="underline">Retry</button>}
    </div>
  );
}

function History({ crm, owner }: { crm: CrmCandidate; owner: string }) {
  const [older, setOlder] = useState<CrmCandidateEvent[]>([]);
  const [trimmed, setTrimmed] = useState(false);
  const [more, setMore] = useState<boolean | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ["crm-candidate", "history", owner, crm.id], queryFn: () => getCandidateCrmHistory(crm.id),
    refetchInterval: 60_000, refetchOnMount: "always", staleTime: 0,
  });
  const first: CrmCandidateDetail | undefined = q.data;
  const head = first?.events ?? [];
  const seen = new Set(head.map((e) => e.id));
  const events = trimmed ? older : [...head, ...older.filter((e) => !seen.has(e.id))];
  const hasMore = more ?? first?.hasMore ?? false;
  const resetLatest = () => { setOlder([]); setMore(null); setTrimmed(false); setLoadErr(null); };
  async function loadOlder() {
    const last = events[events.length - 1];
    if (!last) return;
    setBusy(true); setLoadErr(null);
    try {
      const page = await getCandidateCrmHistory(crm.id, last.id);
      const merged = [...events, ...page.events];
      if (merged.length > MAX_RETAINED) setTrimmed(true);
      setOlder(merged.slice(-MAX_RETAINED));
      setMore(page.hasMore);
    } catch (e) { setLoadErr(msg(e)); } finally { setBusy(false); }
  }
  return (
    <div className="space-y-2" data-testid="crm-history">
      <h4 className="text-xs font-mono uppercase tracking-widest text-muted-foreground">CRM lifecycle history</h4>
      {q.isLoading && <div role="status" aria-label="Loading CRM history" className="h-12 animate-pulse rounded-lg bg-muted/50" />}
      {q.error && <Err id="error-crm-history" m={msg(q.error)} retry={() => q.refetch()} />}
      {first && events.length === 0 && <p className="text-xs text-muted-foreground" data-testid="text-crm-no-events">No history recorded yet.</p>}
      {trimmed && (
        <p className="text-[10px] text-muted-foreground" data-testid="text-crm-window">
          Showing a window of {events.length} older events. Newer events are not shown and this is not the complete history.{" "}
          <button type="button" onClick={resetLatest} data-testid="button-crm-latest" className="underline">Return to latest</button>
        </p>
      )}
      <ul className="space-y-2 text-xs">
        {events.map((e) => (
          <li key={e.id} className="rounded-md border border-border p-2" data-testid={`crm-event-${e.id}`}>
            <div className="font-medium">{e.title}</div>
            {e.notes && <div className="whitespace-pre-wrap">{e.notes}</div>}
            <div className="text-[10px] text-muted-foreground">Source record date {fmt(e.occurredAt)} · recorded {fmt(e.recordedAt)} · {e.sourceType}{e.actorEmail ? ` · ${e.actorEmail}` : ""}</div>
          </li>
        ))}
      </ul>
      {first?.limitations.map((l) => <p key={l} className="text-[10px] text-muted-foreground">{l}</p>)}
      {loadErr && <Err id="error-crm-older" m={loadErr} />}
      {hasMore && <button type="button" disabled={busy} onClick={loadOlder} data-testid="button-crm-load-older" className="rounded-md border border-border px-2 py-1 text-xs">{busy ? "Loading…" : "Load older history"}</button>}
    </div>
  );
}

export function CandidateCrmBridge({ contactId, candidateName }: { contactId: number; candidateName: string }) {
  const qc = useQueryClient();
  const owner = ownerKey();
  const linkKey = ["crm-candidate", "link", owner, contactId] as const;
  const link = useQuery({ queryKey: linkKey, queryFn: () => getCandidateCrmLink(contactId), staleTime: 30_000 });
  const [open, setOpen] = useState(false);
  const [live, setLive] = useState(false);
  const [share, setShare] = useState(false);
  const [crmId, setCrmId] = useState("");
  const parsed = crmId.trim() === "" ? undefined : Number(crmId);
  const idBad = parsed !== undefined && (!Number.isSafeInteger(parsed) || parsed < 1);
  const bridge = useMutation({
    mutationFn: () => bridgeCandidateToCrm({ contactId, confirmedLive: true, shareHistory: true, ...(parsed ? { crmContactId: parsed } : {}) }),
    onSuccess: (c) => { qc.setQueryData(linkKey, c); qc.invalidateQueries({ queryKey: ["crm-candidate", "history", owner, c.id] }); setOpen(false); },
  });
  const crm = link.data;
  return (
    <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-2" data-testid="crm-bridge" aria-label="Guardian CRM candidate bridge">
      <h3 className="text-sm font-medium">Guardian CRM candidate record</h3>
      {link.isLoading && <div role="status" aria-label="Checking CRM link" className="h-8 animate-pulse rounded bg-muted/50" />}
      {link.error && <Err id="error-crm-link" m={msg(link.error)} retry={() => link.refetch()} />}
      {crm && (
        <div className="space-y-3">
          <p className="text-xs">Linked as {crm.candidateName}, stage <span className="font-mono uppercase" data-testid="text-crm-stage">{crm.lifecycleStage.replace(/_/g, " ")}</span>.{" "}
            <a href={crmCandidatePath(crm.id)} target="_blank" rel="noopener noreferrer" data-testid="link-crm-candidate" className="inline-flex items-center gap-1 text-primary hover:underline"><ExternalLink className="h-3 w-3" />Open in Guardian CRM</a></p>
          <History crm={crm} owner={owner} />
        </div>
      )}
      {!crm && !link.isLoading && !link.error && !open && (
        <div>
          <p className="mb-2 text-xs text-muted-foreground">Send {candidateName} to the shared Guardian CRM as an operational candidate.</p>
          <button type="button" onClick={() => setOpen(true)} data-testid="button-open-crm-bridge" className="rounded-md border border-border px-3 py-1.5 text-xs">Send to Guardian CRM</button>
        </div>
      )}
      {!crm && open && (
        <form aria-label="Send candidate to Guardian CRM" className="space-y-2 text-xs" onSubmit={(e) => { e.preventDefault(); if (live && share && !idBad) bridge.mutate(); }}>
          <label className="flex items-start gap-2"><input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} data-testid="checkbox-confirm-live" />
            <span>I confirm this is a real operational candidate, not a test or personal resume.</span></label>
          <label className="flex items-start gap-2"><input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} data-testid="checkbox-share-history" />
            <span>I understand candidate details and lifecycle history will be shared with all signed-in CRM users. Files stay separately protected.</span></label>
          <label className="block">Existing CRM contact ID (optional, matches the same person explicitly; names and emails are never merged automatically)
            <input inputMode="numeric" value={crmId} onChange={(e) => setCrmId(e.target.value)} className={cls} data-testid="input-crm-contact-id" /></label>
          {idBad && <p role="alert" className="text-destructive">Enter a positive whole number.</p>}
          {bridge.error && <Err id="error-crm-bridge" m={msg(bridge.error)} />}
          <div className="flex gap-2">
            <button type="submit" disabled={!live || !share || idBad || bridge.isPending} data-testid="button-confirm-crm-bridge" className="rounded-md bg-primary px-3 py-1.5 font-semibold text-primary-foreground disabled:opacity-50">{bridge.isPending ? "Sending…" : "Confirm and send"}</button>
            <button type="button" onClick={() => setOpen(false)} className="rounded-md border border-border px-3 py-1.5">Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}
