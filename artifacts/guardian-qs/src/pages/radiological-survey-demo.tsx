import { useEffect, useRef, useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import {
  useGetRadiologicalDemoTrust,
  useRunRadiologicalDemo,
  type RadiologicalDemoRun,
  type RadiologicalDemoTrust,
} from "@workspace/api-client-react";
import {
  verifyRadiologicalRun,
  downloadRadiologicalEvidence,
  downloadRadiologicalJson,
  downloadRadiologicalCsv,
  downloadRadiologicalVerifier,
  type RadiologicalPayload,
} from "@/lib/radiological-workflow";
import {
  AlertTriangle, ArrowUpRight, CheckCircle2, Download, FileCode2, FileJson, FileSpreadsheet,
  KeyRound, Loader2, Play, RefreshCw, ShieldAlert, XCircle, Clock, Fingerprint, Bot, Sigma, Table2, Lock,
} from "lucide-react";

type Verification = Awaited<ReturnType<typeof verifyRadiologicalRun>>;
type Phase = "idle" | "trust" | "running" | "verifying" | "done" | "error";

const SESSION_KEY = "gp-radiological-demo-session";

const STEPS = [
  { n: "01", title: "Measured", body: "Fixed reference workbook: background and survey rows per radionuclide, provenance hashed." },
  { n: "02", title: "Analysed", body: "Location-level multi-nuclide unity-rule rank-sum screening, plus separate QA challenges." },
  { n: "03", title: "AI reviewed", body: "One model call; every finding must cite source row IDs, validated server-side." },
  { n: "04", title: "Signed", body: "Payload hashed and signed by a process-scoped demonstration key." },
  { n: "05", title: "Verified here", body: "Your browser fetches trust separately, then checks hash and signature." },
  { n: "06", title: "Human review", body: "Always pending. Nothing on this page authorises release." },
];

function short(h: string | null | undefined, n = 12) {
  if (!h) return "none";
  return h.length > n * 2 ? `${h.slice(0, n)}...${h.slice(-6)}` : h;
}
function fmtTime(s?: string) {
  if (!s) return "unknown";
  const d = new Date(s);
  return isNaN(d.getTime()) ? s : `${d.toLocaleString()} (${d.toISOString()})`;
}
function fmtNum(v: number | undefined) {
  if (v === undefined || v === null || Number.isNaN(v)) return "n/a";
  return Math.abs(v) >= 1000 || (Math.abs(v) < 0.001 && v !== 0) ? v.toExponential(3) : String(Number(v.toFixed(4)));
}
function errMsg(e: unknown) {
  if (e instanceof Error) return e.message;
  return typeof e === "string" ? e : "Unexpected error";
}

function Badge({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-mono ${ok ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300" : "border-amber-400/40 bg-amber-400/10 text-amber-300"}`}>
      {ok ? <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> : <AlertTriangle className="h-3 w-3" aria-hidden="true" />}
      {children}
    </span>
  );
}

function Section({ id, icon: Icon, kicker, title, children }: { id: string; icon: typeof Bot; kicker: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="rounded-xl border border-border bg-card/70 p-5 sm:p-7">
      <p className="mb-1 flex items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-primary">
        <Icon className="h-4 w-4" aria-hidden="true" /> {kicker}
      </p>
      <h2 id={`${id}-h`} className="mb-4 text-xl sm:text-2xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

export default function RadiologicalSurveyDemo() {
  const trustQuery = useGetRadiologicalDemoTrust();
  const runMutation = useRunRadiologicalDemo();
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState<RadiologicalDemoRun | null>(null);
  const [trust, setTrust] = useState<RadiologicalDemoTrust | null>(null);
  const [verification, setVerification] = useState<Verification | null>(null);
  const [restored, setRestored] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [rowFilter, setRowFilter] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const restoreDone = useRef(false);

  // Optional session restore: verify before showing anything.
  useEffect(() => {
    if (restoreDone.current) return;
    restoreDone.current = true;
    let raw: string | null = null;
    try { raw = sessionStorage.getItem(SESSION_KEY); } catch { return; }
    if (!raw) return;
    (async () => {
      try {
        const saved = JSON.parse(raw) as { run: RadiologicalDemoRun; trust: RadiologicalDemoTrust };
        setPhase("verifying");
        const v = await verifyRadiologicalRun(saved.run, saved.trust);
        if (v.ok) {
          setRun(saved.run); setTrust(saved.trust); setVerification(v); setRestored(true); setPhase("done");
        } else {
          sessionStorage.removeItem(SESSION_KEY);
          setPhase("idle");
          setNotice("A saved session failed re-verification and was discarded.");
        }
      } catch {
        try { sessionStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
        setPhase("idle");
      }
    })();
  }, []);

  async function start() {
    setError(null); setNotice(null); setVerification(null); setRun(null); setRestored(false); setRowFilter(null);
    try {
      setPhase("trust");
      const t = await trustQuery.refetch();
      if (t.error || !t.data) throw new Error(`Could not fetch independent trust anchor: ${errMsg(t.error)}`);
      const trustData = t.data;
      setTrust(trustData);
      setPhase("running");
      const r = await runMutation.mutateAsync();
      setRun(r);
      setPhase("verifying");
      const v = await verifyRadiologicalRun(r, trustData);
      setVerification(v);
      if (v.ok) {
        try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ run: r, trust: trustData })); } catch { /* ignore */ }
        setPhase("done");
      } else {
        setPhase("error");
        setError(v.error ?? "Verification failed. Downloads are withheld.");
      }
      requestAnimationFrame(() => resultRef.current?.focus());
    } catch (e) {
      setPhase("error");
      setError(errMsg(e));
    }
  }

  function clearRun() {
    try { sessionStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
    setRun(null); setVerification(null); setPhase("idle"); setError(null); setRestored(false);
    setNotice("Local session cleared. No run is displayed.");
  }

  async function doDownload(kind: string, fn: () => void | Promise<void>) {
    setDownloading(kind); setNotice(null);
    try { await fn(); setNotice(`${kind} download started.`); }
    catch (e) { setNotice(`${kind} download failed: ${errMsg(e)}`); }
    finally { setDownloading(null); }
  }

  const busy = phase === "trust" || phase === "running" || phase === "verifying";
  const payload: RadiologicalPayload | null = verification?.ok ? verification.payload : null;
  const ok = !!verification?.ok && !!payload && !!run && !!trust;

  const phaseLabel: Record<Phase, string> = {
    idle: "No run yet",
    trust: "Fetching independent trust anchor...",
    running: "Running workflow on server (statistics, QA, access checks, AI review, signing)...",
    verifying: "Verifying hash and signature in your browser...",
    done: "Verified",
    error: "Stopped",
  };

  return (
    <main className="evidence-brand min-h-[100dvh] bg-background text-foreground">
      <SiteMeta
        title="Radiological Survey-to-Evidence Demo | Guardian Posse"
        description="Inspect one bounded radiological survey workflow: fixed reference measurements, rank-sum screening, cited AI review and a browser-verified signature. Demonstration only, human review pending."
        path="/radiological-survey-demo"
        keywords="radiological survey, MARSSIM, Wilcoxon rank sum, evidence, signature verification, nuclear decommissioning"
      />

      {/* Hero */}
      <header className="relative overflow-hidden border-b border-border/60 bg-[#0f172a]">
        <div className="pointer-events-none absolute inset-0 opacity-30" style={{ backgroundImage: "linear-gradient(rgba(0,212,255,.05) 1px, transparent 1px), linear-gradient(90deg, rgba(0,212,255,.05) 1px, transparent 1px)", backgroundSize: "32px 32px" }} />
        <div className="relative mx-auto max-w-6xl px-5 sm:px-8 py-10 sm:py-14">
          <div className="mb-6 flex flex-wrap items-center gap-4">
            <img src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`} alt="Guardian Posse" className="h-12 w-12 object-contain" />
            <span className="rounded-full border border-secondary/50 bg-secondary/10 px-3 py-1 text-[11px] font-mono uppercase tracking-widest text-secondary" data-testid="badge-demo-qualifier">
              Demonstration - fixed reference data - not a regulatory release
            </span>
          </div>
          <h1 className="max-w-4xl text-3xl sm:text-5xl font-bold leading-[1.08]">
            Radiological survey data <span className="text-primary" aria-hidden="true">&rarr;</span> traceable analysis <span className="text-primary" aria-hidden="true">&rarr;</span> evidence ready for review
          </h1>
          <p className="mt-5 max-w-2xl text-base sm:text-lg text-muted-foreground leading-relaxed">
            One bounded workflow. See exactly what was measured, what the AI reviewed and what the cryptography actually verifies, and what it does not.
          </p>

          <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Workflow steps">
            {STEPS.map((s) => (
              <li key={s.n} className="rounded-lg border border-border/70 bg-background/40 p-4">
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-xs text-primary">{s.n}</span>
                  <span className="font-semibold">{s.title}</span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-5 sm:px-8 py-8">
        {/* Control panel */}
        <section aria-labelledby="run-h" className="rounded-xl border border-primary/40 bg-card p-5 sm:p-7">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 id="run-h" className="text-xl font-bold">Run the workflow</h2>
              <p className="mt-1 max-w-xl text-sm text-muted-foreground">
                The trust anchor is fetched first on a separate request, then the run is verified against it in this browser. Repeated runs may replay the same recorded AI review; timestamps below show when it was produced.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={start} disabled={busy} data-testid="button-run-demo"
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background">
                {busy ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : run ? <RefreshCw className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
                {busy ? "Working..." : run ? "Run again" : "Run survey workflow"}
              </button>
              {run && !busy && (
                <button type="button" onClick={clearRun} data-testid="button-clear-run"
                  className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-semibold hover:bg-foreground/5">
                  Clear
                </button>
              )}
            </div>
          </div>

          <div role="status" aria-live="polite" className="mt-5 flex flex-wrap items-center gap-3 rounded-lg border border-border/60 bg-background/50 px-4 py-3 text-sm" data-testid="status-phase">
            {busy && <Loader2 className="h-4 w-4 animate-spin text-primary motion-reduce:animate-none" aria-hidden="true" />}
            {phase === "done" && <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />}
            {phase === "error" && <XCircle className="h-4 w-4 text-destructive" aria-hidden="true" />}
            <span>{phaseLabel[phase]}{restored && phase === "done" ? " (restored from this browser session and re-verified)" : ""}</span>
            {trust && <span className="font-mono text-xs text-muted-foreground">trust key {short(trust.keyFingerprint)}</span>}
          </div>
          {notice && <p className="mt-3 text-sm text-muted-foreground" role="status" data-testid="text-notice">{notice}</p>}

          {phase === "error" && error && (
            <div role="alert" className="mt-4 rounded-lg border border-destructive/50 bg-destructive/10 p-4" data-testid="alert-error">
              <p className="flex items-center gap-2 font-semibold text-destructive"><XCircle className="h-4 w-4" aria-hidden="true" /> The run did not verify</p>
              <p className="mt-1 text-sm">{error}</p>
              {verification && !verification.ok && (
                <ul className="mt-3 space-y-1 text-sm">
                  {verification.checks.map((c) => (
                    <li key={c.label} className="flex items-center gap-2">
                      {c.ok ? <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" /> : <XCircle className="h-4 w-4 text-destructive" aria-hidden="true" />}
                      {c.label}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-xs text-muted-foreground">Results and downloads are withheld until verification passes.</p>
              <button type="button" onClick={start} data-testid="button-retry"
                className="mt-3 inline-flex items-center gap-2 rounded-lg border border-destructive/50 px-4 py-2 text-sm font-semibold hover:bg-destructive/10">
                <RefreshCw className="h-4 w-4" aria-hidden="true" /> Retry
              </button>
            </div>
          )}
        </section>

        {/* Empty state */}
        {!ok && !busy && phase !== "error" && (
          <div className="rounded-xl border border-dashed border-border p-8 text-center" data-testid="empty-state">
            <Table2 className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <p className="mt-3 font-semibold">No run on screen</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">Run the workflow to see the source rows, screening statistics, AI findings and verification checks. Nothing is shown until it verifies.</p>
          </div>
        )}

        {busy && (
          <div className="grid gap-4 md:grid-cols-2" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => <div key={i} className="h-40 animate-pulse rounded-xl border border-border bg-card/60 motion-reduce:animate-none" />)}
          </div>
        )}

        {ok && payload && run && trust && verification && (
          <div ref={resultRef} tabIndex={-1} className="space-y-6 outline-none">
            {/* Review state + verification */}
            <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
              <Section id="verify" icon={Fingerprint} kicker="What cryptography verifies" title="Signature and hash checks">
                <ul className="space-y-2" data-testid="list-checks">
                  {verification.checks.map((c, i) => (
                    <li key={c.label} className="flex items-start gap-2 text-sm" data-testid={`check-${i}`}>
                      {c.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />}
                      <span>{c.label}</span>
                    </li>
                  ))}
                </ul>
                <dl className="mt-5 grid gap-2 text-xs font-mono">
                  <div><dt className="text-muted-foreground">Run ID</dt><dd className="break-all" data-testid="text-run-id">{run.runId}</dd></div>
                  <div><dt className="text-muted-foreground">Payload SHA-256</dt><dd className="break-all">{run.payloadHash}</dd></div>
                  <div><dt className="text-muted-foreground">Source hash</dt><dd className="break-all">{payload.sourceHash}</dd></div>
                  <div><dt className="text-muted-foreground">Key fingerprint</dt><dd className="break-all">{trust.keyFingerprint}</dd></div>
                  <div><dt className="text-muted-foreground">Run created</dt><dd>{fmtTime(payload.createdAt)}</dd></div>
                </dl>
                <p className="mt-4 rounded-lg border border-amber-400/30 bg-amber-400/5 p-3 text-xs text-amber-200">
                  <KeyRound className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                  Scope: {trust.scope}. This is a process-scoped demonstration key, not an enrolled production identity. A valid signature proves the payload is unchanged since this server signed it, not that the data or conclusions are correct.
                </p>
              </Section>

              <Section id="review" icon={ShieldAlert} kicker="Human decision" title="Release status">
                <div className="rounded-lg border-2 border-amber-400/60 bg-amber-400/10 p-5 text-center" data-testid="status-review">
                  <p className="font-mono text-lg font-bold tracking-wider text-amber-300">PENDING / NOT APPROVED</p>
                  <p className="mt-1 text-xs font-mono text-muted-foreground">{payload.review.status} - releaseAuthorized: {String(payload.review.releaseAuthorized)}</p>
                </div>
                <p className="mt-4 text-sm text-muted-foreground">A qualified human reviewer must evaluate this evidence. This demo has no approval control by design.</p>
                <h3 className="mt-5 mb-2 text-sm font-semibold">Stated limits</h3>
                <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground" data-testid="list-limits">
                  {payload.limits.map((l) => <li key={l}>{l}</li>)}
                </ul>
              </Section>
            </div>

            {/* Source */}
            <Section id="source" icon={Table2} kicker="What was measured" title="Source data and provenance">
              <div className="mb-4 flex flex-wrap gap-2 text-xs">
                <Badge ok>{payload.source.reference.length} background rows</Badge>
                <Badge ok>{payload.source.survey.length} survey rows</Badge>
                <Badge ok>{payload.source.rocs.length} radionuclides</Badge>
                <Badge ok={false}>duplicate locations and negative values retained</Badge>
              </div>
              <dl className="mb-4 grid gap-2 text-sm sm:grid-cols-2">
                <div><dt className="text-xs text-muted-foreground">Source</dt><dd>{payload.source.provenance.source}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Workbook</dt><dd>{payload.source.provenance.workbook}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Units</dt><dd>{payload.source.provenance.units}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Workbook SHA-256</dt><dd className="break-all font-mono text-xs">{payload.source.provenance.workbookSha256}</dd></div>
              </dl>
              {payload.source.provenance.qualifications.length > 0 && (
                <ul className="mb-4 list-disc pl-5 text-xs text-amber-200/90">
                  {payload.source.provenance.qualifications.map((q) => <li key={q}>{q}</li>)}
                </ul>
              )}
              {rowFilter && (
                <p className="mb-2 text-sm" role="status">
                  Highlighting rows cited by an AI finding.{" "}
                  <button type="button" className="text-primary underline" onClick={() => setRowFilter(null)} data-testid="button-clear-highlight">Clear highlight</button>
                </p>
              )}
              {(["reference", "survey"] as const).map((set) => (
                <details key={set} className="mb-3 rounded-lg border border-border/60" open={set === "survey"}>
                  <summary className="cursor-pointer px-4 py-2 text-sm font-semibold">{set === "reference" ? "Background reference" : "Survey unit"} rows ({payload.source[set].length})</summary>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs font-mono">
                      <caption className="sr-only">{set} measurements</caption>
                      <thead>
                        <tr className="text-left text-muted-foreground">
                          <th scope="col" className="px-3 py-2">Record</th>
                          <th scope="col" className="px-3 py-2">Location</th>
                          {payload.source.rocs.map((r) => <th key={r.id} scope="col" className="px-3 py-2 whitespace-nowrap">{r.label}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {payload.source[set].map((row) => {
                          const hl = rowFilter?.split("|").includes(row.recordId);
                          return (
                            <tr key={row.recordId} className={`border-t border-border/40 ${hl ? "bg-primary/15" : ""}`} data-testid={`row-${set}-${row.recordId}`}>
                              <td className="px-3 py-1.5 whitespace-nowrap">{row.recordId}</td>
                              <td className="px-3 py-1.5 whitespace-nowrap">{row.id}</td>
                              {payload.source.rocs.map((r) => {
                                const v = row.values[r.id];
                                return <td key={r.id} className={`px-3 py-1.5 ${v < 0 ? "text-amber-300" : ""}`}>{fmtNum(v)}</td>;
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </details>
              ))}
            </Section>

            {/* Statistics */}
            <Section id="stats" icon={Sigma} kicker="Traceable analysis" title="Rank-sum screening by radionuclide">
              <p className="mb-4 rounded-lg border border-amber-400/30 bg-amber-400/5 p-3 text-sm text-amber-200">
                Both screening bases are unverified for site approval. Results are screening benchmarks only.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <caption className="sr-only">Statistical screening results</caption>
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th scope="col" className="px-3 py-2">Nuclide</th>
                      <th scope="col" className="px-3 py-2">Basis</th>
                      <th scope="col" className="px-3 py-2">Levels</th>
                      <th scope="col" className="px-3 py-2">Ref / survey rank sum</th>
                      <th scope="col" className="px-3 py-2">Critical</th>
                      <th scope="col" className="px-3 py-2">p</th>
                      <th scope="col" className="px-3 py-2">Screening null rejected</th>
                      <th scope="col" className="px-3 py-2">Checks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payload.statistics.map((s) => (
                      <tr key={s.id} className="border-t border-border/40 align-top" data-testid={`row-stat-${s.id}`}>
                        <td className="px-3 py-2 font-semibold">{payload.source.rocs.find((r) => r.id === s.id)?.label ?? s.id}</td>
                        <td className="px-3 py-2">
                          <div>{s.basis.label}</div>
                          <div className="text-muted-foreground">{s.basis.source} ({s.basis.units})</div>
                          <div className="text-amber-300/90">{s.basis.qualification}</div>
                        </td>
                        <td className="px-3 py-2 font-mono whitespace-nowrap">
                          {Object.entries(s.levels).map(([k, v]) => <div key={k}>{k}: {fmtNum(v)}</div>)}
                        </td>
                        <td className="px-3 py-2 font-mono">{fmtNum(s.referenceRankSum)} / {fmtNum(s.surveyRankSum)}</td>
                        <td className="px-3 py-2 font-mono">{fmtNum(s.criticalRankSum)}</td>
                        <td className="px-3 py-2 font-mono">{fmtNum(s.pValue)}</td>
                        <td className="px-3 py-2">{s.screeningNullRejected ? "Yes" : "No"}</td>
                        <td className="px-3 py-2 space-y-1">
                          <div><Badge ok={!!s.rankSumCheck}>rank-sum</Badge></div>
                          <div><Badge ok={s.referenceAgreement}>reference</Badge></div>
                          <div className="text-muted-foreground">{s.method}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>

            <div className="grid gap-6 lg:grid-cols-2">
              <Section id="qa" icon={AlertTriangle} kicker="Exceptions" title="QA challenge rows">
                <p className="mb-3 text-sm text-muted-foreground">Synthetic rows designed to fail. They are not part of the survey.</p>
                <div className="mb-4 grid grid-cols-3 gap-3 text-center">
                  {[["Rows", payload.qa.rows], ["Valid", payload.qa.validRows], ["Flagged", payload.qa.flaggedRows]].map(([l, v]) => (
                    <div key={l} className="rounded-lg border border-border/60 p-3">
                      <div className="font-mono text-2xl font-bold">{v}</div>
                      <div className="text-xs text-muted-foreground">{l}</div>
                    </div>
                  ))}
                </div>
                <ul className="space-y-1 text-sm font-mono">
                  {payload.qa.findings.map((f) => (
                    <li key={f.rowId} className="flex flex-wrap gap-2"><span>{f.rowId}</span><span className="text-amber-300">{f.codes.join(", ")}</span></li>
                  ))}
                </ul>
              </Section>

              <Section id="access" icon={Lock} kicker="Access cases" title="Same-process access checks">
                <p className="mb-3 text-sm text-muted-foreground">These checks retrieve public fixture data in the same server process. They do not demonstrate host, OS or customer-file enforcement.</p>
                <ul className="space-y-2">
                  {payload.access.map((a) => (
                    <li key={a.caseId} className="rounded-lg border border-border/60 p-3 text-sm" data-testid={`access-${a.caseId}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold capitalize">{a.caseId}</span>
                        <span className="font-mono text-xs">{a.decision}</span>
                      </div>
                      <div className="mt-1 text-xs font-mono text-muted-foreground">fixture reads: {a.fixtureReads} - source hash: {short(a.sourceHash)}</div>
                    </li>
                  ))}
                </ul>
              </Section>
            </div>

            {/* AI */}
            <Section id="ai" icon={Bot} kicker="What AI reviewed" title="AI review with cited source rows">
              <dl className="mb-4 grid gap-2 text-xs font-mono sm:grid-cols-2">
                <div><dt className="text-muted-foreground">Provider / model</dt><dd>{payload.ai.provider} / {payload.ai.model}</dd></div>
                <div><dt className="text-muted-foreground">Response ID</dt><dd className="break-all">{payload.ai.responseId}</dd></div>
                <div><dt className="text-muted-foreground"><Clock className="mr-1 inline h-3 w-3" aria-hidden="true" />AI review produced</dt><dd>{fmtTime(payload.ai.createdAt)}</dd></div>
                <div><dt className="text-muted-foreground">Input / output hash</dt><dd className="break-all">{short(payload.ai.inputHash)} / {short(payload.ai.outputHash)}</dd></div>
              </dl>
              <p className="mb-4 text-xs text-muted-foreground">The timestamps identify this recorded review and evidence run. Repeat visitors may receive the same run; a timestamp difference alone does not prove replay. Source-row citations were validated server-side.</p>
              <p className="mb-4 text-sm leading-relaxed">{payload.ai.summary}</p>
              <ol className="space-y-3">
                {payload.ai.findings.map((f, i) => {
                  const key = f.sourceRecordIds.join("|");
                  return (
                    <li key={i} className="rounded-lg border border-border/60 p-4" data-testid={`ai-finding-${i}`}>
                      <p className="text-sm">{f.observation}</p>
                      <p className="mt-2 text-sm text-primary">Review action: {f.reviewAction}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {f.sourceRecordIds.map((id) => <code key={id} className="rounded bg-foreground/5 px-1.5 py-0.5 text-xs">{id}</code>)}
                        <button type="button" onClick={() => { setRowFilter(key); document.getElementById("source")?.scrollIntoView({ behavior: "smooth" }); }}
                          className="text-xs text-primary underline" data-testid={`button-show-rows-${i}`}>Show cited rows</button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </Section>

            {/* Downloads */}
            <Section id="downloads" icon={Download} kicker="Evidence package" title="Take it offline">
              <p className="mb-4 text-sm text-muted-foreground">Available only because verification passed. The HTML report embeds the signed JSON and verifier so a reviewer can re-check it without this site.</p>
              <div className="flex flex-wrap gap-3">
                {[
                  { k: "Review report (HTML)", icon: Download, primary: true, fn: () => downloadRadiologicalEvidence(run, trust, verification) },
                  { k: "Signed JSON", icon: FileJson, fn: () => downloadRadiologicalJson(run, trust) },
                  { k: "Source CSV", icon: FileSpreadsheet, fn: () => downloadRadiologicalCsv(payload) },
                  { k: "Standalone verifier", icon: FileCode2, fn: () => downloadRadiologicalVerifier() },
                ].map((d) => (
                  <button key={d.k} type="button" disabled={!!downloading} onClick={() => doDownload(d.k, d.fn)}
                    data-testid={`button-download-${d.k.toLowerCase().replace(/[^a-z]+/g, "-")}`}
                    className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-60 ${d.primary ? "bg-primary text-primary-foreground hover:bg-primary/90" : "border border-border hover:bg-foreground/5"}`}>
                    {downloading === d.k ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <d.icon className="h-4 w-4" aria-hidden="true" />}
                    {d.k}
                  </button>
                ))}
              </div>
            </Section>
          </div>
        )}

        <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-border/50 pt-6 text-sm text-muted-foreground">
          <p>Guardian Posse - custom application development. Demonstration only; no regulatory release is claimed.</p>
          <a href="https://calendly.com/guardianposse/30min" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline" data-testid="link-contact">
            Talk to us <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </footer>
      </div>
    </main>
  );
}
