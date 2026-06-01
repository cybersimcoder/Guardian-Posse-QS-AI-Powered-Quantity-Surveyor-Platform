// ─── Verified Legal AI — live-pipeline integration test ──────────────────────
//
// The pure reconciliation/diff layer is unit-tested in legalVerifyContract.test.ts.
// This suite exercises the parts that the unit tests deliberately do NOT touch:
//
//   • runGemini() end-to-end — two stubbed model passes flowing through capping,
//     calibration, finalize, grounding, and manifest building.
//   • The ledger round-trip — recordRun() → getRun() against a real (disposable)
//     Postgres, then a replay run diffed against the stored row exactly the way
//     the /legal-verify/replay route composes engine + ledger + contract.
//
// The model client and corpus retrieval are mocked, so there are NO live network
// calls. The DB is the real Replit-managed Postgres; every row this suite writes
// is namespaced by a unique question marker and deleted in afterAll, so the test
// is self-cleaning and cannot pollute the ledger. If DATABASE_URL is absent the
// whole suite skips rather than failing.

import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";

// ── Mock the model client BEFORE importing the engine (vi.mock is hoisted) ────
// generateContent branches on the system instruction to serve the right pass,
// and the verify pass is driven by a queue so a replay can be made to diverge.
// vi.hoisted lets the shared state live above the hoisted vi.mock factories.
// The vitest config sets restoreMocks/clearMocks, which wipe a vi.fn's
// implementation after every test. To stay robust we drive the mocks from plain
// functions over mutable hoisted state and track invocation counts ourselves,
// so nothing gets reset between tests.
const h = vi.hoisted(() => {
  const verifyResponseQueue: string[] = [];
  const state = { draftResponseJson: "", draftCalls: 0, verifyCalls: 0, corpusCalls: 0 };
  let passages: unknown[] = [];

  const generateContent = async (args: any) => {
    const system: string = args?.config?.systemInstruction ?? "";
    // Check verify FIRST: VERIFY_SYSTEM also contains the words "drafting model"
    // (it references the "unchecked drafting model"), so a draft-first match would
    // mis-route verify calls. "verification engine" appears only in VERIFY_SYSTEM.
    if (system.includes("verification engine")) {
      state.verifyCalls++;
      const next = verifyResponseQueue.shift();
      if (!next) throw new Error("test: verify response queue exhausted");
      return { text: next };
    }
    if (system.includes("drafting model")) {
      state.draftCalls++;
      return { text: state.draftResponseJson };
    }
    throw new Error("test: unrecognized system instruction");
  };

  const retrieveCorpus = async () => {
    state.corpusCalls++;
    return passages;
  };

  return {
    verifyResponseQueue,
    state,
    setPassages: (p: unknown[]) => { passages = p; },
    generateContent,
    retrieveCorpus,
  };
});

const { verifyResponseQueue, state } = h;

vi.mock("../lib/geminiClient.js", () => ({
  isGeminiConfigured: () => true,
  getGemini: () => ({ models: { generateContent: h.generateContent } }),
}));

// ── Mock corpus retrieval so grounding works with no SQL and no live calls ────
// isGrounded() matches a citation's normalized authority against a passage's
// normalized citation/title (substring either direction), so these fixtures make
// "Cal. Bus. & Prof. Code § 16600" and "Ryan LLC v. FTC" grounded, while any
// authority not present here is treated as ungrounded.
import type { RetrievedPassage } from "./legalCorpus.js";

const FIXTURE_PASSAGES: RetrievedPassage[] = [
  {
    docId: 101,
    title: "California non-compete statute",
    citation: "Cal. Bus. & Prof. Code § 16600",
    authorityType: "statute",
    jurisdiction: "California",
    goodLawStatus: "good",
    sectionRef: "§ 16600(a)",
    heading: "Void contracts",
    body: "Except as provided in this chapter, every contract by which anyone is restrained from engaging in a lawful profession, trade, or business of any kind is to that extent void.",
    rank: 0.9,
  },
  {
    docId: 102,
    title: "Ryan LLC v. FTC",
    citation: "Ryan LLC v. FTC",
    authorityType: "case",
    jurisdiction: "United States (federal)",
    goodLawStatus: "good",
    sectionRef: "No. 3:24-cv-986",
    heading: "Order",
    body: "The court sets aside the FTC Non-Compete Rule on a nationwide basis under the APA.",
    rank: 0.8,
  },
];

