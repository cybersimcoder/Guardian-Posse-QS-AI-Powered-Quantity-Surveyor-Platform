import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Clock, ExternalLink, RefreshCw, Save } from "lucide-react";
import { auditLedgerKeys, getAuditClock, retainAuditClock, CMMC_MODEL_OVERVIEW_URL, CMMC_TIME_CONTROL, type AuditClockObservation, type AuditRetainedClock } from "@/lib/audit-evidence-api";
import { btn, panel, h2, Stamp, Hash, ErrorBox, Skeleton } from "./shared";

const STATUS_TEXT: Record<string, string> = {
  "reported-synchronized": "OS daemon reports synchronized (unverified report)",
  "not-synchronized": "OS daemon reports NOT synchronized",
  unknown: "Synchronization unknown",
  unsupported: "Status not readable on this platform",
};
const tri = (v: boolean | null) => (v === null ? "unknown" : v ? "yes" : "no");

export function approvedSourceText(o: AuditClockObservation): string {
  if (o.approvedSource == null) return "unspecified: no approved time source is configured";
  if (o.sourceApproved === true) return `${o.approvedSource} (reported source matches)`;
  if (o.sourceApproved === false) return `${o.approvedSource} (reported source does NOT match: not approved)`;
  return `${o.approvedSource} (match unknown)`;
}

export function Observation({ o, prefix }: { o: AuditClockObservation; prefix: string }) {
  const tone = o.status === "reported-synchronized" ? "border-[#22D3EE]/50 text-[#22D3EE]" : o.status === "not-synchronized" ? "border-red-500/60 text-red-300" : "border-[#F2A900]/60 text-[#F2A900]";
  return (
    <div className="space-y-2 text-xs">
      <span className={`inline-block rounded border px-1.5 font-mono text-[10px] uppercase ${tone}`} data-testid={`status-${prefix}-clock`}>{STATUS_TEXT[o.status] ?? o.status}</span>
      <dl className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[180px_1fr]">
        <dt className="text-slate-500">Scope</dt><dd className="font-mono" data-testid={`text-${prefix}-scope`}>{o.scope} · {o.platform} (API host only; other Mac/Pi/browser clocks not measured)</dd>
        <dt className="text-slate-500">Observed</dt><dd><Stamp iso={o.observedAt} /></dd>
        <dt className="text-slate-500">Provider</dt><dd className="font-mono">{o.provider}</dd>
        <dt className="text-slate-500">Reported source</dt><dd className="break-all font-mono" data-testid={`text-${prefix}-source`}>{o.source ?? "not reported"}</dd>
        <dt className="text-slate-500">Approved source</dt><dd className={o.sourceApproved === true ? "" : "text-[#F2A900]"} data-testid={`text-${prefix}-approved`}>{approvedSourceText(o)}</dd>
        <dt className="text-slate-500">Sync enabled</dt><dd className="font-mono" data-testid={`text-${prefix}-enabled`}>{tri(o.synchronizationEnabled)}</dd>
        <dt className="text-slate-500">Sync reported</dt><dd className="font-mono" data-testid={`text-${prefix}-synced`}>{tri(o.clockSynchronized)}</dd>
        <dt className="text-slate-500">Offset</dt><dd className="font-mono" data-testid={`text-${prefix}-offset`}>{o.offsetMs === null ? "unknown (not measured; not zero)" : `${o.offsetMs} ms`}</dd>
        <dt className="text-slate-500">Last reference</dt><dd><Stamp iso={o.lastReferenceAt} /></dd>
        <dt className="text-slate-500">Control mapping</dt><dd className="font-mono">{o.controlId} · signature not verified</dd>
      </dl>
      {o.limitations.length > 0 && <ul className="list-disc pl-5 text-[11px] text-slate-400">{o.limitations.map((l, i) => <li key={i}>{l}</li>)}</ul>}
    </div>
  );
}

type Save = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; rec: AuditRetainedClock } | { kind: "unconfirmed"; text: string };

