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

  it("flags count drift on Lags", () => {
    const d = computeEngineDelta(
      mkSweep({ codes: [], total: 0 }, 0, { n: 7, m: 100 }),
      mkShacl([], 0, 5),
    );
    expect(d.checks.find(c => c.id === "lags")!.status).toBe("disagree");
  });
});
