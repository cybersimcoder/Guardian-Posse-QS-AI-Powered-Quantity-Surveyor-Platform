import { describe, it, expect } from "vitest";
import { trwcgGate } from "./tripleRetentionWearCoherenceGate.js";

const base = {
  heavierIndex: 0,
  lighterIndex: 1,
  heavierIsWorn: false,
  heavierForgetGateValue: 0.9,
  retentionFloor: 0.5,
};

describe("trwcgGate", () => {
  it("allows when neither worn nor below the retention floor", () => {
    expect(trwcgGate(base).decision).toBe("allow");
  });

  it("vetoes on wear regardless of retention state (TRWCG.2 wear check first)", () => {
    const result = trwcgGate({ ...base, heavierIsWorn: true, heavierForgetGateValue: 0.99 });
    expect(result.decision).toBe("veto_worn");
  });

  it("vetoes on retention when not worn but below the floor (TRWCG.1)", () => {
    const result = trwcgGate({ ...base, heavierIsWorn: false, heavierForgetGateValue: 0.4 });
    expect(result.decision).toBe("veto_retention");
  });

  it("prioritizes wear veto over retention veto when both conditions hold", () => {
    const result = trwcgGate({ ...base, heavierIsWorn: true, heavierForgetGateValue: 0.1 });
    expect(result.decision).toBe("veto_worn");
  });

  it("treats the retention floor as inclusive-safe (equal to floor allows)", () => {
    const result = trwcgGate({ ...base, heavierForgetGateValue: 0.5 });
    expect(result.decision).toBe("allow");
  });

  it("rejects an out-of-range retentionFloor", () => {
    expect(() => trwcgGate({ ...base, retentionFloor: 0 })).toThrow();
    expect(() => trwcgGate({ ...base, retentionFloor: 1.5 })).toThrow();
  });

  it("rejects an out-of-range heavierForgetGateValue", () => {
    expect(() => trwcgGate({ ...base, heavierForgetGateValue: 0 })).toThrow();
    expect(() => trwcgGate({ ...base, heavierForgetGateValue: 1.1 })).toThrow();
  });
});
