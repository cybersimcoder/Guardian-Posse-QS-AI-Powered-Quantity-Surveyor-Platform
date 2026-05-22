// Phase 5 — drift math between two SHACL snapshots.
import { describe, it, expect } from "vitest";
import { diffSnapshots } from "..";
import type { EngineDelta, CheckDelta } from "..";

function setCheck(id: CheckDelta["id"], dcma: number, label: string, offenders: string[]): CheckDelta {
  return {
    id, dcmaNumber: dcma, label, mode: "set", status: "agree",
    tsCount: offenders.length, shaclCount: offenders.length,
    onlyTs: [], onlyShacl: [],
    shaclOffenders: [...offenders].sort(),
  };
}
function countCheck(id: CheckDelta["id"], dcma: number, label: string, n: number): CheckDelta {
  return {
    id, dcmaNumber: dcma, label, mode: "count", status: "agree",
    tsCount: n, shaclCount: n,
  };
}
const wrap = (checks: CheckDelta[]): EngineDelta => ({ allAgree: false, checks });

describe("diffSnapshots", () => {
  it("set-mode: invariant added.length - removed.length === netDelta", () => {
    const prev = { key: "p", savedAt: 1, delta: wrap([
      setCheck("logic", 1, "Logic", ["A", "B", "C"]),
    ])};
    const curr = { key: "c", savedAt: 2, delta: wrap([
      setCheck("logic", 1, "Logic", ["B", "C", "D", "E"]),
    ])};
    const d = diffSnapshots(prev, curr);
    const logic = d.checks[0];
    expect(logic.mode).toEqual("set");
    expect(logic.added).toEqual(["D", "E"]);
    expect(logic.removed).toEqual(["A"]);
    expect(logic.netDelta).toEqual(1);
    expect(logic.added!.length - logic.removed!.length).toEqual(logic.netDelta);
  });

  it("count-mode: only netDelta, no added/removed", () => {
    const prev = { key: "p", savedAt: 1, delta: wrap([
      countCheck("rel_types", 4, "Rel Types", 10),
    ])};
    const curr = { key: "c", savedAt: 2, delta: wrap([
      countCheck("rel_types", 4, "Rel Types", 7),
    ])};
    const d = diffSnapshots(prev, curr);
    const rt = d.checks[0];
    expect(rt.mode).toEqual("count");
    expect(rt.netDelta).toEqual(-3);
    expect(rt.added).toBeUndefined();
    expect(rt.removed).toBeUndefined();
  });

  it("check appearing in curr only: added = full offender list, prev=0", () => {
    const prev = { key: "p", savedAt: 1, delta: wrap([]) };
    const curr = { key: "c", savedAt: 2, delta: wrap([
      setCheck("high_float", 6, "High Float", ["X", "Y"]),
    ])};
    const d = diffSnapshots(prev, curr);
    const hf = d.checks[0];
    expect(hf.prev).toEqual(0);
    expect(hf.curr).toEqual(2);
    expect(hf.added).toEqual(["X", "Y"]);
    expect(hf.removed).toEqual([]);
    expect(hf.note).toMatch(/first appeared/);
  });

  it("check disappearing in curr: removed = prev offenders, curr=0", () => {
    const prev = { key: "p", savedAt: 1, delta: wrap([
      setCheck("missed_tasks", 11, "Missed", ["M1", "M2"]),
    ])};
    const curr = { key: "c", savedAt: 2, delta: wrap([]) };
    const d = diffSnapshots(prev, curr);
    const mt = d.checks[0];
    expect(mt.prev).toEqual(2);
    expect(mt.curr).toEqual(0);
    expect(mt.added).toEqual([]);
    expect(mt.removed).toEqual(["M1", "M2"]);
    expect(mt.note).toMatch(/no longer/);
  });

  it("aggregate summary sums set-mode added/removed and net across all checks", () => {
    const prev = { key: "p", savedAt: 1, delta: wrap([
      setCheck("logic", 1, "Logic", ["A", "B"]),
      setCheck("high_float", 6, "HF", ["F1"]),
      countCheck("lags", 3, "Lags", 5),
    ])};
    const curr = { key: "c", savedAt: 2, delta: wrap([
      setCheck("logic", 1, "Logic", ["A", "C", "D"]),     // +C,+D −B → net +1
      setCheck("high_float", 6, "HF", []),                 // −F1 → net −1
      countCheck("lags", 3, "Lags", 8),                    // net +3
    ])};
    const d = diffSnapshots(prev, curr);
    // set-mode: added = C+D+(nothing from HF) = 2, removed = B+F1 = 2.
    expect(d.summary.added).toEqual(2);
    expect(d.summary.removed).toEqual(2);
    // Net is sum of all netDeltas including count-mode: +1 + -1 + +3 = +3.
    expect(d.summary.net).toEqual(3);
  });

  it("checks are sorted by dcmaNumber regardless of input order", () => {
    const prev = { key: "p", savedAt: 1, delta: wrap([
      setCheck("missed_tasks", 11, "Missed", []),
      countCheck("lags", 3, "Lags", 0),
      setCheck("logic", 1, "Logic", []),
    ])};
    const curr = { key: "c", savedAt: 2, delta: wrap([
      countCheck("lags", 3, "Lags", 0),
      setCheck("logic", 1, "Logic", []),
      setCheck("missed_tasks", 11, "Missed", []),
    ])};
    const d = diffSnapshots(prev, curr);
    expect(d.checks.map(c => c.dcmaNumber)).toEqual([1, 3, 11]);
  });

  // Architect P5-2 follow-up: contract check — set-mode without
  // shaclOffenders is a sign of a corrupt history record. Better to
  // throw loudly than to silently downgrade to count-mode and lose
  // added/removed semantics.
  it("throws when a persisted set-mode CheckDelta is missing shaclOffenders", () => {
    const corrupt: CheckDelta = {
      id: "logic", dcmaNumber: 1, label: "Logic", mode: "set", status: "agree",
      tsCount: 0, shaclCount: 0,
      // shaclOffenders intentionally absent
    };
    const prev = { key: "p", savedAt: 1, delta: wrap([corrupt]) };
    const curr = { key: "c", savedAt: 2, delta: wrap([setCheck("logic", 1, "Logic", ["A"])]) };
    expect(() => diffSnapshots(prev, curr)).toThrow(/missing shaclOffenders/);
  });

  it("identical snapshots → all-zero drift", () => {
    const same = wrap([
      setCheck("logic", 1, "Logic", ["A", "B"]),
      countCheck("lags", 3, "Lags", 5),
    ]);
    const d = diffSnapshots(
      { key: "p", savedAt: 1, delta: same },
      { key: "c", savedAt: 2, delta: same },
    );
    expect(d.summary).toEqual({ added: 0, removed: 0, net: 0 });
    for (const c of d.checks) expect(c.netDelta).toEqual(0);
  });
});
