import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ReadinessGateSwitch, type ReadinessGateStep } from "@/components/ReadinessGateSwitch";

const RECEIVER_ADMISSION_GATES: readonly ReadinessGateStep[] = [
  {
    id: "binding-valid",
    label: "Record binding checksum valid",
    requirement: "Verify the retained audit record checksum matches its stored metadata with zero raw prompt retention.",
    evidenceSource: "GET /api/spiderclaw/agent/inference-audit?verifyId=<id> → bindingValid: true",
    fieldKey: "bindingValid",
    unmetValue: false,
    metValue: true,
  },
  {
    id: "governance-authenticated",
    label: "Governance chain record authenticated",
    requirement: "Confirm the linked governance record is cryptographically signed by an active authority.",
    evidenceSource: "GET /api/spiderclaw/agent/inference-audit?verifyId=<id> → governance: AUTHENTICATED",
    fieldKey: "governance",
    unmetValue: "UNVERIFIED",
    metValue: "AUTHENTICATED",
  },
  {
    id: "receiver-key-enrolled",
    label: "Receiver public key & policy admitted",
    requirement: "Enroll the receiving endpoint key and policy through the separate VeriGate admission workflow.",
    evidenceSource: "VeriGate admission → receiverPolicyAdmitted: true",
    fieldKey: "receiverPolicyAdmitted",
    unmetValue: false,
    metValue: true,
  },
  {
    id: "chain-freshness",
    label: "End-to-end chain continuity & freshness",
    requirement: "Re-verify parent hash linkage and receipt timestamp inside the receiver freshness window.",
    evidenceSource: "Receiver readback → receiverAdmission: VERIFIED",
    fieldKey: "receiverAdmission",
    unmetValue: "NOT_VERIFIED",
    metValue: "VERIFIED_SIMULATED",
  },
];

type HubTab = "status" | "briefing" | "audit";

interface Props {
  runningOnHub: boolean;
  request: <T>(path: string, options?: RequestInit) => Promise<T | null>;
  onOpenTab: (tab: HubTab) => void;
}

interface AuditSummary {
  rows: { id: number; event_id: string; source_kind: string; outcome: string }[];
  total: number;
  logging: "automatic-on-execution";
  rawContentRetained: false;
  receiverAdmission: "NOT_VERIFIED";
  provider: { isLocal: boolean; model: string };
  stats: {
    total_records: string; total_inferences: string; deterministic_outputs: string;
    unique_models: string; avg_duration_ms: string; total_tokens: string;
  };
}

interface CheckResult {
  ok: boolean;
  evidence: {
    status: "RECORDED" | "UNAVAILABLE"; id?: number; eventId?: string; receiptHash?: string;
    governance: "LINKED" | "UNAVAILABLE" | "NOT_ATTEMPTED"; receiverAdmission: "NOT_VERIFIED";
  };
  model: string;
  provider: "local" | "configured-hosted";
}

interface VerifyResult {
  id: number; eventId: string; bindingValid: boolean;
  governance: "AUTHENTICATED" | "UNVERIFIED" | "UNAVAILABLE";
  receiverAdmission: "NOT_VERIFIED"; explanation: string;
}

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const fmtTime = (d: Date) => d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" });
const num = (v: string | undefined) => {
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString() : "unknown";
};

const panel = "rounded-md border border-border bg-card/70";
const goldBtn = "inline-flex items-center justify-center rounded px-3.5 py-2 text-sm font-semibold bg-secondary text-secondary-foreground hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition";
const ghostBtn = "inline-flex items-center justify-center rounded px-3 py-1.5 text-xs font-medium border border-border text-white hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed transition";
const linkCls = "text-xs font-medium text-secondary underline-offset-2 hover:underline";

