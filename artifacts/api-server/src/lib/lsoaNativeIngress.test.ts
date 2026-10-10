import { describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { parseNativeIngress } from "./lsoaNativeIngress.js";
const data = "source β data", now = Date.now();
const binding = { schema: "lsoa.native-ingress.v1", sourceId: crypto.randomUUID(), sourceKind: "text",
  sourceHash: crypto.createHash("sha256").update(data).digest("hex"), inputBytes: Buffer.byteLength(data),
  expiresAt: now + 300_000 };
describe("native source approval", () => {
  it("distinguishes legacy from an exact bounded native approval", () => {
    expect(parseNativeIngress(undefined, data, now)).toBeNull();
    expect(parseNativeIngress(binding, data, now)).toEqual(binding);
  });
  it.each([
    null, {}, [], { ...binding, extra: "raw source" }, { ...binding, schema: "other" },
    { ...binding, sourceId: "arbitrary" }, { ...binding, sourceKind: "network" },
    { ...binding, sourceHash: "0".repeat(64) }, { ...binding, inputBytes: data.length },
    { ...binding, expiresAt: now }, { ...binding, expiresAt: now + 600_001 },
  ])("rejects malformed, stale, substituted or unbounded approval %#", value => {
    expect(() => parseNativeIngress(value, data, now)).toThrow();
  });
});
