import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRunOfficeGovernanceDemo } from "@workspace/api-client-react";
import type { OfficeGovernanceDemoRun, OfficeGovernanceDemoReceipt } from "@workspace/api-client-react";
import { ShieldCheck, ShieldX, Clock, Download, Play, RefreshCw, FileJson, AlertTriangle, CheckCircle2, XCircle, KeyRound, Link2 } from "lucide-react";
import { ExecutionTimeline, SurveyCalculation, parsePayload, readNuclear } from "@/components/governance-telemetry/execution-timeline";
import { verifyOfficeDemoRun, type RunVerification } from "@/lib/office-demo-verifier";
import { downloadOfficeEvidence } from "@/lib/office-evidence-download";
import { Trefoil } from "@workspace/brand-tokens/Trefoil";
import { MARSSIM_SCOPE_NOTE } from "@workspace/brand-tokens/brand-baseline";

const STORAGE_KEY = "gp.nuclear-governance.last-run.v1";

const CASE_META: Record<string, { label: string; icon: typeof ShieldCheck; tone: string; office: string }> = {
  allowed: {
    label: "Allowed",
    icon: ShieldCheck,
    tone: "border-emerald-400/50 bg-emerald-400/[0.06] text-emerald-300",
    office: "Review agent reads the radiological survey summary inside its active grant.",
  },
  denied: {
    label: "Denied",
    icon: ShieldX,
    tone: "border-rose-400/50 bg-rose-400/[0.06] text-rose-300",
    office: "Same agent requests the restricted release package. It is outside the grant scope.",
  },
  expired: {
    label: "Expired",
    icon: Clock,
    tone: "border-amber-400/50 bg-amber-400/[0.06] text-amber-300",
    office: "Agent requests the survey summary again after the grant window closed.",
  },
};

const MISMATCH = "This response is not a generated-nuclear-records run (collector version mismatch). The service may still be publishing an older office profile. Nothing is shown; retry after the nuclear collector is published.";

function isNuclearRun(r: unknown): boolean {
  const receipts = (r as { receipts?: unknown } | null)?.receipts;
  if (!Array.isArray(receipts) || receipts.length === 0) return false;
  return receipts.every((x) => {
    const pl = parsePayload((x as { payloadJson?: unknown } | null)?.payloadJson);
    const pol = pl?.policy as { mode?: unknown } | undefined;
    return !!pol && typeof pol === "object" && pol.mode === "generated-nuclear-records";
  });
}

function errorMessage(err: unknown): { text: string; rateLimited: boolean } {
  const status = (err as { status?: number } | null)?.status;
  if (status === 429) return { text: "The governance service is busy or cooling down. Wait five seconds, then retry.", rateLimited: true };
  if (status) return { text: `The governance service returned HTTP ${status}. No result is shown.`, rateLimited: false };
  return { text: err instanceof Error ? err.message : "The governance service could not be reached.", rateLimited: false };
}

