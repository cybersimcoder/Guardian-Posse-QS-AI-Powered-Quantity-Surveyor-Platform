import { useState } from "react";
import { useNativeBridgeResults, type NativeBridgeJob, type NativeResults } from "@/hooks/use-native-bridge-results";
import { buildRepresentativeNativeResults } from "@/lib/hub-representative-preview";

function outcome(j: NativeBridgeJob): { label: string; tone: string; note: string } {
  const approval = j.signatureVerified && !j.receiptHash
    ? " Approval ticket signature verified; this is authority approval, not a signed execution result." : "";
  switch (j.phase) {
    case "completed":
      return j.signatureVerified && j.receiptHash
        ? { label: "Signed completion", tone: "text-emerald-300", note: j.processTerminationVerified === true ? "Receipt signature and process stop verified." : "Receipt signature verified; process stop not verified." }
        : { label: "Completed, signature unverified", tone: "text-amber-300", note: "Not accepted as a signed result." };
    case "expired": return { label: "Expired", tone: "text-amber-300", note: "Ticket expired before a signed completion." + approval };
    case "interrupted": return { label: "Interrupted / unknown stop", tone: "text-orange-300", note: "Stop state is unknown; no completion is claimed." + approval };
    case "failed": return { label: "Failed", tone: "text-red-300", note: approval.trim() };
    case "denied": return { label: "Denied", tone: "text-red-300", note: approval.trim() };
    case "accepted": return { label: "Accepted, running", tone: "text-cyan-300", note: "Not complete." + approval };
    default: return { label: "Queued", tone: "text-slate-300", note: "Not complete." + approval };
  }
}
const short = (h: string | null) => (h ? `${h.slice(0, 12)}…` : "none");

