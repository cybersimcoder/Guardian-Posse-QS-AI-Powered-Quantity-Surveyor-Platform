import type { OfficeGovernanceDemoReceipt } from "@workspace/api-client-react";

export interface LogEvent {
  sequence: number;
  recordedAt: string;
  eventType: string;
  outcome: string;
  message: string;
  details: Record<string, unknown>;
}
export interface SurveySummary {
  surveyUnit?: string; grossCounts?: number; backgroundCounts?: number; countMinutes?: number;
  efficiency?: number; areaCm2?: number; netCpm?: number; activityDpm?: number; activityBq?: number; normalizedDpm100cm2?: number;
}
export interface NuclearContext {
  discipline?: string; recordOrigin?: string; facilityConnected?: boolean; workflow?: string; surveySummary?: SurveySummary;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export function parsePayload(json: unknown): Record<string, unknown> | null {
  if (typeof json !== "string") return null;
  try { const p: unknown = JSON.parse(json); return isObj(p) ? p : null; } catch { return null; }
}

export function readLog(payload: Record<string, unknown> | null): LogEvent[] {
  const raw = payload?.executionLog;
  if (!Array.isArray(raw)) return [];
  return raw.filter(isObj).filter(e => typeof e.sequence === "number" && typeof e.recordedAt === "string"
    && typeof e.eventType === "string" && typeof e.outcome === "string" && typeof e.message === "string")
    .map(e => ({ sequence: e.sequence as number, recordedAt: e.recordedAt as string, eventType: e.eventType as string,
      outcome: e.outcome as string, message: e.message as string, details: isObj(e.details) ? e.details : {} }));
}

export function readNuclear(payload: Record<string, unknown> | null): NuclearContext | null {
  const n = payload?.nuclearContext;
  if (!isObj(n)) return null;
  const s = isObj(n.surveySummary) ? n.surveySummary : undefined;
  const num = (k: string) => (s && typeof s[k] === "number" && Number.isFinite(s[k]) ? s[k] as number : undefined);
  return {
    discipline: typeof n.discipline === "string" ? n.discipline : undefined,
    recordOrigin: typeof n.recordOrigin === "string" ? n.recordOrigin : undefined,
    facilityConnected: typeof n.facilityConnected === "boolean" ? n.facilityConnected : undefined,
    workflow: typeof n.workflow === "string" ? n.workflow : undefined,
    surveySummary: s ? {
      surveyUnit: typeof s.surveyUnit === "string" ? s.surveyUnit : undefined,
      grossCounts: num("grossCounts"), backgroundCounts: num("backgroundCounts"), countMinutes: num("countMinutes"),
      efficiency: num("efficiency"), areaCm2: num("areaCm2"), netCpm: num("netCpm"), activityDpm: num("activityDpm"),
      activityBq: num("activityBq"), normalizedDpm100cm2: num("normalizedDpm100cm2"),
    } : undefined,
  };
}

const short = (h: string) => (h.length > 16 ? `${h.slice(0, 10)}…${h.slice(-6)}` : h);
const fmt = (n: number | undefined, d = 3) => (n === undefined ? "not in payload" : String(Number(n.toFixed(d))));
const outcomeTone = (o: string) =>
  /allow|ok|pass|grant|success|read/i.test(o) ? "text-emerald-300 border-emerald-400/40"
  : /deny|denied|reject|fail/i.test(o) ? "text-rose-300 border-rose-400/40"
  : /expir/i.test(o) ? "text-amber-300 border-amber-400/40" : "text-slate-300 border-border";

export function ExecutionTimeline({ receipts, authenticated, verifying }: {
  receipts: OfficeGovernanceDemoReceipt[]; authenticated: boolean; verifying: boolean;
}) {
  const rows = receipts.flatMap((r, ri) => {
    const p = parsePayload(r.payloadJson);
    return readLog(p).map(e => ({ ...e, ri, r, agentId: typeof p?.agentId === "string" ? p.agentId : (isObj(p?.grant) && typeof p.grant.agentId === "string" ? p.grant.agentId : "—"), taskId: typeof p?.taskId === "string" ? p.taskId : "—" }));
  });
  return (
    <section className="mb-10 rounded-lg border border-border bg-card" data-testid="panel-execution-log">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-5 py-4">
        <div>
          <h2 className="text-lg font-semibold">Signed execution log</h2>
          <p className="text-xs font-mono text-slate-300" data-testid="text-log-count">{receipts.length} decisions · {rows.length} signed events</p>
          <p className="text-xs text-slate-400 mt-0.5">Chronological gate events parsed from each receipt's signed payload. Server-side instrumentation timestamps, not an independent clock.</p>
        </div>
        <span data-testid="status-log-auth" className={`rounded border px-2.5 py-1 text-xs font-semibold ${
          authenticated ? "border-emerald-400/50 text-emerald-300" : "border-amber-400/50 text-amber-300"}`}>
          {authenticated ? "Authenticated under this run's key" : verifying ? "Verifying, not yet authenticated" : "Unverified"}
        </span>
      </div>
      {rows.length === 0 ? (
        <p className="px-5 py-8 text-sm text-slate-400" data-testid="status-log-empty">No executionLog entries are present in the signed payloads. Nothing is inferred.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs" data-testid="table-execution-log">
            <thead className="text-left text-slate-400 uppercase tracking-wider text-[0.62rem]">
              <tr className="border-b border-border/60">
                <th className="px-4 py-2">Receipt</th><th className="px-3 py-2">Seq</th><th className="px-3 py-2">Recorded</th>
                <th className="px-3 py-2">Event</th><th className="px-3 py-2">Outcome</th><th className="px-3 py-2">Message</th>
                <th className="px-3 py-2">Scope</th><th className="px-4 py-2">Hash / previous</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(e => (
                <tr key={`${e.ri}-${e.sequence}`} className="border-b border-border/40 align-top" data-testid={`row-log-${e.ri}-${e.sequence}`}>
                  <td className="px-4 py-2.5 whitespace-nowrap font-semibold">{e.ri + 1}. {e.r.caseId}</td>
                  <td className="px-3 py-2.5 font-mono">{e.sequence}</td>
                  <td className="px-3 py-2.5 font-mono whitespace-nowrap">{e.recordedAt}</td>
                  <td className="px-3 py-2.5 font-mono text-primary">{e.eventType}</td>
                  <td className="px-3 py-2.5"><span className={`rounded border px-1.5 py-0.5 font-mono ${outcomeTone(e.outcome)}`}>{e.outcome}</span></td>
                  <td className="px-3 py-2.5 text-slate-200 min-w-[14rem]">
                    {e.message}
                    {Object.keys(e.details).length > 0 && (
                      <details className="mt-1"><summary className="cursor-pointer text-slate-400">details</summary>
                        <pre className="mt-1 font-mono text-[0.65rem] whitespace-pre-wrap break-all text-slate-300">{JSON.stringify(e.details, null, 1)}</pre>
                      </details>
                    )}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-slate-300">{e.agentId}<br />{e.taskId}<br />{e.r.resourceId}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-300" title={`${e.r.receiptHash} <- ${e.r.predecessorHash}`}>{short(e.r.receiptHash)}<br /><span className="text-slate-500">{short(e.r.predecessorHash)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function SurveyCalculation({ ctx }: { ctx: NuclearContext | null }) {
  if (!ctx) return null;
  const s = ctx.surveySummary;
  return (
    <section className="mb-10 grid gap-6 rounded-lg border border-secondary/40 bg-card p-5 md:grid-cols-[1fr_1.2fr]" data-testid="panel-nuclear-context">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-secondary">Generated training calculation</p>
        <h2 className="mt-2 text-lg font-semibold">{ctx.workflow ?? "Record review"}{s?.surveyUnit ? ` · ${s.surveyUnit}` : ""}</h2>
        <p className="mt-1 text-xs text-slate-400" data-testid="text-record-origin">
          {ctx.discipline ?? "Discipline not stated"} · origin <span className="font-mono">{ctx.recordOrigin ?? "unstated"}</span> · facility connected: <span className="font-mono">{String(ctx.facilityConnected ?? "unstated")}</span>
        </p>
        <p className="mt-3 text-xs text-slate-300 leading-relaxed">
          Values come from generated training records inside the signed payload. They are not facility measurements and make no release,
          MDA, detection-limit or instrument-calibration claim. Assumptions: single static count, constant 4π efficiency, uniform
          distribution over the stated area, no geometry, self-absorption or decay correction.
        </p>
      </div>
      {s && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs font-mono" data-testid="list-survey-values">
          {([
            ["Gross counts", fmt(s.grossCounts)], ["Background counts", fmt(s.backgroundCounts)],
            ["Count time (min)", fmt(s.countMinutes)], ["Efficiency", fmt(s.efficiency)], ["Area (cm²)", fmt(s.areaCm2)],
            ["Net cpm = (G − B) / t", fmt(s.netCpm)], ["Activity dpm = net / ε", fmt(s.activityDpm)],
            ["Activity Bq = dpm / 60", fmt(s.activityBq)], ["dpm / 100 cm²", fmt(s.normalizedDpm100cm2)],
          ] as const).map(([k, v]) => (
            <div key={k} className="border-b border-border/40 pb-1.5"><dt className="font-sans text-slate-400">{k}</dt><dd className="text-slate-100">{v}</dd></div>
          ))}
        </dl>
      )}
    </section>
  );
}
