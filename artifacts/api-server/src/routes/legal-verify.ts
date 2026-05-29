/**
 * Verified Legal AI — Demo verification pipeline
 *
 * POST /api/legal-verify
 *
 * Demonstrates the core thesis of Verified Legal AI: an answer to a legal
 * question is never trusted on the strength of a single model pass. A drafting
 * model proposes an answer, then four independent verification agents
 * interrogate it before anything is shown to the user:
 *
 *   1. Citation Verifier   — every authority cited must exist and say what the
 *                            draft claims it says.
 *   2. Good-Law Citator    — cited authority must still be good law (not
 *                            overruled, reversed, vacated, or superseded).
 *   3. Adversarial Reviewer — argues the opposing position to surface
 *                            weaknesses, missing exceptions, and overreach.
 *   4. Provenance & Confidence — assembles the audit trail and scores
 *                            confidence; abstains rather than guesses.
 *
 * HYBRID: a real Gemini pass produces the structured result. On any error,
 * timeout, or malformed output we fall back to a curated scenario so the demo
 * never breaks in front of an audience.
 *
 * Gated by Clerk session (cookie on web). Marketing pages stay public; only
 * this interactive workspace endpoint requires sign-in.
 */

import { Router } from "express";
import { getAuth, clerkClient } from "@clerk/express";
import { isAdminEmail } from "@workspace/admin-emails";
import { isGeminiConfigured } from "../lib/geminiClient.js";
import { runGemini, buildCuratedManifest, computeInputHash, type RunManifest } from "../services/legalVerifyEngine.js";
import {
  recordRun,
  getRun,
  listRuns,
  getRunsByIds,
  getLatestReplaysByOriginal,
  listReplayableOriginals,
} from "../services/legalVerifyLedger.js";
import {
  finalize,
  thresholdContractText,
  computeReplayDiff,
  isReplayStable,
  explainReplayDiff,
  ENGINE_VERSION,
  VERDICT_THRESHOLDS,
  type VerificationResult,
} from "../services/legalVerifyContract.js";

const router: Router = Router();

// ── Clerk auth gates ──────────────────────────────────────────────────────────
function getUserId(req: any): string | null {
  const auth = getAuth(req);
  const claimUserId = auth?.sessionClaims?.userId;
  return auth?.userId || (typeof claimUserId === "string" ? claimUserId : null) || null;
}

function requireClerkAuth(req: any, res: any, next: any) {
  const userId = getUserId(req);
  if (!userId) {
    return res.status(401).json({ error: "Authentication required. Please sign in to run the demo." });
  }
  req.clerkUserId = userId;
  next();
}

async function getUserEmail(userId: string): Promise<string | null> {
  try {
    const user = await clerkClient.users.getUser(userId);
    const primaryId = user.primaryEmailAddressId;
    const primary = user.emailAddresses.find((e) => e.id === primaryId) ?? user.emailAddresses[0];
    const email = primary?.emailAddress;
    return typeof email === "string" ? email : null;
  } catch {
    return null;
  }
}

// Admin gate (replay + ledger inspection): copies the legal-corpus pattern —
// signed-in user's email must be on the shared allowlist (@workspace/admin-emails).
async function requireClerkAdmin(req: any, res: any, next: any) {
  const userId = getUserId(req);
  if (!userId) {
    return res.status(401).json({ error: "Authentication required. Please sign in." });
  }
  const email = await getUserEmail(userId);
  if (!isAdminEmail(email)) {
    return res.status(403).json({ error: "Admin access required." });
  }
  req.clerkUserId = userId;
  req.clerkUserEmail = email;
  next();
}

// Build the user-facing audit block from a ledger manifest.
function buildAudit(manifest: RunManifest, persisted: boolean) {
  return {
    runId: manifest.runId,
    persisted,
    engineVersion: manifest.engineVersion,
    model: manifest.modelId,
    promptVersions: { draft: manifest.draftPromptVersion, verify: manifest.verifyPromptVersion },
    temperatures: { draft: manifest.draftTemperature, verify: manifest.verifyTemperature },
    rawConfidence: manifest.rawConfidence,
    calibratedConfidence: manifest.confidence,
    calibrationApplied: manifest.calibrationApplied,
    inputHash: manifest.inputHash,
    outputHash: manifest.outputHash,
    groundingHash: manifest.groundingHash,
    passageCount: manifest.passageCount,
    citationCount: manifest.citationCount,
    groundedCitationCount: manifest.groundedCitationCount,
    latencyMs: manifest.latencyMs,
    thresholds: VERDICT_THRESHOLDS,
    thresholdContract: thresholdContractText(),
  };
}