function Mono({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <span className={`font-mono text-[0.72rem] break-all text-slate-300 ${className}`}>{children}</span>;
}

export default function OfficeGovernanceDemo() {
  const runDemo = useRunOfficeGovernanceDemo();
  const [run, setRun] = useState<OfficeGovernanceDemoRun | null>(null);
  const [retained, setRetained] = useState(false);
  const [verification, setVerification] = useState<RunVerification | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<{ text: string; rateLimited: boolean } | null>(null);
  const [openRaw, setOpenRaw] = useState<number | null>(null);
  const runToken = useRef(0);

  useEffect(() => {
    document.title = "Governance Telemetry | Guardian Posse";
    let meta = document.querySelector('meta[name="description"]');
    if (!meta) { meta = document.createElement("meta"); meta.setAttribute("name", "description"); document.head.appendChild(meta); }
    meta.setAttribute("content", "Radiological record access governance: allowed, denied and expired decisions with signed execution logs and chained receipts, verified in your browser.");
  }, []);

  const verify = useCallback(async (r: OfficeGovernanceDemoRun) => {
    const token = runToken.current;
    setVerifying(true);
    setVerification(null);
    const v = await verifyOfficeDemoRun(r);
    if (token === runToken.current) { setVerification(v); setVerifying(false); }
  }, []);

  useEffect(() => {
    let disposed = false;
    const token = runToken.current;
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as OfficeGovernanceDemoRun;
      if (!isNuclearRun(parsed)) {
        try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* storage unavailable */ }
        setError({ text: `Retained run rejected. ${MISMATCH}`, rateLimited: false });
        return;
      }
      setVerifying(true);
      void verifyOfficeDemoRun(parsed).then(v => {
        if (disposed || token !== runToken.current) return;
        setVerifying(false);
        if (v.ok) {
          setRun(parsed); setRetained(true); setVerification(v);
        } else {
          try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* storage unavailable */ }
          setError({ text: "The retained run could not be verified. Run a fresh access check.", rateLimited: false });
        }
      });
    } catch {
      try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* storage unavailable */ }
      setVerifying(false);
      setError({ text: "The retained run could not be restored. Run a fresh access check.", rateLimited: false });
    }
    return () => { disposed = true; };
  }, []);

  const start = async () => {
    runToken.current += 1;
    setRun(null); setVerification(null); setVerifying(false); setRetained(false); setError(null); setOpenRaw(null);
    try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    try {
      const result = await runDemo.mutateAsync();
      if (!isNuclearRun(result)) { setError({ text: MISMATCH, rateLimited: false }); return; }
      setRun(result);
      try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(result)); } catch { /* ignore */ }
      void verify(result);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const pending = runDemo.isPending;
  const receiptVerification = (i: number) => verification?.receipts[i];
  const nuclear = useMemo(() => {
    const vp = verification?.ok ? verification.receipts[0]?.payload ?? null : null;
    return readNuclear(vp ?? parsePayload(run?.receipts[0]?.payloadJson));
  }, [run, verification]);

  return (
    <div className="evidence-brand gp-nuclear-brand min-h-[100dvh] bg-background text-foreground" data-testid="page-office-governance-demo">
      <div className="mx-auto max-w-6xl px-5 py-12 md:py-16">
        {/* Header */}
        <header className="grid gap-8 md:grid-cols-[1.4fr_1fr] md:items-end gp-green-chrome pb-10">
          <div>
            <p className="gp-nuclear-eyebrow mb-4"><Trefoil size={22} /> Governance Telemetry</p>
            <h1 className="text-3xl md:text-5xl font-semibold leading-[1.05]">
              Radiological record access,<br />
              <span className="text-primary">logged, signed and chained.</span>
            </h1>
            <p className="mt-5 text-base text-slate-300 max-w-xl leading-relaxed">
              For radiation-protection and nuclear engineering professionals: see the exact resource decision for each
              request, the timestamped gate events behind it and the cryptographically linked receipt, then verify the
              chain yourself.
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-5 text-sm space-y-2">
            <p className="text-[0.7rem] font-mono text-secondary" data-testid="text-provenance">Generated training records • API execution • no facility connection</p>
            <p className="font-semibold text-foreground">Request → policy → decision → log → receipt</p>
            <ul className="space-y-1.5 text-slate-300 list-disc pl-4">
              <li>Bind access to the agent, task and approved resource.</li>
              <li>Enforce scope and authorization time windows.</li>
              <li>Verify signed outcomes and receipt-chain integrity.</li>
            </ul>
            <details className="pt-2 text-xs text-slate-400" data-testid="details-execution-scope">
              <summary className="cursor-pointer text-primary">Execution scope and signing provenance</summary>
              <p className="mt-2">Requests are scripted against generated training records held on the server; no facility, plant historian, instrument or AI model is connected. Each run signs with a per-run ephemeral key: not an enrolled device, not an independent clock and not operating-system attestation.</p>
            </details>
          </div>
        </header>

        <div className="mt-8 grid gap-4 md:grid-cols-[1.4fr_1fr]">
          <p className="gp-scope-note" data-testid="text-marssim-scope">{MARSSIM_SCOPE_NOTE}</p>
          <nav aria-label="Where this fits in a project" className="rounded-lg border border-border bg-card p-4 text-base">
            <p className="font-semibold mb-2">Where this fits in a project</p>
            <p className="text-slate-300">This page shows step 4, human review and evidence. <a href="/" data-testid="link-project-path-home" className="text-[color:var(--gp-lsoa-green-soft)] underline underline-offset-4">See the full project path</a>.</p>
          </nav>
        </div>

        {/* Run control */}
        <section className="py-10 flex flex-col md:flex-row md:items-center gap-5 justify-between" aria-live="polite">
          <div>
            <h2 className="text-xl font-semibold">Governed access checks</h2>
            <p className="text-sm text-slate-400 mt-1">Agent: radiological-review-agent · Task: radiological-survey-review · Resource: radiological-survey-summary · Action: read.</p>
          </div>
          <div className="flex gap-3 flex-wrap">
            <button onClick={start} disabled={pending} data-testid="button-run-demo"
              className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-3 font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
              {pending ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {pending ? "Checking access" : run ? "Run fresh access checks" : "Run access checks"}
            </button>
            {run && (
              <>
                <button onClick={() => verify(run)} disabled={verifying} data-testid="button-verify"
                  className="inline-flex items-center gap-2 rounded-md border border-primary/50 px-4 py-3 text-sm font-semibold text-primary hover:bg-primary/10 disabled:opacity-60">
                  <KeyRound className="h-4 w-4" /> {verifying ? "Verifying" : "Verify independently"}
                </button>
                <button onClick={() => downloadOfficeEvidence(run)} data-testid="button-download-run"
                  className="inline-flex items-center gap-2 rounded-md border border-border px-4 py-3 text-sm font-semibold text-slate-200 hover:border-primary/50">
                  <Download className="h-4 w-4" /> Complete JSON
                </button>
              </>
            )}
          </div>
        </section>

        {error && (
          <div className="mb-8 rounded-lg border border-rose-400/50 bg-rose-400/[0.06] p-5 flex gap-4 items-start" data-testid="status-error" role="alert">
            <AlertTriangle className="h-5 w-5 text-rose-300 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold text-rose-200">{error.rateLimited ? "Rate limited" : error.text.includes("collector version mismatch") ? "Collector version mismatch" : "Run failed"}</p>
              <p className="text-sm text-slate-300 mt-1">{error.text}</p>
            </div>
            <button onClick={start} disabled={pending} data-testid="button-retry" className="rounded-md border border-rose-300/50 px-3 py-1.5 text-sm text-rose-200 hover:bg-rose-400/10">Retry</button>
          </div>
        )}

        {pending && (
          <div className="grid gap-4 md:grid-cols-3" data-testid="status-loading">
            {[0, 1, 2].map((i) => <div key={i} className="h-56 rounded-lg border border-border bg-card animate-pulse" />)}
          </div>
        )}

        {!run && !pending && !error && (
          <div className="rounded-lg border border-dashed border-border p-10 text-center text-slate-400" data-testid="status-empty">
            <FileJson className="h-8 w-8 mx-auto mb-3 text-primary/70" />
            <p>No run yet. Results appear here with three signed receipts.</p>
          </div>
        )}

        {run && (
          <>
            {retained && (
              <div className="mb-6 rounded-md border border-secondary/50 bg-secondary/[0.07] px-4 py-3 text-sm text-amber-200" data-testid="status-retained">
                Retained previous run from this browser session, not a fresh run. It has been re-verified below. Run again for a new result.
              </div>
            )}

            <div className="mb-6 flex flex-wrap items-center gap-3 text-xs">
              <span data-testid="status-chain" className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-semibold ${
                verification?.ok && !verifying ? "border-emerald-400/50 text-emerald-300" : "border-border text-slate-400"}`}>
                <Link2 className="h-3.5 w-3.5" />
                {verification?.ok && !verifying ? (retained ? "Retained chain verified" : "Governance chain active for this run") : verifying ? "Chain verification pending" : "Chain not verified"}
              </span>
              <span className="text-slate-400">Per-run status only, not fleet-wide. {retained ? "Restored from this session; historical, not current authorization." : "Fresh execution."}</span>
            </div>

            <SurveyCalculation ctx={nuclear} />

            {/* Verification summary */}
            <div data-testid="status-verification" className={`mb-8 rounded-lg border p-5 ${
              verifying || !verification ? "border-border bg-card" :
              verification.ok ? "border-emerald-400/50 bg-emerald-400/[0.05]" : "border-rose-400/50 bg-rose-400/[0.05]"}`}>
              <div className="flex items-start gap-3">
                {verifying || !verification ? <RefreshCw className="h-5 w-5 animate-spin text-primary mt-0.5" /> :
                  verification.ok ? <CheckCircle2 className="h-5 w-5 text-emerald-300 mt-0.5" /> : <XCircle className="h-5 w-5 text-rose-300 mt-0.5" />}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold">
                    {verifying || !verification ? "Verifying in your browser" :
                      verification.ok ? "All 3 receipts verified against the run's signing key" :
                      verification.unsupported ? "Not verified: this browser lacks Ed25519 support" : "Verification failed"}
                  </p>
                  {verification?.error && <p className="text-sm text-slate-300 mt-1">{verification.error}</p>}
                  <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                    A valid result proves these receipts were signed by this run's key and were not changed. It does not prove
                    external trust, a root of trust, hardware attestation, or acceptance by a Mac or Pi Hub.
                  </p>
                  {verification && (verification.runChecks?.length ?? 0) > 0 && (
                    <ul className="mt-3 grid gap-1 sm:grid-cols-3 text-xs">
                      {verification.runChecks.map((c) => (
                        <li key={c.id} className={c.status === "pass" ? "text-emerald-300" : "text-rose-300"}>
                          {c.status === "pass" ? "Pass" : "Fail"}: {c.label}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              <details className="mt-4 border-t border-border/50 pt-4">
              <summary className="cursor-pointer text-sm text-primary">Receipt identity, execution scope and signing provenance</summary>
              <dl className="mt-3 grid gap-x-6 gap-y-2 text-xs md:grid-cols-2">
                <div><dt className="text-slate-400">Run</dt><dd><Mono>{run.runId}</Mono></dd></div>
                <div><dt className="text-slate-400">Created</dt><dd><Mono>{run.createdAt}</Mono></dd></div>
                <div><dt className="text-slate-400">Key fingerprint (SHA-256 of SPKI)</dt><dd><Mono>{run.keyFingerprint}</Mono></dd></div>
                <div><dt className="text-slate-400">Mode</dt><dd><Mono>{run.mode}</Mono></dd></div>
                <div><dt className="text-slate-400">Signing trust</dt><dd className="text-slate-200">{run.signingTrust}</dd></div>
                <div><dt className="text-slate-400">Execution scope</dt><dd className="text-slate-200">{run.executionScope}</dd></div>
              </dl>
              </details>
            </div>

            <div className="mb-8 rounded-lg border border-border bg-card p-5 text-sm" data-testid="panel-offline-verifier">
              <p className="font-semibold">Verify offline with Node</p>
              <p className="text-slate-400 text-xs mt-1">Download the bundle and the dependency-free verifier. You pin the expected key fingerprint yourself; the verifier does not establish who issued the key.</p>
              <div className="flex flex-wrap gap-2 mt-3">
                <a href={`${import.meta.env.BASE_URL.replace(/\/$/, "")}/office-demo-verifier.mjs`} download="office-demo-verifier.mjs" data-testid="link-offline-verifier"
                  className="text-xs rounded border border-primary/50 px-2.5 py-1.5 text-primary hover:bg-primary/10 inline-flex items-center gap-1"><Download className="h-3 w-3" /> Offline verifier</a>
                <button onClick={() => downloadOfficeEvidence(run)} data-testid="button-download-bundle"
                  className="text-xs rounded border border-border px-2.5 py-1.5 text-slate-200 hover:border-primary/50 inline-flex items-center gap-1"><Download className="h-3 w-3" /> Signed evidence JSON</button>
              </div>
              <details className="mt-3">
                <summary className="cursor-pointer text-primary">Offline verification command and filenames</summary>
                <pre className="mt-3 rounded bg-background p-3 text-[0.7rem] font-mono whitespace-pre-wrap break-all text-slate-200" data-testid="text-offline-command">node office-demo-verifier.mjs governance-evidence-{run.runId}.json {run.keyFingerprint.replace(/^sha256:/i, "")}</pre>
              </details>
              <p className="mt-3 text-xs text-slate-300">Evidence downloads use an HTTP attachment in a new tab. If the preview or browser blocks saving, copy the complete JSON below and save it with the filename above.</p>
              <details className="mt-3">
                <summary className="cursor-pointer text-primary">Copyable complete evidence JSON</summary>
                <textarea aria-label="Complete evidence JSON" readOnly value={JSON.stringify(run, null, 2)}
                  onFocus={event => event.currentTarget.select()} className="mt-2 w-full h-48 bg-background border border-border rounded p-3 font-mono text-xs" />
              </details>
            </div>

            <p className="mb-3 text-xs text-slate-400" data-testid="text-run-retention">
              Retention: this browser session plus the signed JSON you download. The public endpoint has no authenticated operator and keeps no persistent server audit history.
            </p>
            <ExecutionTimeline receipts={run.receipts} authenticated={!!verification?.ok && !verifying} verifying={verifying} />

            {/* Receipts */}
            <div className="grid gap-5 lg:grid-cols-3">
              {run.receipts.map((r: OfficeGovernanceDemoReceipt, i: number) => {
                const meta = CASE_META[r.caseId] ?? CASE_META.denied;
                const Icon = meta.icon;
                const rv = receiptVerification(i);
                return (
                  <article key={i} className="rounded-lg border border-border bg-card flex flex-col" data-testid={`card-receipt-${r.caseId}`}>
                    <div className={`flex items-center justify-between rounded-t-lg border-b px-4 py-3 ${meta.tone}`}>
                      <span className="inline-flex items-center gap-2 font-semibold"><Icon className="h-4 w-4" /> {i + 1}. {meta.label}</span>
                      <span className="text-xs" data-testid={`status-receipt-verify-${i}`}>
                        {!rv ? (verifying ? "checking" : "unverified") : rv.ok ? "signature valid" : "FAILED"}
                      </span>
                    </div>
                    <div className="p-4 space-y-3 text-sm flex-1">
                      <p className="text-slate-300">{meta.office}</p>
                      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                        <dt className="text-slate-400">Resource</dt><dd><Mono>{r.resourceId}</Mono></dd>
                        <dt className="text-slate-400">Decision</dt><dd><Mono>{r.decision}</Mono></dd>
                        <dt className="text-slate-400">Reason</dt><dd><Mono>{r.reason}</Mono></dd>
                        <dt className="text-slate-400">Bytes read</dt><dd><Mono>{r.bytesRead}</Mono></dd>
                        <dt className="text-slate-400">Gate opens</dt><dd><Mono>{r.gateOpenCalls}</Mono></dd>
                        <dt className="text-slate-400">Receipt hash</dt><dd><Mono>{r.receiptHash}</Mono></dd>
                        <dt className="text-slate-400">Previous</dt><dd><Mono>{r.predecessorHash}</Mono></dd>
                      </dl>
                      {rv && rv.checks.some((c) => c.status === "fail") && (
                        <ul className="text-xs text-rose-300 space-y-0.5">
                          {rv.checks.filter((c) => c.status === "fail").map((c) => <li key={c.id}>Fail: {c.label}{c.detail ? ` (${c.detail})` : ""}</li>)}
                        </ul>
                      )}
                      {rv?.ok && <p className="text-xs text-emerald-300">{rv.checks.length} checks passed against the signed payload.</p>}
                    </div>
                    <div className="border-t border-border/60 px-4 py-3 flex gap-2">
                      <button onClick={() => setOpenRaw(openRaw === i ? null : i)} data-testid={`button-raw-${i}`}
                        className="text-xs rounded border border-border px-2.5 py-1.5 text-slate-200 hover:border-primary/50">
                        {openRaw === i ? "Hide signed payload" : "View signed payload"}
                      </button>
                      <button onClick={() => downloadOfficeEvidence(run, i)} data-testid={`button-download-${i}`}
                        className="text-xs rounded border border-border px-2.5 py-1.5 text-slate-200 hover:border-primary/50 inline-flex items-center gap-1">
                        <Download className="h-3 w-3" /> Receipt
                      </button>
                    </div>
                    {openRaw === i && (
                      <div className="border-t border-border/60 p-4 space-y-2" data-testid={`text-raw-${i}`}>
                        <p className="text-[0.7rem] text-slate-400">payloadJson (exact signed bytes)</p>
                        <pre className="max-h-72 overflow-auto rounded bg-background p-3 text-[0.68rem] font-mono whitespace-pre-wrap break-all text-slate-200">{r.payloadJson}</pre>
                        <p className="text-[0.7rem] text-slate-400">signatureBase64</p>
                        <pre className="rounded bg-background p-3 text-[0.68rem] font-mono break-all whitespace-pre-wrap text-slate-200">{r.signatureBase64}</pre>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        )}

        {/* How verification works */}
        <section className="mt-16 grid gap-8 md:grid-cols-2 border-t border-border/60 pt-10">
          <div>
            <h2 className="text-xl font-semibold mb-3">What your browser checks</h2>
            <ol className="text-sm text-slate-300 space-y-2 list-decimal pl-5">
              <li>Imports the run's Ed25519 public key (SPKI) with WebCrypto and checks its SHA-256 fingerprint.</li>
              <li>Verifies each Ed25519 signature using its protocol domain and exact signed payload bytes.</li>
              <li>Recomputes each receipt hash and follows the chain from 64 zeroes.</li>
              <li>Recomputes request and policy digests from the signed payload and checks run time binding.</li>
              <li>Confirms the cards above match the signed payload, in order 1 to 3, for this run.</li>
            </ol>
            <p className="text-xs text-slate-400 mt-4 leading-relaxed">
              Execution logs and gate-open counts come from same-process instrumentation on the server, not independent operating-system
              observation. Denied and expired cases must show zero opens and zero bytes. If anything is missing,
              altered, or your browser cannot run Ed25519, the result is shown as failed or not verified.
            </p>
          </div>
          <div>
            <h2 className="text-xl font-semibold mb-3">Trust boundaries</h2>
            <ul className="text-sm text-slate-300 space-y-2 list-disc pl-5" data-testid="list-trust-boundaries">
              <li>Signing key: generated per run, discarded after. Not an enrolled device or hardware identity.</li>
              <li>Timestamps: server process clock at gate instrumentation. No independent time source.</li>
              <li>Execution log and gate-open counts: same-process instrumentation, covered by the payload signature and receipt hash. No operating-system attestation.</li>
              <li>Records: generated training data. No facility, survey instrument or release decision is involved.</li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
