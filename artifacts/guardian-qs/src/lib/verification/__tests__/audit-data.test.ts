// Phase 7-1 — Snapshot tests for the audit PDF data projection.
//
// The contract enforced by these tests: buildAuditData is a pure
// projection of {meta, sweep, shaclReport, delta, snapshotKey} into
// the PDF-friendly shape. It must NOT compute its own check status,
// findings count, or drift logic — it forwards what the engines
// produced. If totals ever drift from the on-screen panel, this
// snapshot is where the regression bites first.
import { describe, it, expect } from "vitest";
import { buildAuditData } from "../pdf/audit-data";
import type { EngineDelta } from "../delta";
import type { ShaclReport } from "../validate";
import type { SweepResult } from "../../schedule-logic-sweep";

const meta = {
  id:          "run-test-1700000000",
  uploadedAt:  "2026-05-22T10:00:00Z",
  dataDate:    "2026-01-01",
  filename:    "schedule.xer",
  projectName: "Bridge Replacement",
};

const sweep: SweepResult = {
  integrityScore: 78,
  grade:          "C",
  totals: { activities: 412, relationships: 487, milestones: 12, completed: 90, inProgress: 30, notStarted: 292 },
  counts: { pass: 8, warn: 4, fail: 2, inconclusive: 0 },
  checks: [],
  dataDate:   "2026-01-01",
  computedAt: "2026-05-22T10:01:00Z",
};

const shaclReport: ShaclReport = {
  conforms:        false,
  totalFindings:   17,
  durationMs:      245,
  shapesGraphSize: 380,
  dataGraphSize:   2150,
  buckets:         [],
};

const delta: EngineDelta = {
  allAgree: false,
  checks: [
    { id: "logic",             dcmaNumber: 1,  label: "Logic",            mode: "set",   status: "agree",      tsCount: 0,  shaclCount: 0,
      onlyTs: [], onlyShacl: [], shaclOffenders: [] },
    { id: "leads",             dcmaNumber: 2,  label: "Leads",            mode: "set",   status: "disagree",   tsCount: 3,  shaclCount: 5,
      onlyTs: [], onlyShacl: ["A1", "A2"], shaclOffenders: ["A1", "A2", "A3", "A4", "A5"] },
    { id: "lags",              dcmaNumber: 3,  label: "Lags",             mode: "count", status: "agree",      tsCount: 7,  shaclCount: 7 },
    { id: "rel_types",         dcmaNumber: 4,  label: "Relationship FS%", mode: "count", status: "agree",      tsCount: 95, shaclCount: 95 },
    { id: "hard_constraints",  dcmaNumber: 5,  label: "Hard constraints", mode: "set",   status: "agree",      tsCount: 0,  shaclCount: 0,
      onlyTs: [], onlyShacl: [], shaclOffenders: [] },
    { id: "high_float",        dcmaNumber: 6,  label: "High float",       mode: "set",   status: "agree",      tsCount: 5,  shaclCount: 5,
      onlyTs: [], onlyShacl: [], shaclOffenders: ["F1","F2","F3","F4","F5"] },
    { id: "neg_float",         dcmaNumber: 7,  label: "Negative float",   mode: "set",   status: "agree",      tsCount: 0,  shaclCount: 0,
      onlyTs: [], onlyShacl: [], shaclOffenders: [] },
    { id: "high_duration",     dcmaNumber: 8,  label: "High duration",    mode: "set",   status: "inconclusive", tsCount: null, shaclCount: 0,
      onlyTs: [], onlyShacl: [], shaclOffenders: [], note: "TS engine reported inconclusive — SHACL ran independently." },
    { id: "invalid_dates",     dcmaNumber: 9,  label: "Invalid dates",    mode: "set",   status: "agree",      tsCount: 0,  shaclCount: 0,
      onlyTs: [], onlyShacl: [], shaclOffenders: [] },
    { id: "missed_tasks",      dcmaNumber: 11, label: "Missed tasks",     mode: "set",   status: "agree",      tsCount: 2,  shaclCount: 2,
      onlyTs: [], onlyShacl: [], shaclOffenders: ["M1","M2"] },
  ],
};

const snapshotIRI = "https://guardianposse.qs/data/snapshot/run-test-1700000000";
const snapshotKey = "deadbeef".repeat(8);   // fake 64-char hex
const generatedAt = new Date("2026-05-22T10:05:00Z");

describe("buildAuditData", () => {
  const data = buildAuditData({ meta, sweep, shaclReport, delta, snapshotIRI, snapshotKey, generatedAt });

  it("flattens inputs into the expected PDF projection", () => {
    expect(data).toMatchSnapshot();
  });

  // Spot-checks pin the most audit-critical invariants explicitly so a
  // snapshot regression isn't accepted blindly.
  it("forwards SHACL totals verbatim (no recomputation)", () => {
    expect(data.shacl.totalFindings).toBe(shaclReport.totalFindings);
    expect(data.shacl.conforms).toBe(shaclReport.conforms);
    expect(data.shacl.shapesGraphSize).toBe(shaclReport.shapesGraphSize);
    expect(data.shacl.dataGraphSize).toBe(shaclReport.dataGraphSize);
  });

  it("forwards sweep totals verbatim (no recomputation)", () => {
    expect(data.sweep.integrityScore).toBe(sweep.integrityScore);
    expect(data.sweep.grade).toBe(sweep.grade);
    expect(data.sweep.activities).toBe(sweep.totals.activities);
    expect(data.sweep.pass).toBe(sweep.counts.pass);
    expect(data.sweep.fail).toBe(sweep.counts.fail);
  });

  it("counts drift the same way the on-screen ReportSummary does", () => {
    // The panel formula: checks not in {agree, inconclusive}. In the
    // fixture, only DCMA #2 (disagree) qualifies.
    expect(data.driftSummary.drifted).toBe(1);
    expect(data.driftSummary.allAgree).toBe(false);
  });

  it("preserves chain-of-custody anchors byte-for-byte", () => {
    expect(data.chainOfCustody.snapshotIRI).toBe(snapshotIRI);
    expect(data.chainOfCustody.snapshotKey).toBe(snapshotKey);
  });

  it("preserves the explicit mode field on every check row", () => {
    // Critical for the PDF: 'count'-mode rows must not show enumerated
    // offenders even when persisted records grow new fields later.
    for (const row of data.checks) {
      expect(["set", "count"]).toContain(row.mode);
    }
    expect(data.checks.find(c => c.id === "lags")?.mode).toBe("count");
    expect(data.checks.find(c => c.id === "leads")?.mode).toBe("set");
  });
});
