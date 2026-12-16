import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import type { LandingTelemetry, LandingTelemetrySource, LandingTelemetryEvent } from "@workspace/api-client-react";
import { CybersecurityEventDialog, type SelectedCybersecurityEvent } from "./CybersecurityEventDialog";
import {
  useLandingTelemetry,
  deriveLinkState,
  LANDING_TELEMETRY_POLL_MS,
  type LinkState,
} from "@/hooks/use-landing-telemetry";

const KIND_TONE: Record<string, { dot: string; text: string; ring: string; bar: string }> = {
  cybersecurity: { dot: "bg-[#00E5FF]", text: "text-[#7cf0ff]", ring: "border-[#00E5FF]/45", bar: "bg-[#00E5FF]" },
  governance: { dot: "bg-[#FFB800]", text: "text-[#ffd36b]", ring: "border-[#FFB800]/45", bar: "bg-[#FFB800]" },
  rtos: { dot: "bg-[#8b8cff]", text: "text-[#b9baff]", ring: "border-[#8b8cff]/45", bar: "bg-[#8b8cff]" },
};

const SOURCE_STATE_LABEL: Record<string, string> = {
  awaiting_events: "Awaiting events",
  active: "Observed",
  stale: "Stale",
};

const LINK_COPY: Record<LinkState, { label: string; cls: string; dot: string }> = {
  connecting: { label: "Connecting", cls: "border-slate-400/40 text-slate-200", dot: "bg-slate-400" },
  current: { label: "Live refresh", cls: "border-[#00E5FF]/50 text-[#7cf0ff]", dot: "bg-[#00E5FF]" },
  aging: { label: "Snapshot aging", cls: "border-[#FFB800]/60 text-[#ffd36b]", dot: "bg-[#FFB800]" },
  offline: { label: "Feed unreachable", cls: "border-red-400/60 text-red-200", dot: "bg-red-400" },
};

function ago(iso: string | null | undefined, now: number): string {
  if (!iso) return "never";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "unknown time";
  const s = Math.round((now - t) / 1000);
  if (s < -30) return "timestamp ahead of clock";
  const a = Math.max(0, s);
  if (a < 60) return `${a}s ago`;
  if (a < 3600) return `${Math.floor(a / 60)}m ago`;
  return `${Math.floor(a / 3600)}h ${Math.floor((a % 3600) / 60)}m ago`;
}

function uptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m ${Math.floor(sec % 60)}s`;
}

function windowLabel(sec: number): string {
  return sec >= 60 ? `${Math.round(sec / 60)} min` : `${sec}s`;
}

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

export function LandingTelemetryPanel() {
  const q = useLandingTelemetry();
  const [selectedEvent, setSelectedEvent] = useState<SelectedCybersecurityEvent | null>(null);
  const inspectionTrigger = useRef<HTMLButtonElement | null>(null);
  const panel = useRef<HTMLElement | null>(null);
  const now = useNow();
  const reduce = !!useReducedMotion();
  const data = q.data as LandingTelemetry | undefined;
  const link = deriveLinkState({
    hasData: !!data, isError: q.isError, dataUpdatedAt: q.dataUpdatedAt, now,
    generatedAt: data ? data.generatedAt : undefined,
  });
  const linkCopy = LINK_COPY[link];
  const seconds = LANDING_TELEMETRY_POLL_MS / 1000;

  return (
    <section
      ref={panel}
      tabIndex={-1}
      data-testid="landing-telemetry"
      aria-labelledby="landing-telemetry-title"
      className="relative overflow-hidden rounded-2xl border border-[#00E5FF]/30 bg-[#06121f]/95 shadow-[0_30px_80px_-40px_rgba(0,229,255,0.35)]"
    >
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#00E5FF]/70 to-transparent" />

      <header className="relative flex flex-wrap items-center justify-between gap-2 border-b border-[#00E5FF]/15 px-4 py-2.5 sm:px-5">
        <div className="min-w-0">
          <h2 id="landing-telemetry-title" className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#7cf0ff]">
            Observed now · platform event window
          </h2>
          <p className="text-[11px] text-slate-300">
            HTTP poll every {seconds}s{data ? <> · {data.environment} · snapshot {ago(data.generatedAt, now)}</> : null}
          </p>
        </div>
        <div role="status" aria-live="polite" data-testid="telemetry-link-state" data-state={link}
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-[11px] uppercase tracking-wider ${linkCopy.cls}`}>
          <span aria-hidden className="relative flex h-2 w-2">
            {link === "current" && !reduce && <span className="absolute inset-0 animate-ping rounded-full bg-[#00E5FF]/70" />}
            <span className={`relative h-2 w-2 rounded-full ${linkCopy.dot}`} />
          </span>
          {linkCopy.label}
        </div>
      </header>
      <div className="border-b border-[#00E5FF]/15 px-4 py-3 text-xs text-slate-300 sm:px-5">
        Open{" "}
        <a className="font-semibold text-[#7cf0ff] underline" href={`${import.meta.env.BASE_URL.replace(/\/$/, "")}/office-governance-demo`}>
          Governance Telemetry
        </a>
        {" "}for scoped access checks and signed receipts, or{" "}
        <a className="font-semibold text-[#7cf0ff] underline" data-testid="link-landing-rtos-telemetry" href={`${import.meta.env.BASE_URL.replace(/\/$/, "")}/rtos-telemetry`}>
          RTOS Telemetry
        </a>
        {" "}for hosted governed task execution with signed timing receipts. This panel shows this environment's API observations—not a Mac/Pi fleet connection. Cybersecurity rows map the response-observation policy, HTTP decision and timestamped evidence; a response observation is not a signed execution receipt. RTOS stays empty until an actual qualifying receipt arrives.
      </div>

      {link === "offline" && (
        <div data-testid="telemetry-error" className="flex flex-wrap items-center justify-between gap-3 border-b border-red-400/25 bg-red-950/30 px-4 py-2.5 text-xs text-red-100 sm:px-5">
          <span>
            The telemetry endpoint did not respond.{data ? " Values below are the last received snapshot and are not current." : " Nothing is shown until a real response arrives."}
          </span>
          <button type="button" data-testid="button-telemetry-retry" onClick={() => void q.refetch()}
            className="rounded-md border border-red-300/50 px-3 py-1 font-semibold hover:bg-red-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF]">
            Retry now
          </button>
        </div>
      )}
      {link === "aging" && (
        <p data-testid="telemetry-aging" className="border-b border-[#FFB800]/25 bg-[#FFB800]/5 px-4 py-2 text-xs text-[#ffd36b] sm:px-5">
          The latest snapshot is older than {LANDING_TELEMETRY_POLL_MS * 3 / 1000}s or carries an unreliable timestamp; treat these values as not current.
        </p>
      )}

      {!data ? (
        q.isError ? null : <TelemetrySkeleton />
      ) : (
        <div className={`transition-opacity ${link !== "current" ? "opacity-70" : ""}`}>
          <SourceGrid sources={data.sources} now={now} />
          <RuntimeStrip data={data} now={now} />
          <EventTape events={data.events} now={now} windowSeconds={data.windowSeconds}
            onInspect={(event, trigger) => {
              inspectionTrigger.current = trigger;
              const snapshot = JSON.parse(JSON.stringify(data)) as LandingTelemetry;
              setSelectedEvent({
                event: snapshot.events.find(item => item.id === event.id) ?? { ...event }, snapshot,
              });
            }} />
          <PublicationRecord data={data} />
          <footer className="border-t border-[#00E5FF]/10 px-4 py-2.5 text-[11px] leading-relaxed text-slate-300 sm:px-5" data-testid="telemetry-scope">
            {data.scope} Runtime figures are measured observations of the API host process, not threat detections.
          </footer>
        </div>
      )}
      <div className="px-4 pb-3"><a className="text-xs text-cyan-200 underline"
        href={`${import.meta.env.BASE_URL}cybersecurity-responses`}>Private response approval &amp; review workspace</a></div>
      <CybersecurityEventDialog selected={selectedEvent} onClose={() => setSelectedEvent(null)} feedCurrent={link === "current"}
        onReturnFocus={() => {
          (inspectionTrigger.current?.isConnected ? inspectionTrigger.current : panel.current)?.focus();
        }} />
    </section>
  );
}