export function NativeBridgeResults({ title = "GP_RTOS native bridge results" }: { title?: string }) {
  const s = useNativeBridgeResults();
  const [previewData, setPreviewData] = useState<NativeResults | null>(null);
  const showingPreview = s.source === "hosted" && previewData !== null;
  const d = showingPreview ? previewData : s.data;
  return (
    <section aria-labelledby="native-bridge-title" className="rounded border border-slate-700 bg-slate-900/60 p-4 text-slate-100" data-testid="native-bridge-results">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="native-bridge-title" className="text-sm font-bold">{title}</h2>
        <span className="rounded border border-amber-700/60 px-2 py-0.5 text-[10px] text-amber-200" data-testid="native-bridge-not-ready">NOT_READY</span>
        {showingPreview && (
          <span className="rounded border border-cyan-700/70 bg-cyan-950/50 px-2 py-0.5 font-mono text-[10px] text-cyan-200" data-testid="native-bridge-preview-badge">
            REPRESENTATIVE PREVIEW — NOT LIVE HARDWARE
          </span>
        )}
        {s.source === "hosted" && (
          <button
            type="button"
            onClick={() => setPreviewData(prev => (prev ? null : buildRepresentativeNativeResults()))}
            data-testid="native-bridge-preview-toggle"
            className="ml-auto rounded border border-cyan-800 px-3 py-1 text-xs text-cyan-300 hover:bg-cyan-950/40"
          >
            {showingPreview ? "Hide Representative Data" : "Load Representative Data"}
          </button>
        )}
        {s.source === "local" && (
          <button type="button" onClick={s.refresh} disabled={s.loading} data-testid="native-bridge-refresh"
            className="ml-auto rounded border border-cyan-800 px-3 py-1 text-xs text-cyan-300 hover:bg-cyan-950/40 disabled:opacity-50">
            {s.loading ? "Refreshing" : "Refresh"}
          </button>
        )}
      </div>
      {s.source === "hosted" && !showingPreview && <p className="mt-2 text-xs text-slate-300" data-testid="native-bridge-hosted">
        Native source unavailable: this hosted Clerk session cannot read local Hub bridge results. Open the installed Guardian QS on the Hub and sign in with its local account.</p>}
      {s.source === "signed-out" && <p className="mt-2 text-xs text-slate-300" data-testid="native-bridge-signed-out">
        Sign in with the local Hub account to read native bridge results.</p>}
      {(s.source === "local" || showingPreview) && (
        <div className="mt-2 space-y-3" aria-live="polite">
          {!showingPreview && s.loading && !d && <div className="h-10 animate-pulse rounded bg-slate-800" data-testid="native-bridge-loading" role="status" aria-label="Loading native results" />}
          {!showingPreview && s.error && <p role="alert" className="rounded border border-red-800/60 bg-red-950/30 p-2 text-xs text-red-200" data-testid="native-bridge-error">
            {s.error}{d ? " Showing previous data, which is stale." : ""}{" "}
            <button type="button" onClick={s.refresh} className="underline" data-testid="native-bridge-retry">Retry</button></p>}
          {d && (
            <>
              <p className="text-xs text-slate-300" data-testid="native-bridge-freshness">
                <span className={!showingPreview && s.stale ? "text-amber-300" : ""}>{showingPreview ? "Representative preview" : s.stale ? "STALE" : "Current"}</span>
                {" "}· captured {d.capturedAt}{!showingPreview && s.lastFetchedAt ? ` · fetched ${new Date(s.lastFetchedAt).toISOString()}` : ""} · production ready: no
              </p>
              {d.status === "unconfigured" && <p className="text-xs text-slate-300" data-testid="native-bridge-unconfigured">
                Native bridge unavailable: not configured on this Hub.{d.reason ? ` ${d.reason}` : ""}</p>}
              {d.status === "available" && d.bridges.length === 0 && <p className="text-xs text-slate-300" data-testid="native-bridge-empty">No bridges reported.</p>}
              {d.bridges.map(b => (
                <div key={`${b.projectId}-${b.nodeId}`} className="rounded border border-slate-800 p-2" data-testid={`native-bridge-${b.projectId}-${b.nodeId}`}>
                  <p className="text-xs font-semibold">Project {b.projectId} · node {b.nodeId} ·{" "}
                    <span className={b.state === "available" ? "text-emerald-300" : "text-amber-300"}>{b.state.replace("_", " ")}</span></p>
                  {b.reason && <p className="text-xs text-slate-400">{b.reason}</p>}
                  {b.truncated && <p className="text-xs text-amber-300" data-testid={`native-bridge-truncated-${b.projectId}-${b.nodeId}`}>
                    Showing latest {b.jobs.length} of {b.totalJobs ?? "unknown"} jobs; older jobs are not shown.</p>}
                  {b.state === "available" && b.jobs.length === 0 && <p className="text-xs text-slate-400">No jobs recorded.</p>}
                  {b.jobs.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="mt-2 w-full text-left text-[11px]">
                        <caption className="sr-only">Native bridge jobs for node {b.nodeId}</caption>
                        <thead className="text-slate-400"><tr>
                          <th scope="col" className="pr-3">Job</th><th scope="col" className="pr-3">Outcome</th>
                          <th scope="col" className="pr-3">Time</th><th scope="col" className="pr-3">Bytes in/out</th>
                          <th scope="col">Receipt</th></tr></thead>
                        <tbody>{b.jobs.map(j => { const o = outcome(j); return (
                          <tr key={j.jobId} data-testid={`native-job-${j.jobId}`} className="align-top">
                            <td className="pr-3 font-mono">{j.jobId}</td>
                            <td className={`pr-3 ${o.tone}`}>{o.label}{(o.note || j.reason) && <span className="block text-slate-400">{[o.note, j.reason].filter(Boolean).join(" ")}</span>}</td>
                            <td className="pr-3">{j.timestamp}</td>
                            <td className="pr-3">{j.inputBytes ?? "n/a"}/{j.encodedBytes ?? "n/a"}</td>
                            <td className="font-mono">{short(j.receiptHash)}</td></tr>); })}</tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </section>
  );
}