// Plain-language stability label for a run ledger row. Computed by diffing a
// stored run against its most recent replay using the SAME pure contract
// functions the replay endpoint uses (computeReplayDiff/explainReplayDiff) — no
// new stability logic lives here.
type RunStability =
  | { state: "stable"; primaryReason: null; replayRunId: string; replayedAt: string | null }
  | { state: "unstable"; primaryReason: string | null; replayRunId: string; replayedAt: string | null }
  | { state: "not_replayed"; primaryReason: null; replayRunId: null; replayedAt: null };

const NOT_REPLAYED: RunStability = { state: "not_replayed", primaryReason: null, replayRunId: null, replayedAt: null };

// Build a map of original run id → last-known stability, reusing the persisted
// replay linkage. Runs never replayed are simply absent from the map.
async function buildStabilityMap(runIds: string[]): Promise<Map<string, RunStability>> {
  const out = new Map<string, RunStability>();
  const replayMap = await getLatestReplaysByOriginal(runIds);
  const repliedIds = [...replayMap.keys()];
  if (repliedIds.length === 0) return out;

  const originals = await getRunsByIds(repliedIds);
  const origById = new Map(originals.map((o) => [o.runId, o]));

  for (const origId of repliedIds) {
    const original = origById.get(origId);
    const replay = replayMap.get(origId);
    if (!original || !replay) continue;

    const inputHashMatch = original.inputHash === computeInputHash(original.question, original.jurisdiction ?? "");
    const diff = computeReplayDiff(
      {
        verdict: original.verdict,
        confidence: Number(original.confidence),
        groundedCitations: original.groundedCitations,
        groundedCitationCount: Number(original.groundedCitationCount ?? 0),
        engineVersion: original.engineVersion,
        modelId: original.modelId,
        draftTemperature: original.draftTemperature,
        verifyTemperature: original.verifyTemperature,
        draftPromptVersion: original.draftPromptVersion,
        verifyPromptVersion: original.verifyPromptVersion,
        groundingHash: original.groundingHash ?? null,
        outputHash: original.outputHash,
      },
      {
        verdict: replay.verdict,
        confidence: Number(replay.confidence),
        groundedCitations: Array.isArray(replay.groundedCitations) ? (replay.groundedCitations as string[]) : [],
        groundedCitationCount: Number(replay.groundedCitationCount ?? 0),
        engineVersion: replay.engineVersion,
        modelId: replay.modelId,
        draftTemperature: replay.draftTemperature,
        verifyTemperature: replay.verifyTemperature,
        groundingHash: replay.groundingHash ?? null,
        outputHash: replay.outputHash,
      },
      inputHashMatch,
    );
    const explanation = explainReplayDiff(diff);
    const replayedAt = replay.createdAt ? new Date(replay.createdAt).toISOString() : null;
    out.set(
      origId,
      explanation.stable
        ? { state: "stable", primaryReason: null, replayRunId: replay.runId, replayedAt }
        : { state: "unstable", primaryReason: explanation.primaryReason, replayRunId: replay.runId, replayedAt },
    );
  }
  return out;
}

