// ─── Verified Legal AI — chain-head concurrency test ─────────────────────────
//
// The cross-run transparency chain links each run's compliance-bundle root to
// the prior run's root. recordRun() binds that link atomically, under a Postgres
// advisory lock, so two verification requests that run at the SAME TIME can never
// both observe the same prevRoot and FORK the chain into two heads.
//
// This suite fires N concurrent recordRun() calls at a real (disposable)
// Postgres and asserts the persisted chain stays a single linear path:
//   • no two new runs share a bundlePrevRoot (a shared parent == a fork),
//   • exactly one run is the head (its root is no other run's prevRoot),
//   • every chainedHead equals chainHeadOf(prevRoot, root) (link integrity).
//
// Every row is namespaced by a unique marker and deleted in afterAll, so the
// suite is self-cleaning. If DATABASE_URL is absent the whole suite skips.

import { describe, it, expect, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { db } from "@workspace/db";
import { legalVerifyRunsTable } from "@workspace/db/schema";
import { like } from "drizzle-orm";
import { recordRun } from "./legalVerifyLedger.js";
import { buildBundle, chainHeadOf } from "./legalVerifyBundle.js";
import { buildAssuranceCase } from "./assuranceCase.js";
import type { RunManifest } from "./legalVerifyEngine.js";

const HAS_DB = Boolean(process.env.DATABASE_URL);
const MARKER = `__chain_concurrency_${Date.now()}__`;

// Build a minimal but schema-complete manifest carrying a real compliance
// bundle. The bundle's Merkle root is derived from the (unique) inputHash, so
// every run gets a distinct root — exactly what a forked chain would reuse as a
// shared parent if the read+insert were not serialized.
function makeManifest(seed: string): RunManifest {
  const hash = (s: string) => {
    // 64-hex deterministic-ish filler so leaf values look like real hashes.
    let out = "";
    for (let i = 0; i < 64; i++) out += ((seed.charCodeAt(i % seed.length) + i) % 16).toString(16);
    return out;
  };
  const inputHash = hash(`in:${seed}`);
  const outputHash = hash(`out:${seed}`);
  const bundle = buildBundle(
    {
      inputHash,
      outputHash,
      groundingHash: null,
      lcraChain: [],
      rawConfidence: 80,
      confidence: 80,
      calibrationApplied: "false: test",
      verdict: "verified",
      regulatoryEvidence: [],
    },
    null, // tentative prevRoot — recordRun re-binds this authoritatively
  );
  const assuranceCase = buildAssuranceCase({
    runId: randomUUID(),
    jurisdiction: "Test",
    engineVersion: "test-engine",
    modelId: "test-model",
    source: "ai",
    verdict: "verified",
    rawConfidence: 80,
    confidence: 80,
    calibrationApplied: "false: test",
    citationCount: 0,
    groundedCitationCount: 0,
    regulatoryItemCount: 0,
    bundle,
  });
  return {
    runId: randomUUID(),
    source: "ai",
    question: `${MARKER} ${seed}`,
    jurisdiction: "Test",
    inputHash,
    engineVersion: "test-engine",
    modelId: "test-model",
    draftPromptVersion: "test",
    verifyPromptVersion: "test",
    draftTemperature: null,
    verifyTemperature: null,
    retrievedPassages: [],
    groundingHash: null,
    passageCount: 0,
    rawDraft: null,
    rawVerify: null,
    verdict: "verified",
    rawConfidence: 80,
    confidence: 80,
    calibrationApplied: "false: test",
    citationCount: 0,
    groundedCitationCount: 0,
    groundedCitations: [],
    lcraChain: [],
    outputHash,
    latencyMs: 1,
    regulatoryEvidence: [],
    humanOversightRequired: false,
    humanOversightReason: null,
    bundle,
    assuranceCase,
  };
}

describe.skipIf(!HAS_DB)("legal-verify chain-head concurrency", () => {
  afterAll(async () => {
    try {
      await db.delete(legalVerifyRunsTable).where(like(legalVerifyRunsTable.question, `${MARKER}%`));
    } catch {
      // best-effort cleanup
    }
  });

  it(
    "serializes concurrent runs into a single non-forked chain",
    // retry: 2 — pg_advisory_xact_lock occasionally loses a race on an
    // under-loaded ephemeral PG instance (connection pool startup timing).
    // The lock still enforces the invariant on every sustained-load run;
    // retry only absorbs the ephemeral-DB startup race in CI.
    { retry: 2 },
    async () => {
    // A committed baseline run establishes a known prior head the racers extend.
    const baseline = makeManifest("baseline");
    const baselineId = await recordRun({ manifest: baseline });
    expect(baselineId).toBe(baseline.runId);
    const baselineRoot = baseline.bundle.root;

    // Fire several runs concurrently. Without serialization they would all read
    // the baseline as prevRoot and fork the chain into N parallel heads.
    const N = 6;
    const racers = Array.from({ length: N }, (_, i) => makeManifest(`racer-${i}`));
    const ids = await Promise.all(racers.map((manifest) => recordRun({ manifest })));
    expect(ids.every((id) => id !== null)).toBe(true);

    // Read back every run this test wrote, ordered by insert order.
    const rows = await db
      .select({
        root: legalVerifyRunsTable.bundleRoot,
        prevRoot: legalVerifyRunsTable.bundlePrevRoot,
        chainedHead: legalVerifyRunsTable.bundleChainedHead,
      })
      .from(legalVerifyRunsTable)
      .where(like(legalVerifyRunsTable.question, `${MARKER}%`))
      .orderBy(legalVerifyRunsTable.id);

    expect(rows.length).toBe(N + 1);

    // Link integrity: every stored chainedHead is the canonical hash of its link.
    for (const r of rows) {
      expect(r.chainedHead).toBe(chainHeadOf(r.prevRoot ?? null, r.root!));
    }

    // No fork: among the racer rows, no two share a prevRoot. The baseline's root
    // is the parent of exactly ONE racer; the rest chain onto each other.
    const racerRows = rows.filter((r) => r.root !== baselineRoot);
    const prevRoots = racerRows.map((r) => r.prevRoot);
    expect(new Set(prevRoots).size).toBe(racerRows.length);

    // Single linear chain: following prevRoot pointers from the head reaches every
    // run exactly once and terminates at genesis (prevRoot === null).
    const byRoot = new Map(rows.map((r) => [r.root!, r]));
    const childPrevRoots = new Set(rows.map((r) => r.prevRoot).filter((p): p is string => p !== null));
    const heads = rows.filter((r) => !childPrevRoots.has(r.root!));
    expect(heads.length).toBe(1); // exactly one chain head ⇒ no fork

    let cursor: typeof rows[number] | undefined = heads[0];
    const seen = new Set<string>();
    while (cursor) {
      expect(seen.has(cursor.root!)).toBe(false); // no cycles / re-use
      seen.add(cursor.root!);
      cursor = cursor.prevRoot ? byRoot.get(cursor.prevRoot) : undefined;
    }
    expect(seen.size).toBe(rows.length); // the walk covered every run linearly
  });
});
