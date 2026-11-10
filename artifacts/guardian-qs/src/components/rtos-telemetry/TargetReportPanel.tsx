import { useEffect, useState } from "react";
import type { LandingTelemetry } from "@workspace/api-client-react";
import { RefreshCw, Radio } from "lucide-react";
import { useLandingTelemetry, deriveLinkState } from "@/hooks/use-landing-telemetry";

type Ev = LandingTelemetry["events"][number];
type Cls = "signed" | "context" | "unclassified";
const SIGNED_LABELS = new Set(["Signed hosted POSIX timing observed", "Signed target-native timing observed"]);
const SIGNED_RECEIPT = "Pinned-source Ed25519 measurement retained";
const SIGNED_DECISION = /^(WITHIN_DECLARED_BUDGET|DEADLINE_MISSED|TIMEOUT|FAILED) \u00b7 \d+(\.\d+)? ms$/;
const isContextOnly = (s: string) => /context[\s-]?only|task-context|context receipt/i.test(s);

/** Fail closed: only the exact admitted-timing shape counts as a signed report. */
export function classifyRtosEvent(e: Ev): Cls {
  if (SIGNED_LABELS.has(e.label) && e.receipt === SIGNED_RECEIPT && SIGNED_DECISION.test(e.decision)) return "signed";
  if (e.decision === "CONTEXT_RECORDED" || isContextOnly(`${e.assurance} ${e.decision} ${e.label}`)) return "context";
  return "unclassified";
}

export function TargetReportPanel() {
  const q = useLandingTelemetry();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
  const data = q.data as LandingTelemetry | undefined;
  const link = deriveLinkState({ hasData: !!data, isError: q.isError, dataUpdatedAt: q.dataUpdatedAt, now, generatedAt: data?.generatedAt });
  const events = (data?.events ?? []).filter(e => e.kind === "rtos");
  const signed = events.filter(e => classifyRtosEvent(e) === "signed");
  const other = events.filter(e => classifyRtosEvent(e) !== "signed");
  const src = data?.sources.find(s => s.id === "rtos");

  return (
    <section className="mt-12 rounded-lg border border-border bg-card" data-testid="panel-target-reports" aria-live="polite">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 px-5 py-4">
        <div>
          <h2 className="text-lg font-semibold inline-flex items-center gap-2"><Radio className="h-4 w-4 text-[#b9baff]" /> Approved target reports</h2>
          <p className="text-xs text-slate-400 mt-1 max-w-2xl">Approved publication metadata for RTOS targets, refreshed every five seconds. Metadata only: no public signature-chain material is published here, so no browser verification is claimed and no Mac or Pi identity is inferred. Hosted runs above are never placed in this list.</p>
        </div>
        <span data-testid="status-target-feed" data-state={link} className={`rounded border px-2.5 py-1 font-mono text-[0.68rem] uppercase tracking-wider ${
          link === "current" ? "border-primary/50 text-primary" : link === "offline" ? "border-rose-400/50 text-rose-300" : link === "aging" ? "border-amber-400/50 text-amber-300" : "border-border text-slate-300"}`}>
          {link === "current" ? "Feed current" : link === "offline" ? "Feed unreachable" : link === "aging" ? "Feed stale" : "Connecting"}
        </span>
      </div>
      {link === "offline" && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rose-400/30 bg-rose-400/[0.06] px-5 py-3 text-sm" data-testid="status-target-error" role="alert">
          <span className="text-rose-200">The publication feed did not respond.{data ? " Entries below are the last received snapshot and are not current." : " Nothing is shown until a real response arrives."}</span>
          <button type="button" onClick={() => void q.refetch()} data-testid="button-target-retry" className="inline-flex items-center gap-1.5 rounded border border-rose-300/50 px-3 py-1 text-xs text-rose-200 hover:bg-rose-400/10"><RefreshCw className="h-3 w-3" /> Retry</button>
        </div>
      )}
      {link === "aging" && <p className="border-b border-amber-400/30 bg-amber-400/[0.05] px-5 py-2 text-xs text-amber-200" data-testid="status-target-stale">The latest snapshot is aging or carries an unreliable timestamp. Treat these entries as not current.</p>}
      <div className={`p-5 ${link !== "current" && data ? "opacity-75" : ""}`}>
        {!data && !q.isError && <div className="h-20 rounded bg-muted animate-pulse" data-testid="status-target-loading" />}
        {data && (
          <>
            {src && <p className="mb-3 font-mono text-[0.68rem] text-slate-400" data-testid="text-target-source">source rtos · state {src.state} · count {src.count} · last {src.lastObservedAt ?? "never"}</p>}
            {signed.length === 0 ? (
              <div className="rounded border border-dashed border-border px-4 py-5" data-testid="status-target-empty">
                <p className="font-semibold">Awaiting target telemetry</p>
                <p className="text-xs text-slate-400 mt-1">No qualifying signed target report has been approved for publication in the retained window. Nothing is filled in.</p>
              </div>
            ) : (
              <ul className="space-y-2" data-testid="list-target-reports">
                {signed.map(e => <ReportRow key={e.id} e={e} cls="signed" />)}
              </ul>
            )}
            {other.length > 0 && (
              <ul className="mt-3 space-y-2" data-testid="list-target-context">
                {other.map(e => <ReportRow key={e.id} e={e} cls={classifyRtosEvent(e)} />)}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}

const BADGE: Record<Cls, { text: string; cls: string }> = {
  signed: { text: "Signed timing report · approved metadata", cls: "border-[#8b8cff]/50 text-[#b9baff]" },
  context: { text: "Context only", cls: "border-amber-400/50 text-amber-300" },
  unclassified: { text: "Unclassified RTOS metadata", cls: "border-slate-400/50 text-slate-300" },
};

function ReportRow({ e, cls }: { e: Ev; cls: Cls }) {
  return (
    <li className="rounded border border-border/70 bg-background/60 px-4 py-3 text-xs" data-testid={`row-target-${e.id}`} data-class={cls}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-sm text-slate-100">{e.label}</span>
        <span className={`rounded border px-1.5 py-0.5 font-mono text-[0.62rem] uppercase ${BADGE[cls].cls}`}>{BADGE[cls].text}</span>
        <time className="ml-auto font-mono text-slate-400" dateTime={e.occurredAt}>{e.occurredAt}</time>
      </div>
      <div className="mt-1.5 grid gap-x-4 sm:grid-cols-3 text-slate-300">
        <span>Policy <span className="font-mono">{e.policy}</span></span>
        <span>Decision <span className="font-mono">{e.decision}</span></span>
        <span className="break-all">Receipt <span className="font-mono">{e.receipt}</span></span>
      </div>
      <p className="mt-1 text-slate-400">{e.assurance}</p>
      {cls === "unclassified" && <p className="mt-1 text-slate-400" data-testid={`text-unclassified-${e.id}`}>No timing admission inferred.</p>}
    </li>
  );
}
