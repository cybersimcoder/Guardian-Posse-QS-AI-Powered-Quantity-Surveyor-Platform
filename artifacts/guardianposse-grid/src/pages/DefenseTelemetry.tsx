import { useEffect, useState } from "react";
import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { Activity, Radio, TriangleAlert } from "lucide-react";
import { BOUNDARIES } from "./defenseCaseModel";
import { fetchReceiptAlerts, fetchRelayTransport } from "./defenseTelemetryApi";

const time = (value: string | null) =>
  value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Not available";
const short = (value: string, length = 72) => value.length > length ? `${value.slice(0, length)}…` : value;
const recent = (value: string | null, now: number, seconds: number) =>
  value !== null && now >= Date.parse(value) && now - Date.parse(value) <= seconds * 1000;

export default function DefenseTelemetry({ view = "all" }: { view?: "all" | "alerts" | "relay" }) {
  const { getToken, isLoaded, isSignedIn, userId } = useAuth();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 10_000);
    return () => window.clearInterval(timer);
  }, []);
  const enabled = !!(isLoaded && isSignedIn && userId);
  const alerts = useQuery({
    queryKey: ["defense-receipt-alerts", userId],
    queryFn: () => fetchReceiptAlerts(getToken),
     enabled: enabled && view !== "relay", retry: false, refetchInterval: 30_000,
  });
  const relay = useQuery({
    queryKey: ["defense-relay-transport", userId],
    queryFn: () => fetchRelayTransport(getToken),
     enabled: enabled && view !== "alerts", retry: false, refetchInterval: 30_000,
  });
  const evaluated = alerts.data && recent(alerts.data.evaluatedAt, now, alerts.data.freshnessSeconds * 2);
  const transportCurrent = relay.data
    && recent(relay.data.fetchedAt, now, 90) && recent(relay.data.lastCheckin, now, 90)
    && relay.data.online && relay.data.registered;

  return <section className="dc-telemetry" aria-labelledby="dc-telemetry-title" data-testid="section-defense-telemetry">
    {view === "all" && <div className="dc-section-head">
      <div><div className="dc-mono dc-kicker">Production signals / scoped and unscoped sources</div><h2 id="dc-telemetry-title">What the sensors actually say.</h2></div>
      <p>These are live reads when available, not a count of attacks prevented. A missing observation is unknown—not a safe outcome.</p>
    </div>}
    <div className={view === "all" ? "dc-telemetry-grid" : "dc-telemetry-grid dc-telemetry-grid-compact"}>
      {view !== "relay" && <article className="dc-telemetry-card">
        <div className="dc-mono dc-kicker"><Activity size={15} /> Owner-scoped / signed Pi receipt monitor</div>
        {!isLoaded ? <p role="status">Loading account…</p>
          : !enabled ? <p role="status">Sign in to read your receipt-monitor alerts. No owner data is shown publicly.</p>
            : alerts.isPending ? <p role="status">Reading owner receipt alerts…</p>
              : alerts.isError ? <div role="alert"><TriangleAlert size={15} /> Receipt alerts unavailable: {alerts.error instanceof Error ? alerts.error.message : "Source failed."} <button type="button" onClick={() => { void alerts.refetch(); }}>Retry</button></div>
                : <>
                  <div className="dc-telemetry-metrics">
                    <div><span className="dc-mono">Open receipt alerts</span><strong data-testid="defense-alerts-open">{evaluated ? alerts.data.openTotal : "Unknown"}</strong></div>
                    <div><span className="dc-mono">Retained alert total</span><strong data-testid="defense-alerts-total">{alerts.data.total}</strong></div>
                  </div>
                  <p className="dc-telemetry-caption">Source: hub-verified signed receipts · monitor evaluated {time(alerts.data.evaluatedAt)}{evaluated ? "." : " (stale or not yet evaluated; current status unknown)."} Snapshot {time(alerts.data.capturedAt)}.{alerts.data.truncated ? " Showing only the first 100 records." : ""}</p>
                  {alerts.data.alerts.length === 0
                    ? <p>No retained receipt-monitor alerts in this owner view. This does not mean there were no attacks.</p>
                    : <ul className="dc-telemetry-events" aria-label="Recent receipt-monitor alerts">
                      {alerts.data.alerts.slice(0, 4).map(item => <li key={item.id}>
                        <span className="dc-mono">{item.status === "open" ? "OPEN" : "RECOVERED"}</span>
                        <div><strong title={item.nodeId}>{short(item.nodeId, 36)}</strong><p title={item.reason}>{short(item.reason)}</p></div>
                        <time dateTime={item.openedAt}>{time(item.openedAt)}</time>
                      </li>)}
                    </ul>}
                   {view === "all" && <p className="dc-telemetry-caption">These alerts describe receipt freshness/continuity. They are not attack detections or enforcement receipts.</p>}
                   {view === "alerts" && <button type="button" disabled={alerts.isFetching} onClick={() => { void alerts.refetch(); }}>Refresh alerts</button>}
                </>}
      </article>}
      {view !== "alerts" && <article className="dc-telemetry-card">
        <div className="dc-mono dc-kicker"><Radio size={15} /> Shared relay / transport only</div>
        {!isLoaded ? <p role="status">Loading account…</p>
          : !enabled ? <p role="status">Sign in to read shared relay transport status.</p>
            : relay.isPending ? <p role="status">Reading relay status…</p>
              : relay.isError ? <div role="alert"><TriangleAlert size={15} /> Relay status unavailable: {relay.error instanceof Error ? relay.error.message : "Source failed."} <button type="button" onClick={() => { void relay.refetch(); }}>Retry</button></div>
                : <>
                  <strong className="dc-telemetry-state" data-testid="defense-relay-state">{transportCurrent ? "Recent check-in reported" : "No recent verified transport state"}</strong>
                  <p>Last reported check-in: {time(relay.data.lastCheckin)}. Snapshot read {time(relay.data.fetchedAt)}.</p>
                   {view === "all" && <p className="dc-telemetry-caption">This is shared in-process relay status—not an owner-scoped GP acknowledgement. It does not prove that GP stored a receipt, observed an attack, or stopped one. The proposed evidence receiver has not been verified here.</p>}
                   {view === "relay" && <button type="button" disabled={relay.isFetching} onClick={() => { void relay.refetch(); }}>Refresh relay</button>}
                </>}
      </article>}
    </div>
    {view === "all" && <div className="dc-telemetry-vectors">
      <div className="dc-mono dc-kicker">Five attack-vector scenarios / production evidence status</div>
      <ul>{BOUNDARIES.map(item => <li key={item.id} data-testid={`telemetry-vector-${item.id}`}>
        <span className="dc-mono">{item.number}</span>
        <div><strong>{item.title}</strong><p>To claim a real stop: {item.evidenceRequired[0]}</p></div>
        <span className="dc-telemetry-unverified">No correlated stop telemetry</span>
      </li>)}</ul>
      <p>Fleet receipt alerts and a relay check-in are not tied to these five scenarios. No per-vector prevention counts or response times are reported without a deployed enforcement decision and independent outcome evidence.</p>
    </div>}
  </section>;
}