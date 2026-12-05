import { useJillCloudTelemetry } from "@/hooks/use-jill-cloud-telemetry";
import "./JillCloudTelemetry.css";

const STATUS_SUMMARY: Record<number, string> = {
  401: "Authentication-required response observed",
  403: "Access-forbidden response observed",
  429: "Rate-limit response observed",
};

function summary(status: number): string {
  if (STATUS_SUMMARY[status]) return STATUS_SUMMARY[status];
  if (status >= 200 && status < 300) return "HTTP 2xx response observed";
  if (status >= 300 && status < 400) return "Redirection or cache response observed";
  if (status >= 400 && status < 500) return "Unfulfilled-request response observed";
  return "Service-error response observed";
}

function timeLabel(value: string | null): string {
  if (!value) return "None reported";
  const d = new Date(value);
   return Number.isNaN(d.getTime()) ? value : d.toLocaleString(undefined, {
     year: "numeric", month: "short", day: "numeric", hour: "2-digit",
     minute: "2-digit", second: "2-digit", timeZoneName: "short",
   });
}

function duration(total: number): string {
  const d = Math.floor(total / 86400), h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60), s = total % 60;
  return [d && `${d}d`, (d || h) && `${h}h`, `${m}m`, `${s}s`].filter(Boolean).join(" ");
}

const SCOPE_LABEL = {
  durable: "Shared durable publication window",
  process: "This API process since startup",
  unreported: "Collection scope not reported",
} as const;

const STATE_LABEL = {
  loading: "Reading public source",
  failed: "Refresh failed",
  stale: "Historical values",
  empty: "Awaiting real observations",
  current: "Current snapshot",
} as const;

