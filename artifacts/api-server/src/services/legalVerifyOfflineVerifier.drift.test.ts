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
import { JSDOM } from "jsdom";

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
  isBareBundle as nodeIsBareBundle,
  singleEnvelopeContractError as nodeSingleEnvelopeContractError,
  packEnvelopeContractError as nodePackEnvelopeContractError,
} from "../../../verified-legal-ai/scripts/verify-bundle.mjs";

// The app's own client verifier (mirrors the static ones).
import {
  verifyBundle as tsVerifyBundle,
  verifyAuditPack as tsVerifyAuditPack,
  isBareBundle as tsIsBareBundle,
  singleEnvelopeContractError as tsSingleEnvelopeContractError,
  packEnvelopeContractError as tsPackEnvelopeContractError,
  CHAIN_PREFIX as tsCHAIN_PREFIX,
  CHAIN_GENESIS as tsCHAIN_GENESIS,
} from "../../../verified-legal-ai/src/lib/bundleVerify.ts";

// The SHARED single-run download emitter the browser "Download bundle" button
// uses — so the malformed envelopes below corrupt the EXACT shape an auditor
// actually downloads, not a hand-rolled approximation.
import { buildBundleExport } from "../../../verified-legal-ai/src/lib/bundleExport.ts";

// The codegen step that INLINES the canonical file-intake detector into the two
// standalone verifiers. We re-run its exact render transform here and assert the
// committed HTML/CLI match it, so the generation (not three hand-written copies)
// is what guards against drift.
import {
  readCanonicalBlock,
  renderHtmlBlock,
  renderMjsBlock,
  extractGeneratedRegion,
  HTML_INDENT,
} from "../../scripts/gen-verifier-intake.ts";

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