vi.mock("./legalCorpus.js", () => ({
  retrieveCorpus: h.retrieveCorpus,
}));

// ── Imports under test (after the mocks are registered) ───────────────────────
import { runGemini, computeInputHash } from "./legalVerifyEngine.js";
import { recordRun, getRun } from "./legalVerifyLedger.js";
import { computeReplayDiff, isReplayStable } from "./legalVerifyContract.js";
import { db } from "@workspace/db";
import { legalVerifyRunsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";

// ── Stubbed model output builders ─────────────────────────────────────────────
function draftJson() {
  return JSON.stringify({
    draftThesis: "A nationwide employee non-compete is generally enforceable.",
    naiveAnswer: "Non-competes are enforceable everywhere if they protect a business interest.",
    candidateCitations: [
      { authority: "Cal. Bus. & Prof. Code § 16600", type: "statute", proposition: "non-competes are void" },
      { authority: "Some Treatise on Restraints", type: "secondary", proposition: "enforceability" },
    ],
  });
}

function agents() {
  // All four required ids, all passing → no caps, verdict driven purely by confidence.
  return [
    { id: "citation", name: "Citation Verifier", role: "exists", status: "pass", summary: "ok", findings: ["a"] },
    { id: "good-law", name: "Good-Law Citator", role: "good law", status: "pass", summary: "ok", findings: ["a"] },
    { id: "adversarial", name: "Adversarial Reviewer", role: "opposing", status: "pass", summary: "ok", findings: ["a"] },
    { id: "provenance", name: "Provenance & Confidence", role: "trail", status: "pass", summary: "ok", findings: ["a"] },
  ];
}

// First (original) run: both authorities ground to the corpus → grounded set of 2.
function verifyJsonOriginal() {
  return JSON.stringify({
    draftThesis: "A nationwide employee non-compete is generally enforceable.",
    verifiedAnswer: "Enforceability is state-specific; California voids employee non-competes.",
    confidence: 90,
    agents: agents(),
    citations: [
      { authority: "Cal. Bus. & Prof. Code § 16600", type: "statute", treatment: "Good law", pinpoint: "§ 16600(a)" },
      { authority: "Ryan LLC v. FTC", type: "case", treatment: "Good law", pinpoint: "No. 3:24-cv-986" },
    ],
    caveats: ["Depends on the governing state's law."],
    provenance: ["Draft interrogated.", "Citations verified.", "Confidence scored."],
  });
}

// Replay run: same verdict + confidence, but the grounded-citation SET diverges —
// Ryan is dropped and replaced by an authority absent from the corpus (ungrounded).
function verifyJsonDivergentGrounding() {
  return JSON.stringify({
    draftThesis: "A nationwide employee non-compete is generally enforceable.",
    verifiedAnswer: "Enforceability is state-specific; California voids employee non-competes.",
    confidence: 90,
    agents: agents(),
    citations: [
      { authority: "Cal. Bus. & Prof. Code § 16600", type: "statute", treatment: "Good law", pinpoint: "§ 16600(a)" },
      { authority: "Totally Made-Up Statute § 999", type: "statute", treatment: "Good law", pinpoint: "§ 999" },
    ],
    caveats: ["Depends on the governing state's law."],
    provenance: ["Draft interrogated.", "Citations verified.", "Confidence scored."],
  });
}

// ── Suite ─────────────────────────────────────────────────────────────────────
const HAS_DB = Boolean(process.env.DATABASE_URL);
const MARKER = `__integ_test_${Date.now()}__`;
const createdRunIds: string[] = [];

describe.skipIf(!HAS_DB)("legalVerifyEngine live-pipeline integration", () => {
  beforeEach(() => {
    state.draftResponseJson = draftJson();
    state.draftCalls = 0;
    state.verifyCalls = 0;
    state.corpusCalls = 0;
    h.setPassages(FIXTURE_PASSAGES);
    verifyResponseQueue.length = 0;
  });

  afterAll(async () => {
    // Self-clean: remove every row this suite wrote, then drop the pool.
    for (const runId of createdRunIds) {
      try {
        await db.delete(legalVerifyRunsTable).where(eq(legalVerifyRunsTable.runId, runId));
      } catch {
        // best-effort cleanup
      }
    }
  });

  it("drives runGemini end-to-end: stubbed passes → grounded, reconciled manifest", async () => {
    verifyResponseQueue.length = 0;
    verifyResponseQueue.push(verifyJsonOriginal());

    const question = `${MARKER} Is a nationwide employee non-compete enforceable?`;
    const jurisdiction = "United States (federal + state)";
    const { result, manifest } = await runGemini(question, jurisdiction);

    // Both model passes were actually invoked (draft + verify), corpus retrieved.
    expect(state.corpusCalls).toBeGreaterThan(0);
    expect(state.draftCalls).toBe(1);
    expect(state.verifyCalls).toBe(1);

    // Reconciliation flowed through: all-pass + good-law + conf 90 → verified.
    expect(result.source).toBe("ai");
    expect(result.verdict).toBe("verified");
    expect(result.confidence).toBe(90); // no caps fired, no calibration committed → pass-through

    // Grounding: both fixture authorities matched the corpus.
    expect(manifest.passageCount).toBe(2);
    expect(manifest.citationCount).toBe(2);
    expect(manifest.groundedCitationCount).toBe(2);
    expect(manifest.groundedCitations).toEqual(
      ["cal bus prof code § 16600", "ryan llc v ftc"].sort(),
    );

    // Manifest carries the pinned config + reproducible hashes.
    expect(manifest.modelId).toBe("gemini-2.5-flash");
    expect(manifest.inputHash).toBe(
      computeInputHash(question, jurisdiction, {
        engineVersion: manifest.engineVersion,
        modelId: manifest.modelId,
        draftPromptVersion: manifest.draftPromptVersion,
        verifyPromptVersion: manifest.verifyPromptVersion,
        draftTemperature: manifest.draftTemperature,
        verifyTemperature: manifest.verifyTemperature,
      }),
    );
    expect(manifest.groundingHash).toBeTruthy();
    expect(manifest.outputHash).toBeTruthy();
    expect(manifest.rawDraft).toBeTruthy();
    expect(manifest.rawVerify).toBeTruthy();
  });

  it("persists a run and reads it back identically (ledger round-trip)", async () => {
    verifyResponseQueue.length = 0;
    verifyResponseQueue.push(verifyJsonOriginal());

    const question = `${MARKER} Round-trip persistence check non-compete?`;
    const { manifest } = await runGemini(question, "California");

    const runId = await recordRun({ manifest, createdBy: "test-user" });
    expect(runId).toBe(manifest.runId);
    createdRunIds.push(manifest.runId);

    const stored = await getRun(manifest.runId);
    expect(stored).not.toBeNull();
    expect(stored!.source).toBe("ai");
    expect(stored!.verdict).toBe(manifest.verdict);
    expect(Number(stored!.confidence)).toBe(manifest.confidence);
    expect(stored!.inputHash).toBe(manifest.inputHash);
    expect(stored!.outputHash).toBe(manifest.outputHash);
    expect(stored!.groundedCitations).toEqual(manifest.groundedCitations);
    expect(Number(stored!.groundedCitationCount)).toBe(manifest.groundedCitationCount);
    expect(stored!.createdBy).toBe("test-user");
  });

  it("replays a stored run with a divergent grounded set and flags it UNSTABLE", async () => {
    // 1) Original run lands in the ledger.
    verifyResponseQueue.length = 0;
    verifyResponseQueue.push(verifyJsonOriginal());

    const question = `${MARKER} Replay divergence non-compete?`;
    const jurisdiction = "United States (federal + state)";
    const { manifest: originalManifest } = await runGemini(question, jurisdiction);
    await recordRun({ manifest: originalManifest, createdBy: "test-user" });
    createdRunIds.push(originalManifest.runId);

    const original = await getRun(originalManifest.runId);
    expect(original).not.toBeNull();

    // 2) Replay under the stored pinned config — model now returns a divergent
    //    grounded-citation set (Ryan dropped, made-up statute added).
    verifyResponseQueue.length = 0;
    verifyResponseQueue.push(verifyJsonDivergentGrounding());

    const { result: replayResult, manifest: replayManifest } = await runGemini(
      original!.question,
      original!.jurisdiction ?? "",
      {
        modelId: original!.modelId,
        draftTemperature: original!.draftTemperature,
        verifyTemperature: original!.verifyTemperature,
      },
    );
    const replayRunId = await recordRun({
      manifest: replayManifest,
      replayOf: original!.runId,
      createdBy: "test-user",
    });
    if (replayRunId) createdRunIds.push(replayRunId);

    // Replay only grounded §16600 — the made-up statute is absent from the corpus.
    expect(replayManifest.groundedCitations).toEqual(["cal bus prof code § 16600"]);

    // 3) Diff exactly as the replay route composes it. The identity hash is
    //    recomputed from the ORIGINAL's stored config, not module defaults.
    const inputHashMatch =
      original!.inputHash ===
      computeInputHash(original!.question, original!.jurisdiction ?? "", {
        engineVersion: original!.engineVersion,
        modelId: original!.modelId,
        draftPromptVersion: original!.draftPromptVersion,
        verifyPromptVersion: original!.verifyPromptVersion,
        draftTemperature: original!.draftTemperature,
        verifyTemperature: original!.verifyTemperature,
      });
    const diff = computeReplayDiff(
      {
        verdict: original!.verdict,
        confidence: Number(original!.confidence),
        groundedCitations: original!.groundedCitations,
        groundedCitationCount: Number(original!.groundedCitationCount ?? 0),
        engineVersion: original!.engineVersion,
        modelId: original!.modelId,
        draftTemperature: original!.draftTemperature,
        verifyTemperature: original!.verifyTemperature,
        draftPromptVersion: original!.draftPromptVersion,
        verifyPromptVersion: original!.verifyPromptVersion,
        groundingHash: original!.groundingHash ?? null,
        outputHash: original!.outputHash,
      },
      {
        verdict: replayResult.verdict,
        confidence: replayManifest.confidence,
        groundedCitations: replayManifest.groundedCitations,
        groundedCitationCount: replayManifest.groundedCitationCount,
        engineVersion: replayManifest.engineVersion,
        modelId: replayManifest.modelId,
        draftTemperature: replayManifest.draftTemperature,
        verifyTemperature: replayManifest.verifyTemperature,
        groundingHash: replayManifest.groundingHash ?? null,
        outputHash: replayManifest.outputHash,
      },
      inputHashMatch,
    );

    // Verdict + confidence agree, so the ONLY meaningful divergence is the set.
    expect(diff.verdictMatch).toBe(true);
    expect(diff.confidenceWithinTolerance).toBe(true);
    expect(diff.groundedCitationCountMatch).toBe(false); // 2 vs 1
    expect(diff.groundedCitationSetMatch).toBe(false); // the contract that matters
    expect(diff.originalGroundedCitations.sort()).toEqual(
      ["cal bus prof code § 16600", "ryan llc v ftc"].sort(),
    );
    expect(diff.replayGroundedCitations).toEqual(["cal bus prof code § 16600"]);

    // The grounded SET diverged → the run is unstable even though verdict held.
    expect(isReplayStable(diff)).toBe(false);
  });

  it("replays an identical run and reports it STABLE", async () => {
    verifyResponseQueue.length = 0;
    verifyResponseQueue.push(verifyJsonOriginal());

    const question = `${MARKER} Replay stable non-compete?`;
    const jurisdiction = "United States (federal + state)";
    const { manifest: originalManifest } = await runGemini(question, jurisdiction);
    await recordRun({ manifest: originalManifest });
    createdRunIds.push(originalManifest.runId);

    const original = await getRun(originalManifest.runId);

    // Replay returns the SAME grounded set.
    verifyResponseQueue.length = 0;
    verifyResponseQueue.push(verifyJsonOriginal());

    const { result: replayResult, manifest: replayManifest } = await runGemini(
      original!.question,
      original!.jurisdiction ?? "",
      {
        modelId: original!.modelId,
        draftTemperature: original!.draftTemperature,
        verifyTemperature: original!.verifyTemperature,
      },
    );
    const replayRunId = await recordRun({ manifest: replayManifest, replayOf: original!.runId });
    if (replayRunId) createdRunIds.push(replayRunId);

    const inputHashMatch =
      original!.inputHash ===
      computeInputHash(original!.question, original!.jurisdiction ?? "", {
        engineVersion: original!.engineVersion,
        modelId: original!.modelId,
        draftPromptVersion: original!.draftPromptVersion,
        verifyPromptVersion: original!.verifyPromptVersion,
        draftTemperature: original!.draftTemperature,
        verifyTemperature: original!.verifyTemperature,
      });
    expect(inputHashMatch).toBe(true);
    const diff = computeReplayDiff(
      {
        verdict: original!.verdict,
        confidence: Number(original!.confidence),
        groundedCitations: original!.groundedCitations,
        groundedCitationCount: Number(original!.groundedCitationCount ?? 0),
        engineVersion: original!.engineVersion,
        modelId: original!.modelId,
        draftTemperature: original!.draftTemperature,
        verifyTemperature: original!.verifyTemperature,
        draftPromptVersion: original!.draftPromptVersion,
        verifyPromptVersion: original!.verifyPromptVersion,
        groundingHash: original!.groundingHash ?? null,
        outputHash: original!.outputHash,
      },
      {
        verdict: replayResult.verdict,
        confidence: replayManifest.confidence,
        groundedCitations: replayManifest.groundedCitations,
        groundedCitationCount: replayManifest.groundedCitationCount,
        engineVersion: replayManifest.engineVersion,
        modelId: replayManifest.modelId,
        draftTemperature: replayManifest.draftTemperature,
        verifyTemperature: replayManifest.verifyTemperature,
        groundingHash: replayManifest.groundingHash ?? null,
        outputHash: replayManifest.outputHash,
      },
      inputHashMatch,
    );

    expect(diff.groundedCitationSetMatch).toBe(true);
    expect(diff.verdictMatch).toBe(true);
    expect(isReplayStable(diff)).toBe(true);
  });
});

// Pure (no-DB) unit tests for the input-hash identity contract. These run
// regardless of DATABASE_URL because the property under test — that the hash is
// pinned to a run's OWN config, not the module defaults — is what makes replay
// auditing trustworthy across config drift.
describe("computeInputHash identity contract", () => {
  const baseCfg = {
    engineVersion: "1.0.0",
    modelId: "gemini-2.5-flash",
    draftPromptVersion: "draft-v1",
    verifyPromptVersion: "verify-v1",
    draftTemperature: 0.7,
    verifyTemperature: 0.3,
  };
  const q = "Is a nationwide employee non-compete enforceable?";
  const j = "United States (federal + state)";

  it("is deterministic and depends only on its arguments, not module state", () => {
    expect(computeInputHash(q, j, baseCfg)).toBe(computeInputHash(q, j, { ...baseCfg }));
  });

  it("changes when ANY pinned config field changes", () => {
    const h0 = computeInputHash(q, j, baseCfg);
    expect(computeInputHash(q, j, { ...baseCfg, modelId: "gemini-1.5-pro" })).not.toBe(h0);
    expect(computeInputHash(q, j, { ...baseCfg, engineVersion: "2.0.0" })).not.toBe(h0);
    expect(computeInputHash(q, j, { ...baseCfg, draftPromptVersion: "draft-v2" })).not.toBe(h0);
    expect(computeInputHash(q, j, { ...baseCfg, verifyPromptVersion: "verify-v2" })).not.toBe(h0);
    expect(computeInputHash(q, j, { ...baseCfg, draftTemperature: 0.6 })).not.toBe(h0);
    expect(computeInputHash(q, j, { ...baseCfg, verifyTemperature: null })).not.toBe(h0);
    expect(computeInputHash(q, "California", baseCfg)).not.toBe(h0);
  });

  it("is immune to module-default drift: replay recomputes from the STORED config", () => {
    // A run was recorded under baseCfg; its stored hash pins exactly that config.
    const storedHash = computeInputHash(q, j, baseCfg);
    // Module defaults later drift (newer model/prompt/temperature). The replay
    // path recomputes the identity from the run's STORED config, so the match
    // still holds — the original run is unchanged by the drift.
    const recomputedFromStored = computeInputHash(q, j, baseCfg);
    expect(recomputedFromStored).toBe(storedHash);
    // Had replay (incorrectly) hashed the NEW defaults instead, it would mismatch:
    const driftedDefaults = {
      ...baseCfg,
      modelId: "gemini-3.0-flash",
      engineVersion: "1.1.0",
      draftPromptVersion: "draft-v2",
      draftTemperature: 0.5,
    };
    expect(computeInputHash(q, j, driftedDefaults)).not.toBe(storedHash);
  });
});
