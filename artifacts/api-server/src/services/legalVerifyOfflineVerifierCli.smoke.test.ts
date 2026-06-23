// ─── Smoke guard: the offline verifier CLI script passes a REAL server pack ───
//
// The audit pack's howToVerify text tells auditors two ways to re-verify offline:
//   • open public/verify-bundle.html in a browser, OR
//   • run: node scripts/verify-bundle.mjs <this-file>
//
// The sibling page smoke suite (legalVerifyOfflineVerifierPage.smoke.test.ts)
// proves a REAL server-emitted pack passes the BROWSER verifier. The drift suite
// (legalVerifyOfflineVerifier.drift.test.ts) imports the CLI's verify functions
// directly. But NOTHING proves the SAME server-emitted pack passes the CLI when
// run the way the instruction says to run it — as an actual `node …mjs <file>`
// process. Importing the functions skips main(): the argv parsing, the
// JSON.parse-from-disk path, the single-vs-pack dispatch, and the exit codes
// auditors and CI actually depend on. If the script's prefixes, genesis
// sentinel, run-wrapper key, or chain-walk rule drift from the emitter — or
// main()/exit-code wiring breaks — an auditor who follows the documented command
// gets a false FAILURE while every browser/import test stays green.
//
// This suite assembles the exact download envelope via the SHARED emitter
// (buildAuditPack over listRunsWithBundles-shaped rows), writes it to a temp
// file, and spawns `node scripts/verify-bundle.mjs <file>` as a real process —
// then asserts a clean PASS (exit 0), and that a tampered nested leaf and a
// broken chain link each REJECT (exit 1) so the pass can't be vacuously green.

import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, resolve, join } from "node:path";

import {
  buildBundle,
  buildAuditPack,
  type BundleSource,
  type AuditPackRow,
  type AuditPack,
} from "./legalVerifyBundle.js";

const here = dirname(fileURLToPath(import.meta.url));
// The auditor-facing CLI lives in the verified-legal-ai artifact, referenced by
// the pack's howToVerify text as `node scripts/verify-bundle.mjs <file>`.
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

// Build a multi-run audit pack through the EXACT server emitter the download
// route uses — buildAuditPack over rows shaped like listRunsWithBundles returns
// — instead of hand-rolling a { runs: [...] } object. This is the real download
// envelope: format tag, scheme block (leaf/node/chain prefixes + genesis), and
// per-run wrapper all come from server code, so any prefix rename, changed run
// wrapper key, or different chain-walk shape on EITHER side flips this test red.
function serverEmittedPack(): AuditPack {
  const b0 = buildBundle(source(), null);
  const b1 = buildBundle(source({ inputHash: "1".repeat(64) }), b0.root);
  const b2 = buildBundle(source({ inputHash: "2".repeat(64) }), b1.root);
  const rows: AuditPackRow[] = [
    {
      runId: "1".repeat(32),
      source: "ai",
      question: "Is a nationwide employee non-compete enforceable?",
      jurisdiction: "United States (federal + state)",
      verdict: "verified",
      createdAt: new Date("2026-06-23T00:00:00.000Z"),
      bundle: b0,
    },
    {
      runId: "2".repeat(32),
      source: "curated",
      question: "Is training an AI model on copyrighted works fair use?",
      jurisdiction: "United States (federal)",
      verdict: "verified",
      createdAt: new Date("2026-06-23T00:01:00.000Z"),
      bundle: b1,
    },
    {
      runId: "3".repeat(32),
      source: "ai",
      question: "Can an at-will employee challenge their termination?",
      jurisdiction: "United States (federal + state)",
      verdict: "verified",
      createdAt: new Date("2026-06-23T00:02:00.000Z"),
      bundle: b2,
    },
  ];
  return buildAuditPack(rows, { engineVersion: "test-engine" });
}

// Run the CLI verifier EXACTLY as the howToVerify instruction tells an auditor
// to: write the payload to disk and invoke `node scripts/verify-bundle.mjs
// <file>` as a real child process. Returns the exit status and combined output
// so each test can assert on the documented contract (exit 0 = verified,
// 1 = failed, 2 = usage/parse error).
function runCli(payload: unknown): { status: number; stdout: string; stderr: string } {
  return runCliRaw(JSON.stringify(payload));
}

