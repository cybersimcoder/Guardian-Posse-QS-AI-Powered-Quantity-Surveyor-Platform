import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListCrmSalesAiRuns, getListCrmSalesAiRunsQueryKey,
  usePreviewCrmSalesAiRun, useGenerateCrmSalesAiRun, useReviewCrmSalesAiRun, useResolveCrmSalesAiRun,
  type CrmSalesAiRun,
} from "@workspace/api-client-react";
import { AlertCircle, Brain, RefreshCw, ShieldAlert } from "lucide-react";
import { useGpAuthState } from "@/lib/gp-auth";
import { relationshipError } from "@/lib/journey";
import { SalesAiRecovery, SalesAiHandoff } from "./SalesAiRunActions";
import {
  useJourneyContext, useJourneyContacts, useContactDeals, authScope,
} from "@/components/ContactJourney";

export const PREVIEW_TTL_MS = 10 * 60 * 1000;
const HASH_RE = /^[a-f0-9]{64}$/;

function fmt(d: string | null | undefined) {
  if (!d) return null;
  const t = new Date(d);
  return isNaN(t.getTime()) ? d : t.toLocaleString();
}

function prettyJson(raw: string | null | undefined): string {
  if (raw == null) return "";
  try { return JSON.stringify(JSON.parse(raw), null, 2); } catch { return raw; }
}

export interface ParsedOutput { summary: string | null; draftEmail: string | null; lists: { label: string; items: string[] }[] }
const LIST_KEYS: [string, string][] = [
  ["questions", "Discovery questions"], ["talkingPoints", "Talking points"],
  ["risks", "Risks"], ["nextSteps", "Suggested next steps"], ["openQuestions", "Open questions"],
  ["limitations", "Limitations and unverified assumptions"],
];
/** Defensive parse; never throws. Unknown shapes fall back to raw JSON only. */
export function parseOutput(raw: string | null): ParsedOutput | null {
  if (!raw) return null;
  let v: unknown;
  try { v = JSON.parse(raw); } catch { return null; }
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const summary = typeof o.summary === "string" ? o.summary : null;
  const draftEmail = typeof o.draftEmail === "string" ? o.draftEmail : null;
  const lists = LIST_KEYS.flatMap(([k, label]) => {
    const a = o[k];
    if (!Array.isArray(a)) return [];
    const items = a.map(x => typeof x === "string" ? x : x && typeof x === "object" ? JSON.stringify(x) : String(x)).filter(Boolean);
    return items.length ? [{ label, items }] : [];
  });
  return summary || draftEmail || lists.length ? { summary, draftEmail, lists } : null;
}

function errStatus(e: unknown): number | null {
  if (e && typeof e === "object" && "status" in e && typeof (e as { status: unknown }).status === "number") return (e as { status: number }).status;
  return null;
}
function errText(e: unknown, action: string): string {
  const s = errStatus(e);
  if (s === 409) return `${action} rejected (HTTP 409): the saved run, source or eligibility changed. Refresh retained history before deciding whether a new preview is needed; nothing was retried automatically.`;
  const msg = e instanceof Error ? e.message : "";
  return `${action} failed${s ? ` (HTTP ${s})` : ""}.${msg ? ` ${msg}` : ""} Nothing was retried automatically.`;
}

const STATUS_TONE: Record<string, string> = {
  preview: "text-amber-300 border-amber-400/40",
  running: "text-primary border-primary/40",
  completed: "text-emerald-400 border-emerald-500/40",
  failed: "text-red-400 border-red-500/40",
  interrupted: "text-amber-300 border-amber-400/40",
};

function Raw({ label, json, testId, open, exact }: { label: string; json: string | null; testId: string; open?: boolean; exact?: boolean }) {
  return (
    <details open={open} className="border border-border/50 bg-background/60">
      <summary className="cursor-pointer px-2 py-1 text-[10px] font-mono uppercase text-muted-foreground hover:text-primary">{label}</summary>
      <pre data-testid={testId} className="max-h-72 overflow-auto whitespace-pre-wrap break-all p-2 text-[11px] font-mono text-foreground/85">{json == null ? "none" : exact ? json : prettyJson(json)}</pre>
    </details>
  );
}

