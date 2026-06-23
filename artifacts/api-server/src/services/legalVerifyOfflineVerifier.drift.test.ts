// ─── Drift guard: keep the offline verifiers in lock-step with the server ─────
//
// The server builds Verifiable Compliance Bundles (legalVerifyBundle.ts). Three
// independent re-implementations must agree with it bit-for-bit, forever:
//   1. scripts/verify-bundle.mjs   — zero-dep Node CLI (auditors / CI)
//   2. public/verify-bundle.html   — zero-dep in-browser verifier
//   3. src/lib/bundleVerify.ts     — the app's own client-side verifier
//
// If anyone changes a domain-separation prefix, the leaf order, the genesis
// sentinel, or the chain/Merkle construction on ONE side, this test fails —
// which is the whole point. We:
//   • build a real multi-run chain with the SERVER builder,
//   • assemble the exact audit-pack envelope the route emits,
//   • re-verify it with the Node CLI verifier AND the TS client verifier,
//   • prove both ACCEPT a clean pack and REJECT tampering + broken contiguity,
//   • assert the static verifiers (.mjs + .html) literally contain the server's
//     prefixes / genesis sentinel, catching silent string drift.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

import {
  buildBundle,
  LEAF_PREFIX,
  NODE_PREFIX,
  CHAIN_PREFIX,
  type BundleSource,
  type VerifiableBundle,
} from "./legalVerifyBundle.js";

// The Node CLI verifier is the auditor-facing tool; importing it directly means
// this test exercises the EXACT code an auditor runs.
import {
  verify as nodeVerify,
  verifyAuditPack as nodeVerifyAuditPack,
  isAuditPack as nodeIsAuditPack,
} from "../../../verified-legal-ai/scripts/verify-bundle.mjs";

// The app's own client verifier (mirrors the static ones).
import { verifyAuditPack as tsVerifyAuditPack } from "../../../verified-legal-ai/src/lib/bundleVerify.ts";

const here = dirname(fileURLToPath(import.meta.url));
const ARTIFACT = resolve(here, "../../../verified-legal-ai");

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

// Build a contiguous chain of runs exactly as the engine would, oldest → newest.
function buildChain(n: number): VerifiableBundle[] {
  const runs: VerifiableBundle[] = [];
  let prevRoot: string | null = null;
  for (let i = 0; i < n; i++) {
    const b = buildBundle(source({ inputHash: String(i).repeat(64).slice(0, 64) }), prevRoot);
    runs.push(b);
    prevRoot = b.root;
  }
  return runs;
}

// Assemble the SAME envelope the GET /legal-verify/audit-pack route emits, so we
// verify the shape auditors actually receive.
function auditPack(bundles: VerifiableBundle[]) {
  return {
    format: "verified-legal-ai/compliance-audit-pack",
    formatVersion: "1",
    exportedAt: new Date().toISOString(),
    engineVersion: "test",
    runCount: bundles.length,
    scheme: {
      leafPrefix: LEAF_PREFIX,
      nodePrefix: NODE_PREFIX,
      chainPrefix: CHAIN_PREFIX,
      genesis: "GENESIS",
    },
    howToVerify: "test",
    runs: bundles.map((bundle, i) => ({
      runId: `run-${i}`,
      source: i === 0 ? "curated" : "live",
      question: `q${i}`,
      jurisdiction: "US",
      verdict: "verified",
      createdAt: new Date().toISOString(),
      bundle,
    })),
  };
}

describe("offline verifier drift — single bundle parity", () => {
  it("the Node CLI verifier accepts a clean server-built bundle", () => {
    const b = buildBundle(source(), null);
    const report = nodeVerify({ bundle: b });
    expect(report.ok).toBe(true);
    expect(report.checks.every((c: { ok: boolean }) => c.ok)).toBe(true);
  });

  it("the Node CLI verifier rejects a tampered leaf value", () => {
    const b = buildBundle(source(), null);
    const tampered = structuredClone(b);
    // flip a disclosed leaf value but keep its (now stale) leafHash → fold breaks
    const idx = tampered.leaves.findIndex((l) => l.disclosable);
    tampered.leaves[idx].value = tampered.leaves[idx].value + "X";
    expect(nodeVerify({ bundle: tampered }).ok).toBe(false);
  });
});

