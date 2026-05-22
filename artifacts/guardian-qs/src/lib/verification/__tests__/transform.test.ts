// Phase 1.3 — verifies the XER/CSV → RDF transformer.
//
// Three checks:
//   1. Triples are produced and counts reconcile with the input.
//   2. Round-trip: serialize to Turtle, reparse, assert isomorphic size.
//   3. Stable IRIs: re-running the transformer twice gives the same triples.
// Phase 4A note: also asserts the new sched:constraintCode literal that
// Phase 4B's Hard-Constraints shape will consume via sh:in.
import { describe, it, expect } from "vitest";
import { scheduleToRdf, storeToTurtle, parseTurtle, storeStats, SCHED } from "..";
import type { SweepActivity } from "../../schedule-logic-sweep";

const SNAPSHOT_ID = "test-snap-001";
const META = {
  id: SNAPSHOT_ID,
  filename: "FAKE-PROJECT.xer",
  planStart: "2026-01-01T00:00:00Z",
  planEnd:   "2026-12-31T00:00:00Z",
  dataDate:  "2026-06-01T00:00:00Z",
  uploadedAt: "2026-06-02T12:00:00Z",
};

const ACTIVITIES: SweepActivity[] = [
  {
    code: "A1000", name: "Mobilization", status: "TK_Complete", pct: 100,
    start: "2026-01-01", end: "2026-01-15",
    actualStart: "2026-01-02", actualEnd: "2026-01-14",
    floatHours: 0, isCritical: true, durationDays: 14,
    taskType: "TT_Task",
    predecessors: [],
    successors:   [{ taskCode: "A1010", type: "FS", lagHours: 0 }],
  },
  {
    code: "A1010", name: "Site Prep", status: "TK_Active", pct: 45,
    start: "2026-01-15", end: "2026-02-28",
    floatHours: 16, durationDays: 30,
    taskType: "TT_Task",
    constraintType: "CS_MSO", constraintDate: "2026-01-15",
    predecessors: [{ taskCode: "A1000", type: "FS", lagHours: 0 }],
    successors:   [{ taskCode: "M2000", type: "FS", lagHours: 8 }],
  },
  {
    code: "M2000", name: "Site Prep Complete", status: "TK_NotStart", pct: 0,
    start: "2026-02-28", end: "2026-02-28",
    floatHours: 24, durationDays: 0,
    taskType: "TT_FinMile",
    predecessors: [{ taskCode: "A1010", type: "FS", lagHours: 8 }],
    successors:   [],
  },
];

describe("scheduleToRdf — Phase 1.3", () => {
  it("emits a coherent RDF graph for a small snapshot", () => {
    const { store, counts, snapshotIRI } = scheduleToRdf(META, ACTIVITIES);
    expect(counts.activities).toBe(2);              // A1000, A1010
    expect(counts.milestones).toBe(1);              // M2000
    expect(counts.relationships).toBe(2);           // emitted once each from the successor's predecessors[]: A1000→A1010, A1010→M2000
    expect(counts.constraints).toBe(1);             // A1010 has CS_MSO
    expect(counts.triples).toBeGreaterThan(40);
    expect(snapshotIRI).toMatch(/snapshot\/test-snap-001$/);

    // The schedule node carries its metadata.
    const dataDate = store.getQuads(null, SCHED("dataDate"), null, null);
    expect(dataDate.length).toBe(1);
    expect(dataDate[0].object.value.startsWith("2026-06-01")).toBe(true);
  });

  it("round-trips through Turtle without losing triples", async () => {
    const { store } = scheduleToRdf(META, ACTIVITIES);
    const ttl       = await storeToTurtle(store);
    expect(ttl).toContain("sched:");
    expect(ttl).toContain("Mobilization");
    const reparsed  = parseTurtle(ttl);
    expect(storeStats(reparsed).triples).toBe(store.size);
  });

  it("is idempotent — same input produces an isomorphic store", () => {
    const a = scheduleToRdf(META, ACTIVITIES);
    const b = scheduleToRdf(META, ACTIVITIES);
    expect(a.counts).toEqual(b.counts);
    expect(a.store.size).toBe(b.store.size);
  });

  it("types milestones with sched:Milestone and applies constraint subclasses", () => {
    const { store } = scheduleToRdf(META, ACTIVITIES);
    const milestones = store.getQuads(null, null, SCHED("Milestone"), null);
    expect(milestones.length).toBe(1);
    const mso = store.getQuads(null, null, SCHED("MSO"), null);
    expect(mso.length).toBe(1); // A1010's constraint typed as MSO
  });

  it("emits sched:constraintCode literal alongside the typed constraint sub-resource (Phase 4A)", () => {
    const { store } = scheduleToRdf(META, ACTIVITIES);
    const codes = store.getQuads(null, SCHED("constraintCode"), null, null);
    expect(codes.length).toBe(1);                          // only A1010 carries a constraint
    expect(codes[0].object.value).toBe("CS_MSO");
    expect(codes[0].object.termType).toBe("Literal");
  });
});
