// Phase 3 + 4D — RDF/SHACL verification panel.
//
// Sits alongside LogicSweepPanel and renders the SAME schedule from the
// parallel RDF/SHACL pipeline. The two engines intentionally compute the
// same DCMA-14 checks independently; the unified DCMA table surfaces drift
// per check so reviewers can audit both engines side-by-side without
// trusting one over the other.
//
// Phase 4D: the panel now groups by DCMA number (#1–#11, #10 skipped) and
// surfaces a "SPARQL" provenance badge for findings synthesized in JS
// (DCMA #9 Invalid-Dates, #11 Missed-Tasks). The shape stub in dcma.ttl
// carries the SPARQL spec as the single source of truth; the badge tells
// reviewers which checks went through which path.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, CheckCircle2, Download, Loader2, ShieldAlert, ShieldCheck, Sigma, XCircle,
} from "lucide-react";
import type { SweepActivity, SweepResult } from "../lib/schedule-logic-sweep";
import {
  scheduleToRdf,
  storeToTurtle,
  verifySchedule,
  canonicalHash,
  buildAuditData,
  type RdfSnapshotMeta,
  type ShaclReport,
  type ShaclSeverity,
  type ShaclShapeBucket,
} from "../lib/verification";
import { shaclReportToTurtle } from "../lib/verification/report-turtle";
import { computeEngineDelta, shaclLabelsForCheck, type CheckDelta, type EngineDelta } from "../lib/verification/delta";
import { SnapshotHistorySection } from "./SnapshotHistorySection";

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
  | { kind: "done"; report: ShaclReport; turtle: string; reportTurtle: string;
      snapshotIRI: string;
      /** Content-addressable SHA-256 of the canonical N-Quads with the
       *  snapshot IRI excluded — used as the history key so re-uploading
       *  the same activity content collapses to one row. */
      snapshotKey: string }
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
      // Compute the content key in parallel with the turtle serializations.
      // excludeSubjects strips the snapshot node's metadata triples
      // (uploadedAt, filename, generated id) so identical activity content
      // hashes the same across uploads — the basis for idempotent history.
      // Content-addressable key. Two normalizations are needed for
      // idempotency across re-uploads:
      //   • excludeSubjects drops the snapshot node's volatile metadata
      //     triples (uploadedAt, filename, dataDate, etc.).
      //   • normalizeIris rewrites the snapshot-scoped segment of every
      //     entity IRI (`.../snapshot/<id>/activity/<code>` →
      //     `.../snapshot/__/activity/<code>`). Without this, the same
      //     schedule uploaded twice with different meta.id values
      //     produces fully disjoint graphs (every subject IRI differs),
      //     so the SHA over canonical N-Quads diverges and the history
      //     gets duplicate rows. The matching segment includes the
      //     trailing slash so the bare snapshot IRI (which is dropped
      //     by excludeSubjects anyway) cannot accidentally match.
      const snapshotIdSegment = `/snapshot/${encodeURIComponent(meta.id)}/`;
      const [turtle, reportTurtle, snapshotKey] = await Promise.all([
        storeToTurtle(store),
        shaclReportToTurtle(report, { snapshotIRI }),
        canonicalHash(store, {
          excludeSubjects: [snapshotIRI],
          normalizeIris: [{ search: snapshotIdSegment, replaceWith: "/snapshot/__/" }],
        }),
      ]);
      if (myRun !== runId.current) return;     // a newer run superseded us.
      setState({ kind: "done", report, turtle, reportTurtle, snapshotIRI, snapshotKey });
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
          surfaced per-check so reviewers can audit both engines independently.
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
            {delta && (
              <ExportAuditPdfBtn
                meta={meta}
                sweep={sweep!}
                report={state.report}
                delta={delta}
                snapshotIRI={state.snapshotIRI}
                snapshotKey={state.snapshotKey}
                filename={`${slugify(meta.filename || meta.id)}.audit.pdf`}
              />
            )}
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
          {delta
            ? <DcmaTable report={state.report} delta={delta} />
            : <BucketTable report={state.report} />}
          {delta && (
            <SnapshotHistorySection
              meta={meta}
              snapshotKey={state.snapshotKey}
              delta={delta}
              report={state.report}
            />
          )}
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
  // Drift count = checks not in {agree, inconclusive}. Inconclusive rows
  // don't count as drift since the TS engine had nothing to compare.
  const driftCount = delta
    ? delta.checks.filter(c => c.status !== "agree" && c.status !== "inconclusive").length
    : 0;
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
          label="Engine drift"
          value={delta ? (delta.allAgree ? "None" : `${driftCount} check${driftCount === 1 ? "" : "s"}`) : "—"}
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

/** Unified DCMA-numbered table. One row per check the SHACL layer covers,
 *  showing both engines' counts side-by-side, the drift status, and a
 *  provenance badge when the SHACL bucket was produced by a JS synthesizer
 *  (rdf-validate-shacl@0.6.5 lacks sh:SPARQLConstraintComponent — see
 *  synthesizers.ts and the SPARQL-spec comments in shapes/dcma.ttl).
 *
 *  When delta is unavailable (no TS sweep), DcmaTable is not rendered;
 *  BucketTable falls back to a SHACL-only listing. */