// A *bare* bundle is the VerifiableBundle object on its own — `{ root, leaves,
// leafPrefix, nodePrefix, prevRoot, chainedHead, … }` — dropped in WITHOUT the
// `{ scheme, bundle }` export wrapper. All three verify() functions accept it:
// the CLI/HTML via verify()'s `payload.bundle ?? payload` fallback, and the app
// via verifyBundle() applying the PUBLISHED chain-scheme defaults
// (CHAIN_PREFIX/CHAIN_GENESIS) — the bundle's own leaf/node prefixes travel
// inside it, so only the cross-run chain constants are defaulted. The existing
// single-bundle drift suite above only ever feeds WRAPPED export envelopes, so a
// bare bundle is never compared across tools. Here we feed the SAME bare bundle
// (clean and tampered) to all three and assert an identical accept/reject verdict
// — AND we assert FILE-INTAKE parity: every tool recognizes a bare bundle with
// its own `isBareBundle` and short-circuits to verify() ahead of the shared
// single-envelope contract gate (which requires `payload.bundle` and so still
// refuses a bare bundle). Previously only the in-app panel had that pre-branch,
// so a bare file verified in the app but was refused at intake by the downloadable
// HTML page and the CLI; now all three accept it identically. If anyone drops one
// tool's isBareBundle branch — reopening that app-vs-standalone divergence — this
// suite fails.
describe("offline verifier drift — bare bundle parity (no { scheme, bundle } wrapper)", () => {
  const html = readFileSync(resolve(ARTIFACT, "public/verify-bundle.html"), "utf8");

  // Pull the dependency-free SHA-256 block AND the bundle-verification block
  // (verify + isBareBundle + singleEnvelopeContractError) out of the HTML and
  // evaluate them in isolation — the EXACT bare-bundle recognition + verify
  // fallback + contract gate a regulator's browser runs, minus the DOM wiring. If
  // any marker moves, this throws and the test fails loudly rather than silently
  // skipping.
  function extractEmbeddedVerifier(): {
    verify: (payload: unknown) => { ok: boolean; checks: Array<{ ok: boolean }> };
    isBareBundle: (payload: unknown) => boolean;
    singleEnvelopeContractError: (payload: unknown) => string | null;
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
      `${shaSnippet}\n${bundleSnippet}\nreturn { verify, isBareBundle, singleEnvelopeContractError };`,
    )() as {
      verify: (p: unknown) => { ok: boolean; checks: Array<{ ok: boolean }> };
      isBareBundle: (p: unknown) => boolean;
      singleEnvelopeContractError: (p: unknown) => string | null;
    };
  }

  const htmlVerifier = extractEmbeddedVerifier();

  // A bare GENESIS bundle: exactly the VerifiableBundle the server emits, with NO
  // export wrapper around it (prevRoot null → genesis chained head).
  const bare = () => structuredClone(buildBundle(source(), null));

  it("all three verify() functions ACCEPT a clean bare bundle", () => {
    const b = bare();

    // CLI verify(): payload.bundle is undefined → falls back to the bare bundle.
    const cli = nodeVerify(b);
    expect(cli.ok).toBe(true);
    expect(cli.checks.every((c: { ok: boolean }) => c.ok)).toBe(true);

    // Embedded HTML verify(): same `payload.bundle ?? payload` fallback.
    const htmlReport = htmlVerifier.verify(b);
    expect(htmlReport.ok).toBe(true);
    expect(htmlReport.checks.every((c) => c.ok)).toBe(true);

    // In-app verifyBundle(): bare bundle + PUBLISHED chain-scheme defaults. The
    // genesis chained head only re-derives because those defaults match how the
    // bundle was built — proving the in-app branch is honest, not a rubber stamp.
    const app = tsVerifyBundle(b as never, {
      chainPrefix: tsCHAIN_PREFIX,
      genesis: tsCHAIN_GENESIS,
    });
    expect(app.ok).toBe(true);
    expect(app.checks.every((c) => c.ok)).toBe(true);
  });

  it("all three verify() functions REJECT a tampered bare bundle", () => {
    const tampered = bare();
    // flip a disclosed leaf value but keep its (now stale) leafHash → fold breaks
    const idx = tampered.leaves.findIndex((l) => l.disclosable);
    tampered.leaves[idx].value += "X";

    expect(nodeVerify(tampered).ok).toBe(false);
    expect(htmlVerifier.verify(tampered).ok).toBe(false);
    expect(
      tsVerifyBundle(tampered as never, {
        chainPrefix: tsCHAIN_PREFIX,
        genesis: tsCHAIN_GENESIS,
      }).ok,
    ).toBe(false);
  });

  it("all three tools recognize a bare bundle and short-circuit to verify() ahead of the contract gate — file-intake parity", () => {
    const b = bare();

    // Recognition parity: every tool's file-intake recognizes a bare bundle with
    // its OWN isBareBundle, so it can verify it BEFORE the contract gate ever runs.
    // This is the fix: previously only the in-app panel had this branch, so the
    // CLI and downloadable HTML page refused a bare file the app accepted.
    expect(tsIsBareBundle(b)).toBe(true);
    expect(nodeIsBareBundle(b)).toBe(true);
    expect(htmlVerifier.isBareBundle(b)).toBe(true);

    // The shared single-envelope contract gate still REFUSES a bare bundle on all
    // three tools — it requires a wrapping `bundle` object, which a bare bundle
    // (root/leaves at top level) does not have. That refusal no longer causes a
    // divergence: because every tool now short-circuits to isBareBundle first, the
    // gate is never reached for a bare bundle, so all three accept it identically.
    expect(nodeSingleEnvelopeContractError(b)).not.toBeNull();
    expect(htmlVerifier.singleEnvelopeContractError(b)).not.toBeNull();
    expect(tsSingleEnvelopeContractError(b)).not.toBeNull();

    // And all three gates still describe the refusal with the SAME reason (no
    // cross-tool string drift in how a bare bundle is described at the gate).
    expect(tsSingleEnvelopeContractError(b)).toBe(nodeSingleEnvelopeContractError(b));
    expect(htmlVerifier.singleEnvelopeContractError(b)).toBe(
      nodeSingleEnvelopeContractError(b),
    );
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
    singleEnvelopeContractError: (payload: unknown) => string | null;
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
      `${shaSnippet}\n${bundleSnippet}\nreturn { verify, verifyAuditPack, isAuditPack, singleEnvelopeContractError };`,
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

// Auditors are told two equivalent ways to re-verify a single-run download:
// open verify-bundle.html OR run scripts/verify-bundle.mjs <file>. They MUST
// agree on what a damaged download is — otherwise the browser could quietly
// "pass" a scheme-less or empty-leaves file the CLI refuses. The CLI rejects a
// damaged single-bundle envelope at TWO layers: the envelope contract gate
// (singleEnvelopeContractError — non-object payload, missing bundle, missing or
// incomplete scheme) which fires before verify(), and verify() itself (throws on
// empty leaves / missing root). The browser must apply the SAME two layers. Here
// we model each tool's full single-bundle DECISION — contract-gate refusal,
// verify() throw, or verify() ok=false — and run BOTH against the same malformed
// envelopes (corruptions of the EXACT download emitter shape), asserting they
// reach an identical accept/reject verdict on every one.
describe("offline verifier drift — browser + CLI reject malformed single-bundle downloads identically", () => {
  const html = readFileSync(resolve(ARTIFACT, "public/verify-bundle.html"), "utf8");

  // Same self-contained extraction as the suite above: pull the dependency-free
  // SHA-256 block AND the bundle-verification block (which now also defines
  // singleEnvelopeContractError) and evaluate them in isolation — the EXACT
  // contract gate + verify() a regulator's browser runs, minus the DOM wiring.
  function extractEmbeddedVerifier(): {
    verify: (payload: unknown) => { ok: boolean };
    singleEnvelopeContractError: (payload: unknown) => string | null;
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
      `${shaSnippet}\n${bundleSnippet}\nreturn { verify, singleEnvelopeContractError };`,
    )() as { verify: (p: unknown) => { ok: boolean }; singleEnvelopeContractError: (p: unknown) => string | null };
  }

  const htmlVerifier = extractEmbeddedVerifier();

  // The full single-bundle dispatch of EITHER tool: rejected if the envelope
  // contract gate returns a reason, OR verify() throws, OR verify() returns
  // ok=false. A clean export is the only thing that yields accepted=true.
  function decide(
    contractFn: (payload: unknown) => string | null,
    verifyFn: (payload: unknown) => { ok: boolean },
    payload: unknown,
  ): { accepted: boolean; reason: string | null } {
    const reason = contractFn(payload);
    if (reason) return { accepted: false, reason };
    try {
      return { accepted: verifyFn(payload).ok, reason: null };
    } catch (e) {
      return { accepted: false, reason: e instanceof Error ? e.message : String(e) };
    }
  }
  const cliDecide = (p: unknown) => decide(nodeSingleEnvelopeContractError, nodeVerify, p);
  const htmlDecide = (p: unknown) =>
    decide(htmlVerifier.singleEnvelopeContractError, htmlVerifier.verify, p);

  // The EXACT shape an auditor downloads for one run (genesis run → null prevRoot).
  const cleanExport = () =>
    buildBundleExport(buildBundle(source(), null) as never, "1".repeat(32)) as Record<string, any>;

  it("both ACCEPT a clean single-run download export", () => {
    const env = cleanExport();
    expect(cliDecide(env).accepted).toBe(true);
    expect(htmlDecide(env).accepted).toBe(true);
  });

  // Each case mirrors a malformed input the CLI smoke suite
  // (legalVerifyOfflineVerifierSingleBundleCli.smoke.test.ts) feeds the process.
  const malformed: Array<[string, () => unknown]> = [
    ["a non-object payload (bare JSON number)", () => 42],
    [
      "a missing `bundle` object",
      () => {
        const e = cleanExport();
        delete e.bundle;
        return e;
      },
    ],
    [
      "a scheme-ABSENT download (must not lean on hardcoded defaults)",
      () => {
        const e = cleanExport();
        delete e.scheme;
        return e;
      },
    ],
    [
      "an incomplete `scheme` (no chainPrefix/genesis)",
      () => {
        const e = cleanExport();
        e.scheme = { leafPrefix: e.scheme.leafPrefix, nodePrefix: e.scheme.nodePrefix };
        return e;
      },
    ],
    [
      "an EMPTY leaves array",
      () => {
        const e = cleanExport();
        e.bundle.leaves = [];
        return e;
      },
    ],
  ];

  it.each(malformed)("both REJECT %s", (_label, make) => {
    const env = make();
    const cli = cliDecide(env);
    const html = htmlDecide(env);
    // Neither tool may vacuously pass a damaged download…
    expect(cli.accepted).toBe(false);
    expect(html.accepted).toBe(false);
    // …and crucially they must reach the SAME verdict (no browser/CLI drift).
    expect(html.accepted).toBe(cli.accepted);
  });
});

// The single-bundle download is not the only shape an auditor receives: the
// multi-run AUDIT PACK is a second download (`{ scheme, runs: [...] }`). It has
// its OWN ways to be damaged — a non-object payload, a missing/non-array `runs`
// list, an EMPTY `runs` list (which would verify VACUOUSLY: "every run verified"
// over zero runs proves nothing), or a missing/incomplete commitment `scheme`
// (which would lean on hardcoded fallback prefixes and mask scheme drift). Both
// the CLI and the browser now gate the pack path with packEnvelopeContractError
// BEFORE verifyAuditPack() runs. Here we model each tool's full pack DECISION —
// contract-gate refusal, verifyAuditPack() throw, or verifyAuditPack() ok=false —
// and run BOTH against the same malformed pack envelopes (corruptions of the
// EXACT pack emitter shape), asserting they reach an identical accept/reject
// verdict on every one, just as the single-bundle suite above does.
describe("offline verifier drift — browser + CLI reject malformed audit-pack downloads identically", () => {
  const html = readFileSync(resolve(ARTIFACT, "public/verify-bundle.html"), "utf8");

  // Same self-contained extraction as the single-bundle suite: pull the
  // dependency-free SHA-256 block AND the bundle-verification block (which also
  // defines packEnvelopeContractError + verifyAuditPack) and evaluate them in
  // isolation — the EXACT contract gate + verifier a regulator's browser runs,
  // minus the DOM wiring.
  function extractEmbeddedVerifier(): {
    verifyAuditPack: (payload: unknown) => { ok: boolean };
    packEnvelopeContractError: (payload: unknown) => string | null;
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
      `${shaSnippet}\n${bundleSnippet}\nreturn { verifyAuditPack, packEnvelopeContractError };`,
    )() as {
      verifyAuditPack: (p: unknown) => { ok: boolean };
      packEnvelopeContractError: (p: unknown) => string | null;
    };
  }

  const htmlVerifier = extractEmbeddedVerifier();

  // The full audit-pack dispatch of EITHER tool: rejected if the pack contract
  // gate returns a reason, OR verifyAuditPack() throws, OR verifyAuditPack()
  // returns ok=false. A clean export is the only thing that yields accepted=true.
  function decide(
    contractFn: (payload: unknown) => string | null,
    verifyFn: (payload: unknown) => { ok: boolean },
    payload: unknown,
  ): { accepted: boolean; reason: string | null } {
    const reason = contractFn(payload);
    if (reason) return { accepted: false, reason };
    try {
      return { accepted: verifyFn(payload).ok, reason: null };
    } catch (e) {
      return { accepted: false, reason: e instanceof Error ? e.message : String(e) };
    }
  }
  const cliDecide = (p: unknown) => decide(nodePackEnvelopeContractError, nodeVerifyAuditPack, p);
  const htmlDecide = (p: unknown) =>
    decide(htmlVerifier.packEnvelopeContractError, htmlVerifier.verifyAuditPack, p);

  // The EXACT shape an auditor downloads for a multi-run pack (contiguous chain).
  const cleanPack = () => auditPack(buildChain(3)) as Record<string, any>;

  it("both ACCEPT a clean multi-run audit-pack export", () => {
    const pack = cleanPack();
    expect(cliDecide(pack).accepted).toBe(true);
    expect(htmlDecide(pack).accepted).toBe(true);
  });

  const malformed: Array<[string, () => unknown]> = [
    ["a non-object payload (bare JSON number)", () => 42],
    [
      "a non-array `runs` field",
      () => {
        const p = cleanPack();
        p.runs = "not-an-array";
        return p;
      },
    ],
    [
      "an EMPTY `runs` array (must not pass vacuously)",
      () => {
        const p = cleanPack();
        p.runs = [];
        return p;
      },
    ],
    [
      "a scheme-ABSENT pack (must not lean on hardcoded defaults)",
      () => {
        const p = cleanPack();
        delete p.scheme;
        return p;
      },
    ],
    [
      "an incomplete `scheme` (no chainPrefix/genesis)",
      () => {
        const p = cleanPack();
        p.scheme = { leafPrefix: p.scheme.leafPrefix, nodePrefix: p.scheme.nodePrefix };
        return p;
      },
    ],
  ];

  it.each(malformed)("both REJECT %s", (_label, make) => {
    const pack = make();
    const cli = cliDecide(pack);
    const html = htmlDecide(pack);
    // Neither tool may vacuously pass a damaged pack…
    expect(cli.accepted).toBe(false);
    expect(html.accepted).toBe(false);
    // …and crucially they must reach the SAME verdict (no browser/CLI drift).
    expect(html.accepted).toBe(cli.accepted);
  });
});

// The static verifiers (.mjs + .html) are not the only places a pack gets
// verified: the app's OWN client verifier (src/lib/bundleVerify.ts) exposes
// verifyAuditPack() too, and any in-app surface that re-verifies a downloaded
// pack must refuse the SAME damaged envelopes the static tools refuse — otherwise
// an empty or scheme-less pack the CLI rejects could pass VACUOUSLY in the app.
// bundleVerify.ts now carries an equivalent packEnvelopeContractError gate. Here
// we model the app's full pack DECISION — contract-gate refusal, verifyAuditPack()
// throw, or verifyAuditPack() ok=false — and run it against the SAME malformed
// pack envelopes as the CLI above, asserting it reaches an identical accept/reject
// verdict on every one (no app/CLI drift).
describe("offline verifier drift — in-app verifier rejects malformed audit packs identically to the static verifiers", () => {
  function decide(
    contractFn: (payload: unknown) => string | null,
    verifyFn: (payload: unknown) => { ok: boolean },
    payload: unknown,
  ): { accepted: boolean; reason: string | null } {
    const reason = contractFn(payload);
    if (reason) return { accepted: false, reason };
    try {
      return { accepted: verifyFn(payload).ok, reason: null };
    } catch (e) {
      return { accepted: false, reason: e instanceof Error ? e.message : String(e) };
    }
  }
  const cliDecide = (p: unknown) => decide(nodePackEnvelopeContractError, nodeVerifyAuditPack, p);
  const appDecide = (p: unknown) =>
    decide(tsPackEnvelopeContractError, (x) => tsVerifyAuditPack(x as never), p);

  const cleanPack = () => auditPack(buildChain(3)) as Record<string, any>;

  it("both the app and the CLI ACCEPT a clean multi-run audit-pack export", () => {
    const pack = cleanPack();
    expect(cliDecide(pack).accepted).toBe(true);
    expect(appDecide(pack).accepted).toBe(true);
  });

  const malformed: Array<[string, () => unknown]> = [
    ["a non-object payload (bare JSON number)", () => 42],
    [
      "a non-array `runs` field",
      () => {
        const p = cleanPack();
        p.runs = "not-an-array";
        return p;
      },
    ],
    [
      "an EMPTY `runs` array (must not pass vacuously)",
      () => {
        const p = cleanPack();
        p.runs = [];
        return p;
      },
    ],
    [
      "a scheme-ABSENT pack (must not lean on hardcoded defaults)",
      () => {
        const p = cleanPack();
        delete p.scheme;
        return p;
      },
    ],
    [
      "an incomplete `scheme` (no chainPrefix/genesis)",
      () => {
        const p = cleanPack();
        p.scheme = { leafPrefix: p.scheme.leafPrefix, nodePrefix: p.scheme.nodePrefix };
        return p;
      },
    ],
  ];

  it.each(malformed)("both the app and the CLI REJECT %s", (_label, make) => {
    const pack = make();
    const cli = cliDecide(pack);
    const app = appDecide(pack);
    // The in-app verifier may not vacuously pass a damaged pack…
    expect(app.accepted).toBe(false);
    expect(cli.accepted).toBe(false);
    // …and it must reach the SAME verdict as the static verifiers (no drift).
    expect(app.accepted).toBe(cli.accepted);
    // The contract gate fires identically (same reason string as the CLI gate).
    expect(tsPackEnvelopeContractError(pack)).toBe(nodePackEnvelopeContractError(pack));
  });
});

// Re-deriving the right hashes under the hood is only half the promise. The page
// a regulator actually SAVES and looks at renders its verdict through a separate
// DOM layer — render() / renderPack() and the esc() HTML-escaper. A bug there
// (a flipped ok/bad class painting "verified" green when a run failed, or an
// escaping slip that lets a bundle's text inject markup) would mislead the
// regulator while every logic-level test above stays green. So we EXTRACT and
// EXECUTE that exact render block (under jsdom), feed it the outputs of the
// already-tested verify()/verifyAuditPack(), and assert the rendered DOM shows
// the correct overall verdict + per-run/per-link status — and that esc()
// neutralizes angle-bracket content. Markers are guarded: if the render block
// moves, this throws and fails loudly rather than silently skipping.
describe("offline verifier drift — embedded HTML render() shows the right verdict on screen", () => {
  const html = readFileSync(resolve(ARTIFACT, "public/verify-bundle.html"), "utf8");

  // Pull out the bundle verifier (to PRODUCE reports) and the UI render block
  // (to RENDER them) from the same HTML, then evaluate the render block against a
  // jsdom document so render()/renderPack()/esc() run exactly as a browser runs
  // them. Returns the live document so we can assert on real DOM nodes/classes.
  function extractRenderLayer() {
    const shaStart = html.indexOf("const K = new Uint32Array([");
    const shaEndMarker =
      "const sha256hex = (str) => toHex(sha256bytes(new TextEncoder().encode(str)));";
    const shaEnd = html.indexOf(shaEndMarker);

    const bundleStartMarker = "// ── Bundle verification (mirrors src/lib/bundleVerify.ts) ──";
    const bundleStart = html.indexOf(bundleStartMarker);

    // The UI block runs from the "── UI ──" banner up to (but not including) the
    // file-input wiring, which needs #drop/#file elements we don't model here.
    const uiStartMarker = "// ── UI ──";
    const uiStart = html.indexOf(uiStartMarker);
    const uiEndMarker = "function handleFile(file) {";
    const uiEnd = html.indexOf(uiEndMarker);

    if (shaStart === -1 || shaEnd === -1) {
      throw new Error("Could not locate the embedded SHA-256 block in verify-bundle.html");
    }
    if (bundleStart === -1 || bundleStart < shaEnd) {
      throw new Error(
        "Could not locate the embedded bundle-verification block in verify-bundle.html",
      );
    }
    if (uiStart === -1 || uiEnd === -1 || uiStart < bundleStart || uiEnd < uiStart) {
      throw new Error("Could not locate the embedded UI render block in verify-bundle.html");
    }

    const shaSnippet = html.slice(shaStart, shaEnd + shaEndMarker.length);
    const bundleSnippet = html.slice(bundleStart, uiStart);
    const uiSnippet = html.slice(uiStart, uiEnd);

    const dom = new JSDOM(`<!doctype html><body><div id="result"></div></body>`);
    const { document } = dom.window;

    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    const factory = new Function(
      "document",
      `${shaSnippet}\n${bundleSnippet}\n${uiSnippet}\nreturn { esc, render, renderPack, verify, verifyAuditPack };`,
    );
    const api = factory(document) as {
      esc: (s: unknown) => string;
      render: (report: unknown) => void;
      renderPack: (report: unknown) => void;
      verify: (payload: unknown) => { ok: boolean; checks: Array<{ ok: boolean }>; bundle: unknown };
      verifyAuditPack: (payload: unknown) => {
        ok: boolean;
        contiguous: boolean;
        runReports: Array<{ ok: boolean }>;
        linkChecks: Array<{ ok: boolean }>;
      };
    };
    return { ...api, document };
  }

  const { esc, render, renderPack, verify, verifyAuditPack, document } = extractRenderLayer();
  const result = () => document.getElementById("result")!;
  const verdictEl = () => result().querySelector(".verdict")!;
  const marks = () => Array.from(result().querySelectorAll(".mark"));

  it("render() paints a passing single bundle GREEN with every check ✓", () => {
    const report = verify({ bundle: buildBundle(source(), null) });
    expect(report.ok).toBe(true);
    render(report);

    expect(verdictEl().classList.contains("ok")).toBe(true);
    expect(verdictEl().classList.contains("bad")).toBe(false);
    expect(verdictEl().textContent).toContain("Bundle verified offline");
    // Every per-check mark reflects a pass — none painted as a failure.
    expect(marks().length).toBeGreaterThan(0);
    expect(marks().every((m) => m.classList.contains("ok"))).toBe(true);
    expect(marks().some((m) => m.classList.contains("bad"))).toBe(false);
  });

  it("render() paints a tampered bundle RED and marks the broken check ✗", () => {
    const b = buildBundle(source(), null);
    const tampered = structuredClone(b);
    const idx = tampered.leaves.findIndex((l) => l.disclosable);
    tampered.leaves[idx].value += "X";
    const report = verify({ bundle: tampered });
    expect(report.ok).toBe(false);
    render(report);

    expect(verdictEl().classList.contains("bad")).toBe(true);
    expect(verdictEl().classList.contains("ok")).toBe(false);
    expect(verdictEl().textContent).toContain("Verification failed");
    // At least one check is shown as failed (not silently swallowed).
    expect(marks().some((m) => m.classList.contains("bad"))).toBe(true);
  });

  it("renderPack() paints a clean multi-run pack GREEN with all runs + links ✓", () => {
    const report = verifyAuditPack(auditPack(buildChain(4)));
    expect(report.ok).toBe(true);
    renderPack(report);

    expect(verdictEl().classList.contains("ok")).toBe(true);
    expect(verdictEl().textContent).toContain("Audit pack verified offline");
    expect(result().textContent).toContain("contiguous");
    expect(result().textContent).not.toContain("NOT contiguous");
    // Both the per-run rows AND the chain-walk rows are all green.
    expect(marks().length).toBeGreaterThan(0);
    expect(marks().every((m) => m.classList.contains("ok"))).toBe(true);
  });

  it("renderPack() paints a tampered run RED while leaving the chain walk contiguous", () => {
    const pack = auditPack(buildChain(3));
    const idx = pack.runs[1].bundle.leaves.findIndex((l) => l.disclosable);
    pack.runs[1].bundle.leaves[idx].value += "X";
    const report = verifyAuditPack(pack);
    expect(report.ok).toBe(false);
    renderPack(report);

    expect(verdictEl().classList.contains("bad")).toBe(true);
    expect(verdictEl().textContent).toContain("Audit pack verification failed");
    // The chain is still contiguous — only a bundle was corrupted.
    expect(result().textContent).toContain("contiguous");
    expect(result().textContent).not.toContain("NOT contiguous");
    // Exactly the per-run rows show a failure; the tampered run is one of them.
    const runRows = Array.from(result().querySelectorAll(".panel"))
      .find((p) => p.textContent?.includes("Per-run bundles"))!;
    expect(runRows.querySelectorAll(".mark.bad").length).toBe(1);
  });

  it("renderPack() flags broken contiguity RED with a failing chain-walk link", () => {
    const chain = buildChain(4);
    const broken = [chain[0], chain[2], chain[3]];
    const report = verifyAuditPack(auditPack(broken));
    expect(report.ok).toBe(false);
    expect(report.contiguous).toBe(false);
    renderPack(report);

    expect(verdictEl().classList.contains("bad")).toBe(true);
    expect(result().textContent).toContain("NOT contiguous");
    // The chain-walk panel surfaces at least one failing link.
    const chainPanel = Array.from(result().querySelectorAll(".panel"))
      .find((p) => p.textContent?.includes("Chain walk"))!;
    expect(chainPanel.querySelectorAll(".mark.bad").length).toBeGreaterThan(0);
  });

  it("esc() neutralizes angle-bracket content and render() never injects raw markup", () => {
    // esc() itself: angle brackets and ampersands become entities.
    expect(esc("<script>alert(1)</script>")).toBe(
      "&lt;script&gt;alert(1)&lt;/script&gt;",
    );
    expect(esc("a & b < c > d")).toBe("a &amp; b &lt; c &gt; d");

    // And end-to-end: a report carrying angle-bracket text must render as inert
    // text, not as live DOM. If esc() were bypassed, an <img onerror> would
    // become a real element and this <img> query would find it.
    render({
      ok: false,
      checks: [
        { label: "Leaf <x>", ok: false, detail: "<img src=x onerror=boom>" },
      ],
      bundle: { root: "<b>r</b>", prevRoot: null, chainedHead: "h", leaves: [] },
    });
    expect(result().querySelector("img")).toBeNull();
    expect(result().innerHTML).toContain("&lt;img src=x onerror=boom&gt;");
    expect(result().textContent).toContain("<img src=x onerror=boom>");
  });
});

// The render/verify layers above all assume a parsed payload already exists. But
// the very first thing a regulator does is DROP A FILE — and that file might be
// truncated, corrupt, wrong-shape JSON, or unreadable. That intake path lives in
// handleFile() (FileReader → JSON.parse → route to renderPack vs render) and
// showError() (the panel shown on parse/read failure). A bug here is the worst
// kind: a corrupt file that paints a silent green verdict, a blank page, or an
// error string that injects markup. None of that is exercised by the logic/render
// tests above. So we EXTRACT and EXECUTE the real handleFile()/showError() block
// under jsdom — feeding it known text through a stubbed FileReader — and assert
// that malformed JSON shows a visible, escaped error panel (never a pass), that
// an audit pack routes to renderPack while a bare bundle routes to render, and
// that an unreadable file surfaces a read error. Markers are guarded: if the
// intake block moves, this throws and fails loudly rather than silently skipping.
describe("offline verifier drift — embedded HTML handleFile() handles a bad file gracefully", () => {
  const html = readFileSync(resolve(ARTIFACT, "public/verify-bundle.html"), "utf8");

  // A minimal stand-in for the browser's FileReader. handleFile() assigns
  // onload/onerror BEFORE calling readAsText(), so we can drive them
  // synchronously. A file shaped { text } feeds reader.result (success); a file
  // shaped { fail: true } triggers onerror (an unreadable file).
  class StubFileReader {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    result: string | null = null;
    readAsText(file: { text?: string; fail?: boolean }) {
      if (file && file.fail) {
        this.onerror?.();
        return;
      }
      this.result = file && file.text !== undefined ? file.text : String(file);
      this.onload?.();
    }
  }

  // Pull the SHA-256 block, the bundle-verification block, and the WHOLE UI block
  // (which defines esc/render/renderPack/showError AND handleFile) up to — but not
  // including — the DOM event wiring (which needs #drop/#file we don't model).
  // Evaluate it against a jsdom document + the stub FileReader so handleFile()
  // and showError() run exactly as a regulator's browser runs them.
  function extractIntakeLayer() {
    const shaStart = html.indexOf("const K = new Uint32Array([");
    const shaEndMarker =
      "const sha256hex = (str) => toHex(sha256bytes(new TextEncoder().encode(str)));";
    const shaEnd = html.indexOf(shaEndMarker);

    const bundleStartMarker = "// ── Bundle verification (mirrors src/lib/bundleVerify.ts) ──";
    const bundleStart = html.indexOf(bundleStartMarker);

    const uiStartMarker = "// ── UI ──";
    const uiStart = html.indexOf(uiStartMarker);

    // The intake functions we must exercise — guard each independently so a moved
    // block fails loudly here instead of silently dropping coverage.
    const showErrorMarker = "function showError(msg) {";
    const handleFileMarker = "function handleFile(file) {";
    const showErrorAt = html.indexOf(showErrorMarker);
    const handleFileAt = html.indexOf(handleFileMarker);

    // The UI block runs up to the DOM event wiring, which references #drop/#file.
    const wiringMarker = 'const drop = document.getElementById("drop");';
    const wiringStart = html.indexOf(wiringMarker);

    if (shaStart === -1 || shaEnd === -1) {
      throw new Error("Could not locate the embedded SHA-256 block in verify-bundle.html");
    }
    if (bundleStart === -1 || bundleStart < shaEnd) {
      throw new Error(
        "Could not locate the embedded bundle-verification block in verify-bundle.html",
      );
    }
    if (uiStart === -1 || uiStart < bundleStart) {
      throw new Error("Could not locate the embedded UI block in verify-bundle.html");
    }
    if (showErrorAt === -1 || handleFileAt === -1) {
      throw new Error(
        "Could not locate handleFile()/showError() in verify-bundle.html — the intake block moved.",
      );
    }
    if (wiringStart === -1 || wiringStart < handleFileAt || handleFileAt < uiStart) {
      throw new Error("Could not locate the file-intake wiring boundary in verify-bundle.html");
    }

    const shaSnippet = html.slice(shaStart, shaEnd + shaEndMarker.length);
    const bundleSnippet = html.slice(bundleStart, uiStart);
    // From "── UI ──" up to (not including) the DOM wiring: esc/render/renderPack/
    // showError + handleFile, but not the #drop/#file addEventListener calls.
    const uiSnippet = html.slice(uiStart, wiringStart);

    const dom = new JSDOM(`<!doctype html><body><div id="result"></div></body>`);
    const { document } = dom.window;

    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    const factory = new Function(
      "document",
      "FileReader",
      `${shaSnippet}\n${bundleSnippet}\n${uiSnippet}\nreturn { esc, showError, handleFile };`,
    );
    const api = factory(document, StubFileReader) as {
      esc: (s: unknown) => string;
      showError: (msg: unknown) => void;
      handleFile: (file: { text?: string; fail?: boolean }) => void;
    };
    return { ...api, document };
  }

  const { esc, showError, handleFile, document } = extractIntakeLayer();
  const result = () => document.getElementById("result")!;

  it("malformed JSON shows a visible error panel — never a silent pass", () => {
    handleFile({ text: "{ not valid json" });

    const errPanel = result().querySelector(".panel.err");
    expect(errPanel).not.toBeNull();
    expect(errPanel!.textContent).toContain("⚠");
    // It must NOT look like a verified bundle/pack.
    expect(result().querySelector(".verdict.ok")).toBeNull();
    expect(result().textContent).not.toContain("verified offline");
  });

  it("an audit-pack payload routes to renderPack() output", () => {
    handleFile({ text: JSON.stringify(auditPack(buildChain(3))) });

    expect(result().textContent).toContain("Audit pack verified offline");
    expect(result().textContent).toContain("Chain walk");
    // Single-bundle render() wording must NOT appear.
    expect(result().textContent).not.toContain("Bundle verified offline");
    expect(result().querySelector(".verdict.ok")).not.toBeNull();
  });

  it("a single-bundle export envelope routes to render() output", () => {
    handleFile({
      text: JSON.stringify(buildBundleExport(buildBundle(source(), null) as never, "1".repeat(32))),
    });

    expect(result().textContent).toContain("Bundle verified offline");
    // Multi-run renderPack() wording must NOT appear.
    expect(result().textContent).not.toContain("Audit pack verified offline");
    expect(result().textContent).not.toContain("Chain walk");
    expect(result().querySelector(".verdict.ok")).not.toBeNull();
  });

  it("a BARE bundle (no { scheme, bundle } wrapper) routes to render() — not refused at the contract gate", () => {
    // Exactly the file that verifies in the in-app panel: a raw VerifiableBundle
    // with no export wrapper. The intake must short-circuit to verify() via
    // isBareBundle, NOT refuse it with the single-envelope contract gate's
    // "missing the `bundle` object" error.
    handleFile({ text: JSON.stringify(buildBundle(source(), null)) });

    expect(result().textContent).toContain("Bundle verified offline");
    expect(result().querySelector(".verdict.ok")).not.toBeNull();
    // It must NOT be refused, and must NOT be treated as a multi-run pack.
    expect(result().querySelector(".panel.err")).toBeNull();
    expect(result().textContent).not.toContain("missing the `bundle` object");
    expect(result().textContent).not.toContain("Audit pack verified offline");
  });

  it("an unreadable file (FileReader error) surfaces a read error, not a pass", () => {
    handleFile({ fail: true });

    const errPanel = result().querySelector(".panel.err");
    expect(errPanel).not.toBeNull();
    expect(errPanel!.textContent).toContain("Could not read this file.");
    expect(result().querySelector(".verdict.ok")).toBeNull();
  });

  it("showError() escapes angle-bracket content — no markup injection", () => {
    showError("<img src=x onerror=boom> bad file");

    // The error text is rendered inert: no live <img> element is created.
    expect(result().querySelector("img")).toBeNull();
    expect(result().innerHTML).toContain("&lt;img src=x onerror=boom&gt;");
    expect(result().textContent).toContain("<img src=x onerror=boom>");
    // esc() itself collapses angle brackets + ampersands to entities.
    expect(esc("<a> & <b>")).toBe("&lt;a&gt; &amp; &lt;b&gt;");
  });
});

// Every layer above assumes handleFile() is *already called*. But the only thing
// that actually calls it is the DOM event wiring at the very bottom of the script:
// the #file `change` listener and the #drop dragenter/dragover/dragleave/drop
// handlers. That wiring is the bridge from a regulator's real gesture (pick a
// file, drag a file onto the box) to all the tested logic above. A bug there —
// the wrong event name, the file never pulled from dataTransfer, a listener that
// was never attached, the `.over` highlight stuck on or never applied — would
// mean a dropped/picked file silently does NOTHING, while every test above stays
// green. So we EXTRACT and EXECUTE the real wiring block under jsdom (with live
// #drop/#file elements and the stub FileReader), dispatch a real `change` event
// on the input and a real `drop` event carrying a dataTransfer payload, and
// assert both gestures route through handleFile() to a rendered verdict in
// #result — and that the drag hover toggles the `.over` class on and off.
// Markers are guarded: if the wiring block moves, this throws and fails loudly
// rather than silently skipping.
describe("offline verifier drift — embedded HTML DOM wiring routes real gestures to handleFile()", () => {
  const html = readFileSync(resolve(ARTIFACT, "public/verify-bundle.html"), "utf8");

  // Same stub as the intake suite: handleFile() assigns onload/onerror BEFORE
  // readAsText(), so we drive them synchronously. A file shaped { text } feeds
  // reader.result (success); { fail: true } triggers onerror.
  class StubFileReader {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    result: string | null = null;
    readAsText(file: { text?: string; fail?: boolean }) {
      if (file && file.fail) {
        this.onerror?.();
        return;
      }
      this.result = file && file.text !== undefined ? file.text : String(file);
      this.onload?.();
    }
  }

  // Pull the SHA-256 block, the bundle-verification block, the UI block (esc/
  // render/renderPack/showError/handleFile) AND the DOM event-wiring block that
  // follows it, then evaluate the whole thing against a jsdom document that
  // actually contains #drop/#file/#result + the stub FileReader. Running the
  // wiring for real attaches the listeners exactly as a regulator's browser does.
  function extractWiringLayer() {
    const shaStart = html.indexOf("const K = new Uint32Array([");
    const shaEndMarker =
      "const sha256hex = (str) => toHex(sha256bytes(new TextEncoder().encode(str)));";
    const shaEnd = html.indexOf(shaEndMarker);

    const bundleStartMarker = "// ── Bundle verification (mirrors src/lib/bundleVerify.ts) ──";
    const bundleStart = html.indexOf(bundleStartMarker);

    const uiStartMarker = "// ── UI ──";
    const uiStart = html.indexOf(uiStartMarker);

    // The wiring block we MUST exercise begins at the #drop lookup and runs to the
    // closing </script>. Guard each boundary independently so a moved block fails
    // loudly here instead of silently dropping coverage.
    const wiringMarker = 'const drop = document.getElementById("drop");';
    const wiringStart = html.indexOf(wiringMarker);
    const scriptEnd = html.indexOf("</script>", wiringStart);

    if (shaStart === -1 || shaEnd === -1) {
      throw new Error("Could not locate the embedded SHA-256 block in verify-bundle.html");
    }
    if (bundleStart === -1 || bundleStart < shaEnd) {
      throw new Error(
        "Could not locate the embedded bundle-verification block in verify-bundle.html",
      );
    }
    if (uiStart === -1 || uiStart < bundleStart) {
      throw new Error("Could not locate the embedded UI block in verify-bundle.html");
    }
    if (wiringStart === -1 || wiringStart < uiStart) {
      throw new Error(
        "Could not locate the DOM event-wiring block in verify-bundle.html — the wiring moved.",
      );
    }
    if (scriptEnd === -1 || scriptEnd < wiringStart) {
      throw new Error("Could not locate the closing </script> after the wiring block.");
    }

    // Sanity-check the wiring actually wires the gestures this test depends on —
    // if any of these strings vanish, the test would be asserting against dead
    // wiring, so fail loudly instead.
    const wiringSrc = html.slice(wiringStart, scriptEnd);
    for (const needle of [
      'fileInput.addEventListener("change"',
      '"dragenter", "dragover"',
      '"dragleave", "drop"',
      'drop.addEventListener("drop"',
      "e.dataTransfer",
    ]) {
      if (!wiringSrc.includes(needle)) {
        throw new Error(`DOM wiring no longer contains expected gesture wiring: ${needle}`);
      }
    }

    const shaSnippet = html.slice(shaStart, shaEnd + shaEndMarker.length);
    const bundleSnippet = html.slice(bundleStart, uiStart);
    // From "── UI ──" through the end of the wiring: esc/render/renderPack/
    // showError/handleFile AND the #drop/#file addEventListener calls.
    const uiPlusWiring = html.slice(uiStart, scriptEnd);

    const dom = new JSDOM(
      `<!doctype html><body><div id="drop"></div><input id="file" type="file"/><div id="result"></div></body>`,
    );
    const { document } = dom.window;

    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    const factory = new Function(
      "document",
      "FileReader",
      `${shaSnippet}\n${bundleSnippet}\n${uiPlusWiring}`,
    );
    // Running the factory ATTACHES the listeners to the live #drop/#file nodes.
    factory(document, StubFileReader);
    return { dom, document };
  }

  const { dom, document } = extractWiringLayer();
  const result = () => document.getElementById("result")!;
  const fileInput = () => document.getElementById("file") as HTMLInputElement;
  const dropEl = () => document.getElementById("drop")!;

  // jsdom won't let us populate a real FileList, so override the input's `files`
  // getter with our stub-file array; the change listener reads e.target.files[0].
  function setInputFiles(files: Array<{ text?: string; fail?: boolean }>) {
    Object.defineProperty(fileInput(), "files", { value: files, configurable: true });
  }

  // Build a real drop event carrying a dataTransfer payload (the drop handler
  // reads e.dataTransfer?.files?.[0]).
  function dropEvent(files: Array<{ text?: string; fail?: boolean }>) {
    const ev = new dom.window.Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(ev, "dataTransfer", { value: { files }, configurable: true });
    return ev;
  }

  it("a real `change` event on #file routes the picked file to handleFile() → rendered verdict", () => {
    setInputFiles([
      { text: JSON.stringify(buildBundleExport(buildBundle(source(), null) as never, "1".repeat(32))) },
    ]);
    fileInput().dispatchEvent(new dom.window.Event("change", { bubbles: true }));

    // The picked file flowed through handleFile() → render() into #result.
    expect(result().textContent).toContain("Bundle verified offline");
    expect(result().querySelector(".verdict.ok")).not.toBeNull();
  });

  it("a real `drop` event with a dataTransfer file routes to handleFile() → rendered verdict", () => {
    dropEl().dispatchEvent(dropEvent([{ text: JSON.stringify(auditPack(buildChain(3))) }]));

    // The dropped file flowed through handleFile() → renderPack() into #result.
    expect(result().textContent).toContain("Audit pack verified offline");
    expect(result().querySelector(".verdict.ok")).not.toBeNull();
  });

  it("a dropped malformed file still routes to handleFile() and shows a visible error — never silent", () => {
    dropEl().dispatchEvent(dropEvent([{ text: "{ not valid json" }]));

    const errPanel = result().querySelector(".panel.err");
    expect(errPanel).not.toBeNull();
    expect(errPanel!.textContent).toContain("⚠");
    expect(result().querySelector(".verdict.ok")).toBeNull();
  });

  it("a `drop` with no dataTransfer file is a no-op (no crash, no false verdict)", () => {
    // Render a known-good state first, then drop nothing: handleFile must NOT run,
    // so the prior verdict is untouched and nothing throws.
    setInputFiles([
      { text: JSON.stringify(buildBundleExport(buildBundle(source(), null) as never, "1".repeat(32))) },
    ]);
    fileInput().dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    const before = result().innerHTML;

    const ev = new dom.window.Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(ev, "dataTransfer", { value: { files: [] }, configurable: true });
    expect(() => dropEl().dispatchEvent(ev)).not.toThrow();
    expect(result().innerHTML).toBe(before);
  });

  it("dragenter / dragover add the `.over` highlight; dragleave / drop remove it", () => {
    expect(dropEl().classList.contains("over")).toBe(false);

    dropEl().dispatchEvent(new dom.window.Event("dragenter", { bubbles: true, cancelable: true }));
    expect(dropEl().classList.contains("over")).toBe(true);

    dropEl().dispatchEvent(new dom.window.Event("dragleave", { bubbles: true, cancelable: true }));
    expect(dropEl().classList.contains("over")).toBe(false);

    dropEl().dispatchEvent(new dom.window.Event("dragover", { bubbles: true, cancelable: true }));
    expect(dropEl().classList.contains("over")).toBe(true);

    // A real drop also clears the highlight (it's in the dragleave/drop group).
    dropEl().dispatchEvent(
      dropEvent([
        { text: JSON.stringify(buildBundleExport(buildBundle(source(), null) as never, "1".repeat(32))) },
      ]),
    );
    expect(dropEl().classList.contains("over")).toBe(false);
  });
});

// ─── Generation guard: the inlined detector matches its single canonical source ──
//
// The file-intake detectors (isAuditPack / isBareBundle / singleEnvelopeContractError
// / packEnvelopeContractError) are authored ONCE in
// verified-legal-ai/src/lib/bundleIntake.shared.js. The in-app lib imports that
// module; the two standalone verifiers can't import at runtime (they must stay
// self-contained offline files), so the codegen step INLINES the canonical block
// into them. This guard re-runs the EXACT render transform the generator uses and
// asserts the committed HTML + CLI carry a byte-identical copy — so a hand-edit of
// either inlined copy, or a forgotten `gen:verifier-assets` after editing the
// canonical, fails loudly instead of letting the three drift apart.
describe("offline verifier drift — inlined file-intake detector matches its canonical source", () => {
  const canonical = readCanonicalBlock();

  it("the canonical block defines all four file-intake detectors and carries no module syntax", () => {
    for (const name of [
      "function isAuditPack",
      "function isBareBundle",
      "function singleEnvelopeContractError",
      "function packEnvelopeContractError",
    ]) {
      expect(canonical).toContain(name);
    }
    // The block is inlined verbatim into zero-dependency files, so no line may be
    // an import/export module statement (the words may still appear in comments).
    const moduleStmt = canonical
      .split("\n")
      .find((line) => /^\s*(export|import)\b/.test(line));
    expect(moduleStmt).toBeUndefined();
  });

  it("verify-bundle.html carries a byte-identical inlined copy of the canonical block", () => {
    const html = readFileSync(resolve(ARTIFACT, "public/verify-bundle.html"), "utf8");
    expect(extractGeneratedRegion(html, HTML_INDENT)).toBe(renderHtmlBlock(canonical));
  });

  it("verify-bundle.mjs carries a byte-identical inlined copy of the canonical block", () => {
    const mjs = readFileSync(resolve(ARTIFACT, "scripts/verify-bundle.mjs"), "utf8");
    expect(extractGeneratedRegion(mjs, "")).toBe(renderMjsBlock(canonical));
  });
});