export default function JillCloudTelemetry() {
  const {
    snapshot, state, staleReason, isRefreshing, refresh,
    pollSeconds, freshnessSeconds, sourceFreshnessSeconds, endpoint,
  } = useJillCloudTelemetry();

  const denied = snapshot ? snapshot.responses.filter(r => r.status === 401 || r.status === 403 || r.status === 429) : [];
  const count = (code: number) => denied.filter(r => r.status === code).length;
  const recent = snapshot ? [...snapshot.responses].sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt)) : [];
  const sourceLine = snapshot
    ? `${snapshot.environment} · ${SCOPE_LABEL[snapshot.collectionScope]} · ${Math.round(snapshot.windowSeconds / 60)}-minute window`
    : null;

  return (
    <section className="jct" aria-labelledby="jct-title" data-testid="jill-cloud-telemetry">
      <div className="jct-head">
        <div>
          <p className="jct-kicker">05 / CLOUD OBSERVATIONS</p>
          <h3 id="jct-title">Public API response metadata</h3>
          <p className="jct-sub">Read from the approved public landing-telemetry projection at <code>{endpoint}</code>.
            Polls every {pollSeconds}s while this tab is visible, with a 10s timeout.</p>
        </div>
        <div className="jct-actions">
          <span className={`jct-state is-${state}`} data-state={state} data-testid="cloud-telemetry-state" role="status">
            <i aria-hidden="true" />{STATE_LABEL[state]}
          </span>
          <button type="button" className="jct-refresh" onClick={refresh} disabled={isRefreshing}
            aria-busy={isRefreshing} data-testid="button-refresh-cloud-telemetry">
            {isRefreshing ? "Reading…" : "Refresh"}
          </button>
        </div>
      </div>

      <div className="jct-unsigned" data-testid="text-cloud-unsigned">
        <strong>UNSIGNED PUBLIC METADATA</strong>
        <p>These are real cloud observations, but they are not owner-scoped signed Pi receipts or legacy heartbeat claims. They do not establish CUI admission or compliance, detect attacks, or show an enforcing firewall policy.</p>
      </div>

      {state === "loading" && (
        <div className="jct-skeleton" aria-busy="true" aria-label="Loading cloud observations"><span /><span /><span /></div>
      )}

      {state === "failed" && (
        <div className="jct-error" role="alert" data-testid="error-cloud-telemetry">
           <div><strong>Public source could not be read</strong><p>No prior metrics are shown after a failed refresh.
             Observation time and collection window are unavailable until a successful read. Source: <code>{endpoint}</code></p></div>
          <button type="button" onClick={refresh} disabled={isRefreshing} data-testid="button-retry-cloud-telemetry">Retry</button>
        </div>
      )}

      {snapshot && (
        <>
          {state === "stale" && (
            <div className="jct-stale" data-testid="text-cloud-stale">
              <strong>Historical values, not current</strong>
              <p>{staleReason === "snapshot"
                 ? `The snapshot is older than ${freshnessSeconds}s or carries an unreliable timestamp.`
                 : `The newest source event is older than ${sourceFreshnessSeconds}s, is ahead of the clock, or is reported stale.`}</p>
            </div>
          )}

          <p className="jct-source" data-testid="text-cloud-source">
            <span>Source for every metric below</span>{sourceLine}
            {snapshot.environment === "Sandbox API host" && <em> Sandbox host, not production.</em>}
          </p>

          <dl className="jct-metrics">
             <div><dt>Published API response observations</dt><dd data-testid="text-cloud-observation-count">{snapshot.observationCount}</dd><small>Bounded window count, not all traffic</small></div>
            <div><dt>HTTP 401 / 403 / 429 in sample</dt><dd data-testid="text-cloud-denied-count">{denied.length}</dd><small>{count(401)} · {count(403)} · {count(429)} of {snapshot.responses.length} returned</small></div>
            <div><dt>Latest observed</dt><dd className="jct-time" data-testid="text-cloud-last-observed">{timeLabel(snapshot.lastObservedAt)}</dd><small>Source state: {snapshot.sourceState.replace("_", " ")}</small></div>
             <div><dt>Process uptime</dt><dd className="jct-time" data-testid="text-cloud-uptime">{duration(snapshot.uptimeSeconds)}</dd><small>Observer started {timeLabel(snapshot.observationStartedAt)}</small></div>
          </dl>
          <p className="jct-generated">Snapshot generated {timeLabel(snapshot.generatedAt)}</p>
           <p className="jct-generated">The returned sample is drawn from up to 20 recent mixed-source events.
             HTTP 401 / 403 / 429 counts describe this sample only, not every response in the collection window.</p>

          {recent.length === 0 ? (
            <div className="jct-empty" data-testid="text-cloud-empty">
               <strong>{snapshot.observationCount === 0 ? "Awaiting real observations" : "No API responses in this sample"}</strong>
               <p>{snapshot.observationCount === 0
                 ? "No API response observations are published in this window. Nothing is fabricated to fill this space."
                 : "The window contains API observations, but none are included in the latest returned mixed-source sample."}</p>
            </div>
          ) : (
            <ol className="jct-events" data-testid="list-cloud-responses">
              {recent.map((r, i) => (
                <li key={`${r.observedAt}-${i}`} data-testid={`row-cloud-response-${i}`}>
                  <span className={`jct-code ${r.status >= 400 ? "is-warn" : ""}`}>HTTP {r.status}</span>
                  <span className="jct-summary">{summary(r.status)}</span>
                   <time dateTime={r.observedAt}>{timeLabel(r.observedAt)}</time>
                </li>
              ))}
            </ol>
          )}
        </>
      )}

      <div className="jct-unavailable" data-testid="text-cloud-unavailable">
        <h4 id="jct-unavailable-title">Not available from this source</h4>
        <ul>
          <li><b>L2</b> Interfaces, MAC addresses, VLANs</li>
          <li><b>L3</b> Routes, subnets, firewall rule enforcement or counters</li>
          <li><b>Timing</b> Request duration and HTTP latency; the source carries timestamps only</li>
        </ul>
      </div>
    </section>
  );
}