function Step({ n, title, active, children }: { n: string; title: string; active: boolean; children: React.ReactNode }) {
  return (
    <div className={`border-l-2 pl-3 space-y-2 ${active ? "border-primary" : "border-border/40"}`}>
      <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.16em]">
        <span className={active ? "text-primary" : "text-muted-foreground"}>{n}</span>
        <span className={active ? "text-foreground" : "text-muted-foreground"}>{title}</span>
      </div>
      {children}
    </div>
  );
}

export default function GovernedSalesAi() {
  const auth = useGpAuthState();
  const scope = authScope(auth);
  const qc = useQueryClient();
  const search = useSearch();
  const [location, navigate] = useLocation();
  const { contactId, dealId } = useJourneyContext();
  const contacts = useJourneyContacts();
  const deals = useContactDeals(contactId);

  const contact = contacts.data?.find(c => c.id === contactId);
  const relErr = relationshipError(contactId, dealId, deals.data);
  const ready = auth.status === "ready" && !!contactId && !!contact && !contacts.isLoading && !contacts.isError
    && !deals.isLoading && !deals.isError && !relErr;

  const params = useMemo(() => (dealId ? { contactId: contactId ?? 0, dealId } : { contactId: contactId ?? 0 }), [contactId, dealId]);
  const historyKey = useMemo(() => [...getListCrmSalesAiRunsQueryKey(params), scope], [params, scope]);
  const history = useListCrmSalesAiRuns(params, {
    query: {
      queryKey: historyKey, enabled: ready, staleTime: 15_000, refetchOnWindowFocus: true,
      // Read-only polling while a run is unresolved; never re-triggers generation.
      refetchInterval: q => (Array.isArray(q.state.data) && q.state.data.some(r => r.status === "running") ? 5000 : false),
    },
  });

  const preview = usePreviewCrmSalesAiRun();
  const generate = useGenerateCrmSalesAiRun();
  const review = useReviewCrmSalesAiRun();
  const resolve = useResolveCrmSalesAiRun();

  // Selection key: any change discards drafts and invalidates in-flight results.
  const selKey = `${scope}|${contactId ?? 0}|${dealId ?? 0}`;
  const gen = useRef(0);
  const mounted = useRef(true);
  const [local, setLocal] = useState<{ key: string; runs: Record<number, CrmSalesAiRun> }>({ key: selKey, runs: {} });
  const [approveExt, setApproveExt] = useState(false);
  const [noRestricted, setNoRestricted] = useState(false);
  const [attest, setAttest] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<null | "preview" | "generate" | "review" | "resolve">(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; gen.current += 1; }; }, []);
  useEffect(() => {
    gen.current += 1;
    setLocal({ key: selKey, runs: {} }); setApproveExt(false); setNoRestricted(false); setAttest(false); setError(null); setPending(null);
  }, [selKey]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(t); }, []);

  const selectedId = useMemo(() => {
    const v = Number(new URLSearchParams(search).get("aiRun"));
    return Number.isInteger(v) && v > 0 ? v : null;
  }, [search]);
  const selectRun = (id: number | null) => {
    const p = new URLSearchParams(search);
    if (id) p.set("aiRun", String(id)); else p.delete("aiRun");
    const qs = p.toString();
    navigate(qs ? `${location}?${qs}` : location, { replace: true });
    setApproveExt(false); setNoRestricted(false); setAttest(false); setError(null);
  };

  const runs: CrmSalesAiRun[] = useMemo(() => {
    const base = ready && Array.isArray(history.data) ? history.data : [];
    const m = new Map<number, CrmSalesAiRun>();
    for (const r of base) m.set(r.id, r);
    for (const r of Object.values(local.key === selKey ? local.runs : {})) {
      const prev = m.get(r.id);
      const rank = { preview: 0, running: 1, completed: 3, failed: 2, interrupted: 2 };
      // Never let an older local preview hide a server-side running/finished
      // attempt after a lost HTTP response. Equal-stage history is authoritative.
      if (!prev || rank[r.status] > rank[prev.status] || (r.reviewedAt && !prev.reviewedAt)) m.set(r.id, r);
    }
    return [...m.values()]
      .filter(r => r.contactId === contactId && (dealId ? r.dealId === dealId : true))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
  }, [ready, history.data, local, selKey, contactId, dealId]);
  const run = selectedId ? runs.find(r => r.id === selectedId) ?? null : null;

  const busy = pending !== null || preview.isPending || generate.isPending || review.isPending || resolve.isPending;

  async function act<T extends CrmSalesAiRun>(kind: "preview" | "generate" | "review" | "resolve", fn: () => Promise<T>, label: string) {
    if (busy || !ready) return;
    const myGen = gen.current;
    setPending(kind); setError(null);
    try {
      const r = await fn();
      if (!mounted.current || myGen !== gen.current) return;
      if (r && r.contactId === contactId) {
        setLocal(s => ({ key: selKey, runs: { ...(s.key === selKey ? s.runs : {}), [r.id]: r } }));
        if (kind === "preview") selectRun(r.id);
        if (kind !== "review") setAttest(false);
      }
    } catch (e) {
      if (!mounted.current || myGen !== gen.current) return;
      setError(errText(e, label));
    } finally {
      if (mounted.current && myGen === gen.current) {
        setPending(null);
        if (kind !== "preview") { setApproveExt(false); setNoRestricted(false); }
        void qc.invalidateQueries({ queryKey: historyKey, exact: true });
      }
    }
  }

  const doPreview = () => act("preview", () => preview.mutateAsync({ data: dealId ? { contactId: contactId!, dealId } : { contactId: contactId! } }), "Preview");
  const doGenerate = () => {
    if (!run || run.status !== "preview" || !run.checksumValid || !approveExt || !noRestricted || !HASH_RE.test(run.inputHash)) return;
    const id = run.id, inputHash = run.inputHash;
    return act("generate", () => generate.mutateAsync({ id, data: { inputHash, approveExternalProcessing: true, confirmNoRestrictedData: true } }), "Generation");
  };
  const doReview = () => {
    if (!run || run.status !== "completed" || !attest || !run.outputHash || !HASH_RE.test(run.outputHash) || run.reviewedAt) return;
    const id = run.id, outputHash = run.outputHash;
    return act("review", () => review.mutateAsync({ id, data: { outputHash, attestReviewed: true } }), "Review");
  };
  const doResolve = () => {
    if (!run || run.status !== "running" || !run.checksumValid || !HASH_RE.test(run.inputHash)) return;
    return act("resolve", () => resolve.mutateAsync({ id: run.id, data: {
      inputHash: run.inputHash, attestOutcomeUnknown: true,
    } }), "Interruption acknowledgement");
  };

  const head = (
    <div className="flex flex-wrap items-center gap-2">
      <Brain className="w-4 h-4 text-primary" />
      <h2 className="text-xs font-mono uppercase tracking-[0.18em] text-primary">Governed AI sales draft</h2>
      <span className="text-[10px] font-mono text-cyan-300 border border-cyan-400/40 px-1.5">REAL AI · EXPLICIT APPROVAL</span>
      <span className="text-[10px] font-mono text-muted-foreground border border-border/50 px-1.5">DRAFT ONLY · NO OUTREACH</span>
      <button onClick={() => void history.refetch()} disabled={!ready || history.isFetching} data-testid="button-ai-history-refresh"
        className="ml-auto inline-flex items-center gap-1 px-2 py-1 border border-border/60 text-[11px] font-mono text-muted-foreground hover:text-primary disabled:opacity-40">
        <RefreshCw className={`w-3 h-3 ${history.isFetching ? "animate-spin" : ""}`} /> REFRESH HISTORY
      </button>
    </div>
  );

  const scopeNote = (
    <ul className="text-[11px] text-muted-foreground space-y-0.5 list-disc pl-4" data-testid="text-ai-scope">
      <li>Preview only snapshots CRM facts and logs an audit event. It never calls the AI provider.</li>
      <li>Generate sends exactly the request shown below to the cloud model via Replit's OpenAI integration and consumes credits. Each run executes at most once.</li>
      <li>Excluded from the request: emails, phone numbers, notes, tags and CMMC posture. No enrichment, scraping, automatic sends or CRM updates.</li>
      <li>"Checksum valid" means stored hashes match. It is not a signature or a VeriGate attestation. "Reviewed" is a human read-through, not compliance approval.</li>
    </ul>
  );

  let hold: React.ReactNode = null;
  if (auth.status !== "ready") hold = <p data-testid="status-ai-hold" className="text-xs font-mono text-muted-foreground">Waiting for an authenticated CRM session.</p>;
  else if (contacts.isLoading || (contactId && deals.isLoading)) hold = <div data-testid="status-ai-hold" className="h-16 bg-muted/20 animate-pulse" />;
  else if (contacts.isError || deals.isError) hold = <p role="alert" data-testid="status-ai-hold" className="text-xs font-mono text-red-400 flex items-center gap-2"><AlertCircle className="w-3.5 h-3.5" /> Could not verify the CRM source. Refresh the bridge above.</p>;
  else if (!contactId) hold = <p data-testid="status-ai-hold" className="text-xs text-muted-foreground">Select a contact in the bridge above to prepare a governed AI draft.</p>;
  else if (!contact) hold = <p role="alert" data-testid="status-ai-hold" className="text-xs font-mono text-yellow-400">Contact #{contactId} is not available in this session.</p>;
  else if (relErr) hold = <p role="alert" data-testid="status-ai-hold" className="text-xs font-mono text-red-400">{relErr} Resolve it before preparing an AI request.</p>;

  if (hold) {
    return (
      <section className="border border-primary/30 bg-card/40 p-4 space-y-3" data-testid="panel-governed-sales-ai" aria-label="Governed AI sales draft">
        {head}{scopeNote}{hold}
      </section>
    );
  }

  const expiresAt = run && run.status === "preview" ? new Date(run.createdAt).getTime() + PREVIEW_TTL_MS : null;
  const expired = expiresAt != null && now >= expiresAt;
  const parsed = run ? parseOutput(run.outputJson) : null;
  const canGenerate = !!run && run.status === "preview" && run.checksumValid && !expired && approveExt && noRestricted && !busy;
  const canReview = !!run && run.status === "completed" && !!run.outputHash && !run.reviewedAt && run.checksumValid && attest && !busy;

  return (
    <section className="border border-primary/30 bg-card/40 p-4 space-y-4" data-testid="panel-governed-sales-ai" aria-label="Governed AI sales draft">
      {head}
      {scopeNote}
      {error && <p role="alert" data-testid="status-ai-error" className="text-xs font-mono text-red-400 border border-red-500/30 bg-red-500/5 px-2 py-1">{error}</p>}

      <div className="grid gap-4 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Step n="01" title="Preview outbound request (no AI call)" active={!run}>
            <p className="text-xs text-muted-foreground">For {contact!.firstName} {contact!.lastName}{dealId ? ` · opportunity #${dealId}` : ""}.</p>
            <button onClick={() => void doPreview()} disabled={busy} data-testid="button-ai-preview"
              className="px-3 py-1.5 border border-primary/60 text-primary text-[11px] font-mono uppercase hover:bg-primary/10 disabled:opacity-40">
              {pending === "preview" ? "Saving preview" : "Create new preview"}
            </button>
          </Step>

          {run ? (
            <>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono" data-testid="text-ai-run-meta">
                <span>Run #{run.id}</span>
                <span data-testid="status-ai-run" className={`border px-1 uppercase ${STATUS_TONE[run.status] ?? ""}`}>{run.status}</span>
                <span className="text-muted-foreground">{run.provider} · {run.model}</span>
                {run.reviewedAt && <span data-testid="badge-ai-reviewed" className="border border-emerald-500/40 text-emerald-400 px-1">HUMAN REVIEWED · NOT COMPLIANCE APPROVED</span>}
                {!run.checksumValid && <span data-testid="badge-ai-checksum-mismatch" className="border border-red-500/50 text-red-400 px-1 inline-flex items-center gap-1"><ShieldAlert className="w-3 h-3" />CHECKSUM MISMATCH</span>}
              </div>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-[11px] font-mono">
                <dt className="text-muted-foreground">created</dt><dd>{fmt(run.createdAt)}</dd>
                <dt className="text-muted-foreground">approved</dt><dd>{fmt(run.approvedAt) ?? "not approved"}{run.approvedBy ? ` by ${run.approvedBy}` : ""}</dd>
                <dt className="text-muted-foreground">completed</dt><dd>{fmt(run.completedAt) ?? "not completed"}</dd>
                <dt className="text-muted-foreground">reviewed</dt><dd>{fmt(run.reviewedAt) ?? "not reviewed"}{run.reviewedBy ? ` by ${run.reviewedBy}` : ""}</dd>
                <dt className="text-muted-foreground">input hash</dt><dd className="break-all" data-testid="text-ai-input-hash">{run.inputHash}</dd>
                <dt className="text-muted-foreground">output hash</dt><dd className="break-all" data-testid="text-ai-output-hash">{run.outputHash ?? "none"}</dd>
                <dt className="text-muted-foreground">checksum</dt><dd className={run.checksumValid ? "text-emerald-400" : "text-red-400"}>{run.checksumValid ? "stored hashes match" : "stored hashes do not match; do not rely on this run"}</dd>
              </dl>
              <Raw label="Exact outbound request JSON" json={run.requestJson} testId="text-ai-request-json" open={run.status === "preview"} exact />
              <Raw label="CRM source snapshot JSON" json={run.sourceJson} testId="text-ai-source-json" />

              <Step n="02" title="Approve and generate (cloud AI, consumes credits)" active={run.status === "preview"}>
                {run.status === "preview" ? (
                  expired ? (
                    <p role="alert" data-testid="status-ai-expired" className="text-xs text-yellow-400">This preview expired after 10 minutes. Create a new preview to continue.</p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      <p className="text-[11px] text-muted-foreground">Preview expires {new Date(expiresAt!).toLocaleTimeString()}.</p>
                      <label className="flex items-start gap-2">
                        <input type="checkbox" checked={approveExt} disabled={busy} onChange={e => setApproveExt(e.target.checked)} data-testid="checkbox-ai-approve-external" className="mt-0.5 accent-[hsl(var(--primary))]" />
                        <span>I approve sending exactly this request to the external cloud AI provider.</span>
                      </label>
                      <label className="flex items-start gap-2">
                        <input type="checkbox" checked={noRestricted} disabled={busy} onChange={e => setNoRestricted(e.target.checked)} data-testid="checkbox-ai-no-restricted" className="mt-0.5 accent-[hsl(var(--primary))]" />
                        <span>I confirm this request contains no CUI, export-controlled or otherwise restricted data.</span>
                      </label>
                      <button onClick={() => void doGenerate()} disabled={!canGenerate} data-testid="button-ai-generate"
                        className="px-3 py-1.5 bg-primary text-primary-foreground text-[11px] font-mono uppercase font-bold disabled:opacity-40">
                        {pending === "generate" ? "Generating" : "Generate once"}
                      </button>
                    </div>
                  )
                ) : run.status === "running" ? (
                  <SalesAiRecovery key={`${scope}:${run.id}`} run={run} now={now} busy={busy} onResolve={() => void doResolve()} />
                ) : run.status === "interrupted" ? (
                  <p data-testid="status-ai-interrupted" className="text-xs text-amber-300">{run.error ?? "Closed as interrupted. Provider outcome and charges remain unknown; no generation was repeated."} Refresh history to check for a late retained result.</p>
                ) : run.status === "failed" ? (
                  <p role="alert" data-testid="status-ai-failed" className="text-xs text-red-400">Run failed: {run.error ?? "no error detail recorded"}. Create a new preview to try again.</p>
                ) : <p className="text-xs text-muted-foreground">Generated once.</p>}
              </Step>

              {run.status === "completed" && (
                <Step n="03" title="Human review of draft" active={!run.reviewedAt}>
                  {parsed ? (
                    <div className="space-y-2 text-xs" data-testid="text-ai-output-parsed">
                      {parsed.summary && <p className="text-foreground/90">{parsed.summary}</p>}
                      {parsed.draftEmail && <div className="space-y-1">
                        <h3 className="text-[10px] font-mono uppercase text-muted-foreground">Draft email · not sent</h3>
                        <p data-testid="text-ai-draft-email" className="whitespace-pre-wrap border border-border/50 bg-background/60 p-3">{parsed.draftEmail}</p>
                      </div>}
                      {parsed.lists.map(l => (
                        <div key={l.label}>
                          <div className="text-[10px] font-mono uppercase text-muted-foreground">{l.label}</div>
                          <ul className="list-disc pl-4 space-y-0.5">{l.items.map((it, i) => <li key={i}>{it}</li>)}</ul>
                        </div>
                      ))}
                    </div>
                  ) : <p className="text-xs text-muted-foreground">Output structure not recognised; see raw JSON.</p>}
                  <Raw label="Raw output JSON" json={run.outputJson} testId="text-ai-output-json" open={!parsed} />
                  {run.reviewedAt ? (
                    <p className="text-xs text-emerald-400" data-testid="status-ai-reviewed">Reviewed {fmt(run.reviewedAt)}{run.reviewedBy ? ` by ${run.reviewedBy}` : ""}. Still a draft; nothing was sent.</p>
                  ) : !run.checksumValid ? (
                    <p role="alert" className="text-xs text-red-400">Review is blocked because stored hashes do not match.</p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      <label className="flex items-start gap-2">
                        <input type="checkbox" checked={attest} disabled={busy} onChange={e => setAttest(e.target.checked)} data-testid="checkbox-ai-attest-review" className="mt-0.5" />
                        <span>I have read this AI draft in full. This records a human review only, not compliance approval, and sends nothing.</span>
                      </label>
                      <button onClick={() => void doReview()} disabled={!canReview} data-testid="button-ai-review"
                        className="px-3 py-1.5 border border-emerald-500/60 text-emerald-400 text-[11px] font-mono uppercase disabled:opacity-40">
                        {pending === "review" ? "Recording" : "Mark reviewed"}
                      </button>
                    </div>
                  )}
                  {run.reviewedAt && <SalesAiHandoff key={`${scope}:${run.id}`} run={run} disabled={busy} />}
                </Step>
              )}
            </>
          ) : selectedId ? (
            <p data-testid="status-ai-run-missing" className="text-xs text-yellow-400">Run #{selectedId} is not in this contact's recent history. <button className="underline" onClick={() => selectRun(null)}>Clear</button></p>
          ) : null}
        </div>

        <div className="space-y-2">
          <div className="text-[10px] font-mono uppercase text-muted-foreground">History (latest 10, this account)</div>
          {history.isLoading ? <div className="h-24 bg-muted/20 animate-pulse" data-testid="status-ai-history-loading" />
            : history.isError ? <p role="alert" data-testid="status-ai-history-error" className="text-xs text-red-400">Could not load history. <button className="underline" onClick={() => void history.refetch()}>Retry</button></p>
            : !runs.length ? <p data-testid="status-ai-history-empty" className="text-xs text-muted-foreground">No AI runs recorded for this selection yet.</p>
            : <ul className="space-y-1">{runs.map(r => (
                <li key={r.id}>
                  <button onClick={() => selectRun(r.id)} disabled={busy} data-testid={`button-ai-run-${r.id}`}
                    className={`w-full text-left border px-2 py-1 text-[11px] font-mono disabled:opacity-50 ${r.id === selectedId ? "border-primary bg-primary/10" : "border-border/40 hover:border-primary/40"}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span>#{r.id}</span>
                      <span className={`border px-1 uppercase ${STATUS_TONE[r.status] ?? ""}`}>{r.status}{r.reviewedAt ? " · reviewed" : ""}</span>
                    </div>
                    <div className="text-muted-foreground truncate">{fmt(r.createdAt)} · {r.model}{r.checksumValid ? "" : " · checksum mismatch"}</div>
                  </button>
                </li>
              ))}</ul>}
        </div>
      </div>
    </section>
  );
}
