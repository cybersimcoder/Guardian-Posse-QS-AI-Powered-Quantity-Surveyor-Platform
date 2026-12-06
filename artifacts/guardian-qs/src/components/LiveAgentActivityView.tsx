import { useId, useMemo, useState } from "react";
import { ChevronDown, Pause, Play, RefreshCw, PlugZap } from "lucide-react";
import type { AgentActivityFeed, AgentActivityEntry } from "@workspace/api-client-react";
import "./LiveAgentActivityView.css";

type ViewState = "loading" | "current" | "stale" | "unavailable" | "session-error";
type AgentFilter = "All" | "Jacob" | "Jill" | "SpiderClaw";

export interface LiveAgentActivityViewProps {
  feed?: AgentActivityFeed;
  state: ViewState;
  paused: boolean;
  isRefreshing: boolean;
  onTogglePause: () => void;
  onRefresh: () => void;
  onReconnect?: () => void;
}

const FILTERS: AgentFilter[] = ["All", "Jacob", "Jill", "SpiderClaw"];

const OUTCOME: Record<string, { label: string; tone?: "warn" | "bad" }> = {
  "response-recorded": { label: "Response recorded (execution not confirmed)" },
  "output-recorded": { label: "Output recorded (execution not confirmed)" },
  denied: { label: "Denied", tone: "warn" },
  failed: { label: "Failed", tone: "bad" },
  unknown: { label: "Outcome unknown", tone: "warn" },
};

const SOURCE_LABEL: Record<string, string> = { inference: "Model, reference or tool record", "api-request": "API request" };

function formatExact(iso: string | null | undefined): string {
  if (!iso) return "Not recorded";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Unreadable time";
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZoneName: "short",
  }).format(d);
}

