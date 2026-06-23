import { describe, it, expect } from "vitest";
import { buildBundle, type BundleSource } from "./legalVerifyBundle.js";
import {
  buildAssuranceCase,
  verifyAssuranceCase,
  nodeDigestOf,
  caseRootOf,
  type AssuranceSource,
} from "./assuranceCase.js";

function bundleSource(overrides: Partial<BundleSource> = {}): BundleSource {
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

function source(overrides: Partial<AssuranceSource> = {}): AssuranceSource {
  const bundle = buildBundle(bundleSource(), null);
  return {
    runId: "run-fixture-0001",
    jurisdiction: "California",
    engineVersion: "v-test",
    modelId: "gemini-2.5-flash",
    source: "ai",
    verdict: "verified",
    rawConfidence: 81,
    confidence: 74,
    calibrationApplied: "platt",
    citationCount: 3,
    groundedCitationCount: 2,
    regulatoryItemCount: 5,
    bundle,
    ...overrides,
  };
}

describe("assuranceCase — construction", () => {
  it("is deterministic in the source", () => {
    const a = buildAssuranceCase(source());
    const b = buildAssuranceCase(source());
    expect(a.root).toBe(b.root);
    expect(a.root).toMatch(/^[0-9a-f]{64}$/);
  });

  it("emits the canonical GSN node graph", () => {
    const ac = buildAssuranceCase(source());
    expect(ac.nodes.map((n) => n.id)).toEqual([
      "G0", "C0", "A0", "J0", "S0",
      "G1", "Sn1", "G2", "Sn2", "G3", "Sn3", "G4", "Sn4",
    ]);
    // Top goal is argued by the four-pillar strategy.
    expect(ac.nodes.find((n) => n.id === "G0")!.supportedBy).toEqual(["S0"]);
    expect(ac.nodes.find((n) => n.id === "S0")!.supportedBy).toEqual(["G1", "G2", "G3", "G4"]);
  });

  it("carries the run's calibrated confidence on the confidence pillar only", () => {
    const ac = buildAssuranceCase(source({ confidence: 74 }));
    expect(ac.calibratedConfidence).toBe(74);
    expect(ac.nodes.find((n) => n.id === "G2")!.confidence).toBe(74);
    expect(ac.nodes.find((n) => n.id === "Sn2")!.confidence).toBe(74);
    expect(ac.nodes.find((n) => n.id === "G0")!.confidence).toBeNull();
    expect(ac.nodes.find((n) => n.id === "G1")!.confidence).toBeNull();
  });

  it("grounds nodes honestly (proved / attested / self-asserted)", () => {
    const ac = buildAssuranceCase(source());
    const byId = (id: string) => ac.nodes.find((n) => n.id === id)!;
    // Theorem-backed pillars.
    expect(byId("G1").status).toBe("proved");
    expect(byId("G2").status).toBe("proved");
    expect(byId("G3").status).toBe("proved");
    // Regulatory adequacy is authored → self-asserted.
    expect(byId("G4").status).toBe("self-asserted");
    // The top claim is an argument, not a single proof.
    expect(byId("G0").status).toBe("self-asserted");
  });
});

describe("assuranceCase — cryptographic binding", () => {
  it("verifies its own root and node digests", () => {
    const ac = buildAssuranceCase(source());
    expect(verifyAssuranceCase(ac)).toBe(true);
  });

  it("is bound to the bundle root (different evidence ⟹ different case root)", () => {
    const base = buildAssuranceCase(source());
    const other = buildAssuranceCase(
      source({ bundle: buildBundle(bundleSource({ outputHash: "f".repeat(64) }), null) }),
    );
    expect(other.boundBundleRoot).not.toBe(base.boundBundleRoot);
    expect(other.root).not.toBe(base.root);
  });

  it("detects a tampered node statement (binding over the argument graph)", () => {
    const ac = buildAssuranceCase(source());
    const tampered = {
      ...ac,
      nodes: ac.nodes.map((n) =>
        n.id === "G0" ? { ...n, statement: n.statement + " (altered)" } : n,
      ),
    };
    // The stored digest no longer matches the (edited) content.
    expect(verifyAssuranceCase(tampered)).toBe(false);
    // And recomputing from edited content yields a different root than published.
    const recomputed = caseRootOf(
      tampered.boundBundleRoot,
      tampered.nodes.map((n) => nodeDigestOf({ ...n, digest: undefined } as any)),
    );
    expect(recomputed).not.toBe(ac.root);
  });

  it("detects a tampered node status", () => {
    const ac = buildAssuranceCase(source());
    const tampered = {
      ...ac,
      nodes: ac.nodes.map((n) =>
        n.id === "G4" ? { ...n, status: "proved" as const } : n,
      ),
    };
    expect(verifyAssuranceCase(tampered)).toBe(false);
  });
});
