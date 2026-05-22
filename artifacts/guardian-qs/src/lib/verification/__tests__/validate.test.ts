// Phase 2.2 — direct SHACL runner test (independent of the parity test).
// Verifies that the bundled DCMA shapes load, run, and produce the expected
// per-shape buckets for a hand-crafted fixture.
import { describe, it, expect } from "vitest";
import { scheduleToRdf, verifySchedule } from "..";
import type { SweepActivity } from "../../schedule-logic-sweep";

const META = {
  id: "validate-test",
  filename: "validate.xer",
  planStart: "2026-01-01T00:00:00Z",
  planEnd:   "2026-12-31T00:00:00Z",
  dataDate:  "2026-06-01T00:00:00Z",
};

// Fixture designed to trip every shape at least once:
//   A1: dangling activity (no preds, no succs) — fires Logic-Predecessor AND Logic-Successor
//   A2: normal activity with one bad relationship having negative lag (lead)  → Leads
//   A3: normal activity whose only inbound relationship has positive lag      → Lags
const FIXTURE: SweepActivity[] = [
  { code: "A1", name: "Dangling", taskType: "TT_Task", predecessors: [], successors: [] },
  { code: "A2", name: "Has Lead", taskType: "TT_Task",
    predecessors: [{ taskCode: "SEED", type: "FS", lagHours: -8 }],
    successors:   [] },
  { code: "A3", name: "Has Lag",  taskType: "TT_Task",
    predecessors: [{ taskCode: "SEED", type: "FS", lagHours: 16 }],
    successors:   [] },
  // SEED has children but is itself dangling on the predecessor side → also fires Logic-Predecessor.
  { code: "SEED", name: "Seed", taskType: "TT_Task",
    predecessors: [], successors: [
      { taskCode: "A2", type: "FS", lagHours: -8 },
      { taskCode: "A3", type: "FS", lagHours: 16 },
    ] },
];

describe("verifySchedule — Phase 2.2", () => {
  it("runs the DCMA SHACL shapes against an RDF graph", async () => {
    const { store } = scheduleToRdf(META, FIXTURE);
    const report = await verifySchedule(store);

    expect(report.conforms).toBe(false);
    expect(report.totalFindings).toBeGreaterThan(0);
    expect(report.shapesGraphSize).toBeGreaterThan(10);
    expect(report.dataGraphSize).toBe(store.size);
    expect(report.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("aggregates findings into the four DCMA buckets", async () => {
    const { store } = scheduleToRdf(META, FIXTURE);
    const report = await verifySchedule(store);
    const labels = report.buckets.map(b => b.label);
    // All four shapes from dcma.ttl should appear.
    expect(labels).toEqual(expect.arrayContaining(["Logic-Predecessor", "Logic-Successor", "Leads", "Lags"]));

    const leads = report.buckets.find(b => b.label === "Leads")!;
    expect(leads.findingCount).toBe(1);                      // exactly one lead (A2's rel)
    expect(leads.severity).toBe("violation");

    const lags = report.buckets.find(b => b.label === "Lags")!;
    expect(lags.findingCount).toBe(1);                       // exactly one positive lag (A3's rel)
    expect(lags.severity).toBe("warning");

    const missingPred = report.buckets.find(b => b.label === "Logic-Predecessor")!;
    // A1 + SEED have no predecessors → 2 findings
    expect(missingPred.findingCount).toBe(2);
  });

  it("populates findings with focus nodes that point to real activities", async () => {
    const { store } = scheduleToRdf(META, FIXTURE);
    const report = await verifySchedule(store);
    const leads = report.buckets.find(b => b.label === "Leads")!;
    // The focusNode is the relationship IRI; check that it identifies the right link.
    expect(leads.findings[0].focusNode).toContain("A2");
    expect(leads.findings[0].focusNode).toContain("FinishToStart");
  });
});
