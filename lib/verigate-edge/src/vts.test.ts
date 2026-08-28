import { describe, it, expect } from "vitest";
import { canonicalize, type CheckResult } from "@workspace/verigate-contract";
import { computeVts } from "./verifier.js";
import { DEFAULT_VTS, type VtsPolicy } from "./registry.js";
import { verifyPayload } from "./verifier.js";
import { makeTrack, SCENARIOS } from "./synthetic.js";

const P: VtsPolicy = DEFAULT_VTS;

/** A passing structural check (no margin → reliability 1, identity). */
function structuralPass(family: string): CheckResult {
  return { checkId: `${family}.ok`, passed: true, severity: "info" };
}

/** A passing check with a continuous margin. */
function marginPass(family: string, margin: number): CheckResult {
  return { checkId: `${family}.ok`, passed: true, severity: "info", margin };
}

/** A failed check of the given severity. */
function fail(family: string, severity: "hard" | "soft"): CheckResult {
  return { checkId: `${family}.bad`, passed: false, severity, margin: 0 };
}

function weightOf(checkId: string): number {
  const fam = checkId.split(".")[0] ?? checkId;
  return P.weights[fam] ?? P.defaultWeight;
}

/** Reference (float) trust score, for comparing against the rounded integer. */
function refT(checks: CheckResult[]): number {
  let wSum = 0;
  let wLn = 0;
  for (const c of checks) {
    const w = weightOf(c.checkId);
    let r: number;
    if (!c.passed) r = c.severity === "soft" ? P.epsSoft : P.epsHard;
    else if (c.margin === undefined) r = 1;
    else r = P.rhoFloor + (1 - P.rhoFloor) * c.margin;
    r = Math.min(1, Math.max(P.epsHard, r));
    wSum += w;
    wLn += w * Math.log(r);
  }
  return wSum === 0 ? 1 : Math.exp(wLn / wSum);
}

describe("VTS — property: bounded", () => {
  it("confidence is always within [round(100·ε_hard), 100]", () => {
    const families = ["codebook", "schema", "range", "drift", "corruption", "consistency"];
    const lo = Math.round(100 * P.epsHard);
    for (let i = 0; i < 500; i++) {
      const checks: CheckResult[] = families.map((f) => {
        const roll = Math.random();
        if (roll < 0.33) return fail(f, Math.random() < 0.5 ? "hard" : "soft");
        if (roll < 0.66) return marginPass(f, Math.random());
        return structuralPass(f);
      });
      const c = computeVts(checks, P);
      expect(c).toBeGreaterThanOrEqual(lo);
      expect(c).toBeLessThanOrEqual(100);
    }
  });

  it("all hard failures collapse to the floor; all structural passes reach 100", () => {
    const fams = ["codebook", "schema", "range", "drift", "corruption", "consistency"];
    expect(computeVts(fams.map((f) => fail(f, "hard")), P)).toBe(Math.round(100 * P.epsHard));
    expect(computeVts(fams.map((f) => structuralPass(f)), P)).toBe(100);
  });
});

describe("VTS — property: monotone in margin", () => {
  it("raising one check's margin never lowers the score", () => {
    const base: CheckResult[] = [
      structuralPass("codebook"),
      structuralPass("schema"),
      marginPass("drift", 0.4),
      structuralPass("corruption"),
      structuralPass("consistency"),
    ];
    let prev = -1;
    for (let m = 0; m <= 1.0001; m += 0.05) {
      const checks = [...base, marginPass("range", Math.min(1, m))];
      const c = computeVts(checks, P);
      expect(c).toBeGreaterThanOrEqual(prev);
      prev = c;
    }
  });

  it("is monotone across all checks jointly", () => {
    const fams = ["range", "drift"];
    let prev = -1;
    for (let m = 0; m <= 1.0001; m += 0.1) {
      const mm = Math.min(1, m);
      const checks = fams.map((f) => marginPass(f, mm));
      const c = computeVts(checks, P);
      expect(c).toBeGreaterThanOrEqual(prev);
      prev = c;
    }
  });
});

