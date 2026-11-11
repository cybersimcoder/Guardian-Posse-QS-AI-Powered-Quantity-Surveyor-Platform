import { useEffect, useState } from "react";
import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Activity, ArrowUpRight, Radio, TriangleAlert } from "lucide-react";
import { effectiveSignedStatus, fetchSignedFleet } from "./signedFleet";

const displayTime = (value: string | null) =>
  value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "No verified receipt";
const bounded = (value: string, max = 42) => value.length > max ? `${value.slice(0, max)}…` : value;

export default function DefenseLiveSignals({ compact = false }: { compact?: boolean }) {
  const { getToken, isLoaded, isSignedIn, userId } = useAuth();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 10_000);
    return () => window.clearInterval(timer);
  }, []);
  const enabled = !!(isLoaded && isSignedIn && userId);
  const { data: fleet, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["defense-signed-fleet", userId],
    queryFn: () => fetchSignedFleet(getToken),
    enabled,
    refetchInterval: 30_000,
    retry: false,
  });
  const nodes = fleet?.nodes.map(node => ({
    node,
    status: effectiveSignedStatus(node, fleet.freshnessSeconds, now, fleet.capturedAt),
  })) ?? [];
  const counts = {
    fresh: nodes.filter(item => item.status === "online").length,
    stale: nodes.filter(item => item.status === "stale").length,
    enrolled: nodes.filter(item => item.status === "enrolled").length,
  };
  const recent = [...nodes]
    .sort((a, b) => (b.node.lastVerifiedAt ? Date.parse(b.node.lastVerifiedAt) : b.node.lastReceivedAt ? Date.parse(b.node.lastReceivedAt) : 0) -
      (a.node.lastVerifiedAt ? Date.parse(a.node.lastVerifiedAt) : a.node.lastReceivedAt ? Date.parse(a.node.lastReceivedAt) : 0))
    .slice(0, 4);

  return <section className="dc-live" aria-labelledby="dc-live-title" data-testid="section-defense-live-signals">
    <div className="dc-live-head">
      <div className="dc-live-title">
        <span className="dc-live-icon" aria-hidden="true"><Activity size={18} /></span>
        <div>
          <div className="dc-mono dc-kicker">Live evidence lane / owner scope</div>
          <h2 id="dc-live-title">Signed Pi fleet receipts</h2>
          {!compact && <p>Owner-scoped signed Pi receipts, NOT incident detection or a verified physical stop.</p>}
        </div>
      </div>
      <span className="dc-live-cycle dc-mono">30s poll · 10s freshness check</span>
    </div>
    <div className={compact ? "dc-live-grid dc-live-grid-compact" : "dc-live-grid"}>
      <div className="dc-live-main">
        {!isLoaded ? <div className="dc-live-state" role="status"><div className="dc-live-skeleton" aria-label="Loading account"><span /><span /><span /></div></div>
          : !enabled ? <div className="dc-live-state" role="status"><TriangleAlert size={18} /><div><strong>Sign in to view your fleet</strong><p>Owner-scoped receipts are not available without a signed-in account. No fleet status has been inferred.</p></div></div>
            : isLoading ? <div className="dc-live-state" role="status"><div className="dc-live-skeleton" aria-label="Loading signed fleet"><span /><span /><span /></div></div>
              : isError ? <div className="dc-live-state" role="alert"><TriangleAlert size={18} /><div><strong>Signed fleet unavailable</strong><p>{error instanceof Error ? error.message : "The receipt source could not be read."} No fleet status can be reported.</p><button type="button" className="dc-button dc-button-secondary dc-live-retry" onClick={() => { void refetch(); }} data-testid="button-retry-defense-live">Retry receipts</button></div></div>
                : !fleet || nodes.length === 0 ? <div className="dc-live-state" role="status"><Radio size={18} /><div><strong>No signed Pi nodes in this owner fleet</strong><p>There are no enrolled signed nodes to summarize. This is not evidence of a safe or stopped incident.</p></div></div>
                  : <>
                    <div className="dc-live-stats" aria-label="Signed fleet receipt freshness">
                      <div className="dc-live-stat"><span className="dc-mono">Fresh receipts</span><strong data-testid="text-defense-fresh-count">{counts.fresh}</strong></div>
                      <div className="dc-live-stat"><span className="dc-mono">Stale receipts</span><strong data-testid="text-defense-stale-count">{counts.stale}</strong></div>
                      <div className="dc-live-stat"><span className="dc-mono">Enrolled only</span><strong data-testid="text-defense-enrolled-count">{counts.enrolled}</strong></div>
                    </div>
                     <p className="dc-live-caption">{!compact && "Freshness is recalculated against verified and received receipt times and snapshot age. A stale receipt means presence cannot currently be established; it is not a detected event. "}{isFetching ? "Refreshing receipts…" : `Snapshot captured ${displayTime(fleet.capturedAt)}.`}</p>
                     {compact && <button type="button" className="dc-button dc-button-secondary" disabled={isFetching} onClick={() => { void refetch(); }}>Refresh receipts</button>}
                    <div className="dc-mono dc-kicker">Recent node receipt context / up to four</div>
                    <ul className="dc-live-list">
                      {recent.map(({ node, status }) => <li key={node.nodeId}>
                        <div className="dc-live-id"><strong title={node.nodeId}>{bounded(node.nodeId)}</strong><small title={node.keyId ?? undefined}>Key {node.keyId ? bounded(node.keyId, 30) : "not available"}</small></div>
                        <div className="dc-live-time"><span>Verified: {displayTime(node.lastVerifiedAt)}</span>Received: {node.lastReceivedAt ? displayTime(node.lastReceivedAt) : "Not available"}</div>
                        <span className="dc-live-status dc-mono" data-status={status}>{status === "online" ? "Fresh" : status === "stale" ? "Stale" : "Enrolled"}</span>
                      </li>)}
                    </ul>
                  </>}
      </div>
      {!compact && <aside className="dc-live-relay" aria-label="Relay verification boundary">
        <Radio size={22} strokeWidth={1.5} aria-hidden="true" />
        <div className="dc-mono dc-kicker">Separate verification lane</div>
        <h3>Verified heartbeat awaiting cross-platform acknowledgement</h3>
        <p>No owner-scoped relay acknowledgement is read here. A last check-in is an attempt and a global relay value cannot verify this owner’s path. No relay connection or containment is claimed.</p>
      </aside>}
    </div>
    <div className="dc-live-footer dc-mono">{!compact && <span>Receipt presence ≠ policy enforcement · independent stop evidence still required</span>}<Link href="/pi-fleet" data-testid="link-defense-live-fleet">Inspect Pi Fleet <ArrowUpRight size={13} /></Link></div>
  </section>;
}