import { useEffect, useState } from "react";
import { useAuth } from "@clerk/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowUpRight, Clock3, Link2Off, RefreshCw, ShieldBan } from "lucide-react";
import {
  clearOtherPcmCyberOwners, fetchPcmCyberActions, pcmCyberActionsQueryKey, pcmCyberFreshness,
  type PcmCyberAction, type PcmCyberBucket,
} from "./pcmCyberActions";

const readableTime = (value: string) => new Date(value).toLocaleString();
const label = (value: string) => value.replace(/_/g, " ");

function Identifier({ name, value }: { name: string; value?: string | null }) {
  if (!value) return null;
  return <div className="min-w-0">
    <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">{name}</dt>
    <dd className="mt-1 break-all font-mono text-[11px] text-foreground/85" data-testid={`text-action-${name.toLowerCase().replace(/\s/g, "-")}`}>{value}</dd>
  </div>;
}

function ActionRow({ action }: { action: PcmCyberAction }) {
  const denied = action.eventType === "denied";
  return <li className="rounded-xl border border-border/50 bg-background/35 p-4 sm:p-5" data-testid={`row-pcm-action-${action.recordId}`}>
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${denied ? "border-rose-400/40 bg-rose-400/10 text-rose-300" : "border-amber-400/40 bg-amber-400/10 text-amber-300"}`}>
          <ShieldBan className="h-4 w-4" />
        </span>
        <div>
          <h4 className="text-sm font-semibold">{denied ? "Command denied" : "Historical stop recorded"}</h4>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {denied ? "A denial event was recorded. This is not proof of quarantine or sandboxing." : "A stop event is a historical lifecycle record, not a current block or ongoing containment."}
          </p>
        </div>
      </div>
      <time dateTime={action.occurredAt} className="shrink-0 font-mono text-[11px] text-cyan-200/80">{readableTime(action.occurredAt)}</time>
    </div>
    <div className="mt-4 flex flex-wrap gap-1.5">
      <span className="rounded border border-cyan-400/25 bg-cyan-400/10 px-2 py-1 font-mono text-[10px] text-cyan-200">Source · {label(action.sourceClass)}</span>
      <span className="rounded border border-cyan-400/25 bg-cyan-400/10 px-2 py-1 font-mono text-[10px] text-cyan-200">Trust · server-recorded hash chain</span>
      <span className="rounded border border-amber-400/30 bg-amber-400/10 px-2 py-1 font-mono text-[10px] text-amber-200">Unlinked · no mapped control chain</span>
    </div>
    <dl className="mt-4 grid grid-cols-1 gap-x-5 gap-y-3 border-t border-border/40 pt-4 sm:grid-cols-2">
      <Identifier name="Campaign ID" value={action.campaignId} />
      <Identifier name="Receipt / record ID" value={action.recordId} />
      <Identifier name="Command ID" value={action.cmdId} />
      <Identifier name="Reported node ID" value={action.reportedNodeId} />
      <Identifier name="Reason code" value={action.reasonCode} />
      <Identifier name="Event hash" value={action.eventHash} />
      <Identifier name="Policy hash" value={action.policyHash} />
      <Identifier name="Request hash" value={action.requestHash} />
    </dl>
  </li>;
}

export function PcmCyberActionPanel() {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const client = useQueryClient();
  const owner = isLoaded && isSignedIn && userId ? userId : null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    clearOtherPcmCyberOwners(client, owner);
    return () => { client.removeQueries({ queryKey: pcmCyberActionsQueryKey(owner ?? "no-owner"), exact: true }); };
  }, [client, owner]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => window.clearInterval(timer);
  }, []);
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: pcmCyberActionsQueryKey(owner ?? "no-owner"),
    queryFn: ({ signal }) => fetchPcmCyberActions(getToken, signal),
    enabled: Boolean(owner),
    retry: false,
    refetchInterval: 30_000,
  });
  const snapshot = owner && !error ? data : undefined;
  const blocked = snapshot?.buckets.blocked.slice().sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)) ?? [];
  const denialCount = blocked.filter(action => action.eventType === "denied").length;
  const stopCount = blocked.filter(action => action.eventType === "stop").length;
  const freshness = snapshot ? pcmCyberFreshness(snapshot, now) : "unknown";
  const gapFor = (bucket: PcmCyberBucket) => snapshot?.gaps.filter(gap => gap.bucket === bucket) ?? [];

  return <section aria-labelledby="pcm-actions-title" className="overflow-hidden rounded-2xl border border-cyan-400/25 bg-card/55 shadow-[0_18px_60px_-32px_rgba(13,191,192,0.18)]" data-testid="panel-pcm-cyber-actions">
    <header className="border-b border-cyan-400/15 bg-cyan-400/[0.045] px-5 py-6 sm:px-7">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-300">01 / Operational evidence · Account scoped</p>
          <h2 id="pcm-actions-title" className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Cybersecurity actions</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Recorded Pi2 command lifecycle events, not PCM level certification. A server-recorded hash chain documents the event; it does not establish a signed end-to-end control mapping.
          </p>
        </div>
        <button data-testid="button-refresh-pcm-actions" type="button" onClick={() => void refetch()} disabled={!owner || isFetching}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-4 py-2.5 font-mono text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-400/20 disabled:cursor-not-allowed disabled:opacity-50">
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /> Refresh evidence
        </button>
      </div>
      {snapshot && <div data-testid="status-pcm-actions-freshness" className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-cyan-400/15 pt-4 font-mono text-[11px]">
        <Clock3 className="h-3.5 w-3.5 text-cyan-300" />
        <span className={freshness === "current" ? "text-cyan-200" : "text-amber-200"}>{freshness === "current" ? "Within freshness window" : freshness === "stale" ? "Stale snapshot" : "Snapshot time uncertain"}</span>
        <span className="text-muted-foreground">Captured {readableTime(snapshot.capturedAt)} · {snapshot.freshnessSeconds}s window · polls every 30s</span>
      </div>}
    </header>

    {!isLoaded || (owner && isLoading) ? <div role="status" aria-label="Loading action evidence" data-testid="status-pcm-actions-loading" className="space-y-3 p-5 sm:p-7">
      <div className="h-20 animate-pulse rounded-xl bg-cyan-400/10" /><div className="h-28 animate-pulse rounded-xl bg-cyan-400/5" />
    </div> : !owner ? <div className="p-6 text-sm text-muted-foreground" data-testid="status-pcm-actions-signed-out">Sign in to see your account-scoped action evidence. No operational conclusion is available while signed out.</div>
    : error ? <div role="alert" data-testid="status-pcm-actions-error" className="m-5 flex gap-3 rounded-xl border border-amber-400/30 bg-amber-400/5 p-5 sm:m-7">
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
      <div><h3 className="text-sm font-semibold">Action evidence unavailable</h3><p className="mt-1 text-xs text-muted-foreground">This read cannot establish whether any action happened. {error instanceof Error ? error.message : "Please retry."}</p>
        <button type="button" data-testid="button-retry-pcm-actions" onClick={() => void refetch()} className="mt-3 text-xs font-semibold text-cyan-200 underline underline-offset-4">Retry read</button>
      </div>
    </div> : snapshot && <div className="p-5 sm:p-7">
      <div className="grid gap-3 sm:grid-cols-[1.3fr_1fr_1fr]">
        <div className="rounded-xl border border-rose-400/25 bg-rose-400/[0.035] p-4">
          <p className="font-mono text-[10px] uppercase tracking-widest text-rose-300">Recorded command denials</p>
          <div className="mt-2 text-3xl font-semibold tabular-nums">{denialCount}</div>
          <p className="mt-1 text-xs text-muted-foreground">{stopCount} historical campaign stop{stopCount === 1 ? "" : "s"} also recorded. Neither count proves device containment.</p>
        </div>
        {(["quarantined", "sandboxed"] as const).map(bucket => <div key={bucket} data-testid={`status-pcm-${bucket}-gap`} className="rounded-xl border border-dashed border-amber-400/30 bg-amber-400/[0.035] p-4">
          <p className="font-mono text-[10px] uppercase tracking-widest text-amber-200">{bucket}</p>
          <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-amber-200"><Link2Off className="h-4 w-4" /> Not linked / not evidenced</p>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">No {bucket === "quarantined" ? "quarantine" : "sandbox"} events are evidenced by this feed. Do not infer containment.</p>
          {gapFor(bucket).map((gap, index) => <p key={`${gap.sourceClass}-${index}`} className="mt-3 border-t border-amber-400/15 pt-2 text-[11px] leading-relaxed text-muted-foreground">
            <span className="font-mono text-amber-200">{label(gap.status)} · {label(gap.sourceClass)}</span><br />{gap.detail}
          </p>)}
        </div>)}
      </div>
      <div className="mt-7 flex flex-wrap items-end justify-between gap-2">
        <div><p className="font-mono text-[10px] uppercase tracking-widest text-cyan-300">02 / Source records</p><h3 className="mt-1 text-lg font-semibold">Denied commands &amp; campaign stops</h3></div>
        <span className="font-mono text-[11px] text-muted-foreground">{blocked.length} records · newest first</span>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Exact identifiers are shown as reported. Matching identifiers alone do not link this feed to proposed PCLC receipts, certification, quarantine, or sandbox evidence.</p>
      {blocked.length ? <ol className="mt-4 space-y-3" data-testid="list-pcm-actions">{blocked.map(action => <ActionRow key={action.recordId} action={action} />)}</ol>
        : <div data-testid="status-pcm-actions-empty" className="mt-4 flex gap-3 rounded-xl border border-dashed border-border/50 p-5"><ArrowUpRight className="h-5 w-5 shrink-0 text-cyan-300" /><div><h4 className="text-sm font-semibold">No blocked lifecycle records in this snapshot</h4><p className="mt-1 text-xs text-muted-foreground">An empty response is not proof that no command was attempted or that containment occurred.</p></div></div>}
      {gapFor("blocked").map((gap, index) => <p key={`${gap.sourceClass}-${index}`} className="mt-3 rounded-lg border border-amber-400/20 p-3 text-xs text-muted-foreground"><span className="font-mono text-amber-200">{label(gap.status)} · {label(gap.sourceClass)}: </span>{gap.detail}</p>)}
    </div>}
  </section>;
}