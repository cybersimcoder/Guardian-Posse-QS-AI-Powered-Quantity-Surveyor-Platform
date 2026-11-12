import { useVerigateOperationalEvidence } from "./useVerigateOperationalEvidence";
import VerigateNativeEvidenceCard from "./VerigateNativeEvidenceCard";

const fmt = (v: string | null) => (v ? new Date(v).toLocaleString() : "none");
const MSG: Record<string, string> = {
  anonymous: "Sign in to read this admin-only ledger. Nothing is inferred while signed out.",
  loading: "Reading the legacy VeriGate ledger…",
  stale: "The last reading expired. Prior positives were discarded; waiting for a fresh read.",
  forbidden: "Not authorized (401/403). This ledger is platform-admin only; no status is shown.",
  unavailable: "Evidence source unavailable or timed out. No prior values are retained.",
  invalid: "The response failed contract validation and was discarded.",
};

export default function VerigateOperationalEvidenceCard() {
  const { status, data, refresh } = useVerigateOperationalEvidence();
  return <><VerigateNativeEvidenceCard /><section className="dc-live dc-vg" aria-live="polite" data-testid="section-verigate-operational-evidence">
    <div className="dc-live-head">
      <div>
        <div className="dc-mono dc-kicker">Live VeriGate evidence / admin-only · sampled</div>
        <h2>VeriGate retained receipts</h2>
      </div>
      <span className="dc-live-cycle dc-mono">installation_admin_legacy_unbound · 30s poll</span>
    </div>
    <div className="dc-live-main">
      {!data ? <div className="dc-live-state" role={status === "forbidden" || status === "unavailable" || status === "invalid" ? "alert" : "status"} data-testid={`status-verigate-evidence-${status}`}>
        <div><p>{MSG[status]}</p>
          {(status === "unavailable" || status === "invalid" || status === "stale") && <button type="button" className="dc-button dc-button-secondary dc-live-retry" onClick={refresh} data-testid="button-retry-verigate-evidence">Retry</button>}
        </div>
      </div> : <>
        <div className="dc-live-stats">
          <div className="dc-live-stat"><span className="dc-mono">Retention · {data.retentionState}</span><strong data-testid="text-verigate-retention">{data.recentRetainedCount}/{data.sampledReceiptCount}</strong></div>
          <div className="dc-live-stat"><span className="dc-mono">Digest (unkeyed)</span><strong data-testid="text-verigate-digest" style={{ fontSize: 18 }}>{data.digestIntegrity}</strong></div>
          <div className="dc-live-stat"><span className="dc-mono">Stored acks (hist.)</span><strong data-testid="text-verigate-acks">{data.sampledReceiptBoundAcknowledgements}</strong></div>
        </div>
        <p className="dc-live-caption">Transport: {data.transportConnected ? "connected" : "not connected"} (separate from stored acknowledgements). Latest receipt {data.latestReceiptId ?? "none"}; issued {fmt(data.latestIssuedAt)}; retained {fmt(data.latestRetainedAt)}.</p>
        <p className="dc-live-caption" data-testid="text-verigate-clock">Source: server clock, captured {fmt(data.capturedAt)}; expires {fmt(data.expiresAt)}. Source host not verified · not production-ready.</p>
        <p className="dc-live-caption">Recent retention is not authenticated issuance or equipment acceptance. Global legacy ledger, sample of up to 25; no Mac mini or Pi1 provenance implied. Separate from the synthetic replay.</p>
        {data.blockers.length > 0 && <ul className="dc-live-list" data-testid="list-verigate-blockers">{data.blockers.map(b => <li key={b}>{b}</li>)}</ul>}
      </>}
    </div>
  </section></>;
}
