import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { canonicalTrainingPackContent } from "../services/fpeTrainingPackBinding.js";
describe("FPE training pack provenance metadata", () => {
  it("is canonical over actual corpus bytes rather than display metadata", () => {
    const pack = { packId: "p", name: "Pack", domain: "nuclear", version: "1.0.0" };
    const corpus = [{ framework: "NRC", section: "1", title: "T", content: "actual regulation text", domain: "nuclear", keywords: ["z", "a"] }];
    const a = canonicalTrainingPackContent(pack, corpus);
    const b = canonicalTrainingPackContent(pack, [...corpus].reverse());
    expect(createHash("sha256").update(a).digest("hex")).toMatch(/^[a-f0-9]{64}$/);
    expect(a).toEqual(b);
    expect(canonicalTrainingPackContent({ ...pack, version: "1.0.1" }, corpus)).not.toBe(a);
    expect(canonicalTrainingPackContent(pack, [{ ...corpus[0], content: "changed corpus bytes" }])).not.toBe(a);
  });
});