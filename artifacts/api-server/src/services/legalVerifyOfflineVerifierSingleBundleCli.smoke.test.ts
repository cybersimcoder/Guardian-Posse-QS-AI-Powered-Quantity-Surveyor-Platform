// ─── Smoke guard: the offline verifier CLI passes a REAL single-bundle export ─
//
// The audit pack's howToVerify text (and the single-run "Download bundle" export)
// tell auditors to re-verify offline two ways:
//   • open verify-bundle.html in a browser, OR
//   • run: node scripts/verify-bundle.mjs <this-file>
//
// The sibling CLI suite (legalVerifyOfflineVerifierCli.smoke.test.ts) spawns the
// CLI against a REAL multi-run AUDIT PACK. But the CLI also accepts the OTHER
// shape the app emits — the SINGLE compliance-bundle export envelope a user
// downloads for one run (buildBundleExport in src/lib/bundleExport.ts, i.e.
// `{ scheme, bundle, … }`). Nothing spawns the actual `node …mjs <file>` process
// against that single-bundle envelope. The drift suite imports the verify
// functions directly (skipping main(): argv parsing, JSON.parse-from-disk, the
// single-vs-pack dispatch, and the exit codes), and the page smoke suite covers
// only the browser. So an auditor who exports ONE run and follows the documented
// command exercises a code path no test guards: if the single-bundle branch of
// main()/the dispatch, the scheme block the export emits, or the genesis-run
// chain rule drift, the auditor gets a false result while every other test stays
// green.
//
// This suite builds the EXACT single-run download envelope via the SHARED
// emitter (buildBundleExport over a real server-built bundle), writes it to a
// temp file, and spawns `node scripts/verify-bundle.mjs <file>` as a real
// process — asserting a clean PASS (exit 0), and that a tampered leaf value and
// an altered Merkle root each REJECT (exit 1) so the pass can't be vacuously
// green.

import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, resolve, join } from "node:path";

import {
  buildBundle,
  type BundleSource,
  type VerifiableBundle,
} from "./legalVerifyBundle.js";

// The auditor-facing single-run download envelope is assembled by the SAME
// emitter the browser "Download bundle" button uses. Importing it means this
// test exercises the EXACT shape the app ships — scheme block, format tag, and
// the bundle wrapper all come from product code, so any prefix rename, scheme
// field change, or chain-rule drift on EITHER side flips this test red.
import {
  buildBundleExport,
  type BundleExport,
} from "../../../verified-legal-ai/src/lib/bundleExport.ts";

const here = dirname(fileURLToPath(import.meta.url));
// The auditor-facing CLI lives in the verified-legal-ai artifact, referenced by
// the export's howToVerify text as `node scripts/verify-bundle.mjs <file>`.
const SCRIPT_PATH = resolve(here, "../../../verified-legal-ai/scripts/verify-bundle.mjs");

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

// Build the real single-run download envelope: a server-built bundle (genesis
// run, so prevRoot is null) wrapped by the EXACT emitter the "Download bundle"
// button calls. This is the `{ format, scheme, bundle, … }` shape the app
// writes to disk — not a bare bundle — so a green result genuinely exercises the
// emitter↔verifier scheme contract for the single-bundle dispatch path.
function serverEmittedBundleExport(): BundleExport {
  const bundle = buildBundle(source(), null);
  return buildBundleExport(bundle as unknown as VerifiableBundle, "1".repeat(32));
}

// Run the CLI verifier EXACTLY as the howToVerify instruction tells an auditor
// to: write the payload to disk and invoke `node scripts/verify-bundle.mjs
// <file>` as a real child process. Returns the exit status and combined output
// so each test can assert on the documented contract (exit 0 = verified,
// 1 = verification failed, 2 = usage/parse error).
function runCli(payload: unknown): { status: number; stdout: string; stderr: string } {
  return runCliRaw(JSON.stringify(payload));
}