function Pill({ tone, children, testId }: { tone: "ok" | "warn" | "bad" | "info"; children: ReactNode; testId?: string }) {
  const map = {
    ok: "border-emerald-600/50 text-emerald-300 bg-emerald-400/5",
    warn: "border-amber-500/50 text-amber-300 bg-amber-400/5",
    bad: "border-rose-600/50 text-rose-300 bg-rose-400/5",
    info: "border-cyan-600/50 text-cyan-300 bg-cyan-400/5",
  } as const;
  return <span data-testid={testId} className={`inline-block rounded border px-1.5 py-0.5 font-mono text-[10px] tracking-wider ${map[tone]}`}>{children}</span>;
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className={`${panel} p-4`}>
      <div className="flex items-baseline gap-2.5">
        <span className="font-mono text-xs text-secondary">{String(n).padStart(2, "0")}</span>
        <h3 className="text-base font-semibold text-white">{title}</h3>
      </div>
      <div className="mt-2 space-y-2 text-sm text-muted-foreground">{children}</div>
    </li>
  );
}

function ErrorLine({ msg, onRetry, testId }: { msg: string; onRetry?: () => void; testId: string }) {
  return (
    <div role="alert" data-testid={testId} className="flex flex-wrap items-center gap-2 rounded border border-rose-600/40 bg-rose-500/5 px-3 py-2 text-xs text-rose-200">
      <span className="flex-1">{msg}</span>
      {onRetry && <button className={ghostBtn} onClick={onRetry} data-testid={`${testId}-retry`}>Retry</button>}
    </div>
  );
}