// Re-run a stored live run under its OWN pinned config (model id + pass
// temperatures), persist the replay linked to the original, and compute the
// structured stability diff using the same pure contract functions everywhere.
// Shared by the single-run replay endpoint and the batch "replay stale" action.
async function performReplay(
  original: Awaited<ReturnType<typeof getRun>> & {},
  userId: string | null,
) {
  const { result, manifest } = await runGemini(original.question, original.jurisdiction ?? "", {
    modelId: original.modelId,
    draftTemperature: original.draftTemperature,
    verifyTemperature: original.verifyTemperature,
  });
  const replayRunId = await recordRun({
    manifest,
    replayOf: original.runId,
    createdBy: userId,
  });

  const inputHashMatch = original.inputHash === computeInputHash(original.question, original.jurisdiction ?? "");
  const diff = computeReplayDiff(
    {
      verdict: original.verdict,
      confidence: Number(original.confidence),
      groundedCitations: original.groundedCitations,
      groundedCitationCount: Number(original.groundedCitationCount ?? 0),
      engineVersion: original.engineVersion,
      modelId: original.modelId,
      draftTemperature: original.draftTemperature,
      verifyTemperature: original.verifyTemperature,
      draftPromptVersion: original.draftPromptVersion,
      verifyPromptVersion: original.verifyPromptVersion,
      groundingHash: original.groundingHash ?? null,
      outputHash: original.outputHash,
    },
    {
      verdict: result.verdict,
      confidence: manifest.confidence,
      groundedCitations: manifest.groundedCitations,
      groundedCitationCount: manifest.groundedCitationCount,
      engineVersion: manifest.engineVersion,
      modelId: manifest.modelId,
      draftTemperature: manifest.draftTemperature,
      verifyTemperature: manifest.verifyTemperature,
      groundingHash: manifest.groundingHash ?? null,
      outputHash: manifest.outputHash,
    },
    inputHashMatch,
  );
  const stable = isReplayStable(diff);
  const explanation = explainReplayDiff(diff);
  return { result, manifest, replayRunId, diff, stable, explanation };
}

