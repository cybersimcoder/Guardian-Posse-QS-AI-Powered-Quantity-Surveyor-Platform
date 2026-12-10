/**
 * Unit tests for bundleVerify.ts — offline selective-disclosure verification
 * (tasks #60 — warning for unreadable download, #61 — selective disclosure offline)
 *
 * Proves the browser-bundled verification logic works correctly without any
 * server calls:
 *   - A valid bundle with a disclosed leaf passes verifyDisclosure
 *   - Tampering a disclosed value fails verifyDisclosure
 *   - A valid bundle passes verifyBundle (all checks pass)
 *   - Tampering the root fails verifyBundle
 */
import { describe, it, expect } from "vitest";
import {
  verifyBundle,
  verifyDisclosure,
  leafHashOf,
  merkleRootOf,
} from "./bundleVerify";
import type { VerifiableBundle, DisclosureProof } from "./api";

// ── Minimal valid VerifiableBundle fixture ────────────────────────────────────
// Build a 2-leaf Merkle tree using the same primitives the production code uses.

const LEAF_PREFIX = "VCB-LEAF-v1\0";
const NODE_PREFIX = "VCB-NODE-v1\0";

function buildBundle(): { bundle: VerifiableBundle; disclosed: DisclosureProof } {
  const inputLabel  = "input"  as DisclosureProof["label"];
  const outputLabel = "output" as DisclosureProof["label"];
  const inputValue  = "Hello, World!";
  const outputValue = "Response text.";

  const h0 = leafHashOf(LEAF_PREFIX, inputLabel,  inputValue);
  const h1 = leafHashOf(LEAF_PREFIX, outputLabel, outputValue);
  const root = merkleRootOf(NODE_PREFIX, [h0, h1]);

  const disclosedProof: DisclosureProof = {
    label:    inputLabel,
    value:    inputValue,
    leafHash: h0,
    proof:    [{ hash: h1, position: "right" as const }],
  };

  const bundle: VerifiableBundle = {
    version:     "VCB-1.0",
    leafPrefix:  LEAF_PREFIX,
    nodePrefix:  NODE_PREFIX,
    root,
    leaves: [
      { label: inputLabel,  value: inputValue,  leafHash: h0, disclosable: true },
      { label: outputLabel, value: outputValue, leafHash: h1, disclosable: true },
    ],
    prevRoot:    null,
    chainedHead: "GENESIS",
    disclosure:  [disclosedProof],
  };

  return { bundle, disclosed: disclosedProof };
}

describe("verifyDisclosure — valid proof (#61)", () => {
  it("returns true for a correct disclosure", () => {
    const { bundle, disclosed } = buildBundle();
    expect(verifyDisclosure(bundle, disclosed)).toBe(true);
  });
});

describe("verifyDisclosure — tampered value (#61)", () => {
  it("returns false when the disclosed value is altered", () => {
    const { bundle, disclosed } = buildBundle();
    const tampered: DisclosureProof = { ...disclosed, value: "Tampered!" };
    expect(verifyDisclosure(bundle, tampered)).toBe(false);
  });

  it("returns false when a sibling hash is altered", () => {
    const { bundle, disclosed } = buildBundle();
    const tampered: DisclosureProof = {
      ...disclosed,
      proof: [{ hash: "deadbeef".repeat(8), position: "right" as const }],
    };
    expect(verifyDisclosure(bundle, tampered)).toBe(false);
  });
});

describe("verifyBundle — valid bundle (#61)", () => {
  it("passes when all disclosures are correct", () => {
    const { bundle } = buildBundle();
    const report = verifyBundle(bundle);
    expect(report.ok).toBe(true);
    expect(report.checks.every((c) => c.ok)).toBe(true);
  });
});

describe("verifyBundle — tampered root (#60 warning gate)", () => {
  it("fails and surfaces an error check when root is wrong", () => {
    const { bundle } = buildBundle();
    const tampered: VerifiableBundle = { ...bundle, root: "badhash" };
    const report = verifyBundle(tampered);
    expect(report.ok).toBe(false);
    expect(report.checks.some((c) => !c.ok)).toBe(true);
  });
});
