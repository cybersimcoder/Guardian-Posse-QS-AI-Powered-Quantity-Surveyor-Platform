import { useCallback, useEffect, useRef, useState } from "react";
import { useRunRtosTelemetry } from "@workspace/api-client-react";
import type { RtosTelemetryRun } from "@workspace/api-client-react";
import { Cpu, ShieldX, Clock, Download, Play, RefreshCw, FileJson, AlertTriangle, CheckCircle2, XCircle, Link2, Timer } from "lucide-react";
import { verifyRtosTelemetry, type RtosVerification } from "@/lib/rtos-telemetry-verifier";
import {
  STORAGE_KEY, validateRun, parsePayload, isObj, str, num, bool, nullableStr, digitStr, readLog, downloadRtosEvidence, type Field,
} from "@/components/rtos-telemetry/rtos-packet";
import { TargetReportPanel } from "@/components/rtos-telemetry/TargetReportPanel";

const CASE_META: Record<string, { label: string; icon: typeof Cpu; tone: string; text: string }> = {
  allowed: { label: "Allowed", icon: Cpu, tone: "border-emerald-400/50 bg-emerald-400/[0.06] text-emerald-300",
    text: "Task is inside the grant. The fixed bounded digest worker is started and measured." },
  denied: { label: "Denied", icon: ShieldX, tone: "border-rose-400/50 bg-rose-400/[0.06] text-rose-300",
    text: "Task identifier is outside the allowed set. The gate refuses; no worker may start." },
  expired: { label: "Expired", icon: Clock, tone: "border-amber-400/50 bg-amber-400/[0.06] text-amber-300",
    text: "Grant lease has closed before execution. The gate refuses; no worker may start." },
};
const DECISIONS: Record<string, readonly string[]> = {
  allowed: ["completed", "deadline_missed", "timeout", "failed"], denied: ["denied"], expired: ["expired"],
};

function errorMessage(err: unknown): { text: string; rateLimited: boolean } {
  const status = (err as { status?: number } | null)?.status;
  if (status === 429) return { text: "The execution service is cooling down. Wait a few seconds, then retry.", rateLimited: true };
  if (status) return { text: `The execution service returned HTTP ${status}. No result is shown.`, rateLimited: false };
  return { text: err instanceof Error ? err.message : "The execution service could not be reached.", rateLimited: false };
}

function V({ f, testId }: { f: Field; testId?: string }) {
  return <span data-testid={testId} data-state={f.state} className={`font-mono text-[0.72rem] break-all ${f.state === "ok" ? "text-slate-100" : f.state === "invalid" ? "text-rose-300" : "text-amber-300"}`}>{f.text}</span>;
}