// ── Curated scenarios (safe fallback + seed examples) ──────────────────────────
const CURATED: Record<string, Omit<VerificationResult, "source" | "question" | "jurisdiction" | "verdict" | "passes" | "grounding" | "rawConfidence" | "calibration">> = {
  "non-compete": {
    draftThesis:
      "A nationwide non-compete in an employment agreement is generally enforceable so long as it protects a legitimate business interest.",
    verifiedAnswer:
      "As of the verification date, a broad non-compete is presumptively UNENFORCEABLE for most workers. The FTC's 2024 Non-Compete Rule (16 CFR Part 910) was set aside nationwide by Ryan LLC v. FTC (N.D. Tex. Aug. 20, 2024), so federal-rule preemption does not apply — but enforceability still turns on state law, and several states (e.g., California, Bus. & Prof. Code § 16600) void employee non-competes outright. The draft's unqualified 'generally enforceable' claim was rejected: enforceability is state-specific, and a nationwide scope is a strong factor against reasonableness.",
    confidence: 86,
    confidenceLabel: "High — with jurisdictional caveat",
    agents: [
      {
        id: "citation",
        name: "Citation Verifier",
        role: "Confirms each authority exists and supports the proposition",
        status: "flag",
        summary: "Draft cited no authority; verifier supplied and confirmed controlling sources.",
        findings: [
          "Confirmed Cal. Bus. & Prof. Code § 16600 voids employee non-competes.",
          "Confirmed 16 CFR Part 910 (FTC Non-Compete Rule) text and effective posture.",
          "Draft proposition 'generally enforceable' is unsupported as stated.",
        ],
      },
      {
        id: "good-law",
        name: "Good-Law Citator",
        role: "Checks that cited authority is still good law",
        status: "flag",
        summary: "FTC Rule was set aside nationwide — draft would have relied on a vacated rule.",
        findings: [
          "Ryan LLC v. FTC, No. 3:24-cv-986 (N.D. Tex. Aug. 20, 2024): set aside the FTC Rule.",
          "FTC Rule must NOT be cited as operative federal law.",
          "State statutes cited remain in force.",
        ],
      },
      {
        id: "adversarial",
        name: "Adversarial Reviewer",
        role: "Argues the opposing position to expose gaps",
        status: "pass",
        summary: "Opposing arguments surfaced and incorporated as caveats.",
        findings: [
          "Some states enforce narrowly-tailored non-competes (reasonable time/geography).",
          "Sale-of-business and trade-secret contexts follow different rules.",
          "Result correctly reframed from a yes/no to a state-by-state analysis.",
        ],
      },
      {
        id: "provenance",
        name: "Provenance & Confidence",
        role: "Assembles audit trail and scores confidence",
        status: "pass",
        summary: "Confidence high on the corrected rule; flagged dependence on governing state.",
        findings: [
          "Every sentence in the answer maps to a verified authority.",
          "Confidence reduced from 'certain' due to jurisdiction dependence.",
          "Abstention threshold not triggered.",
        ],
      },
    ],
    citations: [
      { authority: "Cal. Bus. & Prof. Code § 16600", type: "State statute", treatment: "Good law", pinpoint: "§ 16600(a)" },
      { authority: "Ryan LLC v. FTC (N.D. Tex. 2024)", type: "Federal district court", treatment: "Controlling on FTC Rule", pinpoint: "No. 3:24-cv-986" },
      { authority: "16 CFR Part 910 (FTC Non-Compete Rule)", type: "Federal regulation", treatment: "Set aside / inoperative", pinpoint: "§ 910.2" },
    ],
    caveats: [
      "Enforceability depends on the governing state's law and choice-of-law clause.",
      "Different rules apply to sale-of-business and equity-holder non-competes.",
    ],
    provenance: [
      "Drafting model produced an initial thesis.",
      "Citation Verifier rejected the unsupported 'generally enforceable' claim.",
      "Good-Law Citator caught reliance on the vacated FTC Rule.",
      "Adversarial Reviewer reframed the answer as jurisdiction-dependent.",
      "Provenance agent scored confidence at 86% and cleared the abstention gate.",
    ],
  },
  "fair-use": {
    draftThesis:
      "Using a copyrighted work to train a commercial AI model is automatically fair use because the output is transformative.",
    verifiedAnswer:
      "Not automatic. Fair use is a four-factor analysis under 17 U.S.C. § 107, and 'transformative' is one consideration within factor one, not a safe harbor. Andy Warhol Foundation v. Goldsmith, 598 U.S. 508 (2023) narrowed the transformative-use inquiry and emphasized the commercial purpose and degree of substitution. Whether AI-training use is fair remains unsettled and fact-specific; the draft's categorical claim was rejected.",
    confidence: 78,
    confidenceLabel: "Moderate — unsettled area of law",
    agents: [
      {
        id: "citation",
        name: "Citation Verifier",
        role: "Confirms each authority exists and supports the proposition",
        status: "fail",
        summary: "Draft's categorical 'automatically fair use' is unsupported by any authority.",
        findings: [
          "No statute or holding makes training categorically fair use.",
          "17 U.S.C. § 107 requires a four-factor balancing test.",
        ],
      },
      {
        id: "good-law",
        name: "Good-Law Citator",
        role: "Checks that cited authority is still good law",
        status: "flag",
        summary: "Transformative-use framing must account for Warhol (2023).",
        findings: [
          "Andy Warhol Found. v. Goldsmith, 598 U.S. 508 (2023): good law; narrows factor one.",
          "Pre-Warhol broad 'transformative' language is no longer reliable.",
        ],
      },
      {
        id: "adversarial",
        name: "Adversarial Reviewer",
        role: "Argues the opposing position to expose gaps",
        status: "pass",
        summary: "Surfaced market-substitution and licensing-market arguments.",
        findings: [
          "Factor four (market effect) weighs heavily where licensing markets exist.",
          "Active litigation shows courts are split — no categorical rule.",
        ],
      },
      {
        id: "provenance",
        name: "Provenance & Confidence",
        role: "Assembles audit trail and scores confidence",
        status: "flag",
        summary: "Confidence capped: genuinely unsettled; answer abstains from a firm prediction.",
        findings: [
          "Answer reframed as a factor analysis, not a yes/no.",
          "Confidence lowered to reflect open litigation.",
        ],
      },
    ],
    citations: [
      { authority: "17 U.S.C. § 107", type: "Federal statute", treatment: "Good law", pinpoint: "§ 107(1)-(4)" },
      { authority: "Andy Warhol Found. v. Goldsmith", type: "U.S. Supreme Court", treatment: "Good law", pinpoint: "598 U.S. 508 (2023)" },
    ],
    caveats: [
      "AI-training fair use is the subject of active, unresolved litigation.",
      "Outcome depends on the specific use, work, and market.",
    ],
    provenance: [
      "Drafting model produced an overbroad thesis.",
      "Citation Verifier failed the categorical claim.",
      "Good-Law Citator anchored the analysis to Warhol (2023).",
      "Adversarial Reviewer added market-effect counterarguments.",
      "Provenance agent capped confidence and reframed as a factor test.",
    ],
  },
  "at-will": {
    draftThesis:
      "An at-will employee can be fired for any reason at all, so a termination can never be challenged.",
    verifiedAnswer:
      "Overbroad. At-will employment permits termination for any reason OR no reason, but NOT for an unlawful reason. Anti-discrimination statutes (e.g., Title VII, 42 U.S.C. § 2000e-2), anti-retaliation provisions, and public-policy exceptions all constrain at-will discharge. The draft's 'can never be challenged' was rejected.",
    confidence: 91,
    confidenceLabel: "High",
    agents: [
      {
        id: "citation",
        name: "Citation Verifier",
        role: "Confirms each authority exists and supports the proposition",
        status: "flag",
        summary: "Draft ignored statutory exceptions to at-will doctrine.",
        findings: [
          "Title VII, 42 U.S.C. § 2000e-2 bars protected-class discrimination.",
          "Public-policy and retaliation exceptions are well established.",
        ],
      },
      {
        id: "good-law",
        name: "Good-Law Citator",
        role: "Checks that cited authority is still good law",
        status: "pass",
        summary: "Cited statutory exceptions are current.",
        findings: ["Title VII remains in force.", "No superseding authority identified."],
      },
      {
        id: "adversarial",
        name: "Adversarial Reviewer",
        role: "Argues the opposing position to expose gaps",
        status: "pass",
        summary: "Confirmed exceptions are narrow but real.",
        findings: [
          "Employer still need not show 'good cause' absent a contract.",
          "Burden is on the employee to prove an unlawful motive.",
        ],
      },
      {
        id: "provenance",
        name: "Provenance & Confidence",
        role: "Assembles audit trail and scores confidence",
        status: "pass",
        summary: "Clean verification; high confidence.",
        findings: ["All statements mapped to current statutes.", "No abstention triggered."],
      },
    ],
    citations: [
      { authority: "42 U.S.C. § 2000e-2 (Title VII)", type: "Federal statute", treatment: "Good law", pinpoint: "§ 2000e-2(a)" },
    ],
    caveats: [
      "State law adds further exceptions (implied contract, covenant of good faith).",
      "Outcome depends on proof of an unlawful motive.",
    ],
    provenance: [
      "Drafting model overstated the at-will rule.",
      "Citation Verifier flagged missing statutory exceptions.",
      "Good-Law Citator confirmed exceptions remain current.",
      "Adversarial Reviewer bounded the exceptions.",
      "Provenance agent scored confidence at 91%.",
    ],
  },
};