describe("offline verifier drift — audit pack parity", () => {
  it("both verifiers detect a pack and accept a clean multi-run chain", () => {
    const pack = auditPack(buildChain(4));
    expect(nodeIsAuditPack(pack)).toBe(true);

    const node = nodeVerifyAuditPack(pack);
    expect(node.ok).toBe(true);
    expect(node.contiguous).toBe(true);
    expect(node.runReports).toHaveLength(4);

    const ts = tsVerifyAuditPack(pack as any);
    expect(ts.ok).toBe(true);
    expect(ts.contiguous).toBe(true);
    expect(ts.runReports.every((r) => r.report.ok)).toBe(true);
  });

  it("both verifiers reject a tampered run inside the pack", () => {
    const pack = auditPack(buildChain(3));
    const idx = pack.runs[1].bundle.leaves.findIndex((l) => l.disclosable);
    pack.runs[1].bundle.leaves[idx].value += "X";

    expect(nodeVerifyAuditPack(pack).ok).toBe(false);
    expect(tsVerifyAuditPack(pack as any).ok).toBe(false);
  });

  it("both verifiers report broken contiguity when a run is removed", () => {
    const chain = buildChain(4);
    // drop the 2nd run → run[2].prevRoot no longer equals run[1].root
    const broken = [chain[0], chain[2], chain[3]];
    const pack = auditPack(broken);

    const node = nodeVerifyAuditPack(pack);
    expect(node.ok).toBe(false);
    expect(node.contiguous).toBe(false);
    expect(node.linkChecks[1].ok).toBe(false);

    const ts = tsVerifyAuditPack(pack as any);
    expect(ts.ok).toBe(false);
    expect(ts.contiguous).toBe(false);
    expect(ts.linkChecks[1].ok).toBe(false);
  });

  it("both verifiers reject a pack whose first run is not genesis", () => {
    // a chain that starts at the 2nd run → first run carries a non-null prevRoot
    const chain = buildChain(3);
    const pack = auditPack([chain[1], chain[2]]);

    expect(nodeVerifyAuditPack(pack).ok).toBe(false);
    expect(tsVerifyAuditPack(pack as any).ok).toBe(false);
  });

  it("a single-run pack (genesis only) verifies", () => {
    const pack = auditPack(buildChain(1));
    expect(nodeVerifyAuditPack(pack).ok).toBe(true);
    expect(tsVerifyAuditPack(pack as any).ok).toBe(true);
  });
});

describe("offline verifier drift — static verifiers carry the server's scheme", () => {
  const mjs = readFileSync(resolve(ARTIFACT, "scripts/verify-bundle.mjs"), "utf8");
  const html = readFileSync(resolve(ARTIFACT, "public/verify-bundle.html"), "utf8");

  // The static verifiers read the LEAF/NODE prefixes from the bundle payload
  // (so they can never drift from how a given bundle was built). Only the CHAIN
  // prefix + genesis sentinel have a hardcoded fallback — those are the strings
  // that must stay pinned to the server. The escaped NUL (\u0000) is how the
  // chain prefix is written in source, so we compare on that representation.
  const chainSrc = "VCB-CHAIN-v1\\u0000";

  it("the runtime prefixes still match the documented scheme strings", () => {
    expect(LEAF_PREFIX).toBe("VCB-LEAF-v1\u0000");
    expect(NODE_PREFIX).toBe("VCB-NODE-v1\u0000");
    expect(CHAIN_PREFIX).toBe("VCB-CHAIN-v1\u0000");
  });

  it("verify-bundle.mjs falls back to the same chain prefix + genesis sentinel", () => {
    expect(mjs).toContain(chainSrc);
    expect(mjs).toContain("GENESIS");
  });

  it("verify-bundle.html falls back to the same chain prefix + genesis sentinel", () => {
    expect(html).toContain(chainSrc);
    expect(html).toContain("GENESIS");
  });

  it("both static verifiers handle audit packs (runs array)", () => {
    expect(mjs).toContain("verifyAuditPack");
    expect(mjs).toContain("isAuditPack");
    expect(html).toContain("verifyAuditPack");
    expect(html).toContain("isAuditPack");
  });
});