export function ClockEvidence({ identity }: { identity: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: auditLedgerKeys.clock(identity), queryFn: ({ signal }) => getAuditClock(signal), staleTime: 30_000, refetchInterval: 60_000, refetchOnMount: "always" });
  const [save, setSave] = useState<Save>({ kind: "idle" });
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);

  const retain = async () => {
    ctrl.current?.abort();
    const c = new AbortController(); ctrl.current = c;
    setSave({ kind: "saving" });
    try {
      const rec = await retainAuditClock(c.signal);
      if (!c.signal.aborted) setSave({ kind: "saved", rec });
    } catch (e) {
      if (!c.signal.aborted) setSave({ kind: "unconfirmed", text: e instanceof Error ? e.message : "Request failed." });
    } finally {
      if (!c.signal.aborted) void qc.invalidateQueries({ queryKey: ["audit-evidence", identity] });
    }
  };

  const s = q.data;
  return (
    <section className={panel} data-testid="panel-clock">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className={h2}><Clock className="h-4 w-4 text-[#22D3EE]" /> API-host clock evidence</h2>
          <p className="mt-1 max-w-3xl text-xs text-slate-400">Read-only status of the time daemon on the API host, for <a className="text-[#22D3EE] underline" href={CMMC_MODEL_OVERVIEW_URL} target="_blank" rel="noreferrer" data-testid="link-cmmc-guide">CMMC {CMMC_TIME_CONTROL} <ExternalLink className="inline h-3 w-3" /></a>. No clock settings are changed. This is evidence for an assessor to review, not a MET determination.</p>
        </div>
        <button className={btn} onClick={() => void q.refetch()} disabled={q.isFetching} data-testid="button-clock-refresh"><RefreshCw className={`h-3.5 w-3.5 ${q.isFetching ? "animate-spin" : ""}`} /> Reload</button>
      </div>
      <p className="mt-2 flex gap-1.5 rounded border border-[#F2A900]/40 bg-[#F2A900]/5 p-2 text-[11px] text-[#F2A900]" data-testid="text-local-time-warning"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Local system or browser time shown on screen is not proof of authoritative synchronization. Only a configured, approved time source with the daemon reporting synchronization is relevant evidence, and even that is an OS report, not a signed attestation.</p>
      {q.isLoading && <Skeleton rows={4} testId="status-clock-loading" />}
      {q.isError && <ErrorBox error={q.error} onRetry={() => void q.refetch()} testId="text-clock-error" fallback="Could not read clock status." />}
      {s && (
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <div className="rounded border border-[#16324a] bg-[#04101b] p-3" data-testid="panel-clock-current"><p className="mb-2 text-[10px] uppercase tracking-wider text-slate-500">Current (not retained)</p><Observation o={s.current} prefix="current" /></div>
          <div className="rounded border border-[#16324a] bg-[#04101b] p-3" data-testid="panel-clock-retained">
            <p className="mb-2 text-[10px] uppercase tracking-wider text-slate-500">Latest retained observation</p>
            {s.latestRetained ? (<><Hash label="sha256 digest" value={s.latestRetained.digest} testId="text-retained-digest" /><div className="mt-2"><Observation o={s.latestRetained.observation} prefix="retained" /></div>{!s.latestRetained.auditEventRecorded && <p className="mt-1 text-xs text-[#F2A900]">Completion audit event was not recorded for this observation.</p>}</>)
              : <p className="text-xs text-slate-400" data-testid="status-clock-none-retained">{s.historyAvailable ? "No observation retained yet." : "Retained history is unavailable from the server right now."}</p>}
          </div>
        </div>
      )}
      <div className="mt-3">
        <button className={btn} onClick={() => void retain()} disabled={save.kind === "saving" || !s} data-testid="button-retain-clock"><Save className="h-3.5 w-3.5" /> Retain current observation</button>
        <p className="mt-1 text-[11px] text-slate-500">Stores an immutable copy with a SHA-256 digest, including gaps such as unknown status. Retained observations are captured by new snapshot archives.</p>
        {save.kind === "saving" && <p role="status" className="mt-2 text-xs text-cyan-200" data-testid="status-clock-saving">Retaining observation...</p>}
        {save.kind === "saved" && (
          <div role="status" className="mt-2 rounded border border-emerald-500/50 bg-emerald-500/10 p-2 text-xs text-emerald-200" data-testid="status-clock-saved">
            Retained (HTTP 201) as {save.rec.id}. Status recorded: {save.rec.observation.status}. This confirms storage only, not synchronization.
            {save.rec.observation.status !== "reported-synchronized" && <p className="mt-1 text-[#F2A900]" data-testid="text-clock-gap-retained">Retained observation documents a synchronization gap.</p>}
            {!save.rec.auditEventRecorded && <p className="mt-1 text-[#F2A900]" data-testid="text-clock-audit-missing">Observation retained, but the completion audit event was not recorded.</p>}
          </div>
        )}
        {save.kind === "unconfirmed" && <div role="alert" className="mt-2 rounded border border-red-500/60 bg-red-500/10 p-2 text-xs text-red-300" data-testid="status-clock-unconfirmed">Save not confirmed. {save.text} Reload before retrying.</div>}
      </div>
    </section>
  );
}
