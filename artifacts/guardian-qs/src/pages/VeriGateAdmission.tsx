import { useState } from "react";
import { Link } from "wouter";
import { VERIGATE_ADMISSION_STAGES, classifyNativeReceiptForAdmission } from "@/data/verigate-admission";
import { useNativeBridgeResults, type NativeResults, type NativeResultsState } from "@/hooks/use-native-bridge-results";
import { buildRepresentativeNativeResults } from "@/lib/hub-representative-preview";
import { LocalHubOperatorSession } from "@/components/LocalHubOperatorSession";
import { ReadinessGateSwitch, type ReadinessGateStep } from "@/components/ReadinessGateSwitch";
import { isOfflineMode } from "@/lib/authContext";

const VERIGATE_GATES: readonly ReadinessGateStep[] = VERIGATE_ADMISSION_STAGES.map((stage) => ({
  id: stage.id,
  label: stage.title,
  requirement: stage.evidence,
  evidenceSource: `gate:${stage.gate} · VeriGate stage ${stage.id}`,
  fieldKey: stage.id,
  unmetValue: "UNMET",
  metValue: "EVIDENCED_SIMULATED",
}));

export const ADMISSION_ROW_LIMIT = 10;
export const READ_AGE_MS = 60_000;

export function CandidateReview({ s }: { s: NativeResultsState }) {
  const [previewData, setPreviewData] = useState<NativeResults | null>(null);
  const showingPreview = s.source === "hosted" && previewData !== null;
  const effective: NativeResultsState = showingPreview
    ? { source: "local", data: previewData, loading: false, error: null, stale: false, lastFetchedAt: Date.now(), refresh: () => setPreviewData(buildRepresentativeNativeResults()) }
    : s;
  const box = "rounded border border-slate-800 bg-slate-900/50 p-3 text-xs text-slate-300";
  let body;
  if (effective.source === "hosted") body = <p data-testid="admission-hosted">Hosted session: native Hub receipt candidates are unavailable here. Open the installed Guardian QS on the Hub and sign in with its local account. Nothing is read from the cloud API about your Mac.</p>;
  else if (effective.source === "signed-out") body = <p data-testid="admission-signed-out">Sign in with the local Hub account to review receipt candidates.</p>;
  else if (effective.loading && !effective.data) body = <div role="status" aria-label="Loading" className="h-10 animate-pulse rounded bg-slate-800" data-testid="admission-loading" />;
  else if (effective.error && !effective.data) body = <p role="alert" data-testid="admission-unavailable">Unavailable: {effective.error} <button type="button" className="underline" onClick={effective.refresh}>Retry</button></p>;
  else if (!effective.data) body = <p data-testid="admission-no-data">No data.</p>;
  else {
    const d = effective.data;
    const ts = (t: string) => { const n = Date.parse(t); return Number.isFinite(n) ? n : -Infinity; };
    const all = d.bridges.flatMap(b => b.jobs.map(j => ({ j, b }))).sort((x, y) => ts(y.j.timestamp) - ts(x.j.timestamp));
    const rows = all.slice(0, ADMISSION_ROW_LIMIT);
    const age = effective.lastFetchedAt === null ? Infinity : Date.now() - effective.lastFetchedAt;
    const aged = age < 0 || age >= READ_AGE_MS;
    const readStale = effective.stale || !!effective.error || aged;
    const bad = d.bridges.filter(b => b.state !== "available");
    body = (
      <div className="space-y-2">
        <p data-testid="admission-freshness"><span className={readStale ? "text-amber-300" : ""}>{showingPreview ? "Representative preview" : readStale ? "STALE READ" : "Current read"}</span> · captured {d.capturedAt}{effective.error ? ` · ${effective.error}` : ""}{aged ? " · last successful fetch is 60s or older" : ""}. Read freshness only; it is not execution time.</p>
        {effective.error && <button type="button" className="underline" data-testid="admission-retry" onClick={effective.refresh}>Retry read</button>}
        {d.status === "unconfigured" && <p data-testid="admission-unconfigured">Native bridge not configured on this Hub.</p>}
        {d.bridges.length > 0 && (
          <ul data-testid="admission-bridges" className="space-y-1">
            {d.bridges.map(b => (
              <li key={`${b.projectId}-${b.nodeId}`} data-testid={`admission-bridge-${b.projectId}-${b.nodeId}`}>
                Local Governor project {b.projectId} / node {b.nodeId}: <span className={b.state === "available" ? "" : "text-red-300"}>{b.state}</span>{b.reason ? ` (${b.reason})` : ""}
                {b.truncated && <span data-testid={`admission-truncated-${b.projectId}-${b.nodeId}`}> · server truncated: showing {b.jobs.length} of {b.totalJobs ?? "unknown"} jobs</span>}
              </li>
            ))}
          </ul>
        )}
        {bad.length > 0 && <p role="alert" className="text-amber-300" data-testid="admission-bridge-warning">{bad.length} bridge(s) not available; their rows, if any, are pending revalidation.</p>}
        {d.status === "available" && d.bridges.length === 0 && <p data-testid="admission-no-bridges">No bridges reported.</p>}
        {d.bridges.length > 0 && rows.length === 0 && <p data-testid="admission-no-rows">No job rows returned{bad.length ? " (see bridge states above; this is not an empty-success)" : ""}.</p>}
        {rows.length > 0 && (
          <>
            <p data-testid="admission-limit">Showing newest {rows.length} of {all.length} returned rows by timestamp (limit {ADMISSION_ROW_LIMIT}); older and server-truncated rows are not shown.</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-left text-[11px]">
                <caption className="sr-only">Native receipt candidates</caption>
                <thead className="text-slate-400"><tr><th scope="col" className="pr-3">Job</th><th scope="col" className="pr-3">Phase</th><th scope="col" className="pr-3">Time</th><th scope="col" className="pr-3">Project / node</th><th scope="col" className="pr-3">Review status</th><th scope="col">Accepted</th></tr></thead>
                <tbody>{rows.map(({ j, b }) => {
                  const c = classifyNativeReceiptForAdmission(j, readStale || b.state !== "available");
                  return (
                    <tr key={`${b.projectId}-${b.nodeId}-${j.jobId}`} data-testid={`admission-row-${j.jobId}`}>
                      <td className="pr-3 font-mono">{j.jobId}</td><td className="pr-3">{j.phase}</td><td className="pr-3">{j.timestamp}</td>
                      <td className="pr-3">{b.projectId} / {b.nodeId}</td>
                      <td className="pr-3" data-testid={`admission-status-${j.jobId}`}>{c.status}</td>
                      <td data-testid={`admission-accepted-${j.jobId}`}>no (candidate only, not receiver accepted)</td>
                    </tr>);
                })}</tbody>
              </table>
            </div>
          </>
        )}
      </div>
    );
  }
  return (
    <section aria-label="Native receipt candidate review" className={box} data-testid="admission-review">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold">Native receipt candidates (read-only)</p>
          {showingPreview && (
            <span className="rounded border border-cyan-700/70 bg-cyan-950/50 px-2 py-0.5 font-mono text-[10px] text-cyan-200" data-testid="admission-preview-badge">
              REPRESENTATIVE PREVIEW — NOT LIVE HARDWARE
            </span>
          )}
        </div>
        {s.source === "hosted" && (
          <button
            type="button"
            onClick={() => setPreviewData(prev => (prev ? null : buildRepresentativeNativeResults()))}
            data-testid="admission-preview-toggle"
            className="rounded border border-cyan-800 px-2.5 py-1 text-[11px] text-cyan-300 hover:bg-cyan-950/40"
          >
            {showingPreview ? "Hide Representative Data" : "Load Representative Data"}
          </button>
        )}
      </div>
      {body}
    </section>
  );
}