export default function RtosTelemetry() {
  const exec = useRunRtosTelemetry();
  const [run, setRun] = useState<RtosTelemetryRun | null>(null);
  const [retained, setRetained] = useState(false);
  const [verification, setVerification] = useState<RtosVerification | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<{ text: string; rateLimited: boolean; title?: string } | null>(null);
  const [openRaw, setOpenRaw] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const token = useRef(0);

  useEffect(() => {
    document.title = "RTOS Telemetry | Guardian Posse";
    let meta = document.querySelector('meta[name="description"]');
    if (!meta) { meta = document.createElement("meta"); meta.setAttribute("name", "description"); document.head.appendChild(meta); }
    meta.setAttribute("content", "Governed task execution on a hosted API: gate decisions, measured elapsed time with stated boundaries, and chained Ed25519 receipts verified in your browser.");
  }, []);

  const verify = useCallback(async (r: RtosTelemetryRun) => {
    const t = token.current;
    setVerifying(true); setVerification(null);
    let v: RtosVerification;
    try { v = await verifyRtosTelemetry(r); } catch (e) { v = { ok: false, error: e instanceof Error ? e.message : "Verifier failed", verifiedAt: new Date().toISOString(), receipts: [] }; }
    if (t === token.current) { setVerification(v); setVerifying(false); }
  }, []);

  // Restore only; never calls the execution endpoint.
  useEffect(() => {
    let disposed = false;
    const t = token.current;
    const drop = (text: string) => { try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* storage unavailable */ } setError({ text, rateLimited: false, title: "Retained packet rejected" }); };
    let parsed: unknown;
    try { const raw = sessionStorage.getItem(STORAGE_KEY); if (!raw) return; parsed = JSON.parse(raw); }
    catch { drop("The retained packet could not be read. Execute a fresh run."); return; }
    const valid = validateRun(parsed);
    if (!valid.ok) { drop(valid.reason); return; }
    setVerifying(true);
    void verifyRtosTelemetry(valid.run).catch(() => null).then(v => {
      if (disposed || t !== token.current) return;
      setVerifying(false);
      if (v?.ok) { setRun(valid.run); setRetained(true); setVerification(v); }
      else drop("The retained packet failed verification and was discarded. Execute a fresh run.");
    });
    return () => { disposed = true; };
  }, []);

  const start = async () => {
    token.current += 1;
    setRun(null); setVerification(null); setVerifying(false); setRetained(false); setError(null); setOpenRaw(null); setCopied(false);
    try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    try {
      const result: unknown = await exec.mutateAsync();
      const valid = validateRun(result);
      if (!valid.ok) { setError({ text: valid.reason, rateLimited: false, title: "Packet rejected" }); return; }
      setRun(valid.run);
      try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(valid.run)); } catch { /* ignore */ }
      void verify(valid.run);
    } catch (e) { setError(errorMessage(e)); }
  };

  const copyJson = async () => {
    if (!run) return;
    try { await navigator.clipboard.writeText(JSON.stringify(run, null, 2)); setCopied(true); } catch { setCopied(false); }
  };

  const pending = exec.isPending;
  const verified = !!verification?.ok && !verifying;
  const payloadAt = (i: number) => (verified ? verification!.receipts[i]?.payload ?? null : null) ?? parsePayload(run?.receipts[i]?.payloadJson);
  const logs = run ? run.receipts.map((_, i) => readLog(payloadAt(i))) : [];
  const totalEvents = logs.reduce((n, l) => n + l.events.length, 0);
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const fp = run?.keyFingerprint.replace(/^sha256:/i, "") ?? "";

  return (
    <div className="evidence-brand min-h-[100dvh] bg-background text-foreground" data-testid="page-rtos-telemetry">
      <div className="mx-auto max-w-6xl px-5 py-12 md:py-16">
        <header className="grid gap-8 md:grid-cols-[1.4fr_1fr] md:items-end border-b border-border/60 pb-10">
          <div>
            <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[#b9baff] mb-4">RTOS Telemetry</p>
            <h1 className="text-3xl md:text-5xl font-semibold leading-[1.05]">
              Governed task execution,<br /><span className="text-primary">measured at stated boundaries.</span>
            </h1>
            <p className="mt-5 text-base text-slate-300 max-w-xl leading-relaxed">
              For RTOS engineers: execute a fixed governed task, read the gate decision, the measured interval and every
              instrumented event, then check the signed receipt chain yourself. Numbers here are observations, not timing claims.
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card p-5 text-sm space-y-2">
            <p className="text-[0.7rem] font-mono text-secondary" data-testid="text-provenance">Hosted API execution · hosted-posix · target connected: false</p>
            <p className="font-semibold">Request → gate → worker → measurement → log → receipt</p>
            <ul className="space-y-1.5 text-slate-300 list-disc pl-4">
              <li>Budget 1000 ms is a configured observation budget, not WCET.</li>
              <li>No deterministic-timing, bare-metal scheduling or attested-clock claim.</li>
              <li>No live hardware controls are exposed.</li>
            </ul>
            <details className="pt-2 text-xs text-slate-400" data-testid="details-execution-scope">
              <summary className="cursor-pointer text-primary">Measurement boundary and signing provenance</summary>
              <p className="mt-2">Elapsed time is read with process.hrtime.bigint on the API host. It includes the gate, worker startup, the actual bounded digest and awaited cleanup; it excludes receipt signing. The source is this hosted API, not an installed Mac producer or Pi. Each run signs with an ephemeral per-run key: not an enrolled identity and not source approval.</p>
            </details>
          </div>
        </header>

        <section className="py-10 flex flex-col md:flex-row md:items-center gap-5 justify-between" aria-live="polite">
          <div>
            <h2 className="text-xl font-semibold">Fixed hosted work</h2>
            <p className="text-sm text-slate-400 mt-1">Task: bounded-digest · Action: execute · Cases: allowed, denied, expired · Mode: hosted-posix.</p>
          </div>
          <div className="flex gap-3 flex-wrap">
            <button onClick={start} disabled={pending} data-testid="button-run"
              className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-3 font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
              {pending ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {pending ? "Executing" : run ? "Execute fresh run" : "Execute governed run"}
            </button>
            {run && (
              <>
                <button onClick={() => verify(run)} disabled={verifying} data-testid="button-verify"
                  className="inline-flex items-center gap-2 rounded-md border border-primary/50 px-4 py-3 text-sm font-semibold text-primary hover:bg-primary/10 disabled:opacity-60">
                  <Link2 className="h-4 w-4" /> {verifying ? "Verifying" : "Verify independently"}
                </button>
                <button onClick={() => downloadRtosEvidence(run)} data-testid="button-download"
                  className="inline-flex items-center gap-2 rounded-md border border-border px-4 py-3 text-sm font-semibold text-slate-200 hover:border-primary/50">
                  <Download className="h-4 w-4" /> Signed evidence JSON
                </button>
              </>
            )}
          </div>
        </section>

        {error && (
          <div className="mb-8 rounded-lg border border-rose-400/50 bg-rose-400/[0.06] p-5 flex gap-4 items-start" data-testid="status-error" role="alert">
            <AlertTriangle className="h-5 w-5 text-rose-300 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-semibold text-rose-200">{error.rateLimited ? "Rate limited" : error.title ?? "Run failed"}</p>
              <p className="text-sm text-slate-300 mt-1">{error.text}</p>
            </div>
            <button onClick={start} disabled={pending} data-testid="button-retry" className="rounded-md border border-rose-300/50 px-3 py-1.5 text-sm text-rose-200 hover:bg-rose-400/10">Retry</button>
          </div>
        )}

        {pending && (
          <div className="grid gap-4 md:grid-cols-3" data-testid="status-loading">
            {[0, 1, 2].map(i => <div key={i} className="h-56 rounded-lg border border-border bg-card animate-pulse" />)}
          </div>
        )}

        {!run && !pending && !error && (
          <div className="rounded-lg border border-dashed border-border p-10 text-center text-slate-400" data-testid="status-empty">
            <FileJson className="h-8 w-8 mx-auto mb-3 text-primary/70" />
            <p>Nothing executed in this session. Nothing runs until you press Execute.</p>
          </div>
        )}

        {run && (
          <>
            {retained && (
              <div className="mb-6 rounded-md border border-secondary/50 bg-secondary/[0.07] px-4 py-3 text-sm text-amber-200" data-testid="status-retained">
                Retained packet from this browser session, re-verified on restore. Historical, not current authorization. Execute again for a fresh result.
              </div>
            )}
            <div className="mb-6 flex flex-wrap items-center gap-3 text-xs">
              <span data-testid="status-chain" className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-semibold ${verified ? "border-emerald-400/50 text-emerald-300" : verification && !verifying ? "border-rose-400/50 text-rose-300" : "border-border text-slate-400"}`}>
                <Link2 className="h-3.5 w-3.5" />
                {verified ? (retained ? "Retained chain verified" : "Governance chain active for this run") : verifying ? "Chain verification pending" : verification ? "Chain verification failed" : "Chain not verified"}
              </span>
              <span className="text-slate-400">Per-run status only. {retained ? "Restored from this session." : "Fresh execution."}</span>
            </div>

            <div data-testid="status-verification" className={`mb-8 rounded-lg border p-5 ${verifying || !verification ? "border-border bg-card" : verification.ok ? "border-emerald-400/50 bg-emerald-400/[0.05]" : "border-rose-400/50 bg-rose-400/[0.05]"}`}>
              <div className="flex items-start gap-3">
                {verifying || !verification ? <RefreshCw className="h-5 w-5 animate-spin text-primary mt-0.5" /> : verification.ok ? <CheckCircle2 className="h-5 w-5 text-emerald-300 mt-0.5" /> : <XCircle className="h-5 w-5 text-rose-300 mt-0.5" />}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold">
                    {verifying || !verification ? "Verifying in your browser" : verification.ok ? `All ${verification.receipts.length} receipts verified against this run's key` : "Verification failed"}
                  </p>
                  {verification?.error && <p className="text-sm text-slate-300 mt-1" data-testid="text-verify-error">{verification.error}</p>}
                  {verification?.ok && <p className="text-xs text-slate-400 mt-1 font-mono">verified {verification.verifiedAt}{verification.trust ? ` · ${verification.trust}` : ""}</p>}
                  <p className="text-xs text-slate-400 mt-2 leading-relaxed">A valid result proves these receipts were signed by this run's ephemeral key and chained without alteration. It does not prove hardware identity, an attested clock, WCET or acceptance by a Mac or Pi.</p>
                </div>
              </div>
              <details className="mt-4 border-t border-border/50 pt-4">
                <summary className="cursor-pointer text-sm text-primary">Run identity and signing provenance</summary>
                <dl className="mt-3 grid gap-x-6 gap-y-2 text-xs md:grid-cols-2">
                  {([["Run", run.runId], ["Created", run.createdAt], ["Source", `${run.source} (Hosted API execution)`], ["Key fingerprint (SHA-256 of SPKI)", run.keyFingerprint], ["Signing trust", run.signingTrust], ["Execution scope", run.executionScope]] as const).map(([k, v]) => (
                    <div key={k}><dt className="text-slate-400">{k}</dt><dd className="font-mono text-[0.72rem] break-all text-slate-200">{v}</dd></div>
                  ))}
                </dl>
              </details>
            </div>

            <div className="mb-8 rounded-lg border border-border bg-card p-5 text-sm" data-testid="panel-offline-verifier">
              <p className="font-semibold">Verify offline with Node</p>
              <p className="text-slate-400 text-xs mt-1">The server re-verifies the bundle before returning it as an attachment. Pin the key fingerprint yourself; the verifier does not establish who issued the key.</p>
              <div className="flex flex-wrap gap-2 mt-3">
                <a href={`${base}/rtos-telemetry-verifier.mjs`} download="rtos-telemetry-verifier.mjs" data-testid="link-offline-verifier"
                  className="text-xs rounded border border-primary/50 px-2.5 py-1.5 text-primary hover:bg-primary/10 inline-flex items-center gap-1"><Download className="h-3 w-3" /> Offline verifier</a>
                <button onClick={() => downloadRtosEvidence(run)} data-testid="button-download-bundle"
                  className="text-xs rounded border border-border px-2.5 py-1.5 text-slate-200 hover:border-primary/50 inline-flex items-center gap-1"><Download className="h-3 w-3" /> rtos-evidence-{run.runId}.json</button>
                <button onClick={copyJson} data-testid="button-copy-json"
                  className="text-xs rounded border border-border px-2.5 py-1.5 text-slate-200 hover:border-primary/50">{copied ? "Copied" : "Copy complete JSON"}</button>
              </div>
              <pre className="mt-3 rounded bg-background p-3 text-[0.7rem] font-mono whitespace-pre-wrap break-all text-slate-200" data-testid="text-offline-command">node rtos-telemetry-verifier.mjs rtos-evidence-{run.runId}.json {fp}</pre>
              <details className="mt-3">
                <summary className="cursor-pointer text-primary">Complete evidence JSON</summary>
                <textarea aria-label="Complete evidence JSON" data-testid="textarea-json" readOnly value={JSON.stringify(run, null, 2)}
                  onFocus={e => e.currentTarget.select()} className="mt-2 w-full h-48 bg-background border border-border rounded p-3 font-mono text-xs" />
              </details>
            </div>

            <p className="mb-3 text-xs text-slate-400" data-testid="text-run-retention">Retention: this browser session plus the signed JSON you download. No server account history is kept for this public endpoint.</p>

            <div className="grid gap-5 lg:grid-cols-3 mb-10">
              {run.receipts.map((r, i) => {
                const p = payloadAt(i);
                const caseF = str(p, "caseId", ["allowed", "denied", "expired"]);
                const caseId = caseF.state === "ok" ? caseF.text : "";
                const meta = CASE_META[caseId];
                const Icon = meta?.icon ?? AlertTriangle;
                const m = isObj(p?.measurement) ? p!.measurement : undefined;
                const rv = verification?.receipts[i];
                const ws = num(p, "workerStarts");
                const refused = caseId === "denied" || caseId === "expired";
                const refusalBreach = refused && ((ws.state === "ok" && ws.text !== "0") || (typeof p?.outputSha256 === "string"));
                return (
                  <article key={i} className="rounded-lg border border-border bg-card flex flex-col" data-testid={`card-receipt-${caseId || i}`}>
                    <div className={`flex items-center justify-between rounded-t-lg border-b px-4 py-3 ${meta?.tone ?? "border-rose-400/50 text-rose-300"}`}>
                      <span className="inline-flex items-center gap-2 font-semibold"><Icon className="h-4 w-4" /> {i + 1}. {meta?.label ?? `case ${caseF.text}`}</span>
                      <span className="text-xs" data-testid={`status-receipt-verify-${i}`}>{!rv ? (verifying ? "checking" : "unverified") : rv.ok ? "signature valid" : "FAILED"}</span>
                    </div>
                    <div className="p-4 space-y-3 text-sm flex-1">
                      {meta && <p className="text-slate-300">{meta.text}</p>}
                      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                        <dt className="text-slate-400">Decision</dt><dd><V f={str(p, "decision", DECISIONS[caseId] ?? [])} testId={`text-decision-${i}`} /></dd>
                        <dt className="text-slate-400">Sequence</dt><dd><V f={num(p, "sequence")} /></dd>
                        <dt className="text-slate-400">Task</dt><dd><V f={str(p?.request, "taskId")} /></dd>
                        <dt className="text-slate-400">Worker starts</dt><dd><V f={ws} testId={`text-worker-${i}`} /></dd>
                        <dt className="text-slate-400">Iterations</dt><dd><V f={num(p, "iterations")} /></dd>
                        <dt className="text-slate-400">Output SHA-256</dt><dd><V f={refused && p?.outputSha256 === null ? { state: "ok", text: "none (no work output)" } : nullableStr(p, "outputSha256")} testId={`text-output-${i}`} /></dd>
                        <dt className="text-slate-400">Failure</dt><dd><V f={nullableStr(p, "failure")} /></dd>
                        <dt className="text-slate-400">Target connected</dt><dd><V f={bool(p, "targetConnected")} /></dd>
                      </dl>
                      <div className="rounded border border-border/70 bg-background/60 p-3" data-testid={`panel-measurement-${i}`}>
                        <p className="text-[0.68rem] uppercase tracking-wider text-slate-400 inline-flex items-center gap-1.5"><Timer className="h-3 w-3" /> Measurement</p>
                        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                          <dt className="text-slate-400">Elapsed ns</dt><dd><V f={digitStr(m, "elapsedNs")} testId={`text-elapsed-${i}`} /></dd>
                          <dt className="text-slate-400">Duration ms</dt><dd><V f={num(m, "durationMs")} /></dd>
                          <dt className="text-slate-400">Budget ms</dt><dd><V f={num(m, "budgetMs")} /> <span className="text-slate-500">observed budget, not WCET</span></dd>
                          <dt className="text-slate-400">Clock</dt><dd><V f={str(m, "clock")} /></dd>
                          <dt className="text-slate-400">Job executed</dt><dd><V f={bool(m, "jobExecuted")} /></dd>
                          <dt className="text-slate-400">Window</dt><dd><V f={str(m, "startedAt")} /><br /><V f={str(m, "endedAt")} /></dd>
                          <dt className="text-slate-400">Boundary</dt><dd><V f={str(m, "boundary")} /></dd>
                        </dl>
                      </div>
                      {refusalBreach && <p className="text-xs text-rose-300" data-testid={`status-refusal-breach-${i}`}>Invalid: a refused case reports worker activity or output.</p>}
                      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                        <dt className="text-slate-400">Receipt hash</dt><dd className="font-mono text-[0.7rem] break-all text-slate-300">{r.receiptHash}</dd>
                        <dt className="text-slate-400">Previous</dt><dd className="font-mono text-[0.7rem] break-all text-slate-300">{r.predecessorHash}</dd>
                      </dl>
                    </div>
                    <div className="border-t border-border/60 px-4 py-3">
                      <button onClick={() => setOpenRaw(openRaw === i ? null : i)} data-testid={`button-raw-${i}`}
                        className="text-xs rounded border border-border px-2.5 py-1.5 text-slate-200 hover:border-primary/50">{openRaw === i ? "Hide signed payload" : "View signed payload"}</button>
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

            <section className="mb-10 rounded-lg border border-border bg-card" data-testid="panel-execution-log">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-5 py-4">
                <div>
                  <h2 className="text-lg font-semibold">Signed execution log</h2>
                  <p className="text-xs font-mono text-slate-300" data-testid="text-log-count">
                    {run.receipts.length} receipts · {totalEvents} signed events ({logs.map(l => l.events.length).join(" + ")})
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">Same-process instrumentation on the API host. Offsets from process.hrtime.bigint; not an independent clock.</p>
                </div>
                <span data-testid="status-log-auth" className={`rounded border px-2.5 py-1 text-xs font-semibold ${verified ? "border-emerald-400/50 text-emerald-300" : "border-amber-400/50 text-amber-300"}`}>
                  {verified ? "Authenticated under this run's key" : verifying ? "Verifying, not yet authenticated" : "Unverified"}
                </span>
              </div>
              {logs.some(l => !l.present || l.malformed > 0) && (
                <p className="px-5 pt-3 text-xs text-amber-300" data-testid="status-log-malformed">
                  {logs.map((l, i) => !l.present ? `Receipt ${i + 1}: executionLog unavailable.` : l.malformed ? `Receipt ${i + 1}: ${l.malformed} invalid entries omitted.` : "").filter(Boolean).join(" ")}
                </p>
              )}
              {totalEvents === 0 ? (
                <p className="px-5 py-8 text-sm text-slate-400" data-testid="status-log-empty">No executionLog entries are present in the signed payloads. Nothing is inferred.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs" data-testid="table-execution-log">
                    <thead className="text-left text-slate-400 uppercase tracking-wider text-[0.62rem]">
                      <tr className="border-b border-border/60">
                        <th className="px-4 py-2">Receipt</th><th className="px-3 py-2">Seq</th><th className="px-3 py-2">Recorded</th><th className="px-3 py-2">Offset ns</th>
                        <th className="px-3 py-2">Event</th><th className="px-3 py-2">Outcome</th><th className="px-4 py-2">Message</th>
                      </tr>
                    </thead>
                    <tbody>
                      {logs.flatMap((l, ri) => l.events.map(e => (
                        <tr key={`${ri}-${e.sequence}`} className="border-b border-border/40 align-top" data-testid={`row-log-${ri}-${e.sequence}`}>
                          <td className="px-4 py-2.5 whitespace-nowrap font-semibold">{ri + 1}. {str(payloadAt(ri), "caseId").text}</td>
                          <td className="px-3 py-2.5 font-mono">{e.sequence}</td>
                          <td className="px-3 py-2.5 font-mono whitespace-nowrap">{e.recordedAt}</td>
                          <td className="px-3 py-2.5"><V f={e.monotonicOffsetNs} /></td>
                          <td className="px-3 py-2.5 font-mono text-primary">{e.eventType}</td>
                          <td className="px-3 py-2.5 font-mono">{e.outcome}</td>
                          <td className="px-4 py-2.5 text-slate-200 min-w-[14rem]">{e.message}
                            {Object.keys(e.details).length > 0 && (
                              <details className="mt-1"><summary className="cursor-pointer text-slate-400">details</summary>
                                <pre className="mt-1 font-mono text-[0.65rem] whitespace-pre-wrap break-all text-slate-300">{JSON.stringify(e.details, null, 1)}</pre></details>
                            )}
                          </td>
                        </tr>
                      )))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        <TargetReportPanel />

        <section className="mt-16 grid gap-8 md:grid-cols-2 border-t border-border/60 pt-10">
          <div>
            <h2 className="text-xl font-semibold mb-3">What the measurement covers</h2>
            <ul className="text-sm text-slate-300 space-y-2 list-disc pl-5">
              <li>Included: gate evaluation, worker startup, the actual bounded digest and awaited cleanup.</li>
              <li>Excluded: receipt signing and network transfer to your browser.</li>
              <li>Denied and expired cases must report zero worker starts and no output digest.</li>
              <li>Totals and event counts are read from each signed payload, never assumed.</li>
            </ul>
          </div>
          <div>
            <h2 className="text-xl font-semibold mb-3">Trust boundaries</h2>
            <ul className="text-sm text-slate-300 space-y-2 list-disc pl-5" data-testid="list-trust-boundaries">
              <li>Signing key: ephemeral per run. Not an enrolled identity or source approval.</li>
              <li>Clock: API host process clock. Not independently attested.</li>
              <li>Budget: configured observation budget. Not WCET or guaranteed deterministic timing.</li>
              <li>Source: hosted API (hosted-posix). Not an installed Mac producer, Pi or bare-metal scheduler.</li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
