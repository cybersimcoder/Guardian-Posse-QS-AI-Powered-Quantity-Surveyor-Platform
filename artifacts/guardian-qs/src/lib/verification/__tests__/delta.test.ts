// Phase 3 — Delta detector test. Confirms we flag drift in both directions
// (TS-only, SHACL-only) and report `agree` when counts + offender sets match.
import { describe, it, expect } from "vitest";
import { computeEngineDelta } from "../delta";
import type { SweepResult } from "../../schedule-logic-sweep";
import type { ShaclReport } from "../validate";

function mkSweep(logic: { codes: string[]; total: number }, leads: number, lags: { n: number; m: number }): SweepResult {
  return {
    dataDate: "2026-06-01",
    integrityScore: 0, grade: "F",
    counts: { pass: 0, warn: 0, fail: 0, inconclusive: 0 },
    checks: [
      {
        id: "logic", name: "Logic", status: "fail", target: "",
        value: `0.0% (${logic.total} of ${logic.total + 10})`,
        offenders: logic.codes.map(c => ({ code: c, name: c })),
      },
      { id: "leads", name: "Leads", status: "fail", target: "", value: `${leads} relationship${leads === 1 ? "" : "s"}`, offenders: [] },
      { id: "lags",  name: "Lags",  status: "fail", target: "", value: `0.0% (${lags.n} of ${lags.m})`, offenders: [] },
    ],
  } as any;
}

function mkShacl(logicCodes: string[], leads: number, lags: number): ShaclReport {
  const findings = (label: string, codes: string[]) => codes.map(c => ({
    focusNode: `https://x.test/snapshot/s/activity/${c}`,
    message: "", severity: "warning" as const,
    sourceShape: `https://guardianposse.qs/ns/dcma#${label}`,
  }));
  return {
    conforms: false,
    totalFindings: logicCodes.length + leads + lags,
    shapesGraphSize: 0, dataGraphSize: 0, durationMs: 0,
    buckets: [
      { shape: "x", label: "Logic-Predecessor", severity: "warning", findingCount: logicCodes.length,
        sample: [], findings: findings("Logic-Predecessor", logicCodes) },
      { shape: "x", label: "Leads", severity: "violation", findingCount: leads,
        sample: [], findings: Array.from({ length: leads }, () => ({ focusNode: "", message: "", severity: "violation" as const, sourceShape: "x" })) },
      { shape: "x", label: "Lags", severity: "warning", findingCount: lags,
        sample: [], findings: Array.from({ length: lags }, () => ({ focusNode: "", message: "", severity: "warning" as const, sourceShape: "x" })) },
    ],
    findings: [],
  };
}

