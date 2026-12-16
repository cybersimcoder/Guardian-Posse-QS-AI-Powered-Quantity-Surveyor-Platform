// Plain-English activity log. Reads GET /api/command-center/activity, which
// only describes stored records. Nothing here can run or approve an action.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { RefreshCw } from "lucide-react";
import { API_BASE } from "@/lib/api";
import { GridSiblingLink } from "@/components/GridSiblingLink";
import { useActivityIdentity } from "@/lib/activityIdentity";

export interface ActivityEntry {
  id: string; occurredAt: string; actor: string; sentence: string;
  result: "succeeded" | "failed" | "rejected" | "recorded";
  approval: "requested" | "not-shown";
  record: { label: string; app: "qs" | "grid" | "evidence"; path: string };
}
export interface ActivitySource { id: string; label: string; scope: string; state: "connected" | "not_connected" | "unavailable"; detail: string; count: number }
export interface ActivityFeed { generatedAt: string; entries: ActivityEntry[]; sources: ActivitySource[]; routineCount24h: number | null; limitation: string }

type LoadState = { kind: "signed-out" } | { kind: "refused" } | { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; feed: ActivityFeed };

const RESULT_CLASS: Record<ActivityEntry["result"], string> = {
  succeeded: "!text-emerald-300 !border-emerald-400/40",
  failed: "!text-red-300 !border-red-400/40",
  rejected: "!text-amber-300 !border-amber-400/40",
  recorded: "text-slate-300 border-slate-400/40",
};
const SOURCE_LABEL: Record<ActivitySource["state"], string> = { connected: "Connected", not_connected: "Not connected", unavailable: "Unavailable" };

function RecordLink({ record }: { record: ActivityEntry["record"] }) {
  const cls = "underline underline-offset-4 decoration-[hsl(var(--gp-forest-mint)/0.5)] hover:text-[hsl(var(--gp-forest-mint))] gw-focus";
  if (record.app === "grid") return <Link href={record.path} className={cls}>{record.label}</Link>;
  if (record.app === "qs") return <GridSiblingLink href={record.path} showAddressHint={false} className={cls}>{record.label}</GridSiblingLink>;
  return <a href={`/ai-governance-evidence${record.path}`} className={cls}>{record.label}</a>;
}

/** Empty wording depends on which sources could actually be read. */
export function emptyMessage(sources: ActivitySource[]): string {
  const connected = sources.filter(s => s.state === "connected").length;
  if (connected === 0) return "No activity can be shown because none of the record sources could be read. This does not mean nothing happened.";
  if (connected < sources.length) return "No records were found in the sources that could be read. Some sources are missing (listed below), so this list may be incomplete.";
  return "No records yet in the connected sources.";
}

export function coverageMessage(sources: ActivitySource[]): string | null {
  const missing = sources.filter(s => s.state !== "connected").length;
  if (missing === 0) return null;
  return `${missing} of ${sources.length} sources are not connected or unavailable. Nothing is filled in for them.`;
}