describe("VTS — property: intrinsic severity gating", () => {
  it("one hard failure bounds T ≤ ε_hard^(w_i/Σw)", () => {
    // One hard-failing range check; every other check passes structurally
    // (reliability 1), so the bound is tight: T = ε_hard^(w_range/Σw).
    const checks: CheckResult[] = [
      structuralPass("codebook"),
      structuralPass("schema"),
      fail("range", "hard"),
      structuralPass("drift"),
      structuralPass("corruption"),
      structuralPass("consistency"),
    ];
    const wSum = checks.reduce((a, c) => a + weightOf(c.checkId), 0);
    const wHard = weightOf("range.bad");
    const bound = Math.pow(P.epsHard, wHard / wSum);
    const c = computeVts(checks, P);
    // Confidence equals the bound (other checks contribute ln 1 = 0).
    expect(c).toBe(Math.round(100 * bound));
    // And it is far below any passing configuration.
    expect(c).toBeLessThan(computeVts(checks.map((x) =>
      x.passed ? x : structuralPass("range")), P));
  });

  it("a hard failure cannot be outvoted by comfortable passes", () => {
    const allComfy: CheckResult[] = [
      marginPass("codebook", 1),
      marginPass("schema", 1),
      marginPass("range", 1),
      marginPass("drift", 1),
      marginPass("corruption", 1),
      fail("consistency", "hard"),
    ];
    expect(computeVts(allComfy, P)).toBeLessThan(50);
  });
});

describe("VTS — property: determinism", () => {
  it("same checks → same score", () => {
    const checks: CheckResult[] = [
      marginPass("range", 0.37),
      marginPass("drift", 0.21),
      structuralPass("codebook"),
    ];
    expect(computeVts(checks, P)).toBe(computeVts(checks, P));
  });

  it("same envelope → identical verdict and confidence", () => {
    const env = makeTrack("clean");
    const a = verifyPayload(env).receipt;
    const b = verifyPayload(env).receipt;
    expect(a.verdict).toBe(b.verdict);
    expect(a.confidence).toBe(b.confidence);
    expect(a.inputHash).toBe(b.inputHash);
  });

  it("re-derivation yields canonicalize-equal checks incl. margins (core reconciliation holds)", () => {
    // The api-server core re-derives truth via verifyPayload and compares
    // canonicalize(receipt.checksRun) === canonicalize(truth.checks). Margins are
    // deterministic, so an in-version receipt always agrees with its re-derivation.
    for (const kind of SCENARIOS) {
      const env = makeTrack(kind);
      const a = verifyPayload(env).receipt;
      const b = verifyPayload(env).receipt;
      expect(canonicalize(a.checksRun)).toBe(canonicalize(b.checksRun));
    }
  });
});

describe("VTS — rounding matches the reference combiner", () => {
  it("computeVts == round(100·refT) on the synthetic scenarios", () => {
    for (const kind of SCENARIOS) {
      const env = makeTrack(kind);
      const r = verifyPayload(env).receipt;
      const expected = Math.round(100 * Math.min(1, Math.max(P.epsHard, refT(r.checksRun))));
      expect(r.confidence).toBe(expected);
    }
  });
});

describe("VTS — scenario sanity", () => {
  it("clean is verified and confident; hard failures are rejected and gated", () => {
    const clean = verifyPayload(makeTrack("clean")).receipt;
    expect(clean.verdict).toBe("verified");
    expect(clean.confidence).toBeGreaterThanOrEqual(90);

    for (const kind of ["corrupted", "injected"] as const) {
      const r = verifyPayload(makeTrack(kind)).receipt;
      expect(r.verdict).toBe("rejected");
      const totalWeight = r.checksRun.reduce(
        (sum, check) => sum + weightOf(check.checkId),
        0,
      );
      const strongestHardFailureWeight = Math.max(
        ...r.checksRun
          .filter((check) => !check.passed && check.severity === "hard")
          .map((check) => weightOf(check.checkId)),
      );
      const intrinsicHardFailureBound = Math.round(
        100 * P.epsHard ** (strongestHardFailureWeight / totalWeight),
      );
      expect(r.confidence).toBeLessThanOrEqual(intrinsicHardFailureBound);
    }

    for (const kind of ["drifted", "incoherent"] as const) {
      const r = verifyPayload(makeTrack(kind)).receipt;
      expect(r.verdict).toBe("caveated");
    }
  });
});
