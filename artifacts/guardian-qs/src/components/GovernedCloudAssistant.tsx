import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { GovernedCloudConsultationResult, InferenceExecutionTrace } from "@workspace/api-client-react";
import type { JacobCloudAssistantProps } from "@workspace/jacob-shell";
import { useAuth } from "@/lib/authContext";
import { spiderclawRequest } from "@/lib/spiderclaw-request";
import { InferenceExecutionDetails } from "./InferenceExecutionDetails";

interface HistoryRow {
  id: number; created_at: string; model: string; route: string; outcome: string;
  receipt_hash: string | null; execution?: InferenceExecutionTrace | null;
}

export function GovernedCloudAssistant(props: JacobCloudAssistantProps) {
  const auth = useAuth();
  // A changing identity or approved input unmounts answers and aborts requests.
  // Same-account token renewal does not erase the operator's draft.
  const scope = JSON.stringify([auth.authSource, auth.userId, auth.apiSessionIdentity, auth.apiSessionEpoch,
    auth.isSignedIn, auth.apiSessionStatus === "error"]);
  return <CloudAssistantForm key={JSON.stringify([scope, props.workflow, props.calculator, props.context])}
    {...props} scope={scope} />;
}

function CloudAssistantForm({ workflow, title, calculator, context, scope }: JacobCloudAssistantProps & { scope: string }) {
  const auth = useAuth();
  const isCalculator = workflow.startsWith("calculator-");
  const [question, setQuestion] = useState(isCalculator
    ? "Explain these results, their units and assumptions, important margins, and useful evidence for a human review." : "");
  const [approved, setApproved] = useState(false);
  const [approvedContext, setApprovedContext] = useState(context ?? "");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<GovernedCloudConsultationResult | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [verification, setVerification] = useState<{ id: number; message: string } | null>(null);
  const verificationController = useRef<AbortController | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => { controller.current?.abort(); verificationController.current?.abort(); }, []);
  const ready = auth.isSignedIn && auth.apiSessionStatus === "ready" && !!auth.userId;
  const history = useQuery({
    queryKey: ["governed-cloud-history", scope, workflow],
    enabled: ready, retry: false,
    queryFn: ({ signal }) => spiderclawRequest<{ rows: HistoryRow[] }>(
      `/agent/inference-audit?route=${encodeURIComponent(`sc-jacob/cloud/${workflow}`)}&limit=10`,
      { signal, cache: "no-store" }),
  });
  const valid = approved && question.trim().length > 0 && question.length <= 4000 && approvedContext.length <= 24000;
  async function verifyRecord(id: number) {
    verificationController.current?.abort();
    const active = new AbortController(); verificationController.current = active;
    setVerification({ id, message: "Checking retained receipt and keyed governance…" });
    try {
      const checked = await spiderclawRequest<{ bindingValid: boolean; governance: string }>(
        `/agent/inference-audit?verifyId=${id}`, { signal: active.signal, cache: "no-store" });
      if (!active.signal.aborted) setVerification({ id, message: checked.bindingValid && checked.governance === "AUTHENTICATED"
        ? "Receipt binding and matching keyed governance verified."
        : `Receipt review: ${checked.bindingValid ? "binding matched" : "binding not confirmed"}; governance ${checked.governance}.` });
    } catch {
      if (!active.signal.aborted) setVerification({ id, message: "Receipt verification could not complete. Retry verification." });
    }
  }
  async function send() {
    if (!ready || !valid || controller.current) return;
    const active = new AbortController(); controller.current = active;
    setPending(true); setFailure(null); setResult(null);
    try {
      const response = await spiderclawRequest<GovernedCloudConsultationResult>("/cloud/consultation", {
        method: "POST", signal: active.signal, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workflow, question: question.trim(), approvedNonCui: true,
          ...(calculator ? { calculator } : {}), ...(approvedContext ? { context: approvedContext } : {}) }),
      });
      if (!active.signal.aborted) setResult(response);
    } catch (error) {
      if (!active.signal.aborted) setFailure(error instanceof Error ? error.message : "Cloud consultation could not complete.");
    } finally {
      if (!active.signal.aborted) {
        setPending(false); void history.refetch();
        window.dispatchEvent(new Event("spiderclaw-audit-updated"));
      }
      if (controller.current === active) controller.current = null;
    }
  }
  return <section className="space-y-4 rounded-lg border border-border bg-card p-4 text-foreground" aria-label={title ?? "Jacob cloud assistance"}>
    <header>
      <h2 className="text-lg font-semibold">{title ?? (workflow === "cmmc" ? "Ask Jacob · CMMC evidence guidance" : "Ask Jacob · Cloud AI")}</h2>
      <p className="mt-1 text-xs font-semibold text-muted-foreground">GPT-5 mini · Cloud assistance · Governed execution records</p>
      <p className="mt-2 text-sm text-muted-foreground">Questions and approved context are processed through Replit AI Integrations / OpenAI, billed to Replit credits. Each attempt records authorization, model identity, settings, fingerprints, usage and outcome.</p>
    </header>
    {!auth.isSignedIn ? <button disabled={!auth.requestSignIn} className="rounded bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-50" onClick={() => auth.requestSignIn?.()}>Sign in to ask Jacob</button>
      : <>
        {!ready && <p role="status" className="text-sm">Connecting your account’s API session…</p>}
        <label className="block space-y-1 text-sm font-medium">
          <span>Question for Jacob</span>
          <textarea value={question} maxLength={4000} rows={3} disabled={pending}
            onChange={event => { setQuestion(event.target.value); setApproved(false); setResult(null); }}
            className="w-full rounded border border-border bg-background p-3 text-foreground"
            placeholder="Ask about approved evidence, a calculation, or a compliance workflow…" />
        </label>
        {context && <details className="text-sm">
          <summary className="cursor-pointer font-medium">Review or redact the calculator context to be sent</summary>
          <label className="mt-2 block space-y-1">
            <span>Approved calculator context</span>
            <textarea aria-label="Approved calculator context" rows={7} value={approvedContext} disabled={pending}
              onChange={event => { setApprovedContext(event.target.value); setApproved(false); setResult(null); }}
              className="w-full rounded border border-border bg-background p-3 font-mono text-xs text-foreground" />
          </label>
          <p className="mt-1 text-xs text-muted-foreground">Only the reviewed text above is sent. Editing it requires fresh approval.</p>
        </details>}
        {approvedContext.length > 24000 && <p role="alert">This context exceeds the 24,000-character cloud limit. Reduce the supplied data before sending.</p>}
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={approved} disabled={pending}
            onChange={event => setApproved(event.target.checked)} className="mt-1" />
          <span>I approve this question{context ? " and the displayed context" : ""} for non-CUI cloud processing. No credentials or private keys are included.</span>
        </label>
        <button disabled={!ready || !valid || pending} onClick={() => void send()}
          className="rounded bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50">
          {pending ? "Jacob is reviewing…" : isCalculator ? "Review with cloud AI" : "Ask Jacob"}
        </button>
      </>}
    {failure && <p role="alert" className="rounded border border-red-500/40 p-3 text-sm text-foreground">{failure}</p>}
    {result && <div className="space-y-3 border-t border-border pt-4">
      <p className="text-xs text-muted-foreground">Answered by {result.model} · Evidence record {result.evidence.id} · Governance {result.evidence.governance}</p>
      <p className="whitespace-pre-wrap text-sm leading-relaxed">{result.answer}</p>
      {result.review?.findings.map((finding, index) => <article key={index} className="rounded border border-border p-3">
        <p className="text-xs font-semibold uppercase text-muted-foreground">{finding.severity}</p>
        <h3 className="font-semibold">{finding.title}</h3><p className="mt-1 text-sm leading-relaxed">{finding.body}</p>
      </article>)}
      <InferenceExecutionDetails trace={result.trace} />
      {result.evidence.id !== undefined && <button className="text-sm underline" disabled={!ready}
        onClick={() => void verifyRecord(result.evidence.id!)}>Verify this receipt</button>}
      {verification?.id === result.evidence.id && <p role="status" className="text-sm">{verification?.message}</p>}
    </div>}
    {ready && <details className="border-t border-border pt-3 text-sm">
      <summary className="cursor-pointer font-semibold">Retained execution history</summary>
      <button className="my-2 underline" onClick={() => void history.refetch()}>Refresh history</button>
      {history.isError && <p role="alert">The retained history could not be read. Retry the history request.</p>}
      {!history.isLoading && !history.isError && !history.data?.rows.length && <p>No retained consultations in this workflow yet.</p>}
      <div className="space-y-3">{history.data?.rows.map(row => <article key={row.id} className="rounded border border-border p-3">
        <p className="mb-2 text-xs">{row.created_at} · {row.model} · {row.outcome} · Record {row.id}</p>
        {row.execution && <InferenceExecutionDetails trace={row.execution} />}
        <button className="mt-2 text-xs underline" onClick={() => void verifyRecord(row.id)}>Verify record {row.id}</button>
        {verification?.id === row.id && <p role="status" className="text-sm">{verification.message}</p>}
        <p className="mt-2 break-all font-mono text-xs">Receipt SHA-256: {row.receipt_hash ?? "Not recorded"}</p>
      </article>)}</div>
    </details>}
  </section>;
}

/** Root-owned renderer: child modules receive a UI slot, never credentials. */
export const renderGovernedCloudAssistant = (props: JacobCloudAssistantProps) => <GovernedCloudAssistant {...props} />;