// Same as runCli but writes RAW bytes to disk (not JSON.stringify'd) so a test can
// hand the CLI a non-JSON / truncated file and assert the parse-error exit code.
function runCliRaw(contents: string): { status: number; stdout: string; stderr: string } {
  const dir = mkdtempSync(join(tmpdir(), "verify-single-bundle-cli-"));
  const file = join(dir, "bundle.json");
  try {
    writeFileSync(file, contents, "utf8");
    const proc = spawnSync(process.execPath, [SCRIPT_PATH, file], {
      encoding: "utf8",
    });
    if (proc.error) throw proc.error;
    return {
      // spawnSync reports a null status only when the process was signalled;
      // coerce to a sentinel so a crash never masquerades as a clean exit 0.
      status: proc.status ?? -1,
      stdout: proc.stdout ?? "",
      stderr: proc.stderr ?? "",
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("offline verifier CLI — round-trips a REAL single-bundle download export", () => {
  it("PASSES (exit 0) for the exact single-run download envelope", () => {
    const env = serverEmittedBundleExport();

    // Sanity: this is the real single-bundle export envelope, not a bare bundle
    // and not an audit pack — so a green result below genuinely exercises the
    // single-bundle dispatch + scheme contract, not the pack path.
    expect(env.format).toBe("verified-legal-ai/compliance-bundle");
    expect(env.scheme.leafPrefix).toBe("VCB-LEAF-v1\u0000");
    expect(env.scheme.nodePrefix).toBe("VCB-NODE-v1\u0000");
    expect(env.scheme.chainPrefix).toBe("VCB-CHAIN-v1\u0000");
    expect(env.scheme.genesis).toBe("GENESIS");
    expect((env as { runs?: unknown }).runs).toBeUndefined();

    const { status, stdout } = runCli(env);

    expect(status).toBe(0);
    // The single-bundle (not audit-pack) success banner.
    expect(stdout).toContain("Bundle verified offline");
    expect(stdout).toContain("offline compliance bundle check");
    expect(stdout).not.toContain("AUDIT PACK");
    expect(stdout).not.toContain("✗");
  });
});

describe("offline verifier CLI — accepts a BARE bundle (no { scheme, bundle } wrapper)", () => {
  // The exact file that verifies in the in-app panel: a raw VerifiableBundle with
  // NO export wrapper. The in-app intake short-circuits to verify() via
  // isBareBundle ahead of the single-envelope contract gate; the CLI now does the
  // same. Without that branch, main() routed a bare bundle into
  // singleEnvelopeContractError, which refuses it for "missing the `bundle`
  // object" — so the same file verified in the app but was rejected at the CLI.

  it("PASSES (exit 0) for a bare bundle, matching the in-app panel", () => {
    // A bare GENESIS bundle — the VerifiableBundle on its own, no wrapper.
    const bare = buildBundle(source(), null);

    // Sanity: this really is a bare bundle (root/leaves at top level), not the
    // wrapped export envelope and not an audit pack.
    expect((bare as { scheme?: unknown }).scheme).toBeUndefined();
    expect((bare as { bundle?: unknown }).bundle).toBeUndefined();
    expect((bare as { runs?: unknown }).runs).toBeUndefined();
    expect(typeof bare.root).toBe("string");
    expect(Array.isArray(bare.leaves)).toBe(true);

    const { status, stdout, stderr } = runCli(bare);

    expect(status).toBe(0);
    expect(stdout).toContain("Bundle verified offline");
    expect(stdout).toContain("offline compliance bundle check");
    expect(stdout).not.toContain("AUDIT PACK");
    // It must NOT be refused at the contract gate.
    expect(stderr).not.toContain("missing the `bundle` object");
    expect(stdout).not.toContain("✗");
  });

  it("REJECTS (exit 1) a tampered bare bundle — the pass is not vacuous", () => {
    const bare = buildBundle(source(), null);
    const outputLeaf = bare.leaves.find((l) => l.label === "output")!;
    outputLeaf.value = "f".repeat(64);

    const { status, stdout } = runCli(bare);

    expect(status).toBe(1);
    expect(stdout).toContain("Verification FAILED");
    expect(stdout).not.toContain("Bundle verified offline");
    expect(stdout).toContain("Leaf hashes recompute");
  });
});

describe("offline verifier CLI — REJECTS a tampered single-bundle export", () => {
  it("REJECTS (exit 1) the moment a leaf value is tampered", () => {
    // Guards the PASS above against being vacuously green: take the SAME export
    // envelope and corrupt one leaf value. Its stored leafHash no longer
    // recomputes → the bundle fails → exit 1.
    const env = serverEmittedBundleExport();
    const outputLeaf = env.bundle.leaves.find((l) => l.label === "output")!;
    outputLeaf.value = "f".repeat(64);

    const { status, stdout } = runCli(env);

    expect(status).toBe(1);
    expect(stdout).toContain("Verification FAILED");
    expect(stdout).not.toContain("Bundle verified offline");
    // The specific failing check is surfaced, not hidden.
    expect(stdout).toContain("Leaf hashes recompute");
  });

  it("REJECTS (exit 1) when the published Merkle root is altered", () => {
    // A different angle on vacuous-green: leaf values are untouched (their hashes
    // still recompute), but the published root is swapped. The Merkle rebuild no
    // longer equals the published root → exit 1.
    const env = serverEmittedBundleExport();
    env.bundle.root = "0".repeat(64);

    const { status, stdout } = runCli(env);

    expect(status).toBe(1);
    expect(stdout).toContain("Verification FAILED");
    expect(stdout).not.toContain("Bundle verified offline");
    // The rebuilt-root mismatch is the surfaced cause.
    expect(stdout).toContain("Merkle root rebuilds");
  });
});

describe("offline verifier CLI — REJECTS a structurally MALFORMED single-bundle download", () => {
  // The two suites above prove the CLI passes a clean export and rejects content
  // tampering (exit 1). But a real download can also arrive structurally broken —
  // truncated to non-JSON, stripped of its scheme/chain fields, or carrying an
  // empty leaf set. The contract for those cases:
  //   exit 2 = parse/usage error (the file is unfit to even verify)
  //   exit 1 = verification failed (the file is well-formed but does not re-derive)
  // Each case must surface a CLEAR reason on stderr, never silently pass.

  it("exit 2 (parse error) when the file is not JSON at all", () => {
    const { status, stdout, stderr } = runCliRaw("this is not json {");

    expect(status).toBe(2);
    expect(stdout).not.toContain("Bundle verified offline");
    expect(stderr).toContain("Could not read/parse");
  });

  it("exit 2 (usage error) when the payload is a non-object (a bare JSON number)", () => {
    // JSON.parse succeeds, but `42` is not an envelope. It must be rejected with a
    // clear reason, not crash with a TypeError or limp through verify().
    const { status, stdout, stderr } = runCliRaw("42");

    expect(status).toBe(2);
    expect(stdout).not.toContain("Bundle verified offline");
    expect(stderr).toContain("Not a recognizable single-bundle download");
  });

  it("exit 2 (usage error) when the `bundle` object is missing", () => {
    // A scheme block but no bundle to verify against → nothing to verify.
    const env = serverEmittedBundleExport() as Partial<BundleExport>;
    delete env.bundle;

    const { status, stdout, stderr } = runCli(env);

    expect(status).toBe(2);
    expect(stdout).not.toContain("Bundle verified offline");
    expect(stderr).toContain("missing the `bundle` object");
  });

  it("exit 2 — a scheme-ABSENT download does NOT silently pass on hardcoded defaults", () => {
    // The crux of this task: take the EXACT clean export (which would pass), then
    // delete its commitment `scheme` block. For a genesis run the verifier's
    // hardcoded chainPrefix/genesis fallback HAPPEN to match today, so verify()
    // alone would still return ok=true — masking any future scheme drift. The CLI
    // must refuse to verify a scheme-less download rather than lean on defaults.
    const env = serverEmittedBundleExport() as Partial<BundleExport>;
    delete env.scheme;

    const { status, stdout, stderr } = runCli(env);

    expect(status).toBe(2);
    // It must NOT report a (vacuous) pass.
    expect(stdout).not.toContain("Bundle verified offline");
    // The surfaced reason names the missing scheme and the masking risk.
    expect(stderr).toContain("missing its commitment `scheme` block");
  });

  it("exit 2 when the `scheme` block is present but incomplete (no chainPrefix/genesis)", () => {
    const env = serverEmittedBundleExport();
    // Keep the leaf/node prefixes but drop the chain fields the chain check needs.
    (env.scheme as Record<string, unknown>) = {
      leafPrefix: env.scheme.leafPrefix,
      nodePrefix: env.scheme.nodePrefix,
    };

    const { status, stdout, stderr } = runCli(env);

    expect(status).toBe(2);
    expect(stdout).not.toContain("Bundle verified offline");
    expect(stderr).toContain("incomplete");
  });

  it("exit 2 when the bundle carries an EMPTY leaves array", () => {
    // A real bundle always has leaves. An empty set would make the Merkle root the
    // sentinel EMPTY hash — a shape that must never be treated as a valid bundle.
    const env = serverEmittedBundleExport();
    env.bundle.leaves = [];

    const { status, stdout, stderr } = runCli(env);

    expect(status).toBe(2);
    expect(stdout).not.toContain("Bundle verified offline");
    expect(stderr).toContain("no leaves");
  });

  it("exit 1 (verification failed) when chainedHead is missing — the chain check is surfaced", () => {
    // A well-formed envelope (valid scheme + bundle) whose chain head was stripped.
    // This is NOT a structural defect — it reaches verify() and fails the chain
    // re-derivation, so it is a verification failure (exit 1), surfaced clearly.
    const env = serverEmittedBundleExport() as { bundle: Record<string, unknown> } & BundleExport;
    delete env.bundle.chainedHead;

    const { status, stdout } = runCli(env);

    expect(status).toBe(1);
    expect(stdout).toContain("Verification FAILED");
    expect(stdout).not.toContain("Bundle verified offline");
    expect(stdout).toContain("Chained head re-derives");
  });
});