describe("computeEngineDelta", () => {
  it("reports agree when engines align exactly", () => {
    const d = computeEngineDelta(
      mkSweep({ codes: ["A", "B"], total: 2 }, 3, { n: 5, m: 50 }),
      mkShacl(["A", "B"], 3, 5),
    );
    expect(d.allAgree).toBe(true);
    expect(d.checks.map(c => c.status)).toEqual(["agree", "agree", "agree"]);
  });

  it("surfaces TS-only and SHACL-only Logic offenders explicitly", () => {
    const d = computeEngineDelta(
      mkSweep({ codes: ["A", "B"], total: 2 }, 0, { n: 0, m: 10 }),
      mkShacl(["B", "C"], 0, 0),
    );
    const logic = d.checks.find(c => c.id === "logic")!;
    expect(logic.status).toBe("disagree");
    expect(logic.onlyTs).toEqual(["A"]);
    expect(logic.onlyShacl).toEqual(["C"]);
    expect(d.allAgree).toBe(false);
  });

  it("suppresses set-diff and uses counts when TS offender list is capped at 25", () => {
    // Simulate a large schedule: TS engine reports "100 of 500" but its
    // offenders array only carries 25 entries. SHACL sees the full 100.
    // The naive set diff would report ~75 phantom "shacl-only" codes and
    // mark this as `disagree` — instead we should fall back to count parity.
    const tsCodes = Array.from({ length: 25 }, (_, i) => `T${i + 1}`);
    const shaclCodes = Array.from({ length: 100 }, (_, i) => `S${i + 1}`);
    const sweep = mkSweep({ codes: tsCodes, total: 100 }, 0, { n: 0, m: 1 });
    const d = computeEngineDelta(sweep, mkShacl(shaclCodes, 0, 0));
    const logic = d.checks.find(c => c.id === "logic")!;
    expect(logic.tsCount).toBe(100);
    expect(logic.shaclCount).toBe(100);
    expect(logic.status).toBe("agree");
    expect(logic.onlyTs).toEqual([]);
    expect(logic.onlyShacl).toEqual([]);
    expect(logic.note).toMatch(/capped/i);
  });

  // Regression (architect 4D): an activity that violates BOTH Logic
  // subshapes (missing predecessor AND missing successor) produces TWO
  // SHACL findings but is ONE offender for the TS engine. The set-mode
  // comparator must dedup by activity code or it fabricates phantom drift.
  it("logic: activity failing both Pred+Succ subshapes is counted ONCE (dedup)", () => {
    // TS: 2 offenders (A, B).
    const sweep = mkSweep({ codes: ["A", "B"], total: 2 }, 0, { n: 0, m: 1 });
    // SHACL: 3 findings total — A appears in BOTH Pred and Succ buckets
    // (one activity, two violations), B appears in Pred only. Unique
    // offender codes = {A, B} — identical to TS, so status must be agree.
    const shacl: ShaclReport = {
      conforms: false, totalFindings: 3,
      shapesGraphSize: 0, dataGraphSize: 0, durationMs: 0,
      buckets: [
        { shape: "x", label: "Logic-Predecessor", severity: "warning", findingCount: 2,
          sample: [], synthesized: false, findings: [
            { focusNode: "https://x.test/snapshot/s/activity/A", message: "", severity: "warning", sourceShape: "x" },
            { focusNode: "https://x.test/snapshot/s/activity/B", message: "", severity: "warning", sourceShape: "x" },
          ] },
        { shape: "x", label: "Logic-Successor", severity: "warning", findingCount: 1,
          sample: [], synthesized: false, findings: [
            { focusNode: "https://x.test/snapshot/s/activity/A", message: "", severity: "warning", sourceShape: "x" },
          ] },
      ],
      findings: [],
    };
    const d = computeEngineDelta(sweep, shacl);
    const logic = d.checks.find(c => c.id === "logic")!;
    expect(logic.tsCount).toBe(2);
    expect(logic.shaclCount).toBe(2);                      // unique codes, NOT 3 raw findings
    expect(logic.status).toBe("agree");
    expect(logic.onlyTs).toEqual([]);
    expect(logic.onlyShacl).toEqual([]);
  });

  it("flags count drift on Lags", () => {
    const d = computeEngineDelta(
      mkSweep({ codes: [], total: 0 }, 0, { n: 7, m: 100 }),
      mkShacl([], 0, 5),
    );
    expect(d.checks.find(c => c.id === "lags")!.status).toBe("disagree");
  });

  // ── Phase 4D — extended delta coverage ──────────────────────────────────
  // The four TS value-string parsers added in 4D (parenCount, nonFsCount,
  // leadingInt for new checks, nOfM for missed_tasks) each have a distinct
  // headline format. One test per parser keeps the contract pinned so a
  // future TS engine change ("X.X% (N)" → "X.X% — N") fails loudly here
  // instead of silently flipping every row to disagree in production.
  it("parses #5/#6/#8 'X.X% (N)' headlines and detects set-equality drift", () => {
    // Build a SweepResult with a full check roster so all 4D parsers are
    // exercised on real fixtures, not the minimal 3-check stub used above.
    const sweep: SweepResult = {
      dataDate: "2026-06-01", integrityScore: 0, grade: "F",
      counts: { pass: 0, warn: 0, fail: 0, inconclusive: 0 },
      checks: [
        { id: "hard_constraints", name: "5", status: "fail", target: "", value: "12.5% (3)",
          offenders: [{ code: "H1", name: "" }, { code: "H2", name: "" }, { code: "H3", name: "" }] },
        { id: "high_float",       name: "6", status: "fail", target: "", value: "8.4% (2)",
          offenders: [{ code: "F1", name: "" }, { code: "F2", name: "" }] },
        { id: "high_duration",    name: "8", status: "fail", target: "", value: "4.1% (1)",
          offenders: [{ code: "D1", name: "" }] },
      ],
    } as any;
    const findings = (label: string, codes: string[]) => codes.map(c => ({
      focusNode: `https://x.test/snapshot/s/activity/${c}`,
      message: "", severity: "warning" as const,
      sourceShape: `https://x.test/${label}`,
    }));
    const shacl: ShaclReport = {
      conforms: false, totalFindings: 6,
      shapesGraphSize: 0, dataGraphSize: 0, durationMs: 0,
      buckets: [
        // #5 agrees by set, #6 disagrees on one code, #8 agrees.
        { shape: "x", label: "Hard-Constraints", severity: "warning", findingCount: 3,
          sample: [], findings: findings("Hard-Constraints", ["H1", "H2", "H3"]), synthesized: false },
        { shape: "x", label: "High-Float", severity: "warning", findingCount: 2,
          sample: [], findings: findings("High-Float", ["F1", "FX"]), synthesized: false },  // F2 → FX
        { shape: "x", label: "High-Duration", severity: "warning", findingCount: 1,
          sample: [], findings: findings("High-Duration", ["D1"]), synthesized: false },
      ],
      findings: [],
    };
    const d = computeEngineDelta(sweep, shacl);
    const byId = Object.fromEntries(d.checks.map(c => [c.id, c]));
    expect(byId.hard_constraints.tsCount).toBe(3);
    expect(byId.hard_constraints.status).toBe("agree");
    expect(byId.high_float.tsCount).toBe(2);
    expect(byId.high_float.status).toBe("disagree");
    expect(byId.high_float.onlyTs).toEqual(["F2"]);
    expect(byId.high_float.onlyShacl).toEqual(["FX"]);
    expect(byId.high_duration.status).toBe("agree");
    expect(d.allAgree).toBe(false);
  });

  it("parses #4 'X.X% FS (N non-FS)' headline as count-only", () => {
    const sweep: SweepResult = {
      dataDate: "2026-06-01", integrityScore: 0, grade: "F",
      counts: { pass: 0, warn: 0, fail: 0, inconclusive: 0 },
      checks: [
        // TS reports 2 non-FS. SHACL emits 2 Relationship-Types findings → agree.
        { id: "rel_types", name: "4", status: "fail", target: "",
          value: "85.7% FS (2 non-FS)", offenders: [] },
      ],
    } as any;
    const shacl: ShaclReport = {
      conforms: false, totalFindings: 2,
      shapesGraphSize: 0, dataGraphSize: 0, durationMs: 0,
      buckets: [{
        shape: "x", label: "Relationship-Types", severity: "warning", findingCount: 2,
        sample: [], findings: [
          { focusNode: "https://x.test/rel/r1", message: "", severity: "warning", sourceShape: "x" },
          { focusNode: "https://x.test/rel/r2", message: "", severity: "warning", sourceShape: "x" },
        ], synthesized: false,
      }],
      findings: [],
    };
    const d = computeEngineDelta(sweep, shacl);
    const c = d.checks.find(x => x.id === "rel_types")!;
    expect(c.tsCount).toBe(2);
    expect(c.shaclCount).toBe(2);
    expect(c.status).toBe("agree");
    // Set-diff lists must NOT appear on a count-only check.
    expect(c.onlyTs).toBeUndefined();
    expect(c.onlyShacl).toBeUndefined();
  });

  // Architect 4D follow-up: pin the inconclusive + set-mode + non-empty
  // SHACL branch explicitly. The displayed SHACL count for an inconclusive
  // set-mode row must be the DEDUPED unique-offender count, never raw
  // findings — same invariant as the live dedup test above, but on the
  // separate inconclusive code path.
  it("set-mode inconclusive: dedups SHACL count and reports shacl-only", () => {
    const sweep: SweepResult = {
      dataDate: "2026-06-01", integrityScore: 0, grade: "F",
      counts: { pass: 0, warn: 0, fail: 0, inconclusive: 0 },
      checks: [
        { id: "logic", name: "1", status: "inconclusive", target: "", value: "—",
          offenders: [], note: "No relationship data in this upload." },
      ],
    } as any;
    // A and B each appear in BOTH Pred and Succ buckets → 4 raw findings,
    // 2 unique codes. The row must display 2, not 4.
    const f = (code: string) => ({
      focusNode: `https://x.test/snapshot/s/activity/${code}`,
      message: "", severity: "warning" as const, sourceShape: "x",
    });
    const shacl: ShaclReport = {
      conforms: false, totalFindings: 4,
      shapesGraphSize: 0, dataGraphSize: 0, durationMs: 0,
      buckets: [
        { shape: "x", label: "Logic-Predecessor", severity: "warning", findingCount: 2,
          sample: [], synthesized: false, findings: [f("A"), f("B")] },
        { shape: "x", label: "Logic-Successor", severity: "warning", findingCount: 2,
          sample: [], synthesized: false, findings: [f("A"), f("B")] },
      ],
      findings: [],
    };
    const d = computeEngineDelta(sweep, shacl);
    const logic = d.checks.find(c => c.id === "logic")!;
    expect(logic.tsCount).toBeNull();
    expect(logic.shaclCount).toBe(2);               // deduped, not 4
    expect(logic.status).toBe("shacl-only");
    expect(d.allAgree).toBe(false);
  });

  // Architect 4D follow-up: guard the parser-failure fallback. If a future
  // schedule-logic-sweep change ever breaks one of our value-string
  // patterns ("12.5% (3)" → "12.5% / 3"), tsCount falls back to the
  // offender-set size for set-mode checks. This keeps the parity row
  // useful instead of crashing or comparing against 0.
  it("set-mode falls back to offender-set size when TS value parser misses", () => {
    const sweep: SweepResult = {
      dataDate: "2026-06-01", integrityScore: 0, grade: "F",
      counts: { pass: 0, warn: 0, fail: 0, inconclusive: 0 },
      checks: [
        { id: "high_float", name: "6", status: "fail", target: "",
          value: "unparseable headline — engine changed format",   // parenCount returns null
          offenders: [{ code: "F1", name: "" }, { code: "F2", name: "" }] },
      ],
    } as any;
    const shacl: ShaclReport = {
      conforms: false, totalFindings: 2,
      shapesGraphSize: 0, dataGraphSize: 0, durationMs: 0,
      buckets: [{
        shape: "x", label: "High-Float", severity: "warning", findingCount: 2,
        sample: [], synthesized: false, findings: [
          { focusNode: "https://x.test/snapshot/s/activity/F1", message: "", severity: "warning", sourceShape: "x" },
          { focusNode: "https://x.test/snapshot/s/activity/F2", message: "", severity: "warning", sourceShape: "x" },
        ],
      }],
      findings: [],
    };
    const d = computeEngineDelta(sweep, shacl);
    const c = d.checks.find(x => x.id === "high_float")!;
    expect(c.tsCount).toBe(2);                       // fell back to offender set size
    expect(c.shaclCount).toBe(2);
    expect(c.status).toBe("agree");
  });

  it("treats TS inconclusive as 'inconclusive' (not drift) when SHACL is empty", () => {
    // Real-world scenario: CSV upload with no resource data → TS #10-style
    // inconclusive. We model #9 here since it's in our delta coverage.
    const sweep: SweepResult = {
      dataDate: "2026-06-01", integrityScore: 0, grade: "F",
      counts: { pass: 0, warn: 0, fail: 0, inconclusive: 0 },
      checks: [
        { id: "invalid_dates", name: "9", status: "inconclusive", target: "", value: "—",
          offenders: [], note: "No date data in this upload." },
      ],
    } as any;
    const shacl: ShaclReport = {
      conforms: true, totalFindings: 0,
      shapesGraphSize: 0, dataGraphSize: 0, durationMs: 0,
      buckets: [], findings: [],
    };
    const d = computeEngineDelta(sweep, shacl);
    const c = d.checks.find(x => x.id === "invalid_dates")!;
    expect(c.status).toBe("inconclusive");
    expect(c.tsCount).toBeNull();
    expect(c.shaclCount).toBe(0);
    expect(d.allAgree).toBe(true);   // inconclusive doesn't break agreement
  });
});
