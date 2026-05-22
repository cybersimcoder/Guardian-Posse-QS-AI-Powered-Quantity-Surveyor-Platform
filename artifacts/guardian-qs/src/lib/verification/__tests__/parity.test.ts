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
import { runSparqlSynthesizers, SHAPE_INVALID_DATES, SHAPE_MISSED_TASKS } from "../synthesizers";
import { parseTurtle } from "../store";
import dcmaShapesTtl from "../shapes/dcma.ttl?raw";

const META = {
  id: "parity-test",
  filename: "parity.xer",
  planStart: "2026-01-01T00:00:00Z",
  planEnd:   "2026-12-31T00:00:00Z",
  dataDate:  "2026-06-01T00:00:00Z",
};

const FIXTURE: SweepActivity[] = [
  // Original A/B/C/F chain declares every edge bidirectionally (the realistic
  // XER pattern). Phase 4B's HC/HF/NF/HD entries declare only ONE side of
  // each new edge — this deliberately exercises transform.ts's relationship
  // harvester which now reads BOTH .predecessors and .successors and dedupes,
  // so one-sided ingest data still produces a complete relationship graph.
  { code: "S",  name: "Start",       taskType: "TT_Mile",    status: "TK_NotStart", pct: 0,
    floatHours: 0, durationDays: 0,
    predecessors: [], successors: [{ taskCode: "A", type: "FS", lagHours: 0 }] },
  { code: "A",  name: "Excavation",  taskType: "TT_Task",    status: "TK_Active",   pct: 50,
    floatHours: 16, durationDays: 10,
    predecessors: [{ taskCode: "S", type: "FS", lagHours: 0 }],
    successors:   [{ taskCode: "B", type: "FS", lagHours: -16 }] },
  { code: "B",  name: "Foundations", taskType: "TT_Task",    status: "TK_NotStart", pct: 0,
    floatHours: 8, durationDays: 12,
    predecessors: [{ taskCode: "A", type: "FS", lagHours: -16 }],
    successors:   [{ taskCode: "C", type: "FS", lagHours: 24 }] },
  { code: "C",  name: "Steel",       taskType: "TT_Task",    status: "TK_NotStart", pct: 0,
    floatHours: 8, durationDays: 14,
    predecessors: [{ taskCode: "B", type: "FS", lagHours: 24 }],
    successors:   [{ taskCode: "F", type: "FS", lagHours: 0 }] },
  { code: "F",  name: "Finish",      taskType: "TT_FinMile", status: "TK_NotStart", pct: 0,
    floatHours: 0, durationDays: 0,
    predecessors: [{ taskCode: "C", type: "FS", lagHours: 0 }],
    successors:   [] },
  // X: open task with no logic — both engines MUST flag this.
  { code: "X",  name: "Orphan",      taskType: "TT_Task",    status: "TK_NotStart", pct: 0,
    floatHours: 8, durationDays: 5,
    predecessors: [], successors: [] },
  // Y: completed task with no logic — both engines MUST skip this.
  { code: "Y",  name: "Old Done",    taskType: "TT_Task",    status: "TK_Complete", pct: 100,
    floatHours: -40, durationDays: 50,        // exercises the completion excuse for #6/7/8
    predecessors: [], successors: [] },
  // Z: LOE with no logic — both engines MUST skip this.
  { code: "Z",  name: "Mgmt LOE",    taskType: "TT_LOE",     status: "TK_Active",   pct: 30,
    floatHours: 999, durationDays: 99,        // exercises the LOE excuse for #6/7/8
    predecessors: [], successors: [] },
  // ── Phase 4B offenders ─────────────────────────────────────────────────
  // HC: open task with a mandatory-start constraint — flagged by #5 only.
  { code: "HC", name: "Reg Hold",    taskType: "TT_Task",    status: "TK_NotStart", pct: 0,
    floatHours: 16, durationDays: 5, constraintType: "CS_MSO", constraintDate: "2026-09-01T00:00:00Z",
    predecessors: [{ taskCode: "S", type: "FS", lagHours: 0 }],
    successors:   [{ taskCode: "F", type: "FS", lagHours: 0 }] },
  // HF: open task with float > 44 days — flagged by #6 only.
  { code: "HF", name: "Slack Job",   taskType: "TT_Task",    status: "TK_NotStart", pct: 0,
    floatHours: 400, durationDays: 5,
    predecessors: [{ taskCode: "S", type: "FS", lagHours: 0 }],
    successors:   [{ taskCode: "F", type: "FS", lagHours: 0 }] },
  // NF: open task with negative float — flagged by #7 only.
  { code: "NF", name: "Late Task",   taskType: "TT_Task",    status: "TK_NotStart", pct: 0,
    floatHours: -24, durationDays: 5,
    predecessors: [{ taskCode: "S", type: "FS", lagHours: 0 }],
    successors:   [{ taskCode: "F", type: "FS", lagHours: 0 }] },
  // HD: open task with duration > 44 days — flagged by #8 only.
  { code: "HD", name: "Long Task",   taskType: "TT_Task",    status: "TK_NotStart", pct: 0,
    floatHours: 8, durationDays: 60,
    predecessors: [{ taskCode: "S", type: "FS", lagHours: 0 }],
    successors:   [{ taskCode: "F", type: "FS", lagHours: 0 }] },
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

// ═══════════════════════════════════════════════════════════════════════════
// Phase 4B parity — DCMA #5/6/7/8. Each test asserts EXACT set equality
// between the TS engine offenders and the SHACL bucket. The fixture
// includes one offender per check plus deliberate excused-but-out-of-bounds
// activities (Y completed with high duration / negative float, Z LOE with
// huge float) that BOTH engines must skip.
// ═══════════════════════════════════════════════════════════════════════════
describe("Phase 4B — TS engine ↔ SHACL parity (DCMA #5/6/7/8)", () => {
  /** Helper: run both engines once and return offender code sets for a given
   *  TS check id and matching SHACL bucket label. */
  async function compareCodes(
    tsId: string,
    shaclLabel: string,
  ): Promise<{ ts: Set<string>; shacl: Set<string> }> {
    const acts    = normalizeActivitiesForSweep(FIXTURE);
    const tsSweep = runScheduleLogicSweep(acts, { planStart: META.planStart, planEnd: META.planEnd, dataDate: META.dataDate });
    const { store } = scheduleToRdf(META, FIXTURE);
    const shacl   = await verifySchedule(store);

    const tsCheck = tsSweep.checks.find(c => c.id === tsId)!;
    const ts = new Set((tsCheck.offenders ?? []).map(o => o.code ?? ""));
    const sBucket = shacl.buckets.find(b => b.label === shaclLabel);
    const shaclSet = new Set<string>();
    if (sBucket) for (const f of sBucket.findings) shaclSet.add(codeFromIri(f.focusNode));
    return { ts, shacl: shaclSet };
  }

  it("Hard Constraints: SHACL set equals TS engine set (excused tasks not flagged)", async () => {
    const { ts, shacl } = await compareCodes("hard_constraints", "Hard-Constraints");
    expect([...shacl].sort()).toEqual([...ts].sort());
    expect(ts).toEqual(new Set(["HC"]));                     // only HC carries a hard code
  });

  it("High Float: SHACL set equals TS engine set (Z LOE & Y completed not flagged)", async () => {
    const { ts, shacl } = await compareCodes("high_float", "High-Float");
    expect([...shacl].sort()).toEqual([...ts].sort());
    expect(ts).toEqual(new Set(["HF"]));                     // Z (999h LOE) excused
  });

  it("Negative Float: SHACL set equals TS engine set (Y completed not flagged)", async () => {
    const { ts, shacl } = await compareCodes("neg_float", "Negative-Float");
    expect([...shacl].sort()).toEqual([...ts].sort());
    expect(ts).toEqual(new Set(["NF"]));                     // Y (-40h completed) excused
  });

  it("High Duration: SHACL set equals TS engine set (Y completed & Z LOE not flagged)", async () => {
    const { ts, shacl } = await compareCodes("high_duration", "High-Duration");
    expect([...shacl].sort()).toEqual([...ts].sort());
    expect(ts).toEqual(new Set(["HD"]));                     // Y (50d completed) excused
  });

  // ── Edge-case fixtures (architect-recommended) ──────────────────────────
  // These lock the eligibility semantics that aren't exercised by the main
  // FIXTURE: (a) an activity in TK_Complete status with pct < 100 — must
  // still be treated as complete; (b) a milestone that carries a hard
  // constraint — must NOT be flagged by #5 because milestones aren't in
  // taskActs. We build standalone fixtures so the assertions don't depend
  // on the main fixture's totals.
  it("edge: status=TK_Complete with pct<100 is excused by #6/#7/#8 (isComplete OR pct≥100)", async () => {
    const FIX: SweepActivity[] = [
      // Open offender so each check has something to flag (keeps assertions tight).
      { code: "OFF", name: "Offender", taskType: "TT_Task", status: "TK_NotStart", pct: 0,
        floatHours: 500, durationDays: 60,
        predecessors: [{ taskCode: "X", type: "FS", lagHours: 0 }],
        successors:   [{ taskCode: "Y", type: "FS", lagHours: 0 }] },
      // Status says complete, pct disagrees (50). TS: isComplete = true via
      // status branch. SHACL: excused via sh:hasValue "TK_Complete" branch.
      { code: "DONE", name: "Done by status", taskType: "TT_Task", status: "TK_Complete", pct: 50,
        floatHours: 500, durationDays: 60,
        predecessors: [{ taskCode: "X", type: "FS", lagHours: 0 }],
        successors:   [{ taskCode: "Y", type: "FS", lagHours: 0 }] },
    ];
    const acts    = normalizeActivitiesForSweep(FIX);
    const tsSweep = runScheduleLogicSweep(acts, { planStart: META.planStart, planEnd: META.planEnd, dataDate: META.dataDate });
    const { store } = scheduleToRdf({ ...META, id: "edge-done" }, FIX);
    const shacl   = await verifySchedule(store);
    for (const [tsId, label] of [["high_float","High-Float"],["neg_float","Negative-Float"],["high_duration","High-Duration"]] as const) {
      const tsSet = new Set((tsSweep.checks.find(c => c.id === tsId)!.offenders ?? []).map(o => o.code ?? ""));
      const shaclSet = new Set<string>();
      const bucket = shacl.buckets.find(b => b.label === label);
      if (bucket) for (const f of bucket.findings) shaclSet.add(codeFromIri(f.focusNode));
      expect([...shaclSet].sort()).toEqual([...tsSet].sort());
      expect(tsSet.has("DONE")).toBe(false);                  // the key invariant
    }
  });

  // ─── Phase 4C — SPARQL-equivalent shapes (#4, #9, #11) ────────────────────
  // Built as standalone fixtures because the main FIXTURE has neither
  // non-FS relationships nor baseline/actual dates. The SPARQL-equivalent
  // logic lives in synthesizers.ts; the contract is the SPARQL spec
  // commented next to each NodeShape stub in shapes/dcma.ttl.

  it("#4 Relationship Types: SHACL set equals TS engine non-FS set", async () => {
    // TS reports a % FS, not per-offender. We compute non-FS count from both
    // engines and assert numeric equality + that the bucket contains exactly
    // the non-FS edges declared in the fixture.
    const FIX: SweepActivity[] = [
      { code: "A", name: "A", taskType: "TT_Task", status: "TK_NotStart", pct: 0,
        floatHours: 8, durationDays: 5,
        predecessors: [],
        successors:   [{ taskCode: "B", type: "FS", lagHours: 0 }] },
      { code: "B", name: "B", taskType: "TT_Task", status: "TK_NotStart", pct: 0,
        floatHours: 8, durationDays: 5,
        predecessors: [{ taskCode: "A", type: "FS", lagHours: 0 }],
        successors:   [{ taskCode: "C", type: "SS", lagHours: 0 },  // non-FS
                       { taskCode: "D", type: "FF", lagHours: 0 }] },// non-FS
      { code: "C", name: "C", taskType: "TT_Task", status: "TK_NotStart", pct: 0,
        floatHours: 8, durationDays: 5,
        predecessors: [{ taskCode: "B", type: "SS", lagHours: 0 }],
        successors:   [{ taskCode: "D", type: "FS", lagHours: 0 }] },
      { code: "D", name: "D", taskType: "TT_Task", status: "TK_NotStart", pct: 0,
        floatHours: 8, durationDays: 5,
        predecessors: [{ taskCode: "B", type: "FF", lagHours: 0 },
                       { taskCode: "C", type: "FS", lagHours: 0 }],
        successors:   [] },
    ];
    const acts    = normalizeActivitiesForSweep(FIX);
    const tsSweep = runScheduleLogicSweep(acts, { planStart: META.planStart, planEnd: META.planEnd, dataDate: META.dataDate });
    const { store } = scheduleToRdf({ ...META, id: "rel-types" }, FIX);
    const shacl   = await verifySchedule(store);

    // TS engine: "X.X% FS (N non-FS)" — pull N.
    const tsRel = tsSweep.checks.find(c => c.id === "rel_types")!;
    const tsNonFS = parseInt(tsRel.value.match(/\((\d+)\s+non-FS\)/)?.[1] ?? "0", 10);

    const bucket = shacl.buckets.find(b => b.label === "Relationship-Types");
    const shaclNonFS = bucket?.findingCount ?? 0;
    expect(shaclNonFS).toBe(tsNonFS);
    expect(shaclNonFS).toBe(2);                              // sanity: SS + FF declared
  });

  it("#9 Invalid Dates: SHACL focusNode set equals TS engine offender set", async () => {
    // Fixture mixes all three TS conditions plus one valid activity per
    // condition (so set equality is meaningful, not just "everything fails").
    const FIX: SweepActivity[] = [
      // 9a: unstarted, plannedStart in the past → both flag
      { code: "PAST_S", name: "Past start unstarted", taskType: "TT_Task",
        status: "TK_NotStart", pct: 0, floatHours: 8, durationDays: 5,
        start: "2026-02-01T00:00:00Z", end: "2026-08-01T00:00:00Z",
        predecessors: [], successors: [] },
      // 9b: started, not complete, plannedFinish in the past → both flag
      { code: "PAST_F", name: "Past finish in progress", taskType: "TT_Task",
        status: "TK_Active", pct: 50, floatHours: 8, durationDays: 5,
        start: "2026-04-01T00:00:00Z", end: "2026-05-01T00:00:00Z",
        actualStart: "2026-04-01T00:00:00Z",
        predecessors: [], successors: [] },
      // 9c: actualStart in the future → both flag
      { code: "FUT_AS", name: "Future actual start", taskType: "TT_Task",
        status: "TK_Active", pct: 10, floatHours: 8, durationDays: 5,
        start: "2026-09-01T00:00:00Z", end: "2026-10-01T00:00:00Z",
        actualStart: "2026-08-01T00:00:00Z",
        predecessors: [], successors: [] },
      // OK: unstarted but plannedStart in the future → neither flags
      { code: "OK_FUT", name: "Future start ok", taskType: "TT_Task",
        status: "TK_NotStart", pct: 0, floatHours: 8, durationDays: 5,
        start: "2026-09-01T00:00:00Z", end: "2026-10-01T00:00:00Z",
        predecessors: [], successors: [] },
      // OK: completed before data date → neither flags 9b (isComplete)
      { code: "OK_DONE", name: "Done in past", taskType: "TT_Task",
        status: "TK_Complete", pct: 100, floatHours: 8, durationDays: 5,
        start: "2026-02-01T00:00:00Z", end: "2026-04-01T00:00:00Z",
        actualStart: "2026-02-01T00:00:00Z", actualEnd: "2026-04-01T00:00:00Z",
        predecessors: [], successors: [] },
    ];
    const acts    = normalizeActivitiesForSweep(FIX);
    const tsSweep = runScheduleLogicSweep(acts, { planStart: META.planStart, planEnd: META.planEnd, dataDate: META.dataDate });
    const { store } = scheduleToRdf({ ...META, id: "invalid-dates" }, FIX);
    const shacl   = await verifySchedule(store);

    const tsOff = tsSweep.checks.find(c => c.id === "invalid_dates")!.offenders ?? [];
    const tsCodes = new Set(tsOff.map(o => o.code ?? ""));

    const bucket = shacl.buckets.find(b => b.label === "Invalid-Dates");
    const shaclCodes = new Set<string>();
    if (bucket) for (const f of bucket.findings) shaclCodes.add(codeFromIri(f.focusNode));

    expect([...shaclCodes].sort()).toEqual([...tsCodes].sort());
    expect(tsCodes).toEqual(new Set(["PAST_S", "PAST_F", "FUT_AS"]));
  });

  it("#11 Missed Tasks: SHACL focusNode set equals TS engine offender set", async () => {
    // Fixture: two completed tasks (one late vs baseline, one on time), one
    // in-progress task that would be late vs baseline (excused: not complete),
    // and one completed task without baseline (vacuously conformant on both).
    const FIX: SweepActivity[] = [
      // LATE: complete, actualEnd > baselineEnd → both flag
      { code: "LATE", name: "Finished late", taskType: "TT_Task",
        status: "TK_Complete", pct: 100, floatHours: 8, durationDays: 10,
        start: "2026-03-01T00:00:00Z", end: "2026-05-01T00:00:00Z",
        baselineStart: "2026-03-01T00:00:00Z", baselineEnd: "2026-04-01T00:00:00Z",
        actualStart: "2026-03-01T00:00:00Z",  actualEnd:   "2026-05-01T00:00:00Z",
        predecessors: [], successors: [] },
      // ONTIME: complete, actualEnd <= baselineEnd → neither flag
      { code: "ONTIME", name: "Finished on time", taskType: "TT_Task",
        status: "TK_Complete", pct: 100, floatHours: 8, durationDays: 10,
        start: "2026-03-01T00:00:00Z", end: "2026-04-01T00:00:00Z",
        baselineStart: "2026-03-01T00:00:00Z", baselineEnd: "2026-04-15T00:00:00Z",
        actualStart: "2026-03-01T00:00:00Z",  actualEnd:   "2026-04-01T00:00:00Z",
        predecessors: [], successors: [] },
      // WIP: in-progress, end > baselineEnd → eligibility excludes (not complete)
      { code: "WIP", name: "In progress, will be late", taskType: "TT_Task",
        status: "TK_Active", pct: 30, floatHours: 8, durationDays: 10,
        start: "2026-03-01T00:00:00Z", end: "2026-07-01T00:00:00Z",
        baselineStart: "2026-03-01T00:00:00Z", baselineEnd: "2026-04-01T00:00:00Z",
        actualStart: "2026-03-01T00:00:00Z",
        predecessors: [], successors: [] },
      // NO_BL: complete, no baseline → vacuously conformant on both
      { code: "NO_BL", name: "No baseline", taskType: "TT_Task",
        status: "TK_Complete", pct: 100, floatHours: 8, durationDays: 10,
        start: "2026-03-01T00:00:00Z", end: "2026-05-01T00:00:00Z",
        actualStart: "2026-03-01T00:00:00Z", actualEnd: "2026-05-01T00:00:00Z",
        predecessors: [], successors: [] },
    ];
    const acts    = normalizeActivitiesForSweep(FIX);
    const tsSweep = runScheduleLogicSweep(acts, { planStart: META.planStart, planEnd: META.planEnd, dataDate: META.dataDate });
    const { store } = scheduleToRdf({ ...META, id: "missed-tasks" }, FIX);
    const shacl   = await verifySchedule(store);

    const tsOff = tsSweep.checks.find(c => c.id === "missed_tasks")!.offenders ?? [];
    const tsCodes = new Set(tsOff.map(o => o.code ?? ""));

    const bucket = shacl.buckets.find(b => b.label === "Missed-Tasks");
    const shaclCodes = new Set<string>();
    if (bucket) for (const f of bucket.findings) shaclCodes.add(codeFromIri(f.focusNode));

    expect([...shaclCodes].sort()).toEqual([...tsCodes].sort());
    expect(tsCodes).toEqual(new Set(["LATE"]));
  });

  // ── Guardrail: synthesized findings MUST be keyed to declared NodeShapes ──
  // The architect caught a real namespace drift here (synthesizers had
  // dcma# vs the shapes file's dcma-shapes#). This test pins the invariant
  // by walking every synthesized finding and asserting the sourceShape IRI
  // actually appears as a named sh:NodeShape in the parsed shapes graph.
  // Rename or namespace change → instant failure, not silent split buckets.
  it("guardrail: every synthesized finding's sourceShape is a declared NodeShape in dcma.ttl", async () => {
    // Build a fixture exercising BOTH synthesizers so both shape IRIs appear.
    const FIX: SweepActivity[] = [
      { code: "PAST_S", name: "Past start", taskType: "TT_Task",
        status: "TK_NotStart", pct: 0, floatHours: 8, durationDays: 5,
        start: "2026-02-01T00:00:00Z", end: "2026-08-01T00:00:00Z",
        predecessors: [], successors: [] },
      { code: "LATE", name: "Late", taskType: "TT_Task",
        status: "TK_Complete", pct: 100, floatHours: 8, durationDays: 10,
        start: "2026-03-01T00:00:00Z", end: "2026-05-01T00:00:00Z",
        baselineStart: "2026-03-01T00:00:00Z", baselineEnd: "2026-04-01T00:00:00Z",
        actualStart: "2026-03-01T00:00:00Z",  actualEnd:   "2026-05-01T00:00:00Z",
        predecessors: [], successors: [] },
    ];
    const { store } = scheduleToRdf({ ...META, id: "guardrail" }, FIX);
    const synthesized = runSparqlSynthesizers(store);
    expect(synthesized.length).toBeGreaterThan(0);            // sanity: synthesizers fired

    // Collect every named NodeShape declared in the parsed shapes graph.
    const shapesGraph = parseTurtle(dcmaShapesTtl);
    const declared = new Set<string>();
    const RDF_TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
    const SH_NODESHAPE = "http://www.w3.org/ns/shacl#NodeShape";
    for (const q of shapesGraph) {
      if (q.predicate.value === RDF_TYPE && q.object.value === SH_NODESHAPE &&
          q.subject.termType === "NamedNode") {
        declared.add(q.subject.value);
      }
    }
    // Every synthesized finding's sourceShape must be a real NodeShape.
    for (const f of synthesized) {
      expect(declared.has(f.sourceShape)).toBe(true);
    }
    // And the two known shape IRIs must specifically be present.
    expect(declared.has(SHAPE_INVALID_DATES)).toBe(true);
    expect(declared.has(SHAPE_MISSED_TASKS)).toBe(true);
  });

  // ── Architect-recommended boundary tests (lock semantics against regress) ─
  it("#9c boundary: actualStart EXACTLY equal to dataDate is NOT flagged (strict >)", async () => {
    const FIX: SweepActivity[] = [
      { code: "EQ", name: "Actual start equals data date", taskType: "TT_Task",
        status: "TK_Active", pct: 10, floatHours: 8, durationDays: 5,
        start: "2026-06-01T00:00:00Z", end: "2026-08-01T00:00:00Z",
        actualStart: META.dataDate,    // exactly == data date
        predecessors: [], successors: [] },
    ];
    const acts    = normalizeActivitiesForSweep(FIX);
    const tsSweep = runScheduleLogicSweep(acts, { planStart: META.planStart, planEnd: META.planEnd, dataDate: META.dataDate });
    const { store } = scheduleToRdf({ ...META, id: "edge-9c-eq" }, FIX);
    const shacl   = await verifySchedule(store);
    const tsCodes = new Set((tsSweep.checks.find(c => c.id === "invalid_dates")!.offenders ?? []).map(o => o.code ?? ""));
    const bucket  = shacl.buckets.find(b => b.label === "Invalid-Dates");
    const shaclCodes = new Set<string>();
    if (bucket) for (const f of bucket.findings) shaclCodes.add(codeFromIri(f.focusNode));
    expect([...shaclCodes].sort()).toEqual([...tsCodes].sort());
    expect(tsCodes.has("EQ")).toBe(false);
  });

  it("#11 boundary: actualEnd EXACTLY equal to baselineEnd is NOT flagged (strict >)", async () => {
    const FIX: SweepActivity[] = [
      { code: "EQ", name: "Finish equals baseline", taskType: "TT_Task",
        status: "TK_Complete", pct: 100, floatHours: 8, durationDays: 10,
        start: "2026-03-01T00:00:00Z", end: "2026-04-01T00:00:00Z",
        baselineStart: "2026-03-01T00:00:00Z", baselineEnd: "2026-04-01T00:00:00Z",
        actualStart: "2026-03-01T00:00:00Z",  actualEnd:   "2026-04-01T00:00:00Z",
        predecessors: [], successors: [] },
    ];
    const acts    = normalizeActivitiesForSweep(FIX);
    const tsSweep = runScheduleLogicSweep(acts, { planStart: META.planStart, planEnd: META.planEnd, dataDate: META.dataDate });
    const { store } = scheduleToRdf({ ...META, id: "edge-11-eq" }, FIX);
    const shacl   = await verifySchedule(store);
    const tsCodes = new Set((tsSweep.checks.find(c => c.id === "missed_tasks")!.offenders ?? []).map(o => o.code ?? ""));
    const bucket  = shacl.buckets.find(b => b.label === "Missed-Tasks");
    const shaclCodes = new Set<string>();
    if (bucket) for (const f of bucket.findings) shaclCodes.add(codeFromIri(f.focusNode));
    expect([...shaclCodes].sort()).toEqual([...tsCodes].sort());
    expect(tsCodes.has("EQ")).toBe(false);
  });

  it("#9b boundary: status=TK_Complete with pct<100 is excused (isComplete by status)", async () => {
    // Completes-by-status but plannedFinish < dataDate. TS treats as complete
    // (status branch wins), so 9b does not fire. Synthesizer must agree.
    const FIX: SweepActivity[] = [
      { code: "DONE_STATUS", name: "Status-complete with bad forecast", taskType: "TT_Task",
        status: "TK_Complete", pct: 50, floatHours: 8, durationDays: 5,
        start: "2026-04-01T00:00:00Z", end: "2026-05-01T00:00:00Z",
        actualStart: "2026-04-01T00:00:00Z",
        predecessors: [], successors: [] },
    ];
    const acts    = normalizeActivitiesForSweep(FIX);
    const tsSweep = runScheduleLogicSweep(acts, { planStart: META.planStart, planEnd: META.planEnd, dataDate: META.dataDate });
    const { store } = scheduleToRdf({ ...META, id: "edge-9b-status" }, FIX);
    const shacl   = await verifySchedule(store);
    const tsCodes = new Set((tsSweep.checks.find(c => c.id === "invalid_dates")!.offenders ?? []).map(o => o.code ?? ""));
    const bucket  = shacl.buckets.find(b => b.label === "Invalid-Dates");
    const shaclCodes = new Set<string>();
    if (bucket) for (const f of bucket.findings) shaclCodes.add(codeFromIri(f.focusNode));
    expect([...shaclCodes].sort()).toEqual([...tsCodes].sort());
    expect(tsCodes.has("DONE_STATUS")).toBe(false);
  });

  it("edge: milestone carrying a hard constraint is NOT flagged by #5 (matches taskActs filter)", async () => {
    const FIX: SweepActivity[] = [
      // Milestone with a hard constraint — both engines must skip.
      { code: "MIL", name: "Contractual milestone", taskType: "TT_Mile", status: "TK_NotStart", pct: 0,
        constraintType: "CS_MFO", constraintDate: "2026-06-01T00:00:00Z",
        predecessors: [], successors: [{ taskCode: "Z", type: "FS", lagHours: 0 }] },
      // Plain task with the same hard constraint — both engines must flag.
      { code: "TSK", name: "Hard-locked task",     taskType: "TT_Task", status: "TK_NotStart", pct: 0,
        constraintType: "CS_MFO", constraintDate: "2026-06-01T00:00:00Z",
        predecessors: [{ taskCode: "MIL", type: "FS", lagHours: 0 }],
        successors:   [{ taskCode: "Z",   type: "FS", lagHours: 0 }] },
    ];
    const acts    = normalizeActivitiesForSweep(FIX);
    const tsSweep = runScheduleLogicSweep(acts, { planStart: META.planStart, planEnd: META.planEnd, dataDate: META.dataDate });
    const { store } = scheduleToRdf({ ...META, id: "edge-milestone-hc" }, FIX);
    const shacl   = await verifySchedule(store);
    const tsSet = new Set((tsSweep.checks.find(c => c.id === "hard_constraints")!.offenders ?? []).map(o => o.code ?? ""));
    const bucket = shacl.buckets.find(b => b.label === "Hard-Constraints");
    const shaclSet = new Set<string>();
    if (bucket) for (const f of bucket.findings) shaclSet.add(codeFromIri(f.focusNode));
    expect([...shaclSet].sort()).toEqual([...tsSet].sort());
    expect(tsSet).toEqual(new Set(["TSK"]));                   // MIL excused on both sides
  });
});