// Same as runCli but writes RAW bytes to disk (not JSON.stringify'd) so a test can
// hand the CLI a non-JSON / truncated file and assert the parse-error exit code.
function runCliRaw(contents: string): { status: number; stdout: string; stderr: string } {
  const dir = mkdtempSync(join(tmpdir(), "verify-bundle-cli-"));
  const file = join(dir, "pack.json");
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

describe("offline verifier CLI — round-trips a REAL server-emitted audit pack", () => {
  it("PASSES (exit 0) for the exact downloaded envelope", () => {
    const pack = serverEmittedPack();

    // Sanity: this is the real server envelope, not a bare { runs: [...] } — so a
    // green result below genuinely exercises the emitter↔verifier scheme contract.
    expect(pack.format).toBe("verified-legal-ai/compliance-audit-pack");
    expect(pack.scheme.leafPrefix).toBe("VCB-LEAF-v1\u0000");
    expect(pack.scheme.nodePrefix).toBe("VCB-NODE-v1\u0000");
    expect(pack.scheme.chainPrefix).toBe("VCB-CHAIN-v1\u0000");
    expect(pack.scheme.genesis).toBe("GENESIS");
    expect(pack.runCount).toBe(3);

    const { status, stdout } = runCli(pack);

    expect(status).toBe(0);
    expect(stdout).toContain("Audit pack verified offline");
    // Every run verified AND the sequence chain-walked as contiguous.
    expect(stdout).toContain("Chain walk (contiguous)");
    expect(stdout).not.toContain("NOT contiguous");
    expect(stdout).not.toContain("✗");
  });
});

describe("offline verifier CLI — REJECTS a tampered/broken server-emitted pack", () => {
  it("REJECTS (exit 1) the moment a nested bundle leaf is tampered", () => {
    // Guards the PASS above against being vacuously green: take the SAME
    // server-emitted envelope and corrupt one nested leaf value. Its stored
    // leafHash no longer recomputes → that run's bundle fails → exit 1.
    const pack = serverEmittedPack();
    const outputLeaf = pack.runs[1].bundle.leaves.find((l) => l.label === "output")!;
    outputLeaf.value = "f".repeat(64);

    const { status, stdout } = runCli(pack);

    expect(status).toBe(1);
    expect(stdout).toContain("Audit pack verification FAILED");
    expect(stdout).not.toContain("Audit pack verified offline");
    // The specific failing per-run check is surfaced, not hidden.
    expect(stdout).toContain("Leaf hashes recompute");
  });

  it("REJECTS (exit 1) a pack whose chain link is broken (run[i].prevRoot ≠ run[i-1].root)", () => {
    // Re-chain the last run onto a bogus previous root. Every bundle still
    // verifies internally (its chainedHead re-derives from this prevRoot), so
    // ONLY the cross-run chain-walk contiguity check can catch the gap → exit 1.
    const pack = serverEmittedPack();
    pack.runs[2].bundle = buildBundle(source({ inputHash: "2".repeat(64) }), "0".repeat(64));

    const { status, stdout } = runCli(pack);

    expect(status).toBe(1);
    expect(stdout).toContain("Audit pack verification FAILED");
    expect(stdout).not.toContain("Audit pack verified offline");
    // The header reports the chain walk is NOT contiguous and names the bad run.
    expect(stdout).toContain("Chain walk (NOT contiguous)");
    expect(stdout).toContain("run 2");
  });
});

describe("offline verifier CLI — REJECTS a structurally MALFORMED audit pack", () => {
  // The suites above prove the CLI passes a clean pack and rejects content
  // tampering / a broken chain link (exit 1). But a real audit-pack download can
  // also arrive structurally broken — stripped of its scheme/chain fields, with
  // an empty run list, or with a non-object run entry. The single-bundle path
  // already refuses these with a clean documented exit code; the pack path must
  // mirror that contract instead of leaning on verifyAuditPack's
  // `payload.scheme ?? {}` fallback and per-run try/catch (which would fail for
  // the wrong reason or surface a confusing message). The contract:
  //   exit 2 = parse/usage error (the file is unfit to even verify)
  //   exit 1 = verification failed (well-formed but does not re-derive)
  // Each case must surface a CLEAR reason on stderr, never silently pass.

  it("exit 2 — a scheme-ABSENT pack does NOT silently pass on hardcoded defaults", () => {
    // The crux of this task: take the EXACT clean pack (which would pass), then
    // delete its commitment `scheme` block. verifyAuditPack's `payload.scheme ?? {}`
    // fallback would otherwise guess the chainPrefix/genesis from hardcoded
    // defaults — masking any future scheme drift. The CLI must refuse instead.
    const pack = serverEmittedPack() as Partial<AuditPack>;
    delete pack.scheme;

    const { status, stdout, stderr } = runCli(pack);

    expect(status).toBe(2);
    expect(stdout).not.toContain("Audit pack verified offline");
    // The surfaced reason names the missing scheme and the masking risk.
    expect(stderr).toContain("missing its commitment `scheme` block");
  });

  it("exit 2 when the `scheme` block is present but incomplete (no chainPrefix/genesis)", () => {
    const pack = serverEmittedPack();
    // Keep the leaf/node prefixes but drop the chain fields the chain check needs.
    (pack.scheme as Record<string, unknown>) = {
      leafPrefix: pack.scheme.leafPrefix,
      nodePrefix: pack.scheme.nodePrefix,
    };

    const { status, stdout, stderr } = runCli(pack);

    expect(status).toBe(2);
    expect(stdout).not.toContain("Audit pack verified offline");
    expect(stderr).toContain("incomplete");
  });

  it("exit 2 when the `runs` array is empty (nothing to verify)", () => {
    // An empty pack must never be treated as a (vacuously) verified pack: with no
    // runs, every per-run and chain-walk check trivially passes. The contract
    // gate has to reject it outright.
    const pack = serverEmittedPack();
    pack.runs = [];

    const { status, stdout, stderr } = runCli(pack);

    expect(status).toBe(2);
    expect(stdout).not.toContain("Audit pack verified offline");
    expect(stderr).toContain("empty");
  });

  it("exit 2 when a run entry is a non-object (a bare JSON number)", () => {
    // A damaged pack whose run entry is `42` would otherwise hit verifyAuditPack's
    // `r.bundle ?? r` (= 42) → verify() throws → caught per-run as a confusing
    // "Not a recognizable compliance bundle". The contract gate names the real
    // defect: the run entry is not an object.
    const pack = serverEmittedPack() as unknown as { runs: unknown[] };
    pack.runs[1] = 42;

    const { status, stdout, stderr } = runCli(pack);

    expect(status).toBe(2);
    expect(stdout).not.toContain("Audit pack verified offline");
    expect(stderr).toContain("run entry at index 1 is not an object");
  });
});