function TelemetrySkeleton() {
  return (
    <div data-testid="telemetry-loading" className="space-y-3 p-5" aria-label="Loading telemetry">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-lg bg-[#0b2236]" />)}
      </div>
      <div className="h-10 animate-pulse rounded-lg bg-[#0b2236]" />
      <div className="h-24 animate-pulse rounded-lg bg-[#0b2236]" />
    </div>
  );
}

function SourceGrid({ sources, now }: { sources: LandingTelemetrySource[]; now: number }) {
  return (
    <ul className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-3 sm:p-4" aria-label="Signal sources">
      {sources.map((s) => {
        const tone = KIND_TONE[s.id] ?? KIND_TONE.cybersecurity;
        const active = s.state === "active";
        return (
          <li key={s.id} data-testid={`telemetry-source-${s.id}`} data-state={s.state}
            className={`relative flex flex-col overflow-hidden rounded-lg border ${active ? tone.ring : s.state === "stale" ? "border-[#FFB800]/35" : "border-slate-600/45"} bg-[#081827] p-3`}>
            <span aria-hidden className={`absolute inset-y-0 left-0 w-0.5 ${active ? tone.bar : "bg-slate-600"}`} />
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[13px] font-semibold leading-tight text-slate-100">{s.label}</span>
              <span className="font-mono text-2xl leading-none tabular-nums text-slate-50">{s.count}</span>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-2 font-mono text-[10.5px] uppercase tracking-wider">
              <span className={s.state === "stale" ? "text-[#ffd36b]" : active ? tone.text : "text-slate-300"}>{SOURCE_STATE_LABEL[s.state] ?? s.state}</span>
              <span className="text-slate-400">last {ago(s.lastObservedAt, now)}</span>
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-slate-300">{s.scope}</p>
          </li>
        );
      })}
    </ul>
  );
}

function RuntimeStrip({ data, now }: { data: LandingTelemetry; now: number }) {
  const r = data.runtime;
  return (
    <dl data-testid="telemetry-runtime" className="mx-3 grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg border border-[#00E5FF]/10 bg-[#071a2b] px-3 py-2 font-mono text-[11px] sm:mx-4 sm:grid-cols-4">
      <div><dt className="text-slate-400">Process up</dt><dd className="tabular-nums text-slate-100">{uptime(r.uptimeSeconds)}</dd></div>
      <div><dt className="text-slate-400">Memory</dt><dd className="tabular-nums text-slate-100">{r.memoryMiB.toFixed(1)} MiB</dd></div>
      <div><dt className="text-slate-400">Process events</dt><dd className="tabular-nums text-slate-100">{r.observedEvents}</dd></div>
      <div><dt className="text-slate-400">Started</dt><dd className="tabular-nums text-slate-100">{ago(data.startedAt, now)}</dd></div>
    </dl>
  );
}

function EventTape({ events, now, windowSeconds, onInspect }: {
  events: LandingTelemetryEvent[]; now: number; windowSeconds: number;
  onInspect: (event: LandingTelemetryEvent, trigger: HTMLButtonElement) => void;
}) {
  return (
    <div className="px-3 pb-3 pt-3 sm:px-4">
      <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400">
        Recent observations · retained {windowLabel(windowSeconds)} window
      </p>
      {/* Reserve the same space for empty/populated polls. Keep exiting rows out of
          normal flow by replacing them immediately rather than animating removal. */}
      <div data-testid="telemetry-observations-window" role="region" aria-label="Recent observations window" tabIndex={0}
        className="h-[188px] overflow-y-auto rounded-md [scrollbar-gutter:stable] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF]/60">
      {events.length === 0 ? (
        <div data-testid="telemetry-empty" className="rounded-lg border border-dashed border-slate-600/55 px-4 py-3">
          <p className="text-sm font-semibold text-slate-100">No qualifying observations in this retained window.</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
            Entries appear only when a real boundary outcome, governance receipt or task-context receipt is recorded.
          </p>
        </div>
      ) : (
        <ol className="space-y-1.5 pr-1" aria-label="Observed events">
            {events.map((e) => {
              const tone = KIND_TONE[e.kind] ?? KIND_TONE.cybersecurity;
              return (
                <li key={e.id} data-testid={`telemetry-event-${e.id}`}
                  className="rounded-md border border-slate-700/50 bg-[#081827] px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.dot}`} />
                    <span className={`shrink-0 font-mono text-[10px] uppercase tracking-wider ${tone.text}`}>{e.kind}</span>
                    <span className="truncate text-[13px] text-slate-100">{e.label}</span>
                    <time dateTime={e.occurredAt} className="ml-auto shrink-0 font-mono text-[10.5px] text-slate-400">{ago(e.occurredAt, now)}</time>
                  </div>
                  <div className="mt-1 grid gap-x-3 text-[11px] text-slate-300 sm:grid-cols-3">
                    <span><span className="font-mono text-slate-500">Policy </span>{e.policy}</span>
                    <span><span className="font-mono text-slate-500">Decision </span>{e.decision}</span>
                    <span className="break-all"><span className="font-mono text-slate-500">Receipt </span><span className="font-mono text-[#ffd36b]/90">{e.receipt}</span></span>
                  </div>
                  <p className="mt-0.5 text-[10.5px] text-slate-400">{e.assurance}</p>
                  {e.kind === "cybersecurity" && (
                    <button type="button" onClick={click => onInspect(e, click.currentTarget)}
                      aria-label={`Inspect cybersecurity event: ${e.label}`}
                      className="mt-2 rounded border border-cyan-400/30 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300">
                      View response &amp; evidence
                    </button>
                  )}
                </li>
              );
            })}
        </ol>
      )}
      </div>
    </div>
  );
}

function PublicationRecord({ data }: { data: LandingTelemetry }) {
  const p = data.projection;
  return (
    <details data-testid="telemetry-projection" className="group border-t border-[#00E5FF]/10">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-[11px] text-slate-200 hover:bg-[#0a1c2e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#00E5FF] sm:px-5">
        <span>
          <span className="font-mono uppercase tracking-[0.16em] text-[#7cf0ff]">How this snapshot was published</span>
          <span className="ml-2 font-mono text-[#ffd36b]/90">sha256 {p.digest.slice(0, 12)}…</span>
        </span>
        <span aria-hidden className="font-mono text-slate-400 transition-transform group-open:rotate-90">›</span>
      </summary>
      <dl className="grid gap-2 px-4 pb-3 text-[11px] sm:grid-cols-[auto_1fr] sm:gap-x-4 sm:px-5">
        <dt className="font-mono text-slate-400">Publication policy</dt>
        <dd className="text-slate-200"><span className="font-mono text-[#7cf0ff]">{p.policyId}</span> · {p.policy}</dd>
        <dt className="font-mono text-slate-400">Decision</dt>
        <dd className="text-slate-200">{p.decision}</dd>
        <dt className="font-mono text-slate-400">{p.receiptKind}</dt>
        <dd className="break-all font-mono text-[#ffd36b]" data-testid="text-projection-digest">{p.digest}</dd>
        <dt className="font-mono text-slate-400">Assurance</dt>
        <dd className="text-slate-300">{p.assurance}</dd>
      </dl>
    </details>
  );
}
