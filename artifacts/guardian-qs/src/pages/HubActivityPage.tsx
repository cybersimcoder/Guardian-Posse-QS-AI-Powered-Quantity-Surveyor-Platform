import { useEffect, useMemo, useRef, useState } from "react";
import {
  useGetAgentActivityFeed, getGetAgentActivityFeedQueryKey,
  type AgentActivityEntry, type AgentActivityFeed,
} from "@workspace/api-client-react";
import { RefreshCw, Search, FileText, Network, Info } from "lucide-react";
import { apiHeaders } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import { resolveHubUrl } from "@/lib/hubUrl";
import { checkActivityReceipt } from "@/lib/activity-receipt";

type Hours = 1 | 24 | 168 | 720;
const WINDOWS: { value: Hours; label: string }[] = [
  { value: 1, label: "Last hour" }, { value: 24, label: "Last 24 hours" },
  { value: 168, label: "Last 7 days" }, { value: 720, label: "Last 30 days" },
];
const AGENTS = ["Jacob", "Jill", "SpiderClaw"] as const;
const OUTCOMES: Record<AgentActivityEntry["outcome"], { label: string; cls: string; meaning: string }> = {
  "response-recorded": { label: "Response recorded", cls: "border-sky-600/60 text-sky-200", meaning: "An API response was recorded for this request." },
  "output-recorded": { label: "Result recorded", cls: "border-cyan-500/60 text-cyan-200", meaning: "An instrumented path recorded a result. The summary distinguishes a model answer, reference guide or tool observation." },
  denied: { label: "Denied", cls: "border-amber-500/60 text-amber-200", meaning: "The request was refused." },
  failed: { label: "Failed", cls: "border-red-500/60 text-red-200", meaning: "A failure was recorded." },
  unknown: { label: "Review outcome", cls: "border-slate-500 text-slate-300", meaning: "Review the linked record for its terminal outcome before retrying." },
};
const SOURCE_LABEL: Record<AgentActivityEntry["source"], string> = { "api-request": "Request evidence", inference: "Agent result evidence" };
const AGENT_CLS: Record<string, string> = { Jacob: "bg-cyan-400", Jill: "bg-fuchsia-400", SpiderClaw: "bg-amber-400" };

const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
function fmt(iso: string | null): string {
  if (!iso) return "not recorded";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return iso;
  return d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZoneName: "short" });
}

