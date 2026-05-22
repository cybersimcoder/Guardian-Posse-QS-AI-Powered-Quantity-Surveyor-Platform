// Phase 3 — RDF/SHACL verification panel.
//
// Sits alongside LogicSweepPanel and renders the SAME schedule from the
// parallel RDF/SHACL pipeline. The two panels intentionally compute the
// same DCMA checks via independent engines; the delta strip at the top
// surfaces any drift so reviewers can't trust one engine over the other
// without seeing the disagreement.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, CheckCircle2, Download, Loader2, ShieldAlert, ShieldCheck, Sigma, XCircle,
} from "lucide-react";
import type { SweepActivity, SweepResult } from "../lib/schedule-logic-sweep";
import {
  scheduleToRdf,
  storeToTurtle,
  verifySchedule,
  type RdfSnapshotMeta,
  type ShaclReport,
  type ShaclSeverity,
} from "../lib/verification";
import { shaclReportToTurtle } from "../lib/verification/report-turtle";
import { computeEngineDelta, type CheckDelta, type EngineDelta } from "../lib/verification/delta";

interface Props {
  /** Snapshot identity + dates — used to mint stable IRIs. */
  meta:       RdfSnapshotMeta;
  /** Same activities array the TS sweep consumed (post-normalize). */
  activities: SweepActivity[];
  /** TS sweep result, for side-by-side delta display. */
  sweep:      SweepResult | null;
}

type RunState =
  | { kind: "idle" }
  | { kind: "running" }
  | { kind: "done"; report: ShaclReport; turtle: string; reportTurtle: string; snapshotIRI: string }
  | { kind: "error"; message: string };