function Review() { return <CandidateReview s={useNativeBridgeResults()} />; }

export function AdmissionView({ review }: { review?: React.ReactNode }) {
  return (
    <main className="min-h-[100dvh] bg-[#06101c] p-4 text-slate-100 md:p-8">
      <div className="mx-auto max-w-4xl space-y-4">
        <h1 className="text-2xl font-bold">VeriGate Admission Preparation</h1>
        <span className="rounded border border-amber-700/60 px-2 py-0.5 text-xs text-amber-200" data-testid="admission-not-ready">NOT_READY</span>
        <ReadinessGateSwitch
          id="verigate-admission"
          kind="NOT_READY"
          subject="VeriGate admission preparation"
          gates={VERIGATE_GATES}
        />
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-300" data-testid="admission-boundaries">
          <li>Read-only source preparation. No acceptance, approval or execution actions exist here, and no host actions are taken.</li>
          <li>A VeriGate receipt candidate is not an accepted receiver admission.</li>
          <li>Historic relayed markers are not acknowledgements.</li>
        </ul>
        {review}
        <section aria-label="Receipt classification statuses" data-testid="admission-statuses" className="rounded border border-slate-800 p-3 text-xs text-slate-300">
          <p className="font-mono text-[11px]">candidate_for_review, pending_revalidation, not_completed, signature_gap, termination_gap, receipt_binding_gap</p>
          <p data-testid="admission-no-accept">None of these statuses means accepted. candidate_for_review only queues a candidate for human review.</p>
        </section>
        <ol className="space-y-2" data-testid="admission-checklist">
          {VERIGATE_ADMISSION_STAGES.map(i => (
            <li key={i.id} className="rounded border border-slate-800 bg-slate-900/50 p-3" data-testid={`admission-item-${i.id}`}>
              <p className="font-semibold">{i.title} <span className="ml-2 rounded border border-slate-600 px-2 py-0.5 text-[10px] uppercase">gate: {i.gate}</span></p>
              <p className="font-mono text-[11px] text-slate-400">{i.id}</p>
              <p className="text-xs text-slate-300">Evidence needed: {i.evidence}</p>
              <p className="text-[11px] text-amber-200">Unmet until evidenced elsewhere; this page does not verify.</p>
            </li>
          ))}
        </ol>
        <nav className="flex flex-wrap gap-3 text-xs">
          <Link href="/governance-chains" className="rounded border border-cyan-800 px-3 py-2 text-cyan-300">Governance Chains</Link>
          <Link href="/verigate-sovereign-bridge" className="rounded border border-cyan-800 px-3 py-2 text-cyan-300">VeriGate Sovereign Bridge</Link>
        </nav>
      </div>
    </main>
  );
}
export default function VeriGateAdmission() {
  return isOfflineMode
    ? <LocalHubOperatorSession><AdmissionView review={<Review />} /></LocalHubOperatorSession>
    : <AdmissionView review={<Review />} />;
}