export default function HubActivityPage() {
  const { userEmail, userId, authSource, apiSessionStatus, apiSessionIdentity, apiSessionEpoch, isSignedIn } = useAuth();
  const identity = JSON.stringify([authSource, userId, apiSessionIdentity, apiSessionEpoch]);
  const ready = isSignedIn && apiSessionStatus === "ready";
  const [hours, setHours] = useState<Hours>(24);
  const [agent, setAgent] = useState<"all" | typeof AGENTS[number]>("all");
  const [outcome, setOutcome] = useState<"all" | AgentActivityEntry["outcome"]>("all");
  const [text, setText] = useState("");
  const [poll, setPoll] = useState(true);
  useEffect(() => { setPoll(true); setAgent("all"); setOutcome("all"); setText(""); }, [identity]);

  const params = { hours, limit: 200 };
  const feed = useGetAgentActivityFeed(params, {
    query: {
      queryKey: [...getGetAgentActivityFeedQueryKey(params), "identity", identity],
      enabled: ready, gcTime: 0, retry: false, staleTime: 0,
      refetchInterval: poll && ready ? 5_000 : false,
    },
    request: { headers: apiHeaders(), cache: "no-store", credentials: "omit", redirect: "error" },
  });
  const data: AgentActivityFeed | undefined = ready && !feed.isError ? feed.data : undefined;

  const filtered = useMemo(() => {
    const q = text.trim().toLowerCase();
    return (data?.entries ?? []).filter(e =>
      (agent === "all" || e.agent === agent) && (outcome === "all" || e.outcome === outcome) &&
      (!q || `${e.title} ${e.summary} ${e.agent} ${e.evidenceRef}`.toLowerCase().includes(q)));
  }, [data, agent, outcome, text]);

  const sources = data?.sources ?? [];
  const unavailable = sources.filter(s => s.state === "unavailable");
  const allDown = sources.length > 0 && unavailable.length === sources.length;

  return <main className="mx-auto min-h-[100dvh] max-w-6xl space-y-5 px-4 py-8 text-slate-200 sm:px-6">
    <header className="brand-divider pb-4">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Hub activity</p>
      <h1 className="mt-1 text-3xl font-bold sm:text-4xl">What Jacob, Jill and SpiderClaw did</h1>
      <p className="mt-2 max-w-3xl text-sm text-slate-300">Follow requests, model responses and tool results as they arrive. See each workflow, when it ran and its recorded result.</p>
    </header>

    <section aria-label="Session" className="grid gap-3 rounded-xl border border-slate-700 bg-slate-900/80 p-4 text-sm sm:grid-cols-3">
      <div><p className="text-xs text-slate-500">Initiator (your verified session)</p><p data-testid="text-initiator" className="break-all">{ready ? (userEmail ?? userId ?? "Signed-in session") : "No verified session"}</p></div>
      <div><p className="text-xs text-slate-500">Session status</p><p data-testid="status-session">{apiSessionStatus} via {authSource ?? "unknown"}</p></div>
      <div><p className="text-xs text-slate-500">Times shown in</p><p>{tz} (original and recorded times are kept separate)</p></div>
    </section>

    {!ready ? <section role="status" className="rounded-xl border border-amber-500/50 bg-amber-950/20 p-5 text-amber-100">
      {apiSessionStatus === "loading" ? "Confirming your session. Activity is shown only after the session is verified."
        : apiSessionStatus === "error" ? "Your session could not be verified. Sign in again to read activity. No earlier results are shown."
        : "Sign in to read Hub activity. Nothing is requested or shown without a verified session."}
    </section> : <>
      <section aria-label="Filters" className="sticky top-0 z-10 space-y-3 rounded-xl border border-slate-700 bg-slate-950/95 p-4 backdrop-blur">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Time window">
          {WINDOWS.map(w => <button key={w.value} type="button" aria-pressed={hours === w.value} data-testid={`button-window-${w.value}`}
            onClick={() => setHours(w.value)}
            className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${hours === w.value ? "border-cyan-400 bg-cyan-400/15 text-cyan-100" : "border-slate-600 text-slate-300 hover:border-slate-400"}`}>{w.label}</button>)}
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
          <label className="relative block"><span className="sr-only">Search readable text</span>
            <Search aria-hidden className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-500" />
            <input data-testid="input-search" value={text} onChange={e => setText(e.target.value)} placeholder="Search titles and summaries"
              className="w-full rounded-lg border border-slate-600 bg-slate-900 py-2 pl-8 pr-3 text-sm" /></label>
          <select aria-label="Assistant" data-testid="select-agent" value={agent} onChange={e => setAgent(e.target.value as typeof agent)} className="rounded-lg border border-slate-600 bg-slate-900 p-2 text-sm">
            <option value="all">All assistants</option>{AGENTS.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
          <select aria-label="Recorded outcome" data-testid="select-outcome" value={outcome} onChange={e => setOutcome(e.target.value as typeof outcome)} className="rounded-lg border border-slate-600 bg-slate-900 p-2 text-sm">
            <option value="all">All outcomes</option>{Object.entries(OUTCOMES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
          <button type="button" data-testid="button-refresh" onClick={() => void feed.refetch()} disabled={feed.isFetching}
            className="inline-flex items-center gap-1.5 rounded border border-sky-700 px-3 py-1.5 text-sky-200 disabled:opacity-50">
            <RefreshCw aria-hidden className={`h-3.5 w-3.5 ${feed.isFetching ? "animate-spin" : ""}`} />Refresh</button>
          <label className="inline-flex items-center gap-2"><input type="checkbox" data-testid="checkbox-poll" checked={poll} onChange={e => setPoll(e.target.checked)} />Live updates every 5 seconds</label>
          <span role="status" aria-live="polite">{feed.isFetching ? "Reading..." : data ? `Last checked ${fmt(data.checkedAt)}` : ""}</span>
        </div>
      </section>

      {feed.isLoading && <div aria-hidden className="space-y-2">{[0, 1, 2].map(i => <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-800/60" />)}</div>}
      {feed.isError && <section role="alert" className="rounded-xl border border-red-500/50 bg-red-950/20 p-5 text-red-100">
        The activity history could not be read. This is not the same as having no activity.
        <button type="button" data-testid="button-retry" onClick={() => void feed.refetch()} className="ml-3 underline">Try again</button>
      </section>}

      {data && <>
        <section aria-label="Sources" className="rounded-xl border border-slate-700 bg-slate-900/80 p-4 text-sm">
          <h2 className="font-sans text-sm font-semibold tracking-normal">Evidence sources for {fmt(data.from)} onward</h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">{sources.map(s => <li key={s.id} className={`rounded-lg border p-3 ${s.state === "available" ? "border-slate-700" : "border-amber-500/60 bg-amber-950/20"}`}>
            <p className="font-medium">{s.label}: <span className={s.state === "available" ? "text-sky-200" : "text-amber-200"}>{s.state === "available" ? "readable" : "unavailable"}</span></p>
            <p className="mt-1 text-xs text-slate-400">{s.detail}</p></li>)}</ul>
          {allDown ? <p role="alert" className="mt-3 text-amber-200">No evidence source could be read. The history below is unknown, not empty.</p>
            : unavailable.length > 0 && <p role="alert" className="mt-3 text-amber-200">Partial history: {unavailable.map(s => s.label).join(", ")} could not be read, so some activity may be missing.</p>}
          <p className="mt-2 text-xs text-slate-500">Scope: {data.scope}</p>
        </section>

        {data.hasMore && <p role="status" className="rounded-lg border border-amber-500/50 p-3 text-sm text-amber-200">Limited result: more records exist in this window than are shown. Choose a shorter window to see the most recent complete set.</p>}

        {!allDown && (data.entries.length === 0
          ? <section className="rounded-xl border border-dashed border-slate-600 p-8 text-center"><FileText aria-hidden className="mx-auto h-6 w-6 text-slate-500" />
              <p className="mt-2 font-medium">No retained records in this window{unavailable.length ? " from the readable sources" : ""}.</p>
              <p className="mt-1 text-sm text-slate-400">This does not prove that no activity happened; only retained records on this API host are read.</p></section>
          : filtered.length === 0
            ? <section className="rounded-xl border border-dashed border-slate-600 p-8 text-center"><p className="font-medium">No records match your filters.</p>
                <p className="mt-1 text-sm text-slate-400">{data.entries.length} retained record(s) exist in this window.</p>
                <button type="button" data-testid="button-clear-filters" onClick={() => { setAgent("all"); setOutcome("all"); setText(""); }} className="mt-3 text-sm text-sky-300 underline">Clear filters</button></section>
            : <section aria-label="Activity">
                <p className="mb-2 text-xs text-slate-400">Showing {filtered.length} of {data.entries.length} retained record(s). Records are evidence entries, not a count of executions.</p>
                <ol className="space-y-2">{filtered.map(e => <ActivityRow key={e.id} entry={e} />)}</ol>
              </section>)}

      </>}
    </>}

    <nav aria-label="Related views" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
      <a data-testid="link-advanced" href={resolveHubUrl("/log-agg?view=advanced")} className="inline-flex items-center gap-1.5 text-sky-300 underline"><Info aria-hidden className="h-4 w-4" />Advanced diagnostics</a>
      <a data-testid="link-native" href={resolveHubUrl("/log-agg?view=native")} className="inline-flex items-center gap-1.5 text-sky-300 underline"><FileText aria-hidden className="h-4 w-4" />Local Hub log files (Hub computer only)</a>
      <a data-testid="link-spiderclaw" href="/guardianposse-grid/spiderclaw-standalone" className="inline-flex items-center gap-1.5 text-sky-300 underline"><Network aria-hidden className="h-4 w-4" />SpiderClaw</a>
    </nav>
  </main>;
}

function ActivityRow({ entry: e }: { entry: AgentActivityEntry }) {
  const o = OUTCOMES[e.outcome];
  const [verification, setVerification] = useState("not checked");
  const [checking, setChecking] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function verify() {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setChecking(true);
    const timer = setTimeout(() => request.abort(), 10_000);
    try {
      const result = await checkActivityReceipt(e.id, request.signal);
      if (controller.current !== request || request.signal.aborted) return;
      setVerification(result.governance === "AUTHENTICATED" ? "Receipt and governance authenticated"
        : result.bindingValid ? "Receipt integrity checked; governance review pending"
        : "Review receipt: metadata is incomplete or changed");
    } catch {
      if (controller.current === request) setVerification("Retry receipt check");
    } finally {
      clearTimeout(timer);
      if (controller.current === request) setChecking(false);
    }
  }
  return <li data-testid={`row-activity-${e.id}`} className="rounded-xl border border-slate-700 bg-slate-900/80 p-4 transition-colors hover:border-slate-500">
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold"><span aria-hidden className={`h-2 w-2 rounded-full ${AGENT_CLS[e.agent]}`} />{e.agent}</span>
      <span className="rounded border border-slate-600 px-1.5 py-0.5 text-[11px] text-slate-300">{SOURCE_LABEL[e.source]}</span>
      <span className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${o.cls}`}>{o.label}</span>
    </div>
    <h3 className="mt-2 font-sans text-base font-semibold tracking-normal">{e.title}</h3>
    <p className="mt-1 text-sm text-slate-300">{e.summary}</p>
    <dl className="mt-3 grid gap-x-4 gap-y-1 text-xs text-slate-400 sm:grid-cols-2">
      <div><dt className="inline">Original time: </dt><dd className="inline">{fmt(e.occurredAt)}</dd></div>
      <div><dt className="inline">Recorded time: </dt><dd className="inline">{fmt(e.recordedAt)}</dd></div>
      <div><dt className="inline">Duration: </dt><dd className="inline">{e.durationMs == null ? "not recorded" : `${e.durationMs.toLocaleString()} ms`}</dd></div>
      <div><dt className="inline">Governance link: </dt><dd className="inline">{e.governanceLinked ? "linked (not verified)" : "none recorded"}</dd></div>
      <div><dt className="inline">Verification: </dt><dd className="inline" role="status">{verification}</dd></div>
      <div className="sm:col-span-2 break-all"><dt className="inline">Evidence reference: </dt><dd className="inline font-mono">{e.evidenceRef}</dd></div>
    </dl>
    {e.source === "inference" && <button type="button" onClick={() => void verify()} disabled={checking}
      data-testid={`button-verify-${e.id}`} className="mt-3 rounded border border-sky-700 px-3 py-1.5 text-xs text-sky-200 disabled:opacity-50">
      {checking ? "Checking receipt…" : "Check receipt"}</button>}
    <p className="mt-2 text-xs text-slate-500">{o.meaning}</p>
  </li>;
}