export function VerificationPanel({ meta, activities, sweep }: Props) {
  const [state, setState] = useState<RunState>({ kind: "idle" });
  // Monotonic run id. Every run() increments this and only commits state
  // when the run id is still current at completion — guards against stale
  // async resolutions overwriting newer results when the user re-runs or
  // swaps snapshots mid-flight.
  const runId = useRef(0);

  // Invalidate whenever the underlying snapshot changes. A content
  // signature (codes + pred/succ counts + lag fingerprint) catches the
  // case where two distinct snapshots happen to share the same fallback
  // id and activity count — relying on `meta.id + length` alone would
  // serve stale results in that scenario.
  const key = useMemo(() => `${meta.id}::${activitySignature(activities)}`, [meta.id, activities]);
  useEffect(() => {
    runId.current++;          // cancel any in-flight run.
    setState({ kind: "idle" });
  }, [key]);

  async function run() {
    const myRun = ++runId.current;
    setState({ kind: "running" });
    try {
      const { store, snapshotIRI } = scheduleToRdf(meta, activities);
      const report = await verifySchedule(store);
      const [turtle, reportTurtle] = await Promise.all([
        storeToTurtle(store),
        shaclReportToTurtle(report, { snapshotIRI }),
      ]);
      if (myRun !== runId.current) return;     // a newer run superseded us.
      setState({ kind: "done", report, turtle, reportTurtle, snapshotIRI });
    } catch (e: any) {
      if (myRun !== runId.current) return;
      setState({ kind: "error", message: e?.message ?? "SHACL run failed" });
    }
  }

  const delta: EngineDelta | null = useMemo(() => {
    if (state.kind !== "done" || !sweep) return null;
    return computeEngineDelta(sweep, state.report);
  }, [state, sweep]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-muted-foreground leading-snug max-w-2xl">
          Parallel verification — your schedule is converted to RDF and validated against SHACL shapes
          encoding the DCMA-14 rules. Findings should match the Schedule Logic Sweep above; any drift is
          surfaced as a delta so reviewers can audit both engines independently.
        </p>
        {state.kind === "idle" && (
          <button
            onClick={run}
            className="text-[11px] font-mono px-3 py-1.5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            Run SHACL verification
          </button>
        )}
        {state.kind === "running" && (
          <span className="text-[11px] font-mono text-muted-foreground flex items-center gap-1.5">
            <Loader2 className="w-3 h-3 animate-spin" /> Running SHACL…
          </span>
        )}
        {state.kind === "done" && (
          <div className="flex items-center gap-1.5">
            <DownloadBtn
              label="Turtle (data)"
              filename={`${slugify(meta.filename || meta.id)}.ttl`}
              content={state.turtle}
            />
            <DownloadBtn
              label="SHACL report (.ttl)"
              filename={`${slugify(meta.filename || meta.id)}.shacl-report.ttl`}
              content={state.reportTurtle}
            />
            <button
              onClick={run}
              className="text-[10px] font-mono px-2 py-1 rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-muted/30 transition-colors"
            >
              Re-run
            </button>
          </div>
        )}
      </div>

      {state.kind === "error" && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-[11px] text-red-300 font-mono flex items-start gap-2">
          <XCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <div className="flex-1">
            <div className="font-bold">SHACL verification failed</div>
            <div className="text-red-300/80 mt-0.5">{state.message}</div>
            <button
              onClick={run}
              className="mt-2 text-[10px] font-mono px-2 py-1 rounded-md border border-red-500/40 text-red-200 hover:bg-red-500/20 transition-colors"
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {state.kind === "done" && (
        <>
          <ReportSummary report={state.report} delta={delta} />
          <BucketTable report={state.report} />
          {delta && <DeltaTable delta={delta} />}
          <Footnote report={state.report} snapshotIRI={state.snapshotIRI} />
        </>
      )}
    </div>
  );
}

// ── Sub-components ──────────────────────────────────────────────────────────

function ReportSummary({ report, delta }: { report: ShaclReport; delta: EngineDelta | null }) {
  const sev = report.conforms ? "ok" : worstSeverity(report.buckets.map(b => b.severity));
  const tone =
    sev === "ok"        ? { color: "#10b981", label: "Conforms", Icon: ShieldCheck } :
    sev === "warning"   ? { color: "#f59e0b", label: "Warnings", Icon: ShieldAlert } :
                          { color: "#ef4444", label: "Violations", Icon: ShieldAlert };
  return (
    <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
      <div className="md:col-span-1 flex flex-col items-center justify-center bg-background/50 border border-border rounded-xl p-4">
        <tone.Icon className="w-7 h-7 mb-1" style={{ color: tone.color }} />
        <div className="text-xl font-mono font-bold" style={{ color: tone.color }}>{tone.label}</div>
        <div className="text-[9px] text-muted-foreground font-mono mt-1">SHACL Conformance</div>
      </div>
      <div className="md:col-span-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Stat label="Findings" value={report.totalFindings} tone={report.totalFindings === 0 ? "good" : "warn"} />
        <Stat label="Shapes (triples)" value={report.shapesGraphSize} icon={Sigma} />
        <Stat label="Data (triples)"   value={report.dataGraphSize}   icon={Sigma} />
        <Stat
          label="Engine delta"
          value={delta ? (delta.allAgree ? "Agree" : "Drift") : "—"}
          tone={delta ? (delta.allAgree ? "good" : "warn") : "neutral"}
        />
      </div>
    </div>
  );
}

function Stat({ label, value, tone = "neutral", icon: Icon }: {
  label: string; value: string | number; tone?: "good" | "warn" | "neutral"; icon?: any;
}) {
  const color = tone === "good" ? "text-green-400" : tone === "warn" ? "text-amber-300" : "text-foreground";
  return (
    <div className="bg-background/50 border border-border rounded-xl p-3">
      <div className="text-[9px] font-mono uppercase text-muted-foreground flex items-center gap-1">
        {Icon ? <Icon className="w-2.5 h-2.5" /> : null} {label}
      </div>
      <div className={`text-xl font-mono font-bold ${color}`}>{value}</div>
    </div>
  );
}

function BucketTable({ report }: { report: ShaclReport }) {
  if (report.totalFindings === 0) {
    return (
      <div className="rounded-lg border border-green-500/30 bg-green-500/5 p-3 text-[11px] text-green-300 font-mono flex items-center gap-2">
        <CheckCircle2 className="w-3.5 h-3.5" />
        No SHACL violations against the bundled DCMA shape set.
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-xs min-w-[560px]">
        <thead className="bg-muted/30">
          <tr>
            <th className="text-left p-2.5 font-mono text-[10px] text-muted-foreground uppercase">Shape</th>
            <th className="text-right p-2.5 font-mono text-[10px] text-muted-foreground uppercase">Findings</th>
            <th className="text-center p-2.5 font-mono text-[10px] text-muted-foreground uppercase">Severity</th>
            <th className="text-left p-2.5 font-mono text-[10px] text-muted-foreground uppercase">Sample focus nodes</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/50">
          {report.buckets.map(b => (
            <tr key={b.shape} className="align-top hover:bg-muted/10">
              <td className="p-2.5">
                <div className="text-foreground font-medium">{b.label}</div>
                <div className="text-[10px] text-muted-foreground/80 font-mono mt-0.5 truncate" title={b.shape}>{b.shape}</div>
              </td>
              <td className="p-2.5 text-right font-mono font-bold text-foreground">{b.findingCount}</td>
              <td className="p-2.5 text-center"><SeverityBadge severity={b.severity} /></td>
              <td className="p-2.5">
                <details>
                  <summary className="text-[10px] font-mono text-primary cursor-pointer hover:underline">
                    Show {Math.min(b.sample.length, b.findingCount)} of {b.findingCount}
                  </summary>
                  <div className="mt-1 space-y-0.5 max-h-40 overflow-y-auto pl-2 border-l border-border">
                    {b.sample.map((f, i) => (
                      <div key={i} className="text-[10px] text-foreground/80 leading-tight">
                        <span className="font-mono text-muted-foreground">{shortIri(f.focusNode)}</span>
                        {" — "}{f.message}
                      </div>
                    ))}
                  </div>
                </details>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DeltaTable({ delta }: { delta: EngineDelta }) {
  return (
    <div className="rounded-lg border border-border">
      <div className="bg-muted/30 px-3 py-2 flex items-center gap-2">
        {delta.allAgree
          ? <CheckCircle2 className="w-3.5 h-3.5 text-green-400" />
          : <AlertTriangle className="w-3.5 h-3.5 text-amber-300" />}
        <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
          TS sweep ↔ SHACL parity
        </span>
      </div>
      <table className="w-full text-xs">
        <thead className="bg-muted/10">
          <tr>
            <th className="text-left p-2 font-mono text-[10px] text-muted-foreground uppercase">Check</th>
            <th className="text-right p-2 font-mono text-[10px] text-muted-foreground uppercase">TS</th>
            <th className="text-right p-2 font-mono text-[10px] text-muted-foreground uppercase">SHACL</th>
            <th className="text-center p-2 font-mono text-[10px] text-muted-foreground uppercase">Δ</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/50">
          {delta.checks.map(c => <DeltaRow key={c.id} c={c} />)}
        </tbody>
      </table>
    </div>
  );
}

function DeltaRow({ c }: { c: CheckDelta }) {
  const tone =
    c.status === "agree" ? "text-green-400" :
    c.status === "disagree" ? "text-red-400" : "text-amber-300";
  const onlyLists = (c.onlyTs?.length ?? 0) + (c.onlyShacl?.length ?? 0) > 0;
  return (
    <tr className="align-top">
      <td className="p-2">
        <div className="text-foreground">{c.label}</div>
        {c.note && <div className="text-[10px] text-muted-foreground/80 mt-0.5">{c.note}</div>}
        {onlyLists && (
          <div className="text-[10px] font-mono text-muted-foreground mt-1 space-y-0.5">
            {c.onlyTs?.length ? <div>TS-only: <span className="text-red-300">{c.onlyTs.join(", ")}</span></div> : null}
            {c.onlyShacl?.length ? <div>SHACL-only: <span className="text-red-300">{c.onlyShacl.join(", ")}</span></div> : null}
          </div>
        )}
      </td>
      <td className="p-2 text-right font-mono">{c.tsCount ?? "—"}</td>
      <td className="p-2 text-right font-mono">{c.shaclCount}</td>
      <td className={`p-2 text-center font-mono uppercase text-[10px] ${tone}`}>{c.status}</td>
    </tr>
  );
}

function Footnote({ report, snapshotIRI }: { report: ShaclReport; snapshotIRI: string }) {
  return (
    <p className="text-[10px] text-muted-foreground font-mono leading-relaxed">
      SHACL run completed in {report.durationMs} ms · shapes graph {report.shapesGraphSize} triples,
      data graph {report.dataGraphSize} triples · snapshot IRI{" "}
      <span className="text-foreground/80 break-all">{snapshotIRI}</span>.
      The SHACL report download is a standards-compliant <span className="text-foreground/80">sh:ValidationReport</span> Turtle
      file — re-parseable by pySHACL, Apache Jena, or TopBraid for audit. To re-run validation externally,
      download the data Turtle and pair it with the shapes graph from <span className="text-foreground/80">shapes/dcma.ttl</span>.
    </p>
  );
}

function DownloadBtn({ label, filename, content }: { label: string; filename: string; content: string }) {
  function onClick() {
    const blob = new Blob([content], { type: "text/turtle;charset=utf-8" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  return (
    <button
      onClick={onClick}
      className="text-[10px] font-mono px-2 py-1 rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-muted/30 transition-colors flex items-center gap-1"
    >
      <Download className="w-3 h-3" /> {label}
    </button>
  );
}

function SeverityBadge({ severity }: { severity: ShaclSeverity }) {
  const cfg =
    severity === "violation" ? { color: "bg-red-500/15 text-red-300 border-red-500/30",    label: "violation" } :
    severity === "warning"   ? { color: "bg-amber-500/15 text-amber-300 border-amber-500/30", label: "warning" } :
                                { color: "bg-slate-500/15 text-slate-300 border-slate-500/30", label: "info" };
  return (
    <span className={`inline-block text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border ${cfg.color}`}>
      {cfg.label}
    </span>
  );
}

// ── helpers ─────────────────────────────────────────────────────────────────
function worstSeverity(list: ShaclSeverity[]): ShaclSeverity {
  if (list.includes("violation")) return "violation";
  if (list.includes("warning"))   return "warning";
  return "info";
}
function shortIri(iri: string): string {
  return iri.split("/activity/")[1] ?? iri.split("/rel/")[1] ?? iri.split(/[/#]/).pop() ?? iri;
}
function slugify(s: string): string {
  return s.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "schedule";
}

/** Cheap content fingerprint for activity arrays — used as a re-run trigger.
 *  Includes code, status, pct, and relationship counts so two snapshots
 *  with the same id and length but different content invalidate cleanly. */
function activitySignature(acts: SweepActivity[]): string {
  let h = 5381;
  for (const a of acts) {
    const preds = Array.isArray(a.predecessors) ? a.predecessors.length : (a.predecessors ?? 0);
    const succs = Array.isArray(a.successors)   ? a.successors.length   : (a.successors   ?? 0);
    const s = `${a.code ?? ""}|${a.status ?? ""}|${a.pct ?? 0}|${preds}|${succs}|${a.taskType ?? ""}`;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  }
  return `${acts.length}@${(h >>> 0).toString(36)}`;
}
