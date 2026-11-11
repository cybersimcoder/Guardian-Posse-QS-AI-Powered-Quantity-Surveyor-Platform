import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Activity, ArrowLeft, ArrowUpRight, Database, RefreshCw, ShieldCheck, ShieldAlert } from "lucide-react";
import { LOCAL_HUB_MODE } from "@/lib/api";
import { useLocalHubEvidence, type HubEvidence } from "@/hooks/use-local-hub-evidence";

const kinds: Array<[HubEvidence["inference"]["events"][number]["kind"], string]> = [
  ["rag", "RAG"], ["relay-chat", "Relay chat"], ["command-proposer", "Command proposer"],
  ["briefing", "Briefing"], ["other", "Other"],
];

function dateText(value: string | null) {
  if (!value) return "Not reported";
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toLocaleString() : "Invalid timestamp";
}

function quantity(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value.toLocaleString() : "Not reported";
}

function freshness(capturedAt: string, now: number) {
  const timestamp = Date.parse(capturedAt);
  if (!Number.isFinite(timestamp) || timestamp > now + 30_000) return "Timestamp unavailable";
  return now - timestamp <= 90_000 ? "Fresh snapshot" : "Stale snapshot";
}

function StatePanel({ title, detail, action }: { title: string; detail: string; action?: React.ReactNode }) {
  return <section role="status" className="border border-border bg-card p-7 md:p-10 min-h-56 flex flex-col justify-center">
    <div className="font-mono text-[10px] tracking-[.25em] uppercase text-cyan-400 mb-4">Evidence feed</div>
    <h2 className="font-serif text-3xl text-foreground">{title}</h2>
    <p className="mt-3 text-sm text-slate-400 max-w-xl leading-relaxed">{detail}</p>
    {action && <div className="mt-6">{action}</div>}
  </section>;
}

