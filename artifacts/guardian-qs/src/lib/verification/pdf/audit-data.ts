// Phase 7-1 — Pure data builder for the audit PDF.
//
// The architect's contract for the audit PDF: "consume {meta, sweep,
// shaclReport, delta, snapshotKey} — never recompute." This module is
// the projection step. It flattens those inputs into a single plain
// JSON object (AuditData) that the React-PDF document consumes verbatim.
//
// Why extract this rather than inline it in the .tsx?
//   • Snapshot-testable. The PDF renderer is heavy and brittle to test
//     directly; the data projection is a pure function and can be pinned
//     with a normal vitest snapshot. If totals ever drift from the panel
//     it's caught here, not in a visual regression on the rendered PDF.
//   • No React-PDF imports leak into general code paths — keeps the
//     PDF chunk easy to lazy-load behind the export button.
import type { SweepResult } from "../../schedule-logic-sweep";
import type { ShaclReport } from "../validate";
import type { EngineDelta } from "../delta";
import type { RdfSnapshotMeta } from "../transform";

export interface AuditDataInput {
  meta:        RdfSnapshotMeta;
  sweep:       SweepResult;
  shaclReport: ShaclReport;
  delta:       EngineDelta;
  snapshotIRI: string;
  /** Content-addressable SHA-256 from canonicalHash (with snapshot-id
   *  segment normalized). This is the chain-of-custody anchor. */
  snapshotKey: string;
  /** Wall-clock at generation. Caller-injectable so tests are stable. */
  generatedAt?: Date;
}

export interface AuditCheckRow {
  dcmaNumber: number;
  id:         string;
  label:      string;
  mode:       "set" | "count";
  status:     string;
  tsCount:    number | null;
  shaclCount: number;
  onlyTs?:    string[];
  onlyShacl?: string[];
  note?:      string;
}

export interface AuditData {
  generatedAt: string;          // ISO-8601
  project: {
    name?:       string;
    filename?:   string;
    dataDate?:   string;
    uploadedAt?: string;
    snapshotId:  string;
  };
  sweep: {
    integrityScore: number;
    grade:          string;
    activities:     number;
    relationships:  number;
    milestones:     number;
    completed:      number;
    inProgress:     number;
    notStarted:     number;
    pass:           number;
    warn:           number;
    fail:           number;
    inconclusive:   number;
    dataDate:       string;
    computedAt:     string;
  };
  shacl: {
    conforms:        boolean;
    totalFindings:   number;
    durationMs:      number;
    shapesGraphSize: number;
    dataGraphSize:   number;
  };
  /** Side-by-side TS↔SHACL parity rows — same data the on-screen
   *  DcmaTable renders, but flattened to PDF-friendly JSON. */
  checks: AuditCheckRow[];
  driftSummary: {
    /** Count of checks not in {agree, inconclusive} — matches the
     *  ReportSummary "Engine drift" stat. */
    drifted: number;
    allAgree: boolean;
  };
  chainOfCustody: {
    snapshotIRI: string;
    snapshotKey: string;        // SHA-256 hex
  };
}

/** Build the audit data projection. Pure; no I/O. */
export function buildAuditData(input: AuditDataInput): AuditData {
  const { meta, sweep, shaclReport, delta, snapshotIRI, snapshotKey } = input;
  const generatedAt = (input.generatedAt ?? new Date()).toISOString();

  // Mirror the panel's drift count formula exactly — inconclusive rows
  // don't count as drift since the TS engine had nothing to compare.
  const drifted = delta.checks.filter(
    c => c.status !== "agree" && c.status !== "inconclusive",
  ).length;

  return {
    generatedAt,
    project: {
      // RdfSnapshotMeta fields are string|null|undefined; normalize to
      // undefined so the AuditData shape is JSON-clean (no nulls).
      name:       meta.projectName ?? undefined,
      filename:   meta.filename    ?? undefined,
      dataDate:   meta.dataDate    ?? undefined,
      uploadedAt: meta.uploadedAt  ?? undefined,
      snapshotId: meta.id,
    },
    sweep: {
      integrityScore: sweep.integrityScore,
      grade:          sweep.grade,
      activities:     sweep.totals.activities,
      relationships:  sweep.totals.relationships,
      milestones:     sweep.totals.milestones,
      completed:      sweep.totals.completed,
      inProgress:     sweep.totals.inProgress,
      notStarted:     sweep.totals.notStarted,
      pass:           sweep.counts.pass,
      warn:           sweep.counts.warn,
      fail:           sweep.counts.fail,
      inconclusive:   sweep.counts.inconclusive,
      dataDate:       sweep.dataDate,
      computedAt:     sweep.computedAt,
    },
    shacl: {
      conforms:        shaclReport.conforms,
      totalFindings:   shaclReport.totalFindings,
      durationMs:      shaclReport.durationMs,
      shapesGraphSize: shaclReport.shapesGraphSize,
      dataGraphSize:   shaclReport.dataGraphSize,
    },
    checks: delta.checks.map(c => ({
      dcmaNumber: c.dcmaNumber,
      id:         c.id,
      label:      c.label,
      mode:       c.mode,
      status:     c.status,
      tsCount:    c.tsCount,
      shaclCount: c.shaclCount,
      onlyTs:     c.onlyTs,
      onlyShacl:  c.onlyShacl,
      note:       c.note,
    })),
    driftSummary: {
      drifted,
      allAgree: delta.allAgree,
    },
    chainOfCustody: {
      snapshotIRI,
      snapshotKey,
    },
  };
}
