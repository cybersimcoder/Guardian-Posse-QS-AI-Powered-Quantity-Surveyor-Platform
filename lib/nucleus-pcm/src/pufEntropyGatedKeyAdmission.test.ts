import { describe, it, expect } from "vitest";
import {
  admitKey,
  admittedAtFloor,
  buildPegkaMaterial,
  PEGKA_DEFAULT_FLOOR_BITS,
  type PegkaAdmission,
} from "./pufEntropyGatedKeyAdmission.js";
import type { PUFDerivedKey } from "./types.js";

function derivedKey(overrides: Partial<PUFDerivedKey> = {}): PUFDerivedKey {
  return {
    keyBytes: new Uint8Array(32),
    minEntropy: 238,
    deviceId: "chip-0007",
    ...overrides,
  };
}

describe("admitKey (PEGKA.1 — admission soundness)", () => {
  it("admits a key whose minEntropy meets the floor exactly", () => {
    const a = admitKey(derivedKey({ minEntropy: 128 }), 128);
    expect(a.admitted).toBe(true);
  });

  it("admits a key whose minEntropy exceeds the floor", () => {
    expect(admitKey(derivedKey({ minEntropy: 238 }), 128).admitted).toBe(true);
  });

  it("rejects a key whose minEntropy falls short of the floor", () => {
    expect(admitKey(derivedKey({ minEntropy: 64 }), 128).admitted).toBe(false);
  });

  it("uses PEGKA_DEFAULT_FLOOR_BITS when no floor is supplied", () => {
    expect(admitKey(derivedKey({ minEntropy: PEGKA_DEFAULT_FLOOR_BITS - 1 })).admitted).toBe(false);
    expect(admitKey(derivedKey({ minEntropy: PEGKA_DEFAULT_FLOOR_BITS })).admitted).toBe(true);
  });

  it("carries deviceId and never touches keyBytes", () => {
    const a = admitKey(derivedKey({ deviceId: "chip-xyz" }), 100);
    expect(a.deviceId).toBe("chip-xyz");
    expect(a).not.toHaveProperty("keyBytes");
  });

  it("rejects a negative floor", () => {
    expect(() => admitKey(derivedKey(), -1)).toThrow();
  });

  it("agrees exactly with a direct minEntropy >= floor comparison across a sweep", () => {
    for (const minEntropy of [0, 1, 63, 64, 65, 127, 128, 129, 500]) {
      for (const floor of [0, 64, 128, 256]) {
        const a = admitKey(derivedKey({ minEntropy }), floor);
        expect(a.admitted).toBe(minEntropy >= floor);
      }
    }
  });
});

describe("admittedAtFloor (PEGKA.2 — floor anti-tone monotonicity)", () => {
  it("re-checking a recorded admission against a lower floor never loses admission", () => {
    const admission = admitKey(derivedKey({ minEntropy: 200 }), 128);
    expect(admittedAtFloor(admission, 128)).toBe(true);
    expect(admittedAtFloor(admission, 64)).toBe(true);
    expect(admittedAtFloor(admission, 0)).toBe(true);
  });

  it("raising the floor above minEntropy flips admission to false", () => {
    const admission = admitKey(derivedKey({ minEntropy: 200 }), 128);
    expect(admittedAtFloor(admission, 256)).toBe(false);
  });

  it("never turns a rejection into an admission by raising the floor further", () => {
    const admission = admitKey(derivedKey({ minEntropy: 100 }), 128);
    expect(admission.admitted).toBe(false);
    expect(admittedAtFloor(admission, 200)).toBe(false);
    expect(admittedAtFloor(admission, 1000)).toBe(false);
  });

  it("is monotonically anti-tone across an ordered floor sweep", () => {
    const admission = admitKey(derivedKey({ minEntropy: 150 }), 0);
    const floors = [0, 50, 100, 150, 151, 200, 300];
    const results = floors.map(f => admittedAtFloor(admission, f));
    for (let i = 1; i < results.length; i++) {
      if (results[i - 1] === false) expect(results[i]).toBe(false);
    }
    expect(results).toEqual([true, true, true, true, false, false, false]);
  });

  it("rejects a negative floor", () => {
    const admission = admitKey(derivedKey(), 128);
    expect(() => admittedAtFloor(admission, -5)).toThrow();
  });
});

describe("buildPegkaMaterial (PEGKA.3 — non-invasive extension)", () => {
  const BASE = JSON.stringify({ codebookId: "cb-1", ver: 3, bits: 256, seq: 42, normH: 12, prev: "a".repeat(64) });

  it("is byte-identical to the input material when admission is omitted", () => {
    expect(buildPegkaMaterial(BASE)).toBe(BASE);
  });

  it("appends entropy-admission fields without disturbing existing fields when admission is present", () => {
    const admission: PegkaAdmission = { deviceId: "chip-0007", minEntropy: 238, floor: 128, admitted: true };
    const extended = JSON.parse(buildPegkaMaterial(BASE, admission));
    const original = JSON.parse(BASE);
    for (const key of Object.keys(original)) {
      expect(extended[key]).toEqual(original[key]);
    }
    expect(extended.pufDeviceId).toBe("chip-0007");
    expect(extended.pufMinEntropy).toBe(238);
    expect(extended.pufFloor).toBe(128);
    expect(extended.pufAdmitted).toBe(true);
  });

  it("commits a rejected admission's verdict too — transparency is not conditional on passing", () => {
    const admission: PegkaAdmission = { deviceId: "chip-degraded", minEntropy: 40, floor: 128, admitted: false };
    const extended = JSON.parse(buildPegkaMaterial(BASE, admission));
    expect(extended.pufAdmitted).toBe(false);
    expect(extended.pufMinEntropy).toBe(40);
  });

  it("produces a different material string when the admission verdict differs", () => {
    const admitted: PegkaAdmission = { deviceId: "chip-a", minEntropy: 200, floor: 128, admitted: true };
    const rejected: PegkaAdmission = { deviceId: "chip-a", minEntropy: 60, floor: 128, admitted: false };
    expect(buildPegkaMaterial(BASE, admitted)).not.toBe(buildPegkaMaterial(BASE, rejected));
  });
});
