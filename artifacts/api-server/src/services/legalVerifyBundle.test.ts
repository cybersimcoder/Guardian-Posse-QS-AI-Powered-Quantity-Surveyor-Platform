import { describe, it, expect } from "vitest";
import {
  buildBundle,
  merkleRoot,
  leafHashOf,
  nodeHashOf,
  chainHeadOf,
  inclusionProof,
  verifyInclusion,
  LEAF_ORDER,
  type BundleSource,
} from "./legalVerifyBundle.js";

function source(overrides: Partial<BundleSource> = {}): BundleSource {
  return {
    inputHash: "a".repeat(64),
    outputHash: "b".repeat(64),
    groundingHash: "c".repeat(64),
    lcraChain: [{ tag: "d".repeat(64) }, { tag: "e".repeat(64) }],
    rawConfidence: 81,
    confidence: 74,
    calibrationApplied: "platt",
    verdict: "verified",
    regulatoryEvidence: [{ framework: "ABA", ruleId: "1.1" }],
    ...overrides,
  };
}

describe("legalVerifyBundle — Merkle commitment", () => {
  it("produces a deterministic root for identical sources", () => {
    const a = buildBundle(source(), null);
    const b = buildBundle(source(), null);
    expect(a.root).toBe(b.root);
    expect(a.root).toMatch(/^[0-9a-f]{64}$/);
  });

  it("commits exactly the six labeled leaves in canonical order", () => {
    const { leaves } = buildBundle(source(), null);
    expect(leaves.map((l) => l.label)).toEqual(LEAF_ORDER);
    for (const leaf of leaves) {
      expect(leaf.leafHash).toBe(leafHashOf(leaf.label, leaf.value));
    }
  });

  it("uses absent-sentinels (still a hash) when grounding / lcra are missing", () => {
    const { leaves } = buildBundle(source({ groundingHash: null, lcraChain: [] }), null);
    const grounding = leaves.find((l) => l.label === "grounding")!;
    const lcra = leaves.find((l) => l.label === "lcra-head")!;
    expect(grounding.value).toMatch(/^[0-9a-f]{64}$/);
    expect(lcra.value).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("legalVerifyBundle — binding", () => {
  it("changes the root when ANY leaf input changes", () => {
    const base = buildBundle(source(), null).root;
    const fields: Partial<BundleSource>[] = [
      { inputHash: "0".repeat(64) },
      { outputHash: "0".repeat(64) },
      { groundingHash: "0".repeat(64) },
      { lcraChain: [{ tag: "9".repeat(64) }] },
      { rawConfidence: 1 },
      { regulatoryEvidence: [{ framework: "NIST" }] },
    ];
    for (const f of fields) {
      expect(buildBundle(source(f), null).root).not.toBe(base);
    }
  });
});

describe("legalVerifyBundle — selective disclosure", () => {
  it("ships proofs ONLY for the two disclosable leaves", () => {
    const { disclosure, leaves } = buildBundle(source(), null);
    expect(disclosure.map((d) => d.label).sort()).toEqual(["confidence-cert", "regulatory-map"]);
    const disclosable = leaves.filter((l) => l.disclosable).map((l) => l.label).sort();
    expect(disclosable).toEqual(["confidence-cert", "regulatory-map"]);
    // privileged leaves never carry a disclosure proof
    expect(disclosure.some((d) => d.label === "input" || d.label === "output")).toBe(false);
  });

  it("every disclosure proof folds to the root", () => {
    const bundle = buildBundle(source(), null);
    for (const d of disclosure(bundle)) {
      expect(verifyInclusion(d.leafHash, d.proof, bundle.root)).toBe(true);
    }
  });

  it("a tampered disclosed value no longer folds to the root", () => {
    const bundle = buildBundle(source(), null);
    const d = bundle.disclosure[0];
    const tamperedValue = d.value.slice(0, -1) + (d.value.endsWith("0") ? "1" : "0");
    const tamperedLeaf = leafHashOf(d.label, tamperedValue);
    expect(tamperedLeaf).not.toBe(d.leafHash);
    expect(verifyInclusion(tamperedLeaf, d.proof, bundle.root)).toBe(false);
  });

  function disclosure(b: ReturnType<typeof buildBundle>) {
    return b.disclosure;
  }
});

describe("legalVerifyBundle — inclusion proof internals", () => {
  it("verifies an inclusion proof for every leaf index", () => {
    const leafHashes = LEAF_ORDER.map((label, i) => leafHashOf(label, String(i).repeat(8)));
    const root = merkleRoot(leafHashes);
    leafHashes.forEach((lh, i) => {
      expect(verifyInclusion(lh, inclusionProof(leafHashes, i), root)).toBe(true);
    });
  });

  it("a sibling-hash substitution breaks the fold", () => {
    const leafHashes = LEAF_ORDER.map((label, i) => leafHashOf(label, String(i).repeat(8)));
    const root = merkleRoot(leafHashes);
    const proof = inclusionProof(leafHashes, 4);
    const broken = proof.map((s, i) => (i === 0 ? { ...s, hash: nodeHashOf("x", "y") } : s));
    expect(verifyInclusion(leafHashes[4], broken, root)).toBe(false);
  });
});

describe("legalVerifyBundle — cross-run transparency chain", () => {
  it("the genesis run has null prevRoot and a GENESIS-bound head", () => {
    const g = buildBundle(source(), null);
    expect(g.prevRoot).toBeNull();
    expect(g.chainedHead).toBe(chainHeadOf(null, g.root));
  });

  it("a run chains to the previous run's root", () => {
    const r1 = buildBundle(source(), null);
    const r2 = buildBundle(source({ inputHash: "f".repeat(64) }), r1.root);
    expect(r2.prevRoot).toBe(r1.root);
    expect(r2.chainedHead).toBe(chainHeadOf(r1.root, r2.root));
  });

  it("reordering runs (different prevRoot) changes the chained head", () => {
    const r1 = buildBundle(source(), null);
    const r2 = buildBundle(source({ inputHash: "f".repeat(64) }), r1.root);
    // pretend r2 was instead placed at genesis — head must differ
    const reordered = chainHeadOf(null, r2.root);
    expect(reordered).not.toBe(r2.chainedHead);
  });

  it("editing a run's root changes its chained head", () => {
    const r1 = buildBundle(source(), null);
    const edited = chainHeadOf(r1.prevRoot, "f".repeat(64));
    expect(edited).not.toBe(r1.chainedHead);
  });
});