function formatDuration(ms: number | null): string | null {
  if (ms == null) return null;
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

const STATUS: Record<ViewState, { text: string; tone: "ok" | "warn" | "bad" | "idle" }> = {
  loading: { text: "Checking recorded activity", tone: "idle" },
  current: { text: "Current", tone: "ok" },
  stale: { text: "Out of date", tone: "warn" },
  unavailable: { text: "Activity record unavailable", tone: "bad" },
  "session-error": { text: "Session needs reconnecting", tone: "bad" },
};

function Entry({ entry }: { entry: AgentActivityEntry }) {
  const outcome = OUTCOME[entry.outcome] ?? { label: "Outcome unknown", tone: "warn" as const };
  const duration = formatDuration(entry.durationMs);
  return (
    <li className="laa-entry" data-testid={`row-activity-${entry.id}`}>
      <div className="laa-entry__head">
        <span className="laa-agent">{entry.agent}</span>
        <p className="laa-entry__title">{entry.title}</p>
        <span className="laa-tag" data-tone={outcome.tone}>{outcome.label}</span>
      </div>
      {entry.summary && <p className="laa-entry__summary">{entry.summary}</p>}
      <dl className="laa-meta">
        <dt>Occurred</dt><dd className="laa-mono">{formatExact(entry.occurredAt)}</dd>
        <dt>Recorded</dt><dd className="laa-mono">{formatExact(entry.recordedAt)}</dd>
        <dt>Source</dt><dd>{SOURCE_LABEL[entry.source] ?? entry.source}{duration ? ` · ${duration}` : ""}</dd>
        <dt>Reference</dt><dd className="laa-mono">{entry.evidenceRef || "None recorded"}</dd>
        <dt>Governance</dt><dd>{entry.governanceLinked ? "Reference present, not verified" : "No governance reference"}</dd>
        <dt>Verification</dt><dd>Not checked</dd>
      </dl>
    </li>
  );
}

export function LiveAgentActivityView({ feed, state, paused, isRefreshing, onTogglePause, onRefresh, onReconnect }: LiveAgentActivityViewProps) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<AgentFilter>("All");
  const bodyId = useId();

  const entries = feed?.entries ?? [];
  const visible = useMemo(() => (filter === "All" ? entries : entries.filter(e => e.agent === filter)), [entries, filter]);
  const unavailableSources = (feed?.sources ?? []).filter(s => s.state === "unavailable");
  const status = STATUS[state];
  const hasFeed = !!feed && (state === "current" || state === "stale");
  const latest = hasFeed ? entries[0] : undefined;

  let compact: string;
  if (state === "loading") compact = "Loading recorded activity...";
  else if (state === "session-error") compact = "Sign-in session could not be confirmed. No activity is shown.";
  else if (state === "unavailable") compact = "The activity record could not be read. No activity is shown.";
  else if (latest) compact = latest.title;
  else compact = "No recorded activity in this window.";

  return (
    <section className="laa" data-state={state} aria-labelledby={`${bodyId}-t`} data-testid="panel-agent-activity">
      <div className="laa-bar">
        <h2 className="laa-title" id={`${bodyId}-t`}>Recorded agent activity</h2>
        <span className="laa-status" role="status" data-testid="status-activity">
          <span className="laa-dot" data-tone={paused ? "idle" : status.tone} data-pulse={state === "loading" || isRefreshing ? "" : undefined} aria-hidden="true" />
          {paused ? `Updates paused · ${status.text}` : status.text}
          {!paused && state === "current" && <span>· checks every 5 seconds while visible</span>}
          {feed?.checkedAt && <span className="laa-mono">· checked {formatExact(feed.checkedAt)}</span>}
        </span>
        <span className="laa-latest" data-testid="text-activity-latest">{compact}</span>
        <div className="laa-actions">
          {state === "session-error" && onReconnect && (
            <button type="button" className="laa-btn" onClick={onReconnect} data-testid="button-activity-reconnect">
              <PlugZap size={14} aria-hidden="true" /> Reconnect
            </button>
          )}
          <button type="button" className="laa-btn" aria-pressed={paused} onClick={onTogglePause} data-testid="button-activity-pause">
            {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
            {paused ? "Resume" : "Pause"}
          </button>
          <button type="button" className="laa-btn" onClick={onRefresh} disabled={isRefreshing} data-testid="button-activity-refresh">
            <RefreshCw size={14} aria-hidden="true" className={isRefreshing ? "laa-spin" : undefined} />
            {isRefreshing ? "Refreshing" : "Refresh"}
          </button>
          <button type="button" className="laa-btn" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(o => !o)} data-testid="button-activity-expand">
            {open ? "Hide" : "Show"} records
            <ChevronDown size={14} aria-hidden="true" style={{ transform: open ? "rotate(180deg)" : undefined }} />
          </button>
        </div>
      </div>

      {open && (
        <div className="laa-body" id={bodyId}>
          <p className="laa-scope">
            <span><strong>Bound:</strong> latest 100 records within 24 hours</span>
            {feed && <span><strong>Scope:</strong> {feed.scope}</span>}
            {feed && <span className="laa-mono"><strong>From</strong> {formatExact(feed.from)}</span>}
          </p>
          <p className="laa-notice" data-tone="warn">
            Only server-recorded model inference and API requests appear here. Local Desktop and Pi records are not bridged into this view.
            Recorded responses or outputs do not confirm an action was executed.
          </p>

          {state === "stale" && <p className="laa-notice" data-tone="warn">This list may be out of date. Last successful check is shown above.</p>}
          {state === "unavailable" && <p className="laa-notice" data-tone="bad">Activity could not be read. Try Refresh; nothing is being assumed in the meantime.</p>}
          {state === "session-error" && <p className="laa-notice" data-tone="bad">Your session could not be confirmed, so no records are shown.{onReconnect ? " Use Reconnect to continue." : ""}</p>}

          {feed && (unavailableSources.length > 0 || feed.limitations.length > 0) && (
            <ul className="laa-gaps" aria-label="Source gaps and limitations">
              {unavailableSources.map(s => <li key={s.id}><b>{s.label} unavailable:</b> {s.detail}</li>)}
              {feed.limitations.map((l, i) => <li key={i}>{l}</li>)}
            </ul>
          )}

          {state === "loading" && <div aria-hidden="true" style={{ display: "grid", gap: ".4rem" }}><div className="laa-skel" /><div className="laa-skel" /></div>}

          {hasFeed && (
            <>
              <div className="laa-filter" role="group" aria-label="Filter by agent">
                {FILTERS.map(f => (
                  <button key={f} type="button" className="laa-btn" aria-pressed={filter === f} onClick={() => setFilter(f)} data-testid={`button-activity-filter-${f.toLowerCase()}`}>
                    {f}
                  </button>
                ))}
              </div>
              {visible.length === 0 ? (
                <p className="laa-notice">No {filter === "All" ? "" : `${filter} `}records in this window. Absence here does not mean nothing happened elsewhere.</p>
              ) : (
                <ol className="laa-list" aria-label="Recorded activity, newest first">
                  {visible.map(e => <Entry key={e.id} entry={e} />)}
                </ol>
              )}
              {feed!.hasMore && <p className="laa-scope">More records exist beyond the 100-record bound and are not shown.</p>}
            </>
          )}
        </div>
      )}
    </section>
  );
}