export function ActivityLogView({ state, onRefresh }: { state: LoadState; onRefresh?: () => void }) {
  return (
    <section className="cc-card p-5 sm:p-6" aria-labelledby="activity-heading" data-testid="panel-activity-log">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <p className="gw-eyebrow mb-1.5">Activity log</p>
          <h2 id="activity-heading" className="gw-display text-[1.6rem] leading-tight">Recorded activity, in plain English</h2>
          <p className="text-[0.82rem] text-muted-foreground mt-1.5 max-w-xl">Every line is a stored record from a connected source. Open the link to see the original. Nothing is added for sources that are not connected.</p>
        </div>
        {onRefresh && state.kind !== "signed-out" && (
          <button type="button" onClick={onRefresh} className="gw-btn gw-btn-line !min-h-[2.5rem] !text-[0.82rem]" data-testid="button-activity-refresh">
            <RefreshCw className="w-4 h-4" aria-hidden="true" /> Refresh
          </button>
        )}
      </div>

      {state.kind === "signed-out" && (
        <p className="cc-note" data-testid="text-activity-signed-out">
          Sign in to see your activity. The log shows only records tied to your account, plus SpiderClaw platform receipts.
        </p>
      )}
      {state.kind === "refused" && (
        <p className="cc-note text-amber-200" role="alert" data-testid="text-activity-refused">
          You are signed in, but this account cannot open the activity log. If your account was disabled or changed, sign out and sign in again.
        </p>
      )}
      {state.kind === "loading" && <p className="text-[0.85rem] text-muted-foreground" data-testid="text-activity-loading">Loading your activity…</p>}
      {state.kind === "error" && <p className="cc-note text-amber-200" role="alert" data-testid="text-activity-error">{state.message}</p>}

      {state.kind === "ready" && (
        <>
          {state.feed.entries.length === 0 ? (
            <p className="cc-note" data-testid="text-activity-empty">{emptyMessage(state.feed.sources)}</p>
          ) : (
            <ol className="space-y-2" data-testid="list-activity">
              {state.feed.entries.map(e => (
                <li key={e.id} className="cc-row" data-testid={`row-activity-${e.id}`}>
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="cc-actor">{e.actor}</span>
                    <span className="text-[0.9rem] text-foreground flex-1 min-w-[14rem]">{e.sentence}</span>
                    <span className={`gw-tag ${RESULT_CLASS[e.result]}`}>{e.result}</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[0.76rem] text-muted-foreground">
                    <time dateTime={e.occurredAt}>{new Date(e.occurredAt).toLocaleString()}</time>
                    <span>{e.approval === "requested" ? "Approval was requested" : "No approval step shown in this record"}</span>
                    <RecordLink record={e.record} />
                  </div>
                </li>
              ))}
            </ol>
          )}
          {state.feed.routineCount24h ? (
            <p className="mt-3 text-[0.76rem] text-muted-foreground" data-testid="text-activity-routine">
              Plus {state.feed.routineCount24h} routine page views and requests in the last 24 hours (counted, not listed).
            </p>
          ) : null}
          {coverageMessage(state.feed.sources) && (
            <p className="mt-3 text-[0.78rem] text-amber-200/90" data-testid="text-activity-coverage">{coverageMessage(state.feed.sources)}</p>
          )}
          <ul className="mt-5 grid gap-2 sm:grid-cols-2" aria-label="Activity sources" data-testid="list-activity-sources">
            {state.feed.sources.map(s => (
              <li key={s.id} className="cc-source" data-testid={`source-${s.id}`}>
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[0.82rem]">{s.label}</span>
                  <span className={`gw-tag ${s.state === "connected" ? "!text-emerald-300 !border-emerald-400/40" : "!text-slate-300"}`}>{SOURCE_LABEL[s.state]}</span>
                </span>
                <span className="block text-[0.74rem] text-muted-foreground mt-1">{s.scope}. {s.detail}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[0.74rem] text-muted-foreground">{state.feed.limitation}</p>
        </>
      )}
    </section>
  );
}

export function ActivityLog() {
  const identity = useActivityIdentity();
  const getCredential = useRef(identity.getCredential);
  getCredential.current = identity.getCredential;
  const [state, setState] = useState<{ key: string; value: LoadState }>({ key: identity.key, value: { kind: "loading" } });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const key = identity.key;
    setState({ key, value: { kind: "loading" } });
    if (identity.loading) return;
    let live = true;
    const ctl = new AbortController();
    const put = (value: LoadState) => { if (live) setState({ key, value }); };
    void (async () => {
      const cred = await getCredential.current(ctl.signal);
      if (!live) return;
      if (cred.kind === "signed-out") { put({ kind: "signed-out" }); return; }
      if (cred.kind === "refused") { put({ kind: "refused" }); return; }
      if (cred.kind === "unavailable") { put({ kind: "error", message: "Your sign-in could not be confirmed right now. Nothing is shown rather than a guess." }); return; }
      const res = await fetch(`${API_BASE}command-center/activity`, {
        credentials: "omit", cache: "no-store", signal: ctl.signal,
        headers: { Authorization: `Bearer ${cred.token}`, Accept: "application/json" },
      });
      if (!live) return;
      if (res.status === 401) { put({ kind: "signed-out" }); return; }
      if (res.status === 403) { put({ kind: "refused" }); return; }
      if (!res.ok) { put({ kind: "error", message: "The activity log is unavailable right now. Nothing is shown rather than a guess." }); return; }
      const feed = (await res.json()) as ActivityFeed;
      put({ kind: "ready", feed });
    })().catch(() => put({ kind: "error", message: "Could not reach the server. Check your connection and refresh." }));
    return () => { live = false; ctl.abort(); };
  }, [identity.key, identity.loading, nonce]);

  const refresh = useCallback(() => setNonce(n => n + 1), []);
  // A different account never sees the previous account's feed, even for one render.
  const value: LoadState = state.key === identity.key ? state.value : { kind: "loading" };
  return <ActivityLogView state={value} onRefresh={refresh} />;
}
