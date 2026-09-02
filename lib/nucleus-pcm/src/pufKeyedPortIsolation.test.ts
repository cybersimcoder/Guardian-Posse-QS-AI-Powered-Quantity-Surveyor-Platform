import { describe, it, expect } from "vitest";
import { derivePortKey, pkpiTag, pkpiVerify } from "./pufKeyedPortIsolation.js";

const PUF_KEY = "c".repeat(64);

describe("derivePortKey (PKPI.1)", () => {
  it("derives distinct sub-keys for Port A and Port B from the same root key", () => {
    expect(derivePortKey(PUF_KEY, "A")).not.toBe(derivePortKey(PUF_KEY, "B"));
  });

  it("is deterministic per port", () => {
    expect(derivePortKey(PUF_KEY, "A")).toBe(derivePortKey(PUF_KEY, "A"));
  });
});

describe("pkpiTag / pkpiVerify (PKPI.2)", () => {
  const decodeAccess = { patternIndex: 5, mode: "decode" as const, sequence: 1 };
  const encodeAccess = { patternIndex: 5, mode: "encode" as const, sequence: 1 };

  it("tags a decode access under Port A and an encode access under Port B", () => {
    expect(pkpiTag(PUF_KEY, decodeAccess).port).toBe("A");
    expect(pkpiTag(PUF_KEY, encodeAccess).port).toBe("B");
  });

  it("verifies a genuine tag against its own port", () => {
    const { tag } = pkpiTag(PUF_KEY, decodeAccess);
    expect(pkpiVerify(PUF_KEY, decodeAccess, "A", tag)).toBe(true);
  });

  it("rejects a genuine Port A tag replayed as a Port B claim", () => {
    const { tag } = pkpiTag(PUF_KEY, decodeAccess);
    expect(pkpiVerify(PUF_KEY, decodeAccess, "B", tag)).toBe(false);
  });

  it("rejects a genuine Port B tag replayed as a Port A claim", () => {
    const { tag } = pkpiTag(PUF_KEY, encodeAccess);
    expect(pkpiVerify(PUF_KEY, encodeAccess, "A", tag)).toBe(false);
  });
});
