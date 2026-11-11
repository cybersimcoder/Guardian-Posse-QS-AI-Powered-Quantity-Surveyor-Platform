import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Link2, Trash2 } from "lucide-react";
import { useSession } from "@/lib/auth";
import {
  currentPocketScope, deletePocketImport, getPocketImport, isPocketShareUrl, listPocketImports, pocketKeys,
  PocketStaleError, previewPocketImport, savePocketImport, type PocketPreview, type PocketScope,
} from "@/lib/pocketApi";

const msg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
const fmt = (s: string | null) => (s && !Number.isNaN(Date.parse(s)) ? new Date(s).toLocaleString() : "not stated");

function Err({ m, id, retry }: { m: string; id: string; retry?: () => void }) {
  return (
    <div role="alert" data-testid={id} className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-2 text-xs text-destructive">
      <AlertCircle className="h-4 w-4 shrink-0" /><span className="flex-1">{m}</span>
      {retry && <button type="button" onClick={retry} className="underline">Retry</button>}
    </div>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h5 className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">{title}</h5>
      {items.length === 0 ? <p className="text-xs text-muted-foreground">None stated in the source.</p>
        : <ul className="list-disc pl-4 text-xs space-y-0.5">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>}
    </div>
  );
}

function Content({ c, testid }: { c: PocketPreview; testid: string }) {
  return (
    <div className="space-y-3" data-testid={testid}>
      <div>
        <div className="text-sm font-medium" data-testid={`${testid}-title`}>{c.title}</div>
        <div className="text-[11px] text-muted-foreground">Recorded {fmt(c.recordedDate)} · Duration {c.duration ?? "not stated"}</div>
        <div className="text-[11px] text-muted-foreground break-all">Source: {c.sourceUrl}</div>
      </div>
      <div><h5 className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Interview summary</h5>
        <p className="whitespace-pre-wrap text-xs">{c.sections.interviewSummary || "None stated in the source."}</p></div>
      <List title="Experience and skills (as claimed in the source)" items={c.sections.experienceSkills} />
      <List title="Availability and preferences" items={c.sections.availabilityPreferences} />
      <List title="Follow-up tasks (recorded only, never executed)" items={c.sections.followUpTasks} />
      {c.summary && <div><h5 className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Pocket summary</h5><p className="whitespace-pre-wrap text-xs">{c.summary}</p></div>}
      {c.actionItems.length > 0 && <List title="Pocket action items" items={c.actionItems} />}
      <div><h5 className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Transcript</h5>
        <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-muted/20 p-2 text-xs" data-testid={`${testid}-transcript`}>{c.transcript || "No transcript."}</pre></div>
      {c.warnings.length > 0 && <ul className="space-y-1" data-testid={`${testid}-warnings`}>{c.warnings.map((w, i) => <li key={i} className="rounded border border-amber-500/40 bg-amber-500/5 p-1.5 text-xs">{w}</li>)}</ul>}
    </div>
  );
}

function Saved({ scope, id }: { scope: PocketScope; id: number }) {
  const q = useQuery({ queryKey: pocketKeys.detail(scope, id), queryFn: ({ signal }) => getPocketImport(scope, id, signal), staleTime: 30_000 });
  if (q.isLoading) return <div role="status" aria-label="Loading import" className="h-12 animate-pulse rounded bg-muted/50" />;
  if (q.error) return <Err id={`error-pocket-detail-${id}`} m={msg(q.error)} retry={() => q.refetch()} />;
  return q.data ? <Content c={q.data.content} testid={`pocket-detail-${id}`} /> : null;
}