export default function LocalHubEvidence() {
  const { data, status, checkedAt, refresh } = useLocalHubEvidence();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const age = data ? freshness(data.capturedAt, now) : null;
  const flagged = data?.inference.events.filter(e => e.flagged).length ?? 0;

  return <div className="min-h-[100dvh] bg-background text-foreground">
    <div className="border-b border-border bg-card/70">
      <div className="max-w-6xl mx-auto px-5 md:px-10 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-9 w-9 border border-primary/40 bg-primary/10 flex items-center justify-center"><ShieldCheck className="w-4 h-4 text-primary" /></div>
          <div><div className="text-sm font-semibold tracking-wide">GUARDIAN POSSE / LOCAL HUB</div><div className="font-mono text-[10px] uppercase tracking-widest text-slate-400">Evidence / read only</div></div>
        </div>
        <Link href="/user-management" data-testid="link-user-management" className="inline-flex items-center gap-2 text-xs text-slate-300 hover:text-primary transition-colors"><ArrowLeft className="w-3.5 h-3.5" /> User management</Link>
      </div>
    </div>
    <main className="max-w-6xl mx-auto px-5 md:px-10 py-10 md:py-14">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-7 border-b border-border pb-9 mb-8">
        <div>
          <p className="font-mono text-[11px] tracking-[.23em] uppercase text-primary mb-3">01 / Observed evidence</p>
          <h1 className="font-serif text-4xl md:text-6xl leading-none">Local Hub evidence</h1>
          <p className="mt-4 text-sm text-slate-400 max-w-2xl leading-relaxed">A read-only view of stored Nucleus receipt verification and SpiderClaw inference audit records. Reported activity is not proof of independent activation or enforcement.</p>
        </div>
        {LOCAL_HUB_MODE && <button type="button" data-testid="button-refresh-evidence" onClick={() => void refresh()} className="inline-flex items-center justify-center gap-2 border border-primary/50 px-4 py-2.5 text-xs font-mono uppercase tracking-wider text-primary hover:bg-primary/10 transition-colors shrink-0"><RefreshCw className="w-3.5 h-3.5" /> Refresh now</button>}
      </div>

      {status === "offline" && <StatePanel title="Local Hub mode is off" detail="This view requires a local Hub deployment. No evidence was requested or inferred." />}
      {status === "loading" && <div role="status" aria-label="Loading evidence" className="space-y-4 animate-pulse"><div className="h-28 bg-card border border-border" /><div className="h-64 bg-card border border-border" /><div className="h-48 bg-card border border-border" /></div>}
      {status === "signin" && <StatePanel title="Sign in required" detail="Your local Hub session is missing or has expired. Previous evidence has been cleared." action={<Link data-testid="link-sign-in" href="/platform-login" onClick={() => sessionStorage.setItem("local-hub-return-path", "/local-hub-evidence")} className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2.5 text-xs font-semibold">Sign in to local Hub <ArrowUpRight className="w-4 h-4" /></Link>} />}
      {status === "limited" && <StatePanel title="Access limited" detail="This local Hub account is not permitted to view the evidence feed. No previous evidence is shown." />}
      {status === "error" && <StatePanel title="Evidence unavailable" detail="The evidence feed could not be loaded. No previous snapshot is shown; try again when the local Hub is reachable." action={<button data-testid="button-retry-evidence" onClick={() => void refresh()} className="border border-primary/50 text-primary px-4 py-2 text-xs hover:bg-primary/10">Retry request</button>} />}

      {status === "ready" && data && <>
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-5 border border-border bg-card px-5 md:px-7 py-5 mb-5">
          <div className="flex items-start gap-4">
            {age === "Fresh snapshot" ? <Activity className="text-cyan-400 w-5 h-5 mt-1 shrink-0" /> : <ShieldAlert className="text-amber-300 w-5 h-5 mt-1 shrink-0" />}
            <div><div data-testid="status-evidence-freshness" className={`font-semibold ${age === "Fresh snapshot" ? "text-cyan-300" : "text-amber-300"}`}>{age}</div><p className="text-xs text-slate-400 mt-1">Snapshot captured {dateText(data.capturedAt)}. {age !== "Fresh snapshot" ? "Do not treat these records as current." : "Captured within the last 90 seconds."}</p></div>
          </div>
          <div className="md:text-right font-mono text-[10px] uppercase tracking-widest text-slate-400 self-center">Checked {checkedAt ? dateText(new Date(checkedAt).toISOString()) : "Not reported"}<br />Auto-refresh / 30s</div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-5">
          <section className="border border-border bg-card">
            <div className="border-b border-border p-5 md:p-7 flex items-start gap-4"><div className="p-2 border border-primary/30 text-primary"><ShieldCheck className="w-5 h-5" /></div><div><p className="font-mono text-[10px] text-primary uppercase tracking-widest mb-1">Nucleus / signed receipts</p><h2 className="font-serif text-2xl md:text-3xl">Receipt verification</h2><p className="text-xs text-slate-400 mt-2">Accepted signed encoder / decoder receipts are shown separately from node-reported chain and decode health.</p></div></div>
            {data.nucleus.state === "unavailable" ? <p data-testid="status-nucleus-unavailable" className="p-7 text-sm text-amber-300">Nucleus evidence source unavailable. No verification conclusion can be drawn.</p> : <div className="p-5 md:p-7">
              <div className="flex flex-wrap gap-5 text-xs font-mono border-b border-border pb-5 mb-5"><span>Reported nodes <strong data-testid="text-total-nodes" className="text-foreground ml-2">{quantity(data.nucleus.totalNodes)}</strong></span><span>Records in view <strong className="text-foreground ml-2">{data.nucleus.nodes.length}</strong></span>{data.nucleus.truncated && <span className="text-amber-300">Partial list / truncated</span>}</div>
              {data.nucleus.nodes.length === 0 ? <p data-testid="status-nucleus-empty" className="border-l-2 border-amber-400 pl-4 text-sm text-slate-300">No Nucleus node records returned. Absence is not a passing verification.</p> : <div className="space-y-3">{data.nucleus.nodes.map((node, index) => <article key={index} data-testid={`card-nucleus-node-${index}`} className="border border-border bg-background p-4 md:p-5">
                <div className="flex flex-wrap justify-between gap-2 border-b border-border pb-3 mb-4"><span className="font-mono uppercase tracking-wider text-xs text-primary">{node.role === "encoder" ? "Encoder" : node.role === "decoder" ? "Decoder" : "Other role"} / record {index + 1}</span><span className={`font-mono text-[11px] ${node.active ? "text-cyan-300" : "text-slate-400"}`}>{node.active ? "Enrollment active" : "Enrollment inactive"}</span></div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs">
                  <div><p className="font-mono uppercase tracking-widest text-[10px] text-slate-400 mb-2">Signed receipt verification</p>{node.latestReceipt ? <><strong className={node.latestReceipt.verification === "verified" ? "text-cyan-300" : node.latestReceipt.verification === "failed" ? "text-rose-300" : "text-amber-300"}>{node.latestReceipt.verification === "verified" ? "Verified" : node.latestReceipt.verification === "failed" ? "Failed" : "Unknown"}</strong><p className="text-slate-400 mt-2">Receipt event {dateText(node.latestReceipt.eventTs)}</p></> : <p className="text-amber-300">No receipt reported; not verified</p>}</div>
                  <div><p className="font-mono uppercase tracking-widest text-[10px] text-slate-400 mb-2">Node-reported chain / decode</p><p className="text-slate-200">Chain: {node.latestReceipt?.chainValid === true ? "Reported valid" : node.latestReceipt?.chainValid === false ? "Reported invalid" : "Not reported"}</p><p className="text-slate-400 mt-2">Failed blocks: {quantity(node.latestReceipt?.failedBlocksCount)}</p></div>
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border mt-4 pt-3 text-[11px] text-slate-400 font-mono"><span>Heartbeat: {node.heartbeatStatus === "recent" ? "recent" : node.heartbeatStatus === "stale" ? "stale" : "never"} · {dateText(node.lastHeartbeatAt)}</span><span>Sessions: {quantity(node.sessionsTotal)}</span><span>Blocks: {quantity(node.blocksTotal)}</span><span>Compression ratio: {typeof node.latestReceipt?.compressionRatio === "number" && Number.isFinite(node.latestReceipt.compressionRatio) ? `${node.latestReceipt.compressionRatio.toFixed(2)}×` : "Not reported"}</span></div>
              </article>)}</div>}
            </div>}
          </section>

          <section className="border border-border bg-card self-start">
            <div className="border-b border-border p-5 md:p-7 flex items-start gap-4"><div className="p-2 border border-primary/30 text-primary"><Database className="w-5 h-5" /></div><div><p className="font-mono text-[10px] text-primary uppercase tracking-widest mb-1">SpiderClaw / stored audit</p><h2 className="font-serif text-2xl md:text-3xl">Inference events</h2><p className="text-xs text-slate-400 mt-2">Stored audit entries only. These counts do not establish standalone activation or enforcement.</p></div></div>
            {data.inference.state === "unavailable" ? <p data-testid="status-inference-unavailable" className="p-7 text-sm text-amber-300">Inference audit source unavailable. No event count can be confirmed.</p> : <div className="p-5 md:p-7">
              <div className="flex gap-8 border-b border-border pb-6 mb-5"><div><div className="font-mono text-[10px] uppercase tracking-widest text-slate-400">Reported total</div><div data-testid="text-inference-total" className="font-serif text-4xl mt-1">{quantity(data.inference.total)}</div></div><div><div className="font-mono text-[10px] uppercase tracking-widest text-slate-400">Flagged in view</div><div data-testid="text-inference-flagged" className="font-serif text-4xl mt-1 text-amber-300">{flagged}</div></div></div>
              {data.inference.events.length === 0 ? <p data-testid="status-inference-empty" className="border-l-2 border-amber-400 pl-4 text-sm text-slate-300">No stored inference audit events returned. No activation or enforcement conclusion can be drawn.</p> : <>
                <h3 className="font-mono text-[10px] uppercase tracking-widest text-slate-400 mb-3">Categories in returned window</h3>
                <div className="divide-y divide-border border-y border-border">{kinds.map(([kind, label]) => <div key={kind} className="flex justify-between py-2.5 text-xs"><span className="text-slate-300">{label}</span><span data-testid={`text-category-${kind}`} className="font-mono">{data.inference.events.filter(e => e.kind === kind).length}</span></div>)}</div>
                <p className="text-[11px] text-slate-400 mt-4">Counts by category and flagged count reflect only the returned events, not necessarily the reported total.</p>
              </>}
            </div>}
          </section>
        </div>
        <p className="font-mono text-[10px] text-slate-400 mt-7 leading-relaxed uppercase tracking-wider">Read-only local evidence · No raw logs, identifiers, hashes, fingerprints or secrets displayed · Missing evidence is not successful verification</p>
      </>}
    </main>
  </div>;
}