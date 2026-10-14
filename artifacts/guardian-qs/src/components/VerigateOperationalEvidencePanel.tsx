import { useVerigateOperationalEvidence } from "@/hooks/use-verigate-operational-evidence";

const fmt = (v: string | null) => (v ? new Date(v).toLocaleString() : "none");
const MSG: Record<string, string> = {
  anonymous: "Sign in with a verified session to read this admin-only ledger. Nothing is inferred while signed out.",
  loading: "Reading the legacy VeriGate ledger…",
  stale: "The last reading expired. Prior positives were discarded; waiting for a fresh read.",
  forbidden: "Not authorized (401/403). This ledger is platform-admin only; no status is shown.",
  unavailable: "Evidence source unavailable or timed out. No prior values are retained.",
  invalid: "The response failed contract validation and was discarded.",
};

export function VerigateOperationalEvidencePanel() {
  const { status, data, refresh } = useVerigateOperationalEvidence();
  return (
    <div className="mb-4 rounded-xl border border-rose-800/50 bg-rose-950/10 p-5" data-testid="panel-verigate-operational-evidence" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-rose-300 font-bold text-sm">VeriGate operational evidence · sampled</span>
        <span className="text-[10px] font-mono text-slate-500">admin-only · installation_admin_legacy_unbound · 30s poll</span>
      </div>
      {!data ? (
        <p className="mt-3 text-xs text-slate-400" data-testid={`status-verigate-evidence-${status}`} role={status === "forbidden" || status === "unavailable" || status === "invalid" ? "alert" : "status"}>
          {MSG[status]}
          {(status === "unavailable" || status === "invalid" || status === "stale") && (
            <button type="button" onClick={refresh} data-testid="button-retry-verigate-evidence" className="ml-2 underline text-amber-300">Retry</button>
          )}
        </p>
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div><dt className="text-slate-500">Retention (sample ≤25)</dt><dd className="font-mono text-slate-200" data-testid="text-verigate-retention">{data.retentionState} · {data.recentRetainedCount}/{data.sampledReceiptCount}</dd></div>
            <div><dt className="text-slate-500">Digest (unkeyed checksum)</dt><dd className="font-mono text-slate-200" data-testid="text-verigate-digest">{data.digestIntegrity}</dd></div>
            <div><dt className="text-slate-500">Transport</dt><dd className="font-mono text-slate-200">{data.transportConnected ? "connected" : "not connected"}</dd></div>
            <div><dt className="text-slate-500">Stored acks (historical, sample)</dt><dd className="font-mono text-slate-200" data-testid="text-verigate-acks">{data.sampledReceiptBoundAcknowledgements}</dd></div>
            <div className="col-span-2"><dt className="text-slate-500">Latest receipt</dt><dd className="font-mono text-slate-200 break-all">{data.latestReceiptId ?? "none"}</dd></div>
            <div><dt className="text-slate-500">Issued</dt><dd className="font-mono text-slate-200">{fmt(data.latestIssuedAt)}</dd></div>
            <div><dt className="text-slate-500">Retained</dt><dd className="font-mono text-slate-200">{fmt(data.latestRetainedAt)}</dd></div>
          </dl>
          <p className="mt-3 text-[11px] text-slate-500" data-testid="text-verigate-clock">
            Source: server clock, captured {fmt(data.capturedAt)}; expires {fmt(data.expiresAt)}. Source host not verified · not production-ready.
          </p>
          <p className="mt-1 text-[11px] text-amber-300/80">
            Recent retention is not authenticated issuance or equipment acceptance. Transport and stored acknowledgements are separate. Global legacy ledger; no Mac mini or Pi1 provenance is implied.
          </p>
          {data.blockers.length > 0 && <ul className="mt-2 list-disc pl-5 text-[11px] text-slate-400" data-testid="list-verigate-blockers">{data.blockers.map(b => <li key={b}>{b}</li>)}</ul>}
        </>
      )}
    </div>
  );
}