export function PocketCandidateImports({ contactId, candidateName }: { contactId: number | null | undefined; candidateName: string }) {
  const session = useSession();
  const valid = typeof contactId === "number" && Number.isFinite(contactId) && contactId > 0;
  // Pin scope: recomputed whenever session email or contact changes.
  const scope = useMemo(() => (valid ? currentPocketScope(contactId as number) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [valid, contactId, session?.email, session?.token]);
  if (!scope) {
    return <div className="rounded-lg border border-border bg-muted/20 p-3 text-xs text-muted-foreground" data-testid="pocket-no-contact">Select a candidate to manage HeyPocket interview imports.</div>;
  }
  const k = `${scope.owner}:${scope.email}:${scope.contactId}`;
  return <Inner key={k} scope={scope} candidateName={candidateName} />;
}

function Inner({ scope, candidateName }: { scope: PocketScope; candidateName: string }) {
  const qc = useQueryClient();
  const [url, setUrl] = useState("");
  const [open, setOpen] = useState(false);
  const [pv, setPv] = useState<{ token: string; preview: PocketPreview } | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);
  const [delErr, setDelErr] = useState<string | null>(null);
  const rev = useRef(0);
  const ctlRef = useRef<AbortController | null>(null);
  const discard = () => { rev.current += 1; ctlRef.current?.abort(); ctlRef.current = null; setPv(null); setConfirmed(false); };
  const urlBad = url.trim() !== "" && !isPocketShareUrl(url);

  const list = useQuery({
    queryKey: pocketKeys.list(scope), queryFn: ({ signal }) => listPocketImports(scope, signal),
    staleTime: 30_000, refetchOnMount: "always", refetchOnWindowFocus: true,
  });
  useEffect(() => () => { ctlRef.current?.abort(); }, []);

  const preview = useMutation({
    mutationFn: async () => {
      const my = rev.current; const ctl = new AbortController(); ctlRef.current = ctl;
      const r = await previewPocketImport(scope, url, ctl.signal);
      if (my !== rev.current) throw new PocketStaleError();
      return r;
    },
    onMutate: () => { setPv(null); setConfirmed(false); setNotice(null); },
    onSuccess: (r) => setPv({ token: r.previewToken, preview: r.preview }),
  });
  const save = useMutation({
    mutationFn: () => savePocketImport(scope, pv!.token),
    onSuccess: async (r) => {
      setNotice(r.duplicate ? "This Pocket recording was already saved for this candidate. No new copy was created." : "Saved to this candidate's imports.");
      discard(); setUrl(""); setOpen(false);
      await qc.invalidateQueries({ queryKey: pocketKeys.list(scope) });
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => deletePocketImport(scope, id),
    onMutate: () => setDelErr(null),
    onSuccess: async (r, id) => {
      if (!r?.deleted) { setDelErr("The server did not confirm removal. The import was not removed."); return; }
      setRemoving(null); if (expanded === id) setExpanded(null);
      setNotice("Import removed.");
      qc.removeQueries({ queryKey: pocketKeys.detail(scope, id) });
      await qc.invalidateQueries({ queryKey: pocketKeys.list(scope) });
    },
    onError: (e) => { if (!(e instanceof PocketStaleError)) setDelErr(`Removal failed: ${msg(e)}. The import was not removed.`); },
  });
  const saveErr = save.error && !(save.error instanceof PocketStaleError) ? msg(save.error) : null;
  const prevErr = preview.error && !(preview.error instanceof PocketStaleError) ? msg(preview.error) : null;
  const items = list.data ?? [];

  return (
    <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-3" data-testid="pocket-imports" aria-label="HeyPocket interview imports">
      <div className="flex items-center gap-2">
        <h3 className="mr-auto text-sm font-medium">HeyPocket interview imports</h3>
        {!open && <button type="button" data-testid="button-open-pocket-import" onClick={() => { setOpen(true); setNotice(null); }} className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5 text-xs"><Link2 className="h-3 w-3" />Import Pocket link</button>}
      </div>
      <p className="text-[11px] text-muted-foreground" data-testid="text-pocket-safety">
        Imports are stored as source evidence only. They never change the candidate profile, never replace a resume, and never send outreach or run tasks. Claims in a recording are not verified candidate facts. Audio and attachments are not imported.
      </p>
      {notice && <p role="status" data-testid="text-pocket-notice" className="rounded border border-primary/40 bg-primary/5 p-2 text-xs">{notice}</p>}
      {open && (
        <form className="space-y-2 text-xs" aria-label="Import Pocket link" onSubmit={(e) => { e.preventDefault(); if (!urlBad && url.trim() && !preview.isPending && !save.isPending) preview.mutate(); }}>
          <label className="block">HeyPocket share link (app.heypocket.com/app/share/ID)
            <input value={url} disabled={save.isPending} onChange={(e) => { discard(); setUrl(e.target.value); }} data-testid="input-pocket-url" autoComplete="off" spellCheck={false}
              className="mt-1 w-full rounded-md border border-border bg-input px-2 py-1.5 text-sm" /></label>
          {urlBad && <p role="alert" data-testid="error-pocket-url" className="text-destructive">Only https://app.heypocket.com/app/share/ID links are accepted.</p>}
          {prevErr && <Err id="error-pocket-preview" m={prevErr} />}
          <div className="flex gap-2">
            <button type="submit" data-testid="button-pocket-preview" disabled={!url.trim() || urlBad || preview.isPending || save.isPending} className="rounded-md bg-primary px-3 py-1.5 font-semibold text-primary-foreground disabled:opacity-50">{preview.isPending ? "Fetching preview…" : "Preview"}</button>
            <button type="button" data-testid="button-pocket-cancel" disabled={save.isPending} onClick={() => { discard(); setOpen(false); setUrl(""); }} className="rounded-md border border-border px-3 py-1.5">Cancel</button>
          </div>
        </form>
      )}
      {open && pv && (
        <div className="space-y-3 rounded-md border border-border p-3">
          <p className="text-[11px] text-muted-foreground">Preview only. Nothing is saved until you confirm. Preview expires {fmt(pv.preview.expiresAt)}.</p>
          <Content c={pv.preview} testid="pocket-preview" />
          <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} data-testid="checkbox-pocket-confirm" />
            <span>I confirm this recording belongs to {candidateName}.</span></label>
          {saveErr && <Err id="error-pocket-save" m={saveErr} />}
          <button type="button" data-testid="button-pocket-save" disabled={!confirmed || save.isPending || preview.isPending} onClick={() => save.mutate()} className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50">{save.isPending ? "Saving…" : "Save import"}</button>
        </div>
      )}
      {delErr && <Err id="error-pocket-delete" m={delErr} />}
      {list.isLoading && <div role="status" aria-label="Loading Pocket imports" className="h-12 animate-pulse rounded bg-muted/50" />}
      {list.error && <Err id="error-pocket-list" m={msg(list.error)} retry={() => list.refetch()} />}
      {list.data && items.length === 0 && <p className="text-xs text-muted-foreground" data-testid="text-pocket-empty">No Pocket interviews saved for {candidateName} yet.</p>}
      <ul className="space-y-2">
        {items.map((it) => (
          <li key={it.id} className="rounded-md border border-border p-2 text-xs" data-testid={`pocket-item-${it.id}`}>
            <div className="flex items-center gap-2">
              <div className="mr-auto"><div className="font-medium">{it.title}</div>
                <div className="text-[10px] text-muted-foreground">Recorded {fmt(it.recordedDate)} · imported {fmt(it.importedAt)}</div></div>
              <button type="button" data-testid={`button-pocket-toggle-${it.id}`} aria-expanded={expanded === it.id} onClick={() => setExpanded(expanded === it.id ? null : it.id)} className="underline">{expanded === it.id ? "Hide" : "View"}</button>
              <button type="button" data-testid={`button-pocket-remove-${it.id}`} aria-label={`Remove ${it.title}`} onClick={() => { setRemoving(it.id); setDelErr(null); }}><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
            {removing === it.id && (
              <div role="alertdialog" className="mt-2 flex items-center gap-2 rounded border border-destructive/40 p-2">
                <span className="flex-1">Remove this import and its retained transcript?</span>
                <button type="button" data-testid={`button-pocket-remove-confirm-${it.id}`} disabled={remove.isPending} onClick={() => remove.mutate(it.id)} className="rounded bg-destructive px-2 py-1 text-destructive-foreground">{remove.isPending ? "Removing…" : "Remove"}</button>
                <button type="button" onClick={() => setRemoving(null)} className="rounded border border-border px-2 py-1">Keep</button>
              </div>
            )}
            {expanded === it.id && <div className="mt-2"><Saved scope={scope} id={it.id} /></div>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default PocketCandidateImports;
