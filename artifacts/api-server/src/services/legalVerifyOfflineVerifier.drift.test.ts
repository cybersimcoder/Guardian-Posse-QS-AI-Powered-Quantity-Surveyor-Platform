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
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

// The server's own hash (the same primitive the bundle builder uses) and the
// shared pure implementation the app/edge tier uses. The embedded HTML hash must
// agree with BOTH, bit-for-bit, on every input.
import { sha256hex as contractSha256hex } from "@workspace/verigate-contract";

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

// The HTML verifier ships its OWN hand-rolled SHA-256 (no dependencies, so it can
// be saved and run fully offline). String-matching its prefixes is not enough —
// a single arithmetic bug in that implementation would silently produce wrong
// hashes and reject real bundles. Here we EXECUTE the embedded implementation and
// prove it agrees, bit-for-bit, with (a) published SHA-256 test vectors and
// (b) the server's hash, on every input — so the two hash implementations can
// never diverge undetected.
describe("offline verifier drift — embedded HTML SHA-256 matches known vectors", () => {
  const html = readFileSync(resolve(ARTIFACT, "public/verify-bundle.html"), "utf8");

  // Extract ONLY the dependency-free SHA-256 block (K table → sha256hex) from the
  // HTML and evaluate it in isolation, so we run the EXACT code a regulator's
  // browser runs — without the surrounding DOM wiring. If the markers ever move,
  // this throws and the test fails loudly rather than silently skipping.
  function extractEmbeddedSha256hex(): (s: string) => string {
    const start = html.indexOf("const K = new Uint32Array([");
    const endMarker =
      "const sha256hex = (str) => toHex(sha256bytes(new TextEncoder().encode(str)));";
    const end = html.indexOf(endMarker);
    if (start === -1 || end === -1) {
      throw new Error("Could not locate the embedded SHA-256 block in verify-bundle.html");
    }
    const snippet = html.slice(start, end + endMarker.length);
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    return new Function(`${snippet}\nreturn sha256hex;`)() as (s: string) => string;
  }

  const htmlSha256hex = extractEmbeddedSha256hex();
  const nodeSha256hex = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

  // Published NIST/FIPS-180 SHA-256 test vectors.
  const KNOWN: Array<[string, string]> = [
    ["", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"],
    ["abc", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"],
    [
      "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq",
      "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
    ],
  ];

  it.each(KNOWN)("hashes %j to the published SHA-256 vector", (input, expected) => {
    expect(htmlSha256hex(input)).toBe(expected);
  });

  it("agrees with the server hash AND the shared contract hash on bundle-shaped inputs", () => {
    // Inputs that exercise the real preimage shapes: domain-separation prefixes,
    // the embedded NUL separator, multibyte UTF-8, and a long block-spanning
    // string (forces multiple 64-byte compression rounds + length padding).
    const inputs = [
      `${LEAF_PREFIX}input\u0000${"a".repeat(64)}`,
      `${NODE_PREFIX}${"b".repeat(64)}${"c".repeat(64)}`,
      `${CHAIN_PREFIX}GENESIS\u0000${"d".repeat(64)}`,
      "café — naïve — 日本語 — 🔐",
      "x".repeat(1000),
    ];
    for (const input of inputs) {
      const fromHtml = htmlSha256hex(input);
      expect(fromHtml).toBe(nodeSha256hex(input));
      expect(fromHtml).toBe(contractSha256hex(input));
    }
  });
});

// String-matching the HTML's verifyAuditPack/merkleRootOf is not enough either:
// the page ships its OWN hand-rolled Merkle fold, contiguity walk and disclosure
// check, and a subtle bug there (a promote-odd slip, a left/right sibling swap,
// an off-by-one contiguity step) would silently REJECT real downloaded bundles
// while this suite stayed green. This is the page a regulator saves and runs
// fully offline, so its folding logic earns the same executable proof the .mjs
// and .ts verifiers get above. We EXECUTE the embedded verify()/verifyAuditPack()
// against the same real server-built bundles and packs and assert it accepts a
// clean pack, rejects a tampered leaf, and flags broken contiguity.
describe("offline verifier drift — embedded HTML verify() runs against real bundles", () => {
  const html = readFileSync(resolve(ARTIFACT, "public/verify-bundle.html"), "utf8");

  // Extract the dependency-free SHA-256 block AND the bundle-verification block
  // (leafHashOf → verifyAuditPack) from the HTML and evaluate them together in
  // isolation — the EXACT folding/contiguity code a regulator's browser runs,
  // minus the DOM wiring. If ANY marker moves, this throws and the test fails
  // loudly rather than silently skipping.
  function extractEmbeddedVerifier(): {
    verify: (payload: unknown) => { ok: boolean; checks: Array<{ ok: boolean }> };
    verifyAuditPack: (payload: unknown) => {
      ok: boolean;
      contiguous: boolean;
      runReports: Array<{ ok: boolean }>;
      linkChecks: Array<{ ok: boolean }>;
    };
    isAuditPack: (payload: unknown) => boolean;
  } {
    const shaStart = html.indexOf("const K = new Uint32Array([");
    const shaEndMarker =
      "const sha256hex = (str) => toHex(sha256bytes(new TextEncoder().encode(str)));";
    const shaEnd = html.indexOf(shaEndMarker);

    const bundleStartMarker = "// ── Bundle verification (mirrors src/lib/bundleVerify.ts) ──";
    const bundleStart = html.indexOf(bundleStartMarker);
    const bundleEndMarker = "// ── UI ──";
    const bundleEnd = html.indexOf(bundleEndMarker);

    if (shaStart === -1 || shaEnd === -1) {
      throw new Error("Could not locate the embedded SHA-256 block in verify-bundle.html");
    }
    if (bundleStart === -1 || bundleEnd === -1 || bundleStart < shaEnd) {
      throw new Error(
        "Could not locate the embedded bundle-verification block in verify-bundle.html",
      );
    }

    const shaSnippet = html.slice(shaStart, shaEnd + shaEndMarker.length);
    const bundleSnippet = html.slice(bundleStart, bundleEnd);
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    return new Function(
      `${shaSnippet}\n${bundleSnippet}\nreturn { verify, verifyAuditPack, isAuditPack };`,
    )() as ReturnType<typeof extractEmbeddedVerifier>;
  }

  const htmlVerifier = extractEmbeddedVerifier();

  it("detects an audit pack and accepts a clean multi-run chain", () => {
    const pack = auditPack(buildChain(4));
    expect(htmlVerifier.isAuditPack(pack)).toBe(true);

    const report = htmlVerifier.verifyAuditPack(pack);
    expect(report.ok).toBe(true);
    expect(report.contiguous).toBe(true);
    expect(report.runReports).toHaveLength(4);
    expect(report.runReports.every((r) => r.ok)).toBe(true);
  });

  it("accepts a clean single bundle (every fold/disclosure/chain check passes)", () => {
    const b = buildBundle(source(), null);
    const report = htmlVerifier.verify({ bundle: b });
    expect(report.ok).toBe(true);
    expect(report.checks.every((c) => c.ok)).toBe(true);
  });

  it("rejects a tampered leaf value (stale leafHash breaks the Merkle fold)", () => {
    const b = buildBundle(source(), null);
    const tampered = structuredClone(b);
    const idx = tampered.leaves.findIndex((l) => l.disclosable);
    tampered.leaves[idx].value = tampered.leaves[idx].value + "X";
    expect(htmlVerifier.verify({ bundle: tampered }).ok).toBe(false);
  });

  it("rejects a tampered run inside an audit pack", () => {
    const pack = auditPack(buildChain(3));
    const idx = pack.runs[1].bundle.leaves.findIndex((l) => l.disclosable);
    pack.runs[1].bundle.leaves[idx].value += "X";
    expect(htmlVerifier.verifyAuditPack(pack).ok).toBe(false);
  });

  it("flags broken contiguity when a run is removed", () => {
    const chain = buildChain(4);
    const broken = [chain[0], chain[2], chain[3]];
    const pack = auditPack(broken);

    const report = htmlVerifier.verifyAuditPack(pack);
    expect(report.ok).toBe(false);
    expect(report.contiguous).toBe(false);
    expect(report.linkChecks[1].ok).toBe(false);
  });

  it("rejects a pack whose first run is not genesis", () => {
    const chain = buildChain(3);
    const pack = auditPack([chain[1], chain[2]]);
    expect(htmlVerifier.verifyAuditPack(pack).ok).toBe(false);
  });

  it("a single-run pack (genesis only) verifies", () => {
    const pack = auditPack(buildChain(1));
    expect(htmlVerifier.verifyAuditPack(pack).ok).toBe(true);
  });
});
