import { useEffect, useRef, useState } from "react";
import type { OperationalLogExplanation as Explanation } from "@workspace/api-client-react";
import { apiHeaders, getApiBase } from "@/lib/api";
import { useAuth } from "@/lib/authContext";

export function OperationalLogExplanation({ eventId, eventVersion }: { eventId: number; eventVersion: string }) {
  const { userEmail, userId, authSource, isSignedIn, apiSessionStatus } = useAuth();
  const [answer, setAnswer] = useState<Explanation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    active.current?.abort();
    active.current = null;
    setAnswer(null); setError(""); setBusy(false);
    return () => { active.current?.abort(); active.current = null; };
  }, [eventId, eventVersion, userEmail, userId, authSource, isSignedIn, apiSessionStatus]);

  async function explain() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true); setError(""); setAnswer(null);
    try {
      const response = await fetch(`${getApiBase()}/api/log-agg/explain`, {
        method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ eventId }), signal: controller.signal,
      });
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) throw new Error("Sign in as an administrator to explain this log.");
        if (response.status === 404) throw new Error("This log entry is no longer available. Refresh the log list.");
        if (response.status === 429) throw new Error("Too many explanation requests. Wait a minute and try again.");
        throw new Error("Local AI explanation unavailable. Check the Hub's local model service. No cloud fallback was used.");
      }
      const result: Explanation = await response.json();
      if (result.eventId !== eventId || result.localOnly !== true || result.advisoryOnly !== true ||
          typeof result.whatHappened !== "string" || typeof result.limitation !== "string" ||
          !Array.isArray(result.possibleCauses) || !result.possibleCauses.every(c => typeof c === "string") ||
          !Array.isArray(result.suggestedChecks) || !result.suggestedChecks.every(c => typeof c === "string")) {
        throw new Error("The explanation response was invalid. The original log is unchanged.");
      }
      if (active.current === controller && !controller.signal.aborted) setAnswer(result);
    } catch (failure) {
      if (active.current === controller && !controller.signal.aborted) {
        setError(failure instanceof Error ? failure.message : "The local explanation could not be loaded.");
      }
    } finally {
      if (active.current === controller) { active.current = null; setBusy(false); }
    }
  }

  return <section aria-label={`Explanation for log ${eventId}`} className="mt-3 rounded-lg border border-sky-900 bg-slate-950 p-3 text-xs text-slate-300">
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={explain} disabled={busy}
        className="rounded border border-sky-700 bg-sky-950 px-3 py-2 font-semibold text-sky-200 hover:bg-sky-900 disabled:opacity-50">
        {busy ? "Explaining locally…" : answer ? "Explain again locally" : "Explain this log"}
      </button>
      <span className="text-slate-400">Local AI only · advisory · original entry retained</span>
    </div>
    <p className="mt-2 text-slate-500">Uses this entry only, not a complete incident history. Nothing runs automatically. Explanations are temporary and clear when this entry closes.</p>
    {busy && <p role="status" className="mt-2">Waiting for the Hub’s local model…</p>}
    {error && <p role="alert" className="mt-2 text-amber-300">{error} The original log is unchanged.</p>}
    {answer && <div aria-live="polite" className="mt-3 space-y-3">
      <p className="text-slate-400">Source: log #{answer.eventId} · {answer.nodeId} · {answer.sourceTimestamp} · recorded severity: {answer.severity}</p>
      <div><h4 className="font-bold text-sky-200">What the log reports — AI interpretation</h4><p className="mt-1 whitespace-pre-wrap">{answer.whatHappened}</p></div>
      <div><h4 className="font-bold text-amber-200">Possible causes — not confirmed</h4>
        {answer.possibleCauses.length ? <ul className="mt-1 list-disc space-y-1 pl-5">{answer.possibleCauses.map((cause, i) => <li key={i}>{cause}</li>)}</ul> : <p className="mt-1">This entry does not establish a cause.</p>}
      </div>
      <div><h4 className="font-bold text-slate-100">Suggested read-only checks — human review required</h4>
        {answer.suggestedChecks.length ? <ul className="mt-1 list-disc space-y-1 pl-5">{answer.suggestedChecks.map((check, i) => <li key={i}>{check}</li>)}</ul> : <p className="mt-1">No additional checks suggested.</p>}
      </div>
      {answer.inputTruncated && <p className="text-amber-300">Only a shortened excerpt fit the local model input. Review the full original log above.</p>}
      <p className="text-slate-500">{answer.limitation}</p>
      <details className="text-slate-500"><summary className="cursor-pointer">Source and model reference</summary>
        <p className="mt-1 break-all">Source checksum (not a signature): {answer.sourceSha256}</p>
        <p>Model: {answer.model} · Generated: {answer.generatedAt}</p>
      </details>
    </div>}
  </section>;
}