const SEED_QUESTIONS = [
  { key: "non-compete", label: "Is a nationwide employee non-compete enforceable?", jurisdiction: "United States (federal + state)" },
  { key: "fair-use", label: "Is training an AI model on copyrighted works fair use?", jurisdiction: "United States (federal)" },
  { key: "at-will", label: "Can an at-will employee challenge their termination?", jurisdiction: "United States (federal + state)" },
];

function pickCurated(question: string) {
  const q = question.toLowerCase();
  if (q.includes("non-compete") || q.includes("noncompete") || q.includes("non compete") || q.includes("compete")) return CURATED["non-compete"];
  if (q.includes("fair use") || q.includes("copyright") || q.includes("train") || q.includes("model")) return CURATED["fair-use"];
  if (q.includes("at-will") || q.includes("at will") || q.includes("fired") || q.includes("terminat")) return CURATED["at-will"];
  return CURATED["non-compete"];
}


// ── Routes ─────────────────────────────────────────────────────────────────────

// Seed example questions for the workspace UI (no auth needed to list).
router.get("/legal-verify/scenarios", (_req, res) => {
  res.json({ scenarios: SEED_QUESTIONS });
});

router.post("/legal-verify", requireClerkAuth, async (req, res) => {
  const question = typeof req.body?.question === "string" ? req.body.question.trim() : "";
  const jurisdiction = typeof req.body?.jurisdiction === "string" ? req.body.jurisdiction.trim() : "";

  if (!question || question.length < 6) {
    return res.status(400).json({ error: "Please enter a legal question (at least a few words)." });
  }
  if (question.length > 1000) {
    return res.status(400).json({ error: "Question is too long. Please keep it under 1000 characters." });
  }

  try {
    if (!isGeminiConfigured()) throw new Error("gemini_not_configured");
    const { result, manifest } = await runGemini(question, jurisdiction);
    // Ledger write is best-effort and must never break the response.
    const runId = await recordRun({ manifest, createdBy: (req as any).clerkUserId ?? null });
    return res.json({ ...result, audit: buildAudit(manifest, runId !== null) });
  } catch (err: any) {
    // HYBRID fallback — never break the demo. Curated answers run through the same
    // deterministic reconciliation layer so the verdict + provenance stay consistent.
    // Curated fixtures are hand-tuned and not calibrated; we say so honestly.
    console.warn("[legal-verify] Gemini path failed, using curated fallback:", err?.message ?? err);
    const curated = pickCurated(question);
    const result = finalize(
      {
        ...curated,
        rawConfidence: curated.confidence,
        calibration: { applied: false, basis: "curated fixture (hand-tuned, not calibrated)" },
      },
      {
        source: "curated",
        question,
        jurisdiction,
        passes: [
          "Curated verification scenario (live model unavailable)",
          "Deterministic reconciliation layer (rule-based confidence + verdict)",
        ],
      },
    );
    // Curated runs are auditable too: persist a curated manifest so EVERY
    // /legal-verify invocation lands in the ledger, not just the live-model path.
    const manifest = buildCuratedManifest(result, question, jurisdiction);
    const runId = await recordRun({ manifest, createdBy: (req as any).clerkUserId ?? null });
    return res.json({ ...result, audit: buildAudit(manifest, runId !== null) });
  }
});

