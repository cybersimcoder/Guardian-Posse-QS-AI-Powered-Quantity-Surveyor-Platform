// Phase 2.3 — Parity test: SHACL must flag the same activities/relationships
// as the TypeScript DCMA engine for the three shared checks (Logic, Leads,
// Lags). We assert *exact set equality* on Logic offenders and *exact
// numeric equality* on Leads/Lags counts (parsed out of the TS value
// strings rather than regex-matched, so "1" doesn't false-match "10").
//
// Eligibility must mirror taskActs (no milestones, no LOE, not completed)
// — the SHACL Logic shapes exercise the same exclusions so this fixture
// includes a completed dangling activity that BOTH engines should skip.
import { describe, it, expect } from "vitest";
import { runScheduleLogicSweep, normalizeActivitiesForSweep } from "../../schedule-logic-sweep";
import { scheduleToRdf, verifySchedule } from "..";
import type { SweepActivity } from "../../schedule-logic-sweep";

const META = {
  id: "parity-test",
  filename: "parity.xer",
  planStart: "2026-01-01T00:00:00Z",
  planEnd:   "2026-12-31T00:00:00Z",
  dataDate:  "2026-06-01T00:00:00Z",
};

const FIXTURE: SweepActivity[] = [
  { code: "S",  name: "Start",       taskType: "TT_Mile",    status: "TK_NotStart", pct: 0,
    predecessors: [], successors: [{ taskCode: "A", type: "FS", lagHours: 0 }] },
  { code: "A",  name: "Excavation",  taskType: "TT_Task",    status: "TK_Active",   pct: 50,
    predecessors: [{ taskCode: "S", type: "FS", lagHours: 0 }],
    successors:   [{ taskCode: "B", type: "FS", lagHours: -16 }] },
  { code: "B",  name: "Foundations", taskType: "TT_Task",    status: "TK_NotStart", pct: 0,
    predecessors: [{ taskCode: "A", type: "FS", lagHours: -16 }],
    successors:   [{ taskCode: "C", type: "FS", lagHours: 24 }] },
  { code: "C",  name: "Steel",       taskType: "TT_Task",    status: "TK_NotStart", pct: 0,
    predecessors: [{ taskCode: "B", type: "FS", lagHours: 24 }],
    successors:   [{ taskCode: "F", type: "FS", lagHours: 0 }] },
  { code: "F",  name: "Finish",      taskType: "TT_FinMile", status: "TK_NotStart", pct: 0,
    predecessors: [{ taskCode: "C", type: "FS", lagHours: 0 }],
    successors:   [] },
  // X: open task with no logic — both engines MUST flag this.
  { code: "X",  name: "Orphan",      taskType: "TT_Task",    status: "TK_NotStart", pct: 0,
    predecessors: [], successors: [] },
  // Y: completed task with no logic — both engines MUST skip this.
  { code: "Y",  name: "Old Done",    taskType: "TT_Task",    status: "TK_Complete", pct: 100,
    predecessors: [], successors: [] },
  // Z: LOE with no logic — both engines MUST skip this.
  { code: "Z",  name: "Mgmt LOE",    taskType: "TT_LOE",     status: "TK_Active",   pct: 30,
    predecessors: [], successors: [] },
];

/** IRI → activity code. Activity IRIs end in /activity/<code>. */
function codeFromIri(iri: string): string {
  return iri.split("/activity/")[1] ?? iri.split("/").pop() ?? "";
}

/** Parse the leading integer out of a TS-engine `value` headline. */
function leadCount(v: string): number {
  return parseInt(v.split(/\s+/)[0], 10);
}
/** Parse the "N of M" parenthetical out of a TS-engine `value` headline. */
function nOfM(v: string): { n: number; m: number } {
  const match = v.match(/\((\d+)\s+of\s+(\d+)\)/);
  return match ? { n: +match[1], m: +match[2] } : { n: NaN, m: NaN };
}

describe("Phase 2.3 — TS engine ↔ SHACL parity", () => {
  it("Logic: SHACL offenders match the TS engine exactly (set equality)", async () => {
    const acts    = normalizeActivitiesForSweep(FIXTURE);
    const tsSweep = runScheduleLogicSweep(acts, { planStart: META.planStart, planEnd: META.planEnd, dataDate: META.dataDate });
    const { store } = scheduleToRdf(META, FIXTURE);
    const shacl   = await verifySchedule(store);

    const tsLogic   = tsSweep.checks.find(c => c.id === "logic")!;
    const tsCodes   = new Set((tsLogic.offenders ?? []).map(o => o.code ?? ""));
    const tsCount   = nOfM(tsLogic.value).n;
    expect(tsCount).toBe(tsCodes.size);                    // sanity: offenders == headline

    const shaclCodes = new Set<string>();
    for (const b of shacl.buckets) {
      if (b.label === "Logic-Predecessor" || b.label === "Logic-Successor") {
        for (const f of b.findings) shaclCodes.add(codeFromIri(f.focusNode));
      }
    }
    // EXACT set equality is the bar — not "X must be in, F must be out".
    expect([...shaclCodes].sort()).toEqual([...tsCodes].sort());
    // Sanity on the fixture: only X qualifies as a logic violation.
    expect(tsCodes).toEqual(new Set(["X"]));
  });

  it("Leads: SHACL count equals the TS engine's negative-lag count", async () => {
    const acts    = normalizeActivitiesForSweep(FIXTURE);
    const tsSweep = runScheduleLogicSweep(acts, { planStart: META.planStart, planEnd: META.planEnd, dataDate: META.dataDate });
    const { store } = scheduleToRdf(META, FIXTURE);
    const shacl   = await verifySchedule(store);

    const tsLeads   = tsSweep.checks.find(c => c.id === "leads")!;
    const tsCount   = leadCount(tsLeads.value);
    const shaclLags = shacl.buckets.find(b => b.label === "Leads");
    const shaclCount = shaclLags?.findingCount ?? 0;
    expect(shaclCount).toBe(tsCount);
    expect(tsCount).toBe(1);                                 // sanity: A→B at -16h
  });

  it("Lags: SHACL count equals the TS engine's positive-lag count", async () => {
    const acts    = normalizeActivitiesForSweep(FIXTURE);
    const tsSweep = runScheduleLogicSweep(acts, { planStart: META.planStart, planEnd: META.planEnd, dataDate: META.dataDate });
    const { store } = scheduleToRdf(META, FIXTURE);
    const shacl   = await verifySchedule(store);

    const tsLags     = tsSweep.checks.find(c => c.id === "lags")!;
    const tsCount    = nOfM(tsLags.value).n;
    const shaclLags  = shacl.buckets.find(b => b.label === "Lags");
    const shaclCount = shaclLags?.findingCount ?? 0;
    expect(shaclCount).toBe(tsCount);
    expect(tsCount).toBe(1);                                 // sanity: B→C at +24h
  });
});