function DcmaTable({ report, delta }: { report: ShaclReport; delta: EngineDelta }) {
  // Index SHACL buckets by label so we can look up provenance + sample
  // findings per row without re-scanning. For Logic (which spans two
  // shapes) we look at both.
  const bucketsByLabel = new Map<string, ShaclShapeBucket>(
    report.buckets.map(b => [b.label, b])
  );
  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <div className="bg-muted/30 px-3 py-2 flex items-center gap-2">
        {delta.allAgree
          ? <CheckCircle2 className="w-3.5 h-3.5 text-green-400" />
          : <AlertTriangle className="w-3.5 h-3.5 text-amber-300" />}
        <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
          DCMA-14 · TS sweep ↔ SHACL parity
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs min-w-[680px]">
          <thead className="bg-muted/10">
            <tr>
              <th className="text-left p-2 font-mono text-[10px] text-muted-foreground uppercase w-10">#</th>
              <th className="text-left p-2 font-mono text-[10px] text-muted-foreground uppercase">Check</th>
              <th className="text-right p-2 font-mono text-[10px] text-muted-foreground uppercase">TS</th>
              <th className="text-right p-2 font-mono text-[10px] text-muted-foreground uppercase">SHACL</th>
              <th className="text-center p-2 font-mono text-[10px] text-muted-foreground uppercase">Δ</th>
              <th className="text-left p-2 font-mono text-[10px] text-muted-foreground uppercase">Provenance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {delta.checks.map(c => (
              <DcmaRow
                key={c.id}
                check={c}
                buckets={resolveBuckets(c, bucketsByLabel)}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Resolve the SHACL bucket(s) for a delta row. Logic spans two shapes
 *  (Predecessor + Successor); every other check has exactly one. Buckets
 *  with zero findings (label absent from the report) are omitted.
 *  Mapping comes from delta.ts (shaclLabelsForCheck) so renames in SPECS
 *  flow through automatically — no parallel map to drift. */
function resolveBuckets(
  c: CheckDelta,
  byLabel: Map<string, ShaclShapeBucket>,
): ShaclShapeBucket[] {
  return shaclLabelsForCheck(c.id)
    .map(l => byLabel.get(l))
    .filter((b): b is ShaclShapeBucket => Boolean(b));
}

function DcmaRow({ check, buckets }: { check: CheckDelta; buckets: ShaclShapeBucket[] }) {
  const tone =
    check.status === "agree"        ? "text-green-400"  :
    check.status === "disagree"     ? "text-red-400"    :
    check.status === "inconclusive" ? "text-slate-400"  : "text-amber-300";
  const onlyLists = (check.onlyTs?.length ?? 0) + (check.onlyShacl?.length ?? 0) > 0;
  const totalFindings = buckets.reduce((s, b) => s + b.findingCount, 0);
  // A row is "all synthesized" only if every contributing bucket is.
  const allSynthesized = buckets.length > 0 && buckets.every(b => b.synthesized);
  const showSample = totalFindings > 0;
  return (
    <tr className="align-top hover:bg-muted/5">
      <td className="p-2 font-mono text-muted-foreground">#{check.dcmaNumber}</td>
      <td className="p-2">
        <div className="text-foreground">{check.label}</div>
        {check.note && <div className="text-[10px] text-muted-foreground/80 mt-0.5 leading-tight">{check.note}</div>}
        {onlyLists && (
          <div className="text-[10px] font-mono text-muted-foreground mt-1 space-y-0.5">
            {check.onlyTs?.length ? (
              <div>TS-only: <span className="text-red-300">{truncList(check.onlyTs)}</span></div>
            ) : null}
            {check.onlyShacl?.length ? (
              <div>SHACL-only: <span className="text-red-300">{truncList(check.onlyShacl)}</span></div>
            ) : null}
          </div>
        )}
        {showSample && (
          <details className="mt-1">
            <summary className="text-[10px] font-mono text-primary cursor-pointer hover:underline">
              Show {Math.min(sampleSize(buckets), totalFindings)} of {totalFindings} SHACL finding{totalFindings === 1 ? "" : "s"}
            </summary>
            <div className="mt-1 space-y-0.5 max-h-40 overflow-y-auto pl-2 border-l border-border">
              {buckets.flatMap(b => b.sample).map((f, i) => (
                <div key={i} className="text-[10px] text-foreground/80 leading-tight">
                  <span className="font-mono text-muted-foreground">{shortIri(f.focusNode)}</span>
                  {" — "}{f.message}
                </div>
              ))}
            </div>
          </details>
        )}
      </td>
      <td className="p-2 text-right font-mono">{check.tsCount ?? "—"}</td>
      <td className="p-2 text-right font-mono">{check.shaclCount}</td>
      <td className={`p-2 text-center font-mono uppercase text-[10px] ${tone}`}>{check.status}</td>
      <td className="p-2">
        {totalFindings === 0
          ? <span className="text-[9px] font-mono text-muted-foreground/60">—</span>
          : <ProvenanceBadges buckets={buckets} allSynthesized={allSynthesized} />}
      </td>
    </tr>
  );
}

/** Provenance badge — shows whether SHACL findings for this row came from
 *  the native shapes engine, the JS synthesizer (SPARQL-equivalent), or
 *  both. "SPARQL" tag exists because rdf-validate-shacl@0.6.5 doesn't ship
 *  sh:SPARQLConstraintComponent — we evaluate the SPARQL spec from the
 *  shape stub's turtle comment in JS. Highest-severity bucket wins for color. */
function ProvenanceBadges({
  buckets, allSynthesized,
}: { buckets: ShaclShapeBucket[]; allSynthesized: boolean }) {
  const sev = worstSeverity(buckets.map(b => b.severity));
  return (
    <div className="flex flex-wrap items-center gap-1">
      <SeverityBadge severity={sev} />
      {allSynthesized && (
        <span
          title="Evaluated via JS SPARQL synthesizer — shape stub in dcma.ttl carries the SPARQL spec as comment"
          className="inline-block text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border bg-indigo-500/15 text-indigo-300 border-indigo-500/30"
        >
          SPARQL
        </span>
      )}
    </div>
  );
}

/** Fallback bucket table when no TS sweep is available — keeps the old
 *  per-shape view alive for that edge case. Real usage always provides a
 *  sweep, so DcmaTable is the primary path. */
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
                <div className="text-foreground font-medium flex items-center gap-1.5">
                  {b.label}
                  {b.synthesized && (
                    <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border bg-indigo-500/15 text-indigo-300 border-indigo-500/30">
                      SPARQL
                    </span>
                  )}
                </div>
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

function Footnote({ report, snapshotIRI }: { report: ShaclReport; snapshotIRI: string }) {
  return (
    <p className="text-[10px] text-muted-foreground font-mono leading-relaxed">
      SHACL run completed in {report.durationMs} ms · shapes graph {report.shapesGraphSize} triples,
      data graph {report.dataGraphSize} triples · snapshot IRI{" "}
      <span className="text-foreground/80 break-all">{snapshotIRI}</span>.
      The SHACL report download is a standards-compliant <span className="text-foreground/80">sh:ValidationReport</span> Turtle
      file — re-parseable by pySHACL, Apache Jena, or TopBraid for audit. Rows tagged{" "}
      <span className="inline-block text-[9px] font-mono uppercase px-1 py-px rounded border bg-indigo-500/15 text-indigo-300 border-indigo-500/30">SPARQL</span>{" "}
      were evaluated via a JS synthesizer (rdf-validate-shacl 0.6.5 doesn't ship
      <span className="text-foreground/80"> sh:SPARQLConstraintComponent</span>) — the SPARQL spec lives in the shape
      stub's turtle comment as the single source of truth.
    </p>
  );
}

/** "Export Audit PDF" — lazy-loads @react-pdf/renderer + the AuditReport
 *  document on first click so the heavy PDF chunk doesn't sit in the
 *  initial bundle. The data projection (buildAuditData) runs synchronously
 *  in this component and is passed verbatim to AuditReport — guarantees
 *  numbers on the PDF match the panel exactly (no recomputation). */
function ExportAuditPdfBtn({
  meta, sweep, report, delta, snapshotIRI, snapshotKey, filename,
}: {
  meta:        RdfSnapshotMeta;
  sweep:       SweepResult;
  report:      ShaclReport;
  delta:       EngineDelta;
  snapshotIRI: string;
  snapshotKey: string;
  filename:    string;
}) {
  const [busy,  setBusy]  = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    setBusy(true); setError(null);
    try {
      const data = buildAuditData({ meta, sweep, shaclReport: report, delta, snapshotIRI, snapshotKey });
      const [{ pdf }, { AuditReport }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("../lib/verification/pdf/AuditReport"),
      ]);
      const blob = await pdf(<AuditReport data={data} />).toBlob();
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement("a");
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (e: any) {
      setError(e?.message ?? "PDF export failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end">
      <button
        onClick={onClick}
        disabled={busy}
        title="Generate signed audit PDF (chain-of-custody anchor in footer)"
        className="text-[10px] font-mono px-2 py-1 rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-muted/30 transition-colors flex items-center gap-1 disabled:opacity-50"
      >
        {busy
          ? <Loader2 className="w-3 h-3 animate-spin" />
          : <Download className="w-3 h-3" />}
        Audit PDF
      </button>
      {error && (
        <span className="text-[9px] font-mono text-red-300 mt-0.5">{error}</span>
      )}
    </div>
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
function sampleSize(buckets: ShaclShapeBucket[]): number {
  return buckets.reduce((s, b) => s + b.sample.length, 0);
}
/** Cap a comma-joined offender list so the row doesn't blow up on
 *  large schedules. UI only — the full lists live in CheckDelta. */
function truncList(codes: string[], max = 12): string {
  if (codes.length <= max) return codes.join(", ");
  return `${codes.slice(0, max).join(", ")}, …(+${codes.length - max})`;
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