// ── Admin: run ledger inspection + replay ──────────────────────────────────────

// List recent runs (most recent first).
router.get("/legal-verify/runs", requireClerkAdmin, async (req, res) => {
  const limit = Number.parseInt(String(req.query.limit ?? "50"), 10) || 50;
  try {
    const runs = await listRuns(limit);
    const stabilityMap = await buildStabilityMap(runs.map((r) => r.runId));
    const runsWithStability = runs.map((r) => ({
      ...r,
      stability: stabilityMap.get(r.runId) ?? NOT_REPLAYED,
    }));
    res.json({ runs: runsWithStability, engineVersion: ENGINE_VERSION });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to list runs.", detail: err?.message ?? String(err) });
  }
});

// Fetch a single stored run (full manifest).
router.get("/legal-verify/runs/:runId", requireClerkAdmin, async (req, res) => {
  try {
    const run = await getRun(req.params.runId);
    if (!run) return res.status(404).json({ error: "Run not found." });
    res.json({ run });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to fetch run.", detail: err?.message ?? String(err) });
  }
});

// Replay a stored run under pinned config, then return a structured stability
// diff. The model is stochastic, so we do NOT expect bit-identical output — we
// expect the VERDICT and the GROUNDED CITATION SET to be stable and the
// confidence to stay within tolerance.
router.post("/legal-verify/replay/:runId", requireClerkAdmin, async (req, res) => {
  try {
    const original = await getRun(req.params.runId);
    if (!original) return res.status(404).json({ error: "Run not found." });

    if (original.source !== "ai") {
      return res.status(400).json({ error: "Only live-model runs are replayable; curated fixtures are deterministic by construction." });
    }
    if (!isGeminiConfigured()) {
      return res.status(503).json({ error: "Live model unavailable; cannot replay." });
    }

    // Replay under the ORIGINAL run's pinned config (stored model id + pass
    // temperatures), not the current global defaults. Prompt/engine versions
    // cannot be reconstructed (we do not store historical prompt text), so the
    // diff below surfaces any version drift explicitly instead of hiding it.
    const { result, manifest, replayRunId, diff, stable, explanation } = await performReplay(
      original,
      (req as any).clerkUserId ?? null,
    );
    const origGrounded = diff.originalGroundedCitations.length;
    const replayGrounded = diff.replayGroundedCitations.length;

    res.json({
      stable,
      diff,
      explanation,
      original: {
        runId: original.runId,
        verdict: original.verdict,
        confidence: original.confidence,
        rawConfidence: original.rawConfidence,
        groundedCitationCount: origGrounded,
        engineVersion: original.engineVersion,
        createdAt: original.createdAt,
      },
      replay: {
        runId: replayRunId ?? manifest.runId,
        persisted: replayRunId !== null,
        verdict: result.verdict,
        confidence: manifest.confidence,
        rawConfidence: manifest.rawConfidence,
        groundedCitationCount: replayGrounded,
        engineVersion: manifest.engineVersion,
        audit: buildAudit(manifest, replayRunId !== null),
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: "Replay failed.", detail: err?.message ?? String(err) });
  }
});

// Batch re-replay every STALE live run so stability badges stay fresh without a
// human re-running each one. A run is "stale" when it has never been replayed,
// or when its most recent replay is older than the threshold. Curated runs and
// replay rows are skipped (only original source="ai" runs are candidates). The
// replays are persisted, so the next /runs list reflects updated stability.
const STALE_REPLAY_DEFAULT_HOURS = 24;
const STALE_REPLAY_MAX_BATCH = 10; // cap model calls per invocation

router.post("/legal-verify/replay-stale", requireClerkAdmin, async (req, res) => {
  try {
    if (!isGeminiConfigured()) {
      return res.status(503).json({ error: "Live model unavailable; cannot replay." });
    }

    const rawHours = Number(req.query.thresholdHours ?? req.body?.thresholdHours);
    const thresholdHours = Number.isFinite(rawHours) && rawHours >= 0 ? rawHours : STALE_REPLAY_DEFAULT_HOURS;
    const thresholdMs = thresholdHours * 60 * 60 * 1000;

    const rawMax = Number(req.query.max ?? req.body?.max);
    const maxBatch =
      Number.isFinite(rawMax) && rawMax >= 1 ? Math.min(Math.floor(rawMax), STALE_REPLAY_MAX_BATCH) : STALE_REPLAY_MAX_BATCH;

    // Candidate set: all live original runs. Then keep only the stale ones.
    const originals = await listReplayableOriginals();
    const latestReplays = await getLatestReplaysByOriginal(originals.map((o) => o.runId));
    const now = Date.now();
    const stale = originals.filter((o) => {
      const latest = latestReplays.get(o.runId);
      if (!latest) return true; // never replayed
      const replayedAt = latest.createdAt ? new Date(latest.createdAt).getTime() : 0;
      return now - replayedAt > thresholdMs;
    });

    const batch = stale.slice(0, maxBatch);
    const fullRows = await getRunsByIds(batch.map((b) => b.runId));
    const rowById = new Map(fullRows.map((r) => [r.runId, r]));
    const userId = (req as any).clerkUserId ?? null;

    const results: Array<{
      runId: string;
      question: string;
      stable: boolean | null;
      primaryReason: string | null;
      replayRunId: string | null;
      persisted: boolean;
      error: string | null;
    }> = [];

    // Replay sequentially: each replay is a live model call, and the engine's
    // grounding retrieval is shared state we don't want to hammer concurrently.
    for (const candidate of batch) {
      const original = rowById.get(candidate.runId);
      if (!original) {
        results.push({
          runId: candidate.runId,
          question: "",
          stable: null,
          primaryReason: null,
          replayRunId: null,
          persisted: false,
          error: "Run row not found.",
        });
        continue;
      }
      try {
        const { replayRunId, stable, explanation } = await performReplay(original, userId);
        results.push({
          runId: original.runId,
          question: original.question,
          stable,
          primaryReason: stable ? null : explanation.primaryReason,
          replayRunId: replayRunId ?? null,
          persisted: replayRunId !== null,
          error: null,
        });
      } catch (err: any) {
        // One failing replay must not abort the whole batch.
        console.warn("[legal-verify] batch replay failed for", original.runId, err?.message ?? err);
        results.push({
          runId: original.runId,
          question: original.question,
          stable: null,
          primaryReason: null,
          replayRunId: null,
          persisted: false,
          error: err?.message ?? String(err),
        });
      }
    }

    const replayed = results.filter((r) => r.error === null).length;
    res.json({
      thresholdHours,
      scanned: originals.length,
      staleFound: stale.length,
      replayed,
      failed: results.length - replayed,
      skippedDueToCap: Math.max(0, stale.length - batch.length),
      newlyUnstable: results.filter((r) => r.stable === false).length,
      results,
    });
  } catch (err: any) {
    res.status(500).json({ error: "Batch replay failed.", detail: err?.message ?? String(err) });
  }
});

export default router;