export default function SpiderclawInferenceWorkflow({ runningOnHub, request, onOpenTab }: Props) {
  const [summary, setSummary] = useState<AuditSummary | null>(null);
  const [summaryAt, setSummaryAt] = useState<Date | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState<{ result: CheckResult; at: Date } | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);

  const [verifying, setVerifying] = useState(false);
  const [verify, setVerify] = useState<{ result: VerifyResult; at: Date; source: string } | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const reqRef = useRef(request);
  reqRef.current = request;

  const loadSummary = useCallback(async () => {
    if (!runningOnHub) return;
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const d = await reqRef.current<AuditSummary>("/inference-audit?limit=1");
      if (!d) throw new Error("Agent Hub returned no audit summary");
      setSummary(d);
      setSummaryAt(new Date());
    } catch (e) {
      setSummaryError(`Refresh failed: ${errMsg(e)}. Earlier observation kept.`);
    } finally {
      setSummaryLoading(false);
    }
  }, [runningOnHub]);

  useEffect(() => {
    if (!runningOnHub) return;
    loadSummary();
    const h = () => { loadSummary(); };
    window.addEventListener("spiderclaw-audit-updated", h);
    return () => window.removeEventListener("spiderclaw-audit-updated", h);
  }, [runningOnHub, loadSummary]);

  const runVerify = useCallback(async (id: number, source: string) => {
    setVerifying(true);
    setVerify(null);
    setVerifyError(null);
    try {
      const d = await reqRef.current<VerifyResult>(`/inference-audit?verifyId=${encodeURIComponent(String(id))}`);
      if (!d) throw new Error("Agent Hub returned no verification result");
      setVerify({ result: d, at: new Date(), source });
    } catch (e) {
      setVerifyError(`Verification of record #${id} failed: ${errMsg(e)}`);
    } finally {
      setVerifying(false);
    }
  }, []);

  const runCheck = async () => {
    if (!runningOnHub || checking) return;
    setChecking(true);
    setCheck(null);
    setVerify(null);
    setCheckError(null);
    try {
      const d = await reqRef.current<CheckResult>("/inference-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operation: "run-check" }),
      });
      if (!d) throw new Error("Agent Hub returned no check result");
      if (!d.ok) throw new Error("Agent Hub reported the model check as not ok");
      setCheck({ result: d, at: new Date() });
      if (typeof d.evidence.id === "number") await runVerify(d.evidence.id, "this check");
    } catch (e) {
      setCheckError(`Model check failed: ${errMsg(e)}`);
    } finally {
      window.dispatchEvent(new Event("spiderclaw-audit-updated"));
      setChecking(false);
    }
  };

  const latest = summary?.rows[0];
  const ev = check?.result.evidence;

  return (
    <section className="space-y-4" data-testid="section-inference-workflow" aria-labelledby="inference-workflow-title">
      <header>
        <h2 id="inference-workflow-title" className="text-xl font-semibold text-white">Model check and retained evidence</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Four steps: confirm readiness, run one synthetic model check, review the retained record, verify it. Verification is an observation only; it does not authorise execution.
        </p>
      </header>

      {!runningOnHub && (
        <div className="rounded border border-cyan-500/35 bg-cyan-500/5 px-4 py-3 text-sm" data-testid="status-workflow-cloud">
          <p className="font-semibold text-cyan-300">Mac Hub execution required</p>
          <p className="mt-0.5 text-xs text-muted-foreground">Use the Hub execution message above to continue on your Hub computer. No checks or audit reads run from this cloud page.</p>
        </div>
      )}

      <ol className="grid gap-3 md:grid-cols-2">
        <Step n={1} title="Confirm provider readiness">
          <p>Open Status to see the configured provider and model. This page does not change model configuration.</p>
          {runningOnHub && summary && (
            <p className="font-mono text-xs text-white" data-testid="text-provider">
              {summary.provider.isLocal ? "local" : "hosted"} · {summary.provider.model}
            </p>
          )}
          <button className={ghostBtn} onClick={() => onOpenTab("status")} data-testid="button-open-status">Open Status tab</button>
        </Step>

        <Step n={2} title="Run one synthetic model check">
          <p>Sends a short fixed prompt to the configured {summary ? (summary.provider.isLocal ? "local" : "hosted") : "local or hosted"} provider. No project documents are sent. A hosted provider may incur provider usage. Nothing runs until you press the button.</p>
          {runningOnHub ? (
            <button className={goldBtn} onClick={runCheck} disabled={checking} aria-busy={checking} data-testid="button-run-check">
              {checking ? "Running check..." : "Run model check"}
            </button>
          ) : (
            <p className="text-xs italic">Available on the Hub only.</p>
          )}
          <div aria-live="polite">
            {checkError && <ErrorLine msg={checkError} testId="error-check" />}
            {check && ev && (
              <div className="mt-1 space-y-1 rounded border border-border bg-background/40 p-2.5 font-mono text-[11px]" data-testid="result-check">
                <div className="flex flex-wrap gap-1.5">
                  <Pill tone="info">MODEL RESPONDED</Pill>
                  <Pill tone={ev.status === "RECORDED" ? "ok" : "warn"} testId="status-evidence">RECORD {ev.status}</Pill>
                  <Pill tone={ev.governance === "LINKED" ? "info" : "warn"}>CHAIN {ev.governance}</Pill>
                  <Pill tone="warn">RECEIVER NOT_VERIFIED</Pill>
                </div>
                <p className="text-white">{check.result.model} · {check.result.provider}</p>
                {ev.id !== undefined && <p>record #{ev.id} {ev.eventId ? `· ${ev.eventId}` : ""}</p>}
                {ev.receiptHash && <p className="break-all">checksum {ev.receiptHash}</p>}
                <p className="font-sans text-muted-foreground">Checked {fmtTime(check.at)}. A response proves the provider answered, not that output is correct. LINKED means a chain link was written, not that it is verified. The checksum is not a signature.</p>
              </div>
            )}
          </div>
        </Step>

        <Step n={3} title="Review retained audit">
          <p>This inference audit keeps hashes and metadata, not raw prompts or replies. RAG documents, chat messages and briefings retain content in their own existing storage. Deterministic output is counted separately and is not model inference.</p>
          {runningOnHub && (
            <>
              {summaryLoading && !summary && (
                <div className="grid grid-cols-2 gap-2" aria-busy="true" aria-label="Loading audit summary">
                  {[0, 1, 2, 3].map(i => <div key={i} className="h-11 animate-pulse rounded bg-muted" />)}
                </div>
              )}
              {summary && (
                <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="stats-audit">
                  {[
                    ["Records", summary.stats.total_records],
                    ["Model attempts", summary.stats.total_inferences],
                    ["Deterministic", summary.stats.deterministic_outputs],
                    ["Models", summary.stats.unique_models],
                    ["Avg ms", summary.stats.avg_duration_ms],
                    ["Tokens", summary.stats.total_tokens],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded border border-border px-2 py-1.5">
                      <dt className="text-[10px] uppercase tracking-wider">{k}</dt>
                      <dd className="font-mono text-sm font-bold text-white">{num(v)}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {summary && summary.total === 0 && <p className="text-xs" data-testid="text-audit-empty">The Hub reported no retained records yet. Run step 2 to create one.</p>}
              {summaryError && <ErrorLine msg={summaryError} onRetry={loadSummary} testId="error-summary" />}
              {!summary && !summaryLoading && !summaryError && <p className="text-xs">No observation yet.</p>}
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <button className={ghostBtn} onClick={loadSummary} disabled={summaryLoading} data-testid="button-refresh-summary">
                  {summaryLoading ? "Refreshing..." : "Refresh"}
                </button>
                <span data-testid="text-summary-time">{summaryAt ? `Observed ${fmtTime(summaryAt)}` : "Not yet observed"}</span>
              </div>
            </>
          )}
          <button className={ghostBtn} onClick={() => onOpenTab("audit")} data-testid="button-open-audit">Open Audit tab</button>{" "}
          <button className={ghostBtn} onClick={() => onOpenTab("briefing")} data-testid="button-open-briefing">Open Briefing tab</button>
        </Step>

        <Step n={4} title="Verify a retained record">
          <p>Read-only binding check of one record. It does not run anything and is not permission to execute.</p>
          {runningOnHub && (
            <>
              {latest ? (
                <p className="font-mono text-[11px]" data-testid="text-latest-record">latest #{latest.id} · {latest.source_kind} · {latest.outcome}</p>
              ) : summary ? <p className="text-xs">No retained record to verify.</p> : null}
              <button
                className={goldBtn}
                disabled={!latest || verifying}
                aria-busy={verifying}
                onClick={() => latest && runVerify(latest.id, "latest retained record")}
                data-testid="button-verify-latest"
              >
                {verifying ? "Verifying..." : "Verify latest record"}
              </button>
              <div aria-live="polite">
                {verifyError && <ErrorLine msg={verifyError} onRetry={latest ? () => runVerify(latest.id, "latest retained record") : undefined} testId="error-verify" />}
                {verify && (
                  <div className="mt-1 space-y-1 rounded border border-border bg-background/40 p-2.5 text-[11px]" data-testid="result-verify">
                    <div className="flex flex-wrap gap-1.5">
                      <Pill tone={verify.result.bindingValid ? "ok" : "bad"} testId="status-binding">BINDING {verify.result.bindingValid ? "VALID" : "INVALID"}</Pill>
                      <Pill tone={verify.result.governance === "AUTHENTICATED" ? "ok" : verify.result.governance === "UNVERIFIED" ? "warn" : "bad"}>GOVERNANCE RECORD {verify.result.governance}</Pill>
                      <Pill tone="warn">RECEIVER NOT_VERIFIED</Pill>
                    </div>
                    <p className="font-mono text-white">record #{verify.result.id} · {verify.result.eventId}</p>
                    <p>{verify.result.explanation}</p>
                    <p>Observed {fmtTime(verify.at)} for {verify.source}.</p>
                  </div>
                )}
              </div>
            </>
          )}
        </Step>
      </ol>

      <ReadinessGateSwitch
        id="spiderclaw-receiver-admission"
        kind="NOT_VERIFIED"
        subject="SpiderClaw receiver admission"
        gates={RECEIVER_ADMISSION_GATES}
      />

      <footer className={`${panel} flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-xs text-muted-foreground`}>
        <span>Receiver admission is a separate, manual workflow. Nothing is handed off automatically.</span>
        <a href="/verigate-admission" className={linkCls} data-testid="link-verigate-admission">VeriGate admission</a>
        <a href="/governance-chains" className={linkCls} data-testid="link-governance-chains">Governance chains</a>
      </footer>
    </section>
  );
}
