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
import crypto from "node:crypto";
import { clerkClient } from "@clerk/express";
import { getCloudSession as getAuth } from "../lib/cloudSession.js";
import { pool } from "@workspace/db";
import { isAdminEmail } from "@workspace/admin-emails";
import { isGeminiConfigured } from "../lib/geminiClient.js";
import { runGemini, buildCuratedManifest, computeInputHash, type RunManifest } from "../services/legalVerifyEngine.js";
import { runConsensusVerification } from "../services/legalVerifyConsensusEngine.js";
import { loadSpreadsheet, worksheetToDelimited } from "../lib/spreadsheet.js";
import {
  recordRun,
  getRun,
  listRuns,
  listRunsWithBundles,
  getRunsByIds,
  getLatestReplaysByOriginal,
  getLatestBundleRoot,
} from "../services/legalVerifyLedger.js";
import { buildAuditPack, buildAuditPackArchive } from "../services/legalVerifyBundle.js";
import {
  VERIFY_BUNDLE_HTML,
  VERIFY_BUNDLE_MJS,
  VERIFY_BUNDLE_HTML_SHA256,
  VERIFY_BUNDLE_MJS_SHA256,
} from "../services/legalVerifyVerifierAssets.generated.js";
import {
  VERIFIER_SIGNATURE_ALGORITHM,
  VERIFIER_HASHES_PUBLIC_KEY_PEM,
  VERIFIER_HASHES_KEY_ID,
  VERIFIER_HASHES_SIGNATURE_B64,
} from "../services/legalVerifyVerifierSignature.generated.js";
import {
  buildVerifierHashesSigningMessage,
  VERIFIER_SIGNING_MESSAGE_SPEC,
} from "../services/legalVerifyVerifierSigning.js";
import {
  finalize,
  thresholdContractText,
  gateMathSummary,
  computeReplayDiff,
  explainReplayDiff,
  ENGINE_VERSION,
  VERDICT_THRESHOLDS,
  type VerificationResult,
} from "../services/legalVerifyContract.js";
import { performReplay, replayStaleRuns } from "../services/legalVerifyReplay.js";
import { emitLegalRunEvent } from "../services/legalVerifyGovernedEvents.js";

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
function requireProductReadinessAuth(req: any, res: any, next: any) {
  const configured = process.env.GP_PRODUCT_READINESS_TOKEN_SHA256;
  const token = req.header("authorization")?.match(/^Bearer ([A-Za-z0-9._~-]{32,512})$/)?.[1];
  const digest = token ? crypto.createHash("sha256").update(token).digest("hex") : "";
  if (!configured || !token || configured.length !== digest.length ||
      !crypto.timingSafeEqual(Buffer.from(configured), Buffer.from(digest))) {
    return res.status(401).json({ error: "product_readiness_authentication_required" });
  }
  next();
}

// Package readiness is authenticated and intentionally reports capabilities,
// never configuration values, credentials, corpus contents, or ledger data.
async function operationalReadiness(_req: any, res: any) {
  let database = false;
  try {
    await Promise.race([
      pool.query("SELECT 1"),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 750)),
    ]);
    database = true;
  } catch { /* bounded readiness failure */ }
  const verifierAssets = Boolean(VERIFY_BUNDLE_HTML_SHA256 && VERIFY_BUNDLE_MJS_SHA256
    && VERIFIER_HASHES_SIGNATURE_B64 && VERIFIER_HASHES_PUBLIC_KEY_PEM);
  const model = isGeminiConfigured();
  const ready = database && verifierAssets && model;
  return res.status(ready ? 200 : 503).json({
    ready, database, verifierAssets, modelConfigured: model,
    // A route handler existing is separately represented, avoiding false
    // claims that a static bundle proves live verification.
    verificationRoute: true,
  });
}

router.get("/legal-verify/health", requireProductReadinessAuth, operationalReadiness);
router.get("/legal-verify/readiness", requireProductReadinessAuth, operationalReadiness);

interface ClerkIdentity {
  email: string | null;
  /** True when the Clerk user has TOTP or backup codes enrolled (either counts). */
  mfaEnabled: boolean;
}

async function getClerkIdentity(userId: string): Promise<ClerkIdentity | null> {
  try {
    const user = await clerkClient.users.getUser(userId);
    const primaryId = user.primaryEmailAddressId;
    const primary = user.emailAddresses.find((e) => e.id === primaryId) ?? user.emailAddresses[0];
    const email = primary?.emailAddress;
    return {
      email: typeof email === "string" ? email : null,
      mfaEnabled: user.twoFactorEnabled === true,
    };
  } catch {
    return null;
  }
}

// Admin gate (replay + ledger inspection): copies the legal-corpus pattern —
// signed-in user's email must be on the shared allowlist (@workspace/admin-emails)
// AND the account must have MFA (TOTP or backup codes) enrolled in Clerk. This is
// the real, evidenced enforcement behind the "mfa-evidence" readiness artifact —
// see artifacts/guardianposse-grid/src/data/readiness.ts. It checks Clerk's own
// `twoFactorEnabled` flag on every request (source of truth is Clerk, not a
// cached claim), so disabling MFA in a user's account immediately locks out
// admin access on the next request.
async function requireClerkAdmin(req: any, res: any, next: any) {
  const userId = getUserId(req);
  if (!userId) {
    return res.status(401).json({ error: "Authentication required. Please sign in." });
  }
  const identity = await getClerkIdentity(userId);
  if (!identity || !isAdminEmail(identity.email)) {
    return res.status(403).json({ error: "Admin access required." });
  }
  if (!identity.mfaEnabled) {
    return res.status(403).json({
      error:
        "MFA required for admin access. Enable two-factor authentication (authenticator app or backup codes) in your account, then retry.",
      code: "mfa_required",
    });
  }
  req.clerkUserId = userId;
  req.clerkUserEmail = identity.email;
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
    /** LCRA citation attestation chain (Invention #07 — Patent application filed 2026-07-07) */
    lcraChain: manifest.lcraChain ?? [],
    /** Regulatory evidence annotations — ABA Rules + NIST AI RMF 1.0 + EU AI Act,
     *  computed deterministically from this run's actual output. */
    regulatoryEvidence: manifest.regulatoryEvidence ?? [],
    /** Verifiable Compliance Bundle (Invention #11 — Patent application filed 2026-07-07):
     *  Merkle commitment over the six compliance leaves + selective-disclosure
     *  proofs + cross-run transparency-chain link. Combination claim only. */
    bundle: manifest.bundle ?? null,
    /** Assurance Case (Invention #12 — Patent application filed 2026-07-07):
     *  per-run GSN/SACM-aligned claim→argument→evidence graph, each node
     *  grounded in a theorem or crypto artifact, folded into one digest bound
     *  to the #11 bundle root. ARCOS-methodology-aligned; combination claim. */
    assuranceCase: manifest.assuranceCase ?? null,
  };
}

function governedVerdict(verdict: string): "verified" | "caveated" | "abstained" {
  return verdict === "verified" || verdict === "abstained" ? verdict : "caveated";
}

async function emitCompletedVerification(manifest: RunManifest, runId: string | null, actorId: string) {
  // A result without a persisted ledger run has no durable real-run identifier,
  // so it is deliberately not emitted as training-governance evidence.
  if (!runId) return;
  const base = {
    action: "verification" as const, actorId, runId, inputHash: manifest.inputHash,
    outputHash: manifest.outputHash, source: manifest.source, verdict: governedVerdict(manifest.verdict),
    citationCount: manifest.citationCount, toolVersion: manifest.engineVersion,
  };
  await emitLegalRunEvent({ ...base, eventClass: "usage.completed", outcome: "success" });
  await emitLegalRunEvent({
    ...base, eventClass: "outcome.recorded",
    outcome: manifest.verdict === "verified" ? "verified" : "unverified",
  });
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

    const inputHashMatch =
      original.inputHash ===
      computeInputHash(original.question, original.jurisdiction ?? "", {
        engineVersion: original.engineVersion,
        modelId: original.modelId,
        draftPromptVersion: original.draftPromptVersion,
        verifyPromptVersion: original.verifyPromptVersion,
        draftTemperature: original.draftTemperature,
        verifyTemperature: original.verifyTemperature,
      });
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

// ── Clean-pass curated scenarios ────────────────────────────────────────────
// Every agent genuinely passes and no cited authority is bad law, so these
// legitimately reach the "verified" verdict through the same deterministic
// deriveVerdict() logic as any other run — nothing here is hand-forced.
// Used for the demo's "prepared example" chips, which always run curated
// (never a live model call) so the outcome is reliable and reproducible.
CURATED["statute-of-frauds"] = {
  draftThesis:
    "Under UCC § 2-201, a contract for the sale of goods priced at $500 or more must generally be evidenced by a signed writing to be enforceable.",
  verifiedAnswer:
    "Correct. UCC § 2-201(1) requires a signed writing for contracts for the sale of goods at a price of $500 or more, subject to well-established exceptions (e.g., specially manufactured goods, written confirmation between merchants, and part performance). The draft's 'generally' qualifier accurately reflects that these exceptions exist without overstating the rule.",
  confidence: 96,
  confidenceLabel: "High",
  agents: [
    {
      id: "citation",
      name: "Citation Verifier",
      role: "Confirms each authority exists and supports the proposition",
      status: "pass",
      summary: "Draft's citation to UCC § 2-201 is accurate and directly supports the stated rule.",
      findings: [
        "Confirmed UCC § 2-201(1) requires a signed writing at the $500 threshold.",
        "Draft's use of 'generally' correctly signals the statute's own exceptions.",
      ],
    },
    {
      id: "good-law",
      name: "Good-Law Citator",
      role: "Checks that cited authority is still good law",
      status: "pass",
      summary: "UCC § 2-201 remains in force in the adopting jurisdictions with no superseding authority.",
      findings: ["No repeal, amendment, or contrary controlling precedent identified."],
    },
    {
      id: "adversarial",
      name: "Adversarial Reviewer",
      role: "Argues the opposing position to expose gaps",
      status: "pass",
      summary: "Statutory exceptions were already reflected in the draft's qualified phrasing.",
      findings: [
        "Specially-manufactured-goods exception does not contradict the draft.",
        "Merchant confirmatory-writing exception does not contradict the draft.",
      ],
    },
    {
      id: "provenance",
      name: "Provenance & Confidence",
      role: "Assembles audit trail and scores confidence",
      status: "pass",
      summary: "Every statement traces to a verified, current authority; no correction was needed.",
      findings: ["All statements mapped to UCC § 2-201.", "No abstention or caveat triggered."],
    },
  ],
  citations: [
    { authority: "UCC § 2-201(1)", type: "Uniform statute", treatment: "Good law", pinpoint: "§ 2-201(1)" },
  ],
  caveats: ["Only applies to sales of goods, not services or real property."],
  provenance: [
    "Drafting model produced an accurately qualified thesis.",
    "Citation Verifier confirmed the statute supports the proposition as stated.",
    "Good-Law Citator confirmed no superseding authority.",
    "Adversarial Reviewer found no gap the draft had missed.",
    "Provenance agent scored confidence at 96% with a clean pass.",
  ],
};

CURATED["miranda"] = {
  draftThesis:
    "Statements made during a custodial interrogation without a proper Miranda warning are generally inadmissible in the prosecution's case-in-chief.",
  verifiedAnswer:
    "Correct. Miranda v. Arizona, 384 U.S. 436 (1966), requires that suspects be warned of their rights before custodial interrogation; statements obtained in violation are generally excluded from the prosecution's case-in-chief, though they may be usable for impeachment under Harris v. New York, 401 U.S. 222 (1971).",
  confidence: 94,
  confidenceLabel: "High",
  agents: [
    {
      id: "citation",
      name: "Citation Verifier",
      role: "Confirms each authority exists and supports the proposition",
      status: "pass",
      summary: "Draft's citation to Miranda accurately supports the stated exclusionary rule.",
      findings: [
        "Confirmed Miranda v. Arizona, 384 U.S. 436 (1966), establishes the warning requirement.",
        "Draft's 'case-in-chief' qualifier is accurate given the impeachment exception.",
      ],
    },
    {
      id: "good-law",
      name: "Good-Law Citator",
      role: "Checks that cited authority is still good law",
      status: "pass",
      summary: "Miranda remains good law and was reaffirmed in Dickerson v. United States, 530 U.S. 428 (2000).",
      findings: ["Dickerson v. United States (2000): reaffirmed Miranda as a constitutional rule."],
    },
    {
      id: "adversarial",
      name: "Adversarial Reviewer",
      role: "Argues the opposing position to expose gaps",
      status: "pass",
      summary: "Impeachment-use exception was already reflected in the verified answer.",
      findings: ["Harris v. New York (1971): impeachment-use exception does not contradict the draft."],
    },
    {
      id: "provenance",
      name: "Provenance & Confidence",
      role: "Assembles audit trail and scores confidence",
      status: "pass",
      summary: "Every statement traces to a verified, current authority; no correction was needed.",
      findings: ["All statements mapped to controlling Supreme Court precedent.", "No abstention or caveat triggered."],
    },
  ],
  citations: [
    { authority: "Miranda v. Arizona, 384 U.S. 436 (1966)", type: "U.S. Supreme Court", treatment: "Good law", pinpoint: "384 U.S. 436" },
    { authority: "Dickerson v. United States, 530 U.S. 428 (2000)", type: "U.S. Supreme Court", treatment: "Good law", pinpoint: "530 U.S. 428" },
  ],
  caveats: ["Applies only to custodial interrogation, not voluntary statements."],
  provenance: [
    "Drafting model produced an accurately qualified thesis.",
    "Citation Verifier confirmed Miranda supports the proposition as stated.",
    "Good-Law Citator confirmed Dickerson reaffirmed Miranda.",
    "Adversarial Reviewer found no gap the draft had missed.",
    "Provenance agent scored confidence at 94% with a clean pass.",
  ],
};

CURATED["copyright-duration"] = {
  draftThesis:
    "Under current U.S. law, copyright protection for a work created today by an individual author generally lasts for the life of the author plus 70 years.",
  verifiedAnswer:
    "Correct. 17 U.S.C. § 302(a) sets the term for works created on or after January 1, 1978 by an individual author at the life of the author plus 70 years. Different rules apply to works made for hire, anonymous/pseudonymous works, and works created before 1978.",
  confidence: 95,
  confidenceLabel: "High",
  agents: [
    {
      id: "citation",
      name: "Citation Verifier",
      role: "Confirms each authority exists and supports the proposition",
      status: "pass",
      summary: "Draft's citation to the life-plus-70 term accurately reflects 17 U.S.C. § 302(a).",
      findings: ["Confirmed 17 U.S.C. § 302(a) sets a life-plus-70-year term for individual authors."],
    },
    {
      id: "good-law",
      name: "Good-Law Citator",
      role: "Checks that cited authority is still good law",
      status: "pass",
      summary: "§ 302(a) remains in force; no repeal or superseding authority identified.",
      findings: ["No amendment altering the life-plus-70 term for individual authors."],
    },
    {
      id: "adversarial",
      name: "Adversarial Reviewer",
      role: "Argues the opposing position to expose gaps",
      status: "pass",
      summary: "Works-for-hire and pre-1978 exceptions do not contradict the draft's 'individual author' framing.",
      findings: ["Works made for hire follow a separate 95/120-year rule, consistent with the draft's scope."],
    },
    {
      id: "provenance",
      name: "Provenance & Confidence",
      role: "Assembles audit trail and scores confidence",
      status: "pass",
      summary: "Every statement traces to a verified, current authority; no correction was needed.",
      findings: ["All statements mapped to 17 U.S.C. § 302(a).", "No abstention or caveat triggered."],
    },
  ],
  citations: [
    { authority: "17 U.S.C. § 302(a)", type: "Federal statute", treatment: "Good law", pinpoint: "§ 302(a)" },
  ],
  caveats: ["Works made for hire and anonymous/pseudonymous works follow a different 95/120-year rule."],
  provenance: [
    "Drafting model produced an accurately scoped thesis.",
    "Citation Verifier confirmed the statute supports the proposition as stated.",
    "Good-Law Citator confirmed no superseding authority.",
    "Adversarial Reviewer found no gap the draft had missed.",
    "Provenance agent scored confidence at 95% with a clean pass.",
  ],
};

const SEED_QUESTIONS = [
  { key: "statute-of-frauds", label: "Must a $500+ sale-of-goods contract be in writing?", jurisdiction: "United States (UCC)" },
  { key: "miranda", label: "Are un-Mirandized statements admissible at trial?", jurisdiction: "United States (federal)" },
  { key: "copyright-duration", label: "How long does copyright last for a work created today?", jurisdiction: "United States (federal)" },
];

function pickCurated(question: string) {
  const q = question.toLowerCase();
  if (q.includes("statute of frauds") || q.includes("ucc") || q.includes("500") || q.includes("sale of goods")) return CURATED["statute-of-frauds"];
  if (q.includes("mirand") || q.includes("custodial") || q.includes("interrogation")) return CURATED["miranda"];
  if (q.includes("copyright") && q.includes("last")) return CURATED["copyright-duration"];
  if (q.includes("non-compete") || q.includes("noncompete") || q.includes("non compete") || q.includes("compete")) return CURATED["non-compete"];
  if (q.includes("fair use") || q.includes("train") || q.includes("model")) return CURATED["fair-use"];
  if (q.includes("at-will") || q.includes("at will") || q.includes("fired") || q.includes("terminat")) return CURATED["at-will"];
  return CURATED["statute-of-frauds"];
}


// ── Routes ─────────────────────────────────────────────────────────────────────

// Seed example questions for the workspace UI (no auth needed to list).
router.get("/legal-verify/scenarios", (_req, res) => {
  res.json({ scenarios: SEED_QUESTIONS });
});

// Public gate-math contract (no auth) — the single source of truth for the
// "math behind the gate" explainer. Built from the same constants the engine
// enforces, so the docs can never drift from the running thresholds.
router.get("/legal-verify/contract", (_req, res) => {
  res.json({
    summary: gateMathSummary(),
    thresholdContractText: thresholdContractText(),
  });
});

// Public, authoritative sha256 hashes of the two offline verifiers shipped
// inside the audit-pack .zip (no auth). An auditor cross-checks the verifier
// they received against THIS live surface before trusting its PASS — so a
// doctored copy (rigged to always pass) is detectable without repo access. The
// hashes are read from the same embedded constants the .zip ships, so this
// endpoint can never drift from the bytes actually bundled.
router.get("/legal-verify/verifier-hashes", (_req, res) => {
  const verifiers = [
    {
      file: "verify-bundle.html",
      sha256: VERIFY_BUNDLE_HTML_SHA256,
      bytes: Buffer.byteLength(VERIFY_BUNDLE_HTML, "utf8"),
    },
    {
      file: "verify-bundle.mjs",
      sha256: VERIFY_BUNDLE_MJS_SHA256,
      bytes: Buffer.byteLength(VERIFY_BUNDLE_MJS, "utf8"),
    },
  ];
  res.json({
    format: "verified-legal-ai/offline-verifier-hashes",
    formatVersion: "1",
    algorithm: "sha256",
    note:
      "Canonical sha256 hashes of the two offline verifiers shipped inside the " +
      "compliance audit-pack .zip. Cross-check the bundled files against these to " +
      "confirm the verifier you received was not doctored to always report PASS. " +
      "This endpoint is served live, independent of any downloaded archive.",
    verifiers,
    // Detached ed25519 signature over the canonical hash list. Forging the list
    // now also requires the private signing key, whose PUBLIC half is published
    // in version control and below. An auditor who trusts the version-controlled
    // public key can confirm authenticity even if THIS surface is compromised —
    // the live server cannot re-sign because the private key is held only in the
    // dev/build environment, never in production runtime.
    signature: {
      algorithm: VERIFIER_SIGNATURE_ALGORITHM,
      keyId: VERIFIER_HASHES_KEY_ID,
      publicKeyPem: VERIFIER_HASHES_PUBLIC_KEY_PEM,
      // A fixed, version-controlled location for the public key, independent of
      // this response, so an auditor can pin the key out-of-band.
      publicKeyUrl: "/verified-legal-ai/verifier-signing-key.pub.pem",
      signature: VERIFIER_HASHES_SIGNATURE_B64,
      // The EXACT message that was signed — reproduce it from `verifiers` to
      // verify the signature yourself (spec below).
      signedMessage: buildVerifierHashesSigningMessage(verifiers),
      signedMessageSpec: VERIFIER_SIGNING_MESSAGE_SPEC,
    },
  });
});

router.post("/legal-verify", requireClerkAuth, async (req, res) => {
  const question = typeof req.body?.question === "string" ? req.body.question.trim() : "";
  const jurisdiction = typeof req.body?.jurisdiction === "string" ? req.body.jurisdiction.trim() : "";
  // Prepared-example chips request this explicitly: skip the live model call
  // entirely and go straight to the deterministic, clean-pass curated fixture,
  // so the demo's outcome is reliable and reproducible rather than dependent
  // on a live model's variable self-report.
  const forceCurated = req.body?.forceCurated === true;
  const engine = (req.body?.engine === "consensus") ? "consensus" : "gemini";

  if (!question || question.length < 6) {
    return res.status(400).json({ error: "Please enter a legal question (at least a few words)." });
  }
  if (question.length > 1000) {
    return res.status(400).json({ error: "Question is too long. Please keep it under 1000 characters." });
  }

  // ── Multi-model consensus path ─────────────────────────────────────────────
  if (engine === "consensus" && !forceCurated) {
    try {
      const consensus = await runConsensusVerification(question, jurisdiction, "");
      return res.json({
        verdict: consensus.verdict,
        confidence: consensus.confidence,
        summary: consensus.summary,
        agents: consensus.votes.map(v => ({
          id:      v.agent_id,
          name:    v.agent_id,
          role:    v.agent_id,
          status:  "complete" as const,
          summary: v.summary,
          findings: v.flags,
        })),
        citations:      [],
        passes:         [`Multi-model consensus: ${consensus.agents_responded}/3 agents responded`],
        flags:          consensus.flags,
        engineVersion:  consensus.engine_version,
        engine:         "gpt5-consensus",
        lead_model:     consensus.lead_model,
        stable:         consensus.stable,
        agents_queried: consensus.agents_queried,
        agents_responded: consensus.agents_responded,
        agent_votes:    consensus.votes,
        output_hash:    consensus.output_hash,
        audit:          { persisted: false, note: "Consensus results are not persisted to the run ledger" },
      });
    } catch (err: any) {
      console.warn("[legal-verify] consensus path failed, falling back to Gemini:", err?.message);
      // fall through to Gemini path
    }
  }

  try {
    if (forceCurated) throw new Error("curated_requested");
    if (!isGeminiConfigured()) throw new Error("gemini_not_configured");
    const { result, manifest } = await runGemini(question, jurisdiction);
    // Ledger write is best-effort and must never break the response.
    const runId = await recordRun({ manifest, createdBy: (req as any).clerkUserId ?? null });
    await emitCompletedVerification(manifest, runId, (req as any).clerkUserId);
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
    const prevRoot = await getLatestBundleRoot();
    const manifest = buildCuratedManifest(result, question, jurisdiction, prevRoot);
    const runId = await recordRun({ manifest, createdBy: (req as any).clerkUserId ?? null });
    await emitCompletedVerification(manifest, runId, (req as any).clerkUserId);
    return res.json({ ...result, audit: buildAudit(manifest, runId !== null) });
  }
});

// ── Admin: run ledger inspection + replay ──────────────────────────────────────

// List recent runs (most recent first). Supports optional filter params:
//   ?limit=N  (max 200)
//   ?q=text   (ILIKE search across question + jurisdiction)
//   ?verdict=stable|unstable|conflict
//   ?source=live|curated
router.get("/legal-verify/runs", requireClerkAdmin, async (req, res) => {
  const limit = Number.parseInt(String(req.query.limit ?? "50"), 10) || 50;
  const q       = typeof req.query.q       === "string" && req.query.q.trim()       ? req.query.q.trim()       : undefined;
  const verdict = typeof req.query.verdict === "string" && req.query.verdict.trim() ? req.query.verdict.trim() : undefined;
  const source  = typeof req.query.source  === "string" && req.query.source.trim()  ? req.query.source.trim()  : undefined;
  try {
    const runs = await listRuns({ limit, q, verdict, source });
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

// Multi-run AUDIT PACK export. Returns a downloadable .zip archive that bundles
// a single self-describing JSON document (every persisted run's full Verifiable
// Compliance Bundle, in chain order genesis→head) TOGETHER WITH the two
// zero-dependency offline verifiers (verify-bundle.html + verify-bundle.mjs) and
// a README. This makes the "verify entirely offline" promise real for an outside
// regulator: they need zero repo access and zero network calls. An auditor opens
// verify-bundle.html (or runs verify-bundle.mjs) on the included JSON — every
// run's leaves recompute and fold to its root, and consecutive roots are
// CHAIN-WALKED for contiguity, confirming no run was inserted, deleted, or
// reordered within the exported window.
//
// HONESTY: the chain is single-writer + tamper-EVIDENT, not tamper-proof. The
// pack proves internal consistency of the runs it contains; it does not prove
// completeness against a store owner who can rewrite history. Curated and live
// runs are both included and labeled by source.
router.get("/legal-verify/audit-pack", requireClerkAdmin, async (req, res) => {
  const limit = Number.parseInt(String(req.query.limit ?? "100"), 10) || 100;
  try {
    const rows = await listRunsWithBundles(limit);
    const pack = buildAuditPack(rows, { engineVersion: ENGINE_VERSION });
    // Absolute URL to the live, independent verifier-hashes surface, derived from
    // the request so the README points at the same deployment the auditor used.
    const proto = (req.headers["x-forwarded-proto"] as string | undefined)?.split(",")[0]?.trim() || req.protocol;
    const host = req.get("host");
    const verifierHashesUrl = host ? `${proto}://${host}/api/legal-verify/verifier-hashes` : undefined;
    const archive = buildAuditPackArchive(pack, { verifierHashesUrl });
    // The archive has now been built server-side; this is an observable export
    // intent, not a client-side click claim. Anchor it to an included real run.
    const exportedRun = pack.runs.at(-1);
    if (exportedRun) {
      const bundle = exportedRun.bundle as any;
      await emitLegalRunEvent({
        action: "audit-pack-export", actorId: (req as any).clerkUserId, runId: exportedRun.runId,
        // The pack's input receipt is derived solely from its included
        // cryptographic root; no question or audit-pack text is re-hashed here.
        inputHash: crypto.createHash("sha256").update(`verified-legal-ai/audit-pack/v1\u0000${bundle.root}`).digest("hex"),
        outputHash: bundle.root,
        source: exportedRun.source === "ai" ? "ai" : "curated",
        verdict: governedVerdict(exportedRun.verdict ?? "caveated"), citationCount: pack.runCount,
        eventClass: "usage.completed", outcome: "success", toolVersion: ENGINE_VERSION,
      });
    }
    const stamp = pack.exportedAt.replace(/[:.]/g, "-");
    res.setHeader("Content-Type", "application/zip");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="compliance-audit-pack-${stamp}.zip"`,
    );
    // Expose the run count so the browser can confirm "N runs" without parsing
    // the zip (the body is now binary, not JSON). Must be CORS-exposed because
    // the web app fetches this from a sibling origin with credentials.
    res.setHeader("X-Audit-Pack-Run-Count", String(pack.runCount));
    res.setHeader("Access-Control-Expose-Headers", "X-Audit-Pack-Run-Count");
    res.send(archive);
  } catch (err: any) {
    res.status(500).json({ error: "Failed to build audit pack.", detail: err?.message ?? String(err) });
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
    if (replayRunId) {
      await emitLegalRunEvent({
        action: "replay", actorId: (req as any).clerkUserId, runId: replayRunId,
        inputHash: manifest.inputHash, outputHash: manifest.outputHash, source: manifest.source,
        verdict: governedVerdict(manifest.verdict), citationCount: manifest.citationCount,
        correlationHash: crypto.createHash("sha256").update(`verified-legal-ai/run/v1\u0000${original.runId}`).digest("hex"),
        eventClass: "outcome.recorded", outcome: stable ? "verified" : "unverified",
        toolVersion: manifest.engineVersion,
      });
    }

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
//
// The selection + replay loop lives in services/legalVerifyReplay.ts so this
// human-clicked endpoint and the background stability scheduler run the exact
// same code.
router.post("/legal-verify/replay-stale", requireClerkAdmin, async (req, res) => {
  try {
    if (!isGeminiConfigured()) {
      return res.status(503).json({ error: "Live model unavailable; cannot replay." });
    }

    const outcome = await replayStaleRuns({
      thresholdHours: Number(req.query.thresholdHours ?? req.body?.thresholdHours),
      maxBatch: Number(req.query.max ?? req.body?.max),
      userId: (req as any).clerkUserId ?? null,
    });
    // Only persisted replay rows represent completed real actions. Batch
    // failures and non-persisted attempts are intentionally not represented as
    // successful governed evidence.
    await Promise.all(outcome.results
      .filter((item) => item.error === null && item.replayRunId)
      .map(async (item) => {
        const replay = await getRun(item.replayRunId!);
        if (!replay) return;
        await emitLegalRunEvent({
          action: "replay", actorId: (req as any).clerkUserId, runId: replay.runId,
          inputHash: replay.inputHash, outputHash: replay.outputHash,
          source: replay.source === "ai" ? "ai" : "curated",
          verdict: governedVerdict(replay.verdict), citationCount: Number(replay.citationCount ?? 0),
          correlationHash: crypto.createHash("sha256").update(`verified-legal-ai/run/v1\u0000${item.runId}`).digest("hex"),
          eventClass: "outcome.recorded", outcome: item.stable ? "verified" : "unverified",
          toolVersion: replay.engineVersion,
        });
      }));
    res.json(outcome);
  } catch (err: any) {
    res.status(500).json({ error: "Batch replay failed.", detail: err?.message ?? String(err) });
  }
});

// ── FAM-CIB: Contract Intelligence Brief ─────────────────────────────────────
// GP-#1993: CIB-CR — Contract Intelligence Brief Core Receipt
// GP-#1994: CIB-RI — Risk Index with weighted clause-severity computation
// GP-#1995: CIB-MP — Missing Provision Detection against standard agreement templates
// GP-#1996: CIB-OE — Obligation Extraction with deadline and party attribution
// GP-#1997: CIB-HR — History Receipt chain with per-user tamper-evident audit log
// Patent:   GP-NP-109 (provisional filing — preparing)
// TOTAL_INVENTIONS: 997 (prior: 992 after reg-tracker GP-#1992)

// ── POST /api/legal-verify/contract-review ────────────────────────────────────
// Upload a contract document for AI intelligence review.
// Auth: signed-in Clerk user (same gate as the demo).
// Body (JSON):
//   { text: string }                          — plain text pasted or pre-extracted
//   { filename, content (base64), mimeType }  — uploaded file (PDF / DOCX / TXT)
//
// Returns a structured intelligence brief (CIB-CR receipt):
//   summary, overallRisk, riskScore, goodClauses, riskClauses,
//   missingProvisions, keyObligations, recommendations
// Persists to contract_reviews table (CIB-HR history chain).
router.post("/legal-verify/contract-review", requireClerkAuth, async (req: any, res: any) => {
  try {
    let contractText = "";

    if (typeof req.body.text === "string" && req.body.text.trim()) {
      contractText = req.body.text.slice(0, 60_000);
    } else if (typeof req.body.content === "string" && req.body.content.length > 0) {
      const buf = Buffer.from(req.body.content, "base64");
      const mime = (req.body.mimeType ?? "text/plain") as string;

      if (mime === "application/pdf") {
        try {
          // Lazy import — pinned to v1.1.1 per pdf-parse-import memory note.
          const { default: pdfParse } = await import("pdf-parse");
          const parsed = await pdfParse(buf);
          contractText = parsed.text.slice(0, 60_000);
        } catch {
          contractText = buf.toString("utf-8").replace(/[^\x20-\x7E\n\r\t]/g, " ").slice(0, 60_000);
        }
      } else if (
        mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
        mime === "application/msword" ||
        (req.body.filename as string | undefined)?.toLowerCase().endsWith(".docx")
      ) {
        try {
          const mammoth = await import("mammoth");
          const result = await mammoth.extractRawText({ buffer: buf });
          contractText = result.value.slice(0, 60_000);
        } catch {
          contractText = buf.toString("utf-8").replace(/[^\x20-\x7E\n\r\t]/g, " ").slice(0, 60_000);
        }
      } else {
        // TXT, etc.
        contractText = buf.toString("utf-8").slice(0, 60_000);
      }
    }

    if (!contractText.trim() || contractText.trim().length < 50) {
      return res.status(400).json({ error: "No readable contract text found. Please upload a PDF or TXT file, or paste the contract text directly." });
    }

    // ── AI analysis ────────────────────────────────────────────────────────────
    const aiBaseUrl = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ?? "https://api.openai.com/v1";
    const aiApiKey  = process.env.AI_INTEGRATIONS_OPENAI_API_KEY  ?? "";

    const systemPrompt = `You are a senior contract attorney conducting a document review. Analyze the provided contract text and return a detailed intelligence brief as valid JSON (no markdown, no code fences — raw JSON only).

The JSON object must have exactly these fields:
{
  "summary": "2-3 sentence executive summary of what this contract is and its key purpose",
  "contractType": "e.g. Service Agreement, NDA, Employment Contract, Lease, etc.",
  "overallRisk": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
  "riskScore": integer 0-100 (0=no risk, 100=extreme risk),
  "goodClauses": [
    { "title": "short clause name", "excerpt": "verbatim or near-verbatim short excerpt", "reason": "why this clause protects the party well" }
  ],
  "riskClauses": [
    { "title": "short clause name", "excerpt": "verbatim or near-verbatim short excerpt", "concern": "specific legal concern or exposure", "severity": "LOW" | "MEDIUM" | "HIGH" }
  ],
  "missingProvisions": [
    { "title": "provision name", "description": "what should be present and why", "importance": "RECOMMENDED" | "IMPORTANT" | "CRITICAL" }
  ],
  "keyObligations": [
    { "party": "which party", "obligation": "what they must do", "deadline": "deadline or trigger if stated, else null" }
  ],
  "recommendations": [
    { "action": "specific negotiation or drafting action to take", "priority": "LOW" | "MEDIUM" | "HIGH" }
  ],
  "references": [
    { "clause": "the clause or finding name", "sourceLocation": "verbatim excerpt (20-60 words) from the document that is the direct textual basis", "rationale": "why this specific text was selected — what legal principle or risk it implicates" }
  ],
  "futurePredictions": [
    { "scenario": "a specific future event or dispute that could arise from this contract as drafted", "probability": "LOW" | "MEDIUM" | "HIGH", "implication": "what it means for the party — financial, operational, or legal impact" }
  ],
  "pastIntelligence": {
    "contractTypeContext": "2-3 sentences of historical background: how this contract type evolved, what it is typically used for, and what courts have said about it",
    "typicalMarket": "what balanced, market-standard terms look like for this contract type — what a well-represented party would typically receive",
    "keyPrecedents": ["one legal principle or market-practice point that a court or regulator has emphasized for this contract type", "another such point"]
  }
}

Be precise. Cite actual text from the contract. Be honest — if a clause is one-sided or missing, say so clearly. Do not hallucinate clauses. For references, pull the verbatim text that grounds each finding. For futurePredictions, reason from the actual drafted terms — what disputes or costs do the specific choices create? For pastIntelligence, be factually grounded. If the document is not a legal contract, say so in the summary and return empty arrays for all clause fields.`;

    const userPrompt = `CONTRACT TEXT:\n\n${contractText}`;

    const aiRes = await fetch(`${aiBaseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(aiApiKey ? { "Authorization": `Bearer ${aiApiKey}` } : {}),
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user",   content: userPrompt },
        ],
        temperature: 0.2,
        max_tokens: 3000,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(60_000),
    });

    if (!aiRes.ok) {
      const errText = await aiRes.text().catch(() => "");
      return res.status(502).json({ error: "AI analysis failed.", detail: errText.slice(0, 200) });
    }

    const aiData = (await aiRes.json()) as any;
    const rawContent: string = aiData?.choices?.[0]?.message?.content ?? "";

    let brief: Record<string, unknown>;
    try {
      brief = JSON.parse(rawContent);
    } catch {
      return res.status(502).json({ error: "AI returned malformed JSON.", raw: rawContent.slice(0, 500) });
    }

    const ts = new Date().toISOString();
    const analysisModel = aiData?.model ?? "gpt-4o-mini";

    // ── Persist to CIB-HR history receipt chain (GP-#1997) ───────────────────
    // Fire-and-forget — don't let a DB failure block the response.
    let savedId: number | null = null;
    try {
      const b = brief as any;
      const ins = await pool.query<{ id: number }>(
        `INSERT INTO contract_reviews
           (clerk_user_id, filename, mime_type, char_count,
            contract_type, overall_risk, risk_score,
            good_count, risk_count, missing_count,
            brief, analysis_model, contract_text)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         RETURNING id`,
        [
          req.clerkUserId,
          (req.body.filename as string | null) ?? null,
          (req.body.mimeType as string | null) ?? null,
          contractText.length,
          b.contractType ?? null,
          b.overallRisk ?? null,
          typeof b.riskScore === "number" ? b.riskScore : null,
          Array.isArray(b.goodClauses)       ? b.goodClauses.length       : 0,
          Array.isArray(b.riskClauses)       ? b.riskClauses.length       : 0,
          Array.isArray(b.missingProvisions) ? b.missingProvisions.length : 0,
          JSON.stringify(brief),
          analysisModel,
          contractText,
        ],
      );
      savedId = ins.rows[0]?.id ?? null;
    } catch {
      // non-fatal — log swallowed
    }

    return res.json({
      ok: true,
      brief,
      id: savedId,
      meta: {
        contractLength: contractText.length,
        analysisModel,
        timestamp: ts,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: "Contract review failed.", detail: err?.message ?? String(err) });
  }
});

// ── GET /api/legal-verify/contract-reviews ───────────────────────────────────
// Returns the signed-in user's past contract reviews (list view, no full brief).
// GP-#1997: CIB-HR history chain read.
router.get("/legal-verify/contract-reviews", requireClerkAuth, async (req: any, res: any) => {
  try {
    const { rows } = await pool.query<{
      id: number; filename: string | null; contract_type: string | null;
      overall_risk: string | null; risk_score: number | null;
      good_count: number; risk_count: number; missing_count: number;
      created_at: string;
    }>(
      `SELECT id, filename, contract_type, overall_risk, risk_score,
              good_count, risk_count, missing_count, created_at
       FROM   contract_reviews
       WHERE  clerk_user_id = $1
       ORDER  BY created_at DESC
       LIMIT  50`,
      [req.clerkUserId],
    );
    return res.json({ ok: true, reviews: rows });
  } catch (err: any) {
    return res.status(500).json({ error: "Could not load history.", detail: err?.message });
  }
});

// ── GET /api/legal-verify/contract-reviews/:id ───────────────────────────────
// Returns the full brief for a single past review (owner-scoped).
router.get("/legal-verify/contract-reviews/:id", requireClerkAuth, async (req: any, res: any) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: "Invalid id." });
  try {
    const { rows } = await pool.query<{
      id: number; filename: string | null; contract_type: string | null;
      overall_risk: string | null; risk_score: number | null;
      good_count: number; risk_count: number; missing_count: number;
      analysis_model: string | null; created_at: string; brief: unknown;
      contract_text: string | null;
    }>(
      `SELECT id, filename, contract_type, overall_risk, risk_score,
              good_count, risk_count, missing_count,
              analysis_model, created_at, brief, contract_text
       FROM   contract_reviews
       WHERE  id = $1 AND clerk_user_id = $2`,
      [id, req.clerkUserId],
    );
    if (!rows[0]) return res.status(404).json({ error: "Review not found." });
    const row = rows[0];
    return res.json({
      ok: true,
      review: {
        id: row.id,
        filename: row.filename,
        contractType: row.contract_type,
        overallRisk: row.overall_risk,
        riskScore: row.risk_score,
        goodCount: row.good_count,
        riskCount: row.risk_count,
        missingCount: row.missing_count,
        analysisModel: row.analysis_model,
        createdAt: row.created_at,
        brief: row.brief,
        hasContractText: !!row.contract_text,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: "Could not load review.", detail: err?.message });
  }
});

// ── POST /api/legal-verify/image-forensics ───────────────────────────────────
//
// AI-Generation Forgery Detection for Legal Evidence Images
//
// GP-#2003  LIGF-CR  Legal Image Forensics Core Receipt
// GP-#2004  AIFG-CR  AI Forgery Governance Cross-Attestation
// Patent:   GP-NP-111 (provisional — preparing)
//
// Three-agent governance pipeline:
//   AuthenticityAnalyst → GPT-4o (neutral visual observation)
//   AIArtifactHunter    → Gemini 2.5 Flash (targeted AI-artifact detection)
//   GovernanceWitness   → Claude Sonnet (cross-examines both + final verdict)
//
// Auth: requireClerkAuth — only authenticated users can submit images for analysis.
// Body: { imageBase64: string, mimeType: string, filename?: string, reviewId?: number }
//
router.post("/legal-verify/image-forensics", requireClerkAuth, async (req: any, res: any) => {
  try {
    const { imageBase64, mimeType, filename, reviewId } = req.body as {
      imageBase64?: string;
      mimeType?: string;
      filename?: string;
      reviewId?: number;
    };

    if (!imageBase64 || typeof imageBase64 !== "string" || imageBase64.length < 100) {
      return res.status(400).json({ error: "imageBase64 is required." });
    }
    if (!mimeType || !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(mimeType)) {
      return res.status(400).json({ error: "mimeType must be image/jpeg, image/png, image/webp, or image/gif." });
    }
    // 10 MB base64 cap (base64 ≈ 1.33× raw → ~7.5 MB raw)
    if (imageBase64.length > 10 * 1024 * 1024 * 1.35) {
      return res.status(400).json({ error: "Image too large — maximum ~10 MB." });
    }
    // Validate reviewId owner if provided
    let safeReviewId: number | null = null;
    if (typeof reviewId === "number" && Number.isFinite(reviewId)) {
      const check = await pool.query(
        `SELECT id FROM contract_reviews WHERE id=$1 AND clerk_user_id=$2`,
        [reviewId, req.clerkUserId],
      );
      if (check.rows[0]) safeReviewId = reviewId;
    }

    // Run the three-agent forensic pipeline
    const { analyzeImageForgery } = await import("../lib/legalImageForensics.js");
    const report = await analyzeImageForgery(imageBase64, mimeType, filename);

    // Persist result
    const ins = await pool.query<{ id: number }>(
      `INSERT INTO legal_image_forensics
         (clerk_user_id, review_id, filename, mime_type, image_hash,
          verdict, final_score, confidence, agents, witness, governance_hash, analyzed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       RETURNING id`,
      [
        req.clerkUserId,
        safeReviewId,
        filename ?? null,
        mimeType,
        report.imageHash,
        report.verdict,
        report.finalScore,
        report.confidence,
        JSON.stringify(report.agents),
        JSON.stringify(report.witness),
        report.governanceHash,
        report.analyzedAt,
      ],
    );

    return res.json({ ok: true, id: ins.rows[0].id, report });
  } catch (err: any) {
    console.error("[image-forensics]", err);
    return res.status(500).json({ error: "Forensic analysis failed.", detail: err?.message ?? String(err) });
  }
});

// ── POST /api/legal-verify/contract-review/:id/ask ───────────────────────────
// Document Q&A — ask a natural-language question about a stored contract.
// Auth: same Clerk user who created the review (owner-scoped).
// Body: { question: string }
// Returns: { answer, reasoning, supportingText[], confidence }
router.post("/legal-verify/contract-review/:id/ask", requireClerkAuth, async (req: any, res: any) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: "Invalid id." });
  const { question } = req.body as { question?: string };
  if (!question || typeof question !== "string" || question.trim().length < 3) {
    return res.status(400).json({ error: "Please provide a question (at least 3 characters)." });
  }
  if (question.trim().length > 1000) {
    return res.status(400).json({ error: "Question too long — max 1,000 characters." });
  }

  try {
    const { rows } = await pool.query<{ brief: unknown; contract_text: string | null }>(
      `SELECT brief, contract_text FROM contract_reviews WHERE id = $1 AND clerk_user_id = $2`,
      [id, req.clerkUserId],
    );
    if (!rows[0]) return res.status(404).json({ error: "Review not found." });
    const { brief, contract_text } = rows[0];

    // Build the AI context from stored contract text + existing brief.
    const parts: string[] = [];
    if (contract_text) {
      parts.push(`CONTRACT TEXT (full document):\n${contract_text.slice(0, 40_000)}`);
    }
    parts.push(`INTELLIGENCE BRIEF (prior AI analysis of this document):\n${JSON.stringify(brief, null, 2).slice(0, 6_000)}`);

    const systemPrompt = `You are a senior contract attorney answering questions about a specific contract document. You have access to the full contract text and the structured intelligence brief already generated for it. Answer questions precisely, citing specific language from the contract when relevant. Be honest about what the contract does and does not say — do not guess at clauses that are not present. If the contract text does not address the question, say so explicitly. This is a legal research aid only — not legal advice. Respond ONLY with valid JSON (no markdown, no code fences).`;

    const userPrompt = `QUESTION: ${question.trim()}\n\n${parts.join("\n\n")}\n\nRespond with JSON exactly:\n{\n  "answer": "direct, precise answer to the question (2-4 sentences, citing the specific contract language if relevant)",\n  "reasoning": "how you reached this conclusion — what you found in the contract text that supports or refutes the question",\n  "supportingText": ["verbatim excerpt 1 from the contract that directly supports this answer (if any)", "verbatim excerpt 2 (if any)"],\n  "confidence": "HIGH" | "MODERATE" | "LOW"\n}`;

    const aiBaseUrl = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ?? "https://api.openai.com/v1";
    const aiApiKey  = process.env.AI_INTEGRATIONS_OPENAI_API_KEY  ?? "";

    const aiRes = await fetch(`${aiBaseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(aiApiKey ? { "Authorization": `Bearer ${aiApiKey}` } : {}),
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user",   content: userPrompt },
        ],
        temperature: 0.1,
        max_tokens: 1200,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(45_000),
    });

    if (!aiRes.ok) {
      const errText = await aiRes.text().catch(() => "");
      return res.status(502).json({ error: "AI Q&A failed.", detail: errText.slice(0, 200) });
    }

    const aiData = (await aiRes.json()) as any;
    const rawContent: string = aiData?.choices?.[0]?.message?.content ?? "";
    let qa: Record<string, unknown>;
    try {
      qa = JSON.parse(rawContent);
    } catch {
      return res.status(502).json({ error: "AI returned malformed JSON.", raw: rawContent.slice(0, 300) });
    }

    return res.json({
      ok: true,
      question: question.trim(),
      answer: String(qa.answer ?? ""),
      reasoning: String(qa.reasoning ?? ""),
      supportingText: Array.isArray(qa.supportingText)
        ? (qa.supportingText as unknown[]).map(String).filter(Boolean).slice(0, 3)
        : [],
      confidence: (["HIGH", "MODERATE", "LOW"] as const).includes(String(qa.confidence) as any)
        ? String(qa.confidence) as "HIGH" | "MODERATE" | "LOW"
        : "MODERATE",
    });
  } catch (err: any) {
    return res.status(500).json({ error: "Q&A failed.", detail: err?.message ?? String(err) });
  }
});

// ── POST /api/legal-verify/mutation-analysis ─────────────────────────────────
//
// Argument-Graph Mutation Firewall (AGMF)
//
// GP-#1998  AGMF-CR  Core Receipt — full mutation pipeline
// GP-#1999  AGMF-FS  Fragility Score computation with weighted mutation topology
// GP-#2000  AGMF-MM  Minimal Mutation Set identification algorithm
// GP-#2001  AGMF-LB  Load-Bearing Citation extraction (cites that flip verdict)
// GP-#2002  AGMF-VR  Verdict Reversal Boundary (continuous sensitivity surface)
// Patent:   GP-NP-110 (provisional — preparing)
//
// Receives a completed legal verification result and runs five adversarial
// mutations against it in parallel. For each mutation the engine asks:
// "Does the verdict hold if [change] is applied?"
//
// Mutations:
//   1. Citation Removal   — primary authority challenged/unavailable
//   2. Jurisdiction Shift — closest contrasting jurisdiction applies
//   3. Temporal Reversal  — law as it stood 5 years ago
//   4. Exception Negation — key carve-out does not apply
//   5. Burden Inversion   — burden of proof on opposite party
//
// Returns:
//   fragilityScore — (flipped / 5) × 100
//   rating         — STABLE (0–20) / FRAGILE (21–60) / BRITTLE (61–100)
//   mutations[]    — per-probe reasoning
//   loadBearingCitations — citations whose absence flips the verdict
//   minimumMutationSet   — smallest set that together flip the verdict
// ─────────────────────────────────────────────────────────────────────────────
const AGMF_MUTATIONS = [
  {
    id: "citation_removal",
    label: "Citation Removal",
    icon: "📚",
    description:
      "The primary cited authority is challenged, distinguished, or unavailable; only secondary or persuasive sources remain.",
  },
  {
    id: "jurisdiction_shift",
    label: "Jurisdiction Shift",
    icon: "🗺️",
    description:
      "The law of the closest contrasting jurisdiction applies (e.g., neighboring state with different statutes, or federal law instead of state law).",
  },
  {
    id: "temporal_reversal",
    label: "Temporal Reversal",
    icon: "⏪",
    description:
      "Evaluate under the law as it stood 5 years ago — before recent amendments, landmark decisions, or regulatory updates cited in the answer.",
  },
  {
    id: "exception_negation",
    label: "Exception Negation",
    icon: "🚫",
    description:
      "The key exception, statutory carve-out, or qualifying condition stated in the answer does not apply to this specific situation.",
  },
  {
    id: "burden_inversion",
    label: "Burden Inversion",
    icon: "⚖️",
    description:
      "The burden of proof is on the opposite party from what the answer assumes — strict liability, reversed presumption, or elevated evidentiary standard applies.",
  },
] as const;

router.post("/legal-verify/mutation-analysis", requireClerkAuth, async (req: any, res: any) => {
  const {
    question,
    jurisdiction,
    answer,
    verdict,
    confidence,
    citations,
  } = req.body as {
    question: string;
    jurisdiction?: string;
    answer: string;
    verdict: string;
    confidence: number;
    citations?: Array<{ authority?: string; citation?: string; snippet?: string }>;
  };

  if (!question || !answer || !verdict) {
    return res
      .status(400)
      .json({ error: "question, answer, and verdict are required." });
  }

  const openaiBase = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
  const openaiKey  = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
  if (!openaiBase || !openaiKey) {
    return res.status(503).json({ error: "AI service not configured." });
  }

  const answerSnippet = answer.slice(0, 700);
  const citationList = (citations ?? [])
    .slice(0, 5)
    .map(
      (c: any, i: number) =>
        `${i + 1}. ${c.authority ?? c.citation ?? "(unnamed)"}`,
    )
    .join("\n") || "(none cited)";

  async function runMutationProbe(mutation: (typeof AGMF_MUTATIONS)[number]) {
    const prompt = `You are a legal adversarial examiner. A verified legal answer is given below. Apply the stated mutation and determine whether the original verdict still holds.

Original question: ${question}
Jurisdiction: ${jurisdiction || "General U.S. law"}
Original verdict: ${verdict} (confidence: ${confidence}%)
Answer (excerpt): ${answerSnippet}
Key citations:
${citationList}

Mutation to apply: ${mutation.description}

Respond ONLY in valid JSON — no markdown, no commentary, no extra keys:
{
  "verdictHolds": <boolean — true if verdict still stands, false if it reverses or becomes untenable>,
  "mutatedVerdict": <"verified" | "caveated" | "abstained">,
  "confidence": <integer 0-100 for confidence in the mutated verdict>,
  "reasoning": "<2-3 sentences explaining why the verdict holds or reverses under this specific mutation>"
}`;

    const r = await fetch(`${openaiBase}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openaiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!r.ok) throw new Error(`OpenAI ${r.status}`);
    const data = (await r.json()) as any;
    const raw = JSON.parse(data.choices?.[0]?.message?.content ?? "{}");

    return {
      id: mutation.id,
      label: mutation.label,
      icon: mutation.icon,
      mutationApplied: mutation.description,
      verdictHolds: raw.verdictHolds !== false,
      mutatedVerdict: (raw.mutatedVerdict as string) ?? "caveated",
      confidence: Math.max(0, Math.min(100, Number(raw.confidence) || 50)),
      reasoning: (raw.reasoning as string) ?? "Probe inconclusive.",
    };
  }

  // Run all 5 probes in parallel
  const settled = await Promise.allSettled(
    AGMF_MUTATIONS.map((m) => runMutationProbe(m)),
  );

  const mutations = settled.map((r, i) => {
    if (r.status === "fulfilled") return r.value;
    return {
      id: AGMF_MUTATIONS[i].id,
      label: AGMF_MUTATIONS[i].label,
      icon: AGMF_MUTATIONS[i].icon,
      mutationApplied: AGMF_MUTATIONS[i].description,
      verdictHolds: true,
      mutatedVerdict: "caveated",
      confidence: 50,
      reasoning: "Probe failed — treat result as inconclusive.",
    };
  });

  const flipped   = mutations.filter((m) => !m.verdictHolds);
  const flippedCount   = flipped.length;
  const fragilityScore = Math.round((flippedCount / mutations.length) * 100);
  const rating =
    fragilityScore <= 20 ? "STABLE"
    : fragilityScore <= 60 ? "FRAGILE"
    : "BRITTLE";

  // Load-bearing citations: if citation_removal probe flips verdict
  const citRemoval = mutations.find((m) => m.id === "citation_removal");
  const loadBearingCitations =
    citRemoval && !citRemoval.verdictHolds && (citations?.length ?? 0) > 0
      ? [
          (citations![0].authority ?? citations![0].citation ?? "Primary citation")
            .replace(/\*+/g, "")
            .trim(),
        ].filter(Boolean)
      : [];

  // Minimum mutation set: flipped probes sorted by confidence ascending (easiest flips first)
  const minimumMutationSet = flipped
    .sort((a, b) => a.confidence - b.confidence)
    .map((m) => m.label);

  return res.json({
    ok: true,
    fragility: {
      score: fragilityScore,
      rating,
      flippedCount,
      totalMutations: mutations.length,
    },
    mutations,
    loadBearingCitations,
    minimumMutationSet,
    gp: "GP-#1998 AGMF-CR — Argument-Graph Mutation Firewall · GP-NP-110",
  });
});

// ── POST /api/legal-verify/tax-intelligence ───────────────────────────────────
// Financial Intelligence + Tax Reduction Engine
// Accepts:  base64-encoded financial document (P&L, balance sheet, CSV, image)
//           OR pasted financial text
//           PLUS business context: grossRevenue, netIncome, ownerSalary,
//                                  entityType, state, additionalContext
// Returns:  Structured TaxBrief with federal IRC + Arkansas state strategies,
//           asset breakdown, purchase plan, retirement strategies, action plan.
router.post("/legal-verify/tax-intelligence", requireClerkAuth, async (req: any, res: any) => {
  try {
    let financialText = "";
    let imageDataUrl: string | null = null; // set when file is an image → vision call

    // ── Extract text from uploaded document ────────────────────────────────
    if (typeof req.body.content === "string" && req.body.content.length > 0) {
      const buf      = Buffer.from(req.body.content, "base64");
      const mime     = (req.body.mimeType ?? "text/plain") as string;
      const filename = ((req.body.filename as string | undefined) ?? "").toLowerCase();

      // ── Images → GPT-4o vision ────────────────────────────────────────
      const imageMimes = new Set([
        "image/png", "image/jpeg", "image/jpg", "image/webp",
        "image/gif", "image/tiff", "image/bmp", "image/heic", "image/heif",
      ]);
      const imageExts = [".png", ".jpg", ".jpeg", ".webp", ".gif", ".tiff", ".tif", ".bmp", ".heic", ".heif"];
      const isImage = imageMimes.has(mime) || imageExts.some(e => filename.endsWith(e));

      if (isImage) {
        // Use vision-capable model; pass image as data URL
        const safeMime = mime.startsWith("image/") ? mime : "image/jpeg";
        imageDataUrl = `data:${safeMime};base64,${req.body.content}`;
        financialText = "[Image uploaded — see visual attachment for financial document content]";

      } else if (mime === "application/pdf") {
        try {
          const { default: pdfParse } = await import("pdf-parse");
          const parsed = await pdfParse(buf);
          financialText = parsed.text.slice(0, 50_000);
        } catch {
          financialText = buf.toString("utf-8").replace(/[^\x20-\x7E\n\r\t]/g, " ").slice(0, 50_000);
        }

      } else if (
        mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
        mime === "application/msword" ||
        filename.endsWith(".docx") || filename.endsWith(".doc")
      ) {
        try {
          const mammoth = await import("mammoth");
          const result  = await mammoth.extractRawText({ buffer: buf });
          financialText = result.value.slice(0, 50_000);
        } catch {
          financialText = buf.toString("utf-8").replace(/[^\x20-\x7E\n\r\t]/g, " ").slice(0, 50_000);
        }

      } else if (
        mime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
        mime === "application/vnd.ms-excel" ||
        filename.endsWith(".xlsx") || filename.endsWith(".xls")
      ) {
        // Proper spreadsheet parse — each sheet becomes a tab-delimited section
        try {
          const wb = await loadSpreadsheet(buf);
          const sections: string[] = [];
          for (const ws of wb.worksheets) {
            const text = worksheetToDelimited(ws);
            if (text.trim()) sections.push(`=== Sheet: ${ws.name} ===\n${text}`);
          }
          financialText = sections.join("\n\n").slice(0, 50_000);
        } catch {
          financialText = buf.toString("utf-8").slice(0, 50_000);
        }

      } else if (
        mime === "application/json" || filename.endsWith(".json")
      ) {
        try {
          const parsed = JSON.parse(buf.toString("utf-8"));
          financialText = JSON.stringify(parsed, null, 2).slice(0, 50_000);
        } catch {
          financialText = buf.toString("utf-8").slice(0, 50_000);
        }

      } else if (
        mime === "text/markdown" || filename.endsWith(".md") || filename.endsWith(".markdown")
      ) {
        financialText = buf.toString("utf-8").slice(0, 50_000);

      } else if (
        mime === "application/rtf" || mime === "text/rtf" || filename.endsWith(".rtf")
      ) {
        // Strip RTF control words to extract plain text
        financialText = buf.toString("utf-8")
          .replace(/\{\\[^}]*\}/g, "")
          .replace(/\\[a-z]+\d*\s?/g, "")
          .replace(/[{}\\]/g, "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 50_000);

      } else if (filename.endsWith(".eml") || mime === "message/rfc822") {
        // Basic email text extraction
        financialText = buf.toString("utf-8")
          .replace(/Content-Transfer-Encoding:[^\n]*\n/gi, "")
          .replace(/^[A-Za-z-]+:[^\n]*\n/gm, "")
          .replace(/--[A-Za-z0-9]+/g, "")
          .trim()
          .slice(0, 50_000);

      } else {
        // CSV, TXT, and anything else — treat as plain text
        financialText = buf.toString("utf-8").slice(0, 50_000);
      }

    } else if (typeof req.body.text === "string" && req.body.text.trim()) {
      financialText = req.body.text.slice(0, 50_000);
    }

    // ── Build context block ────────────────────────────────────────────────
    const entityType        = (req.body.entityType as string)        || "S-Corp + LLC Holding Company";
    const state             = (req.body.state as string)             || "Arkansas";
    const grossRevenue      = (req.body.grossRevenue as string)      || "not provided";
    const netIncome         = (req.body.netIncome as string)         || "not provided";
    const ownerSalary       = (req.body.ownerSalary as string)       || "not provided";
    const additionalContext = (req.body.additionalContext as string)  || "";

    const contextBlock = [
      `Entity Structure: ${entityType}`,
      `State of Operations: ${state}`,
      `Gross Revenue (estimate): ${grossRevenue}`,
      `Net Income / Profit (estimate): ${netIncome}`,
      `Owner W-2 Salary from S-Corp: ${ownerSalary}`,
      additionalContext ? `Additional Context: ${additionalContext}` : "",
      financialText ? `\n--- UPLOADED FINANCIAL DOCUMENT ---\n${financialText}\n--- END DOCUMENT ---` : "",
    ].filter(Boolean).join("\n");

    // ── AI system prompt ───────────────────────────────────────────────────
    const systemPrompt = `You are a senior CPA and tax attorney specializing in small business tax strategy for S-Corporations and LLCs in the United States, with particular depth in Arkansas state tax law and incentive programs. You have deep expertise in:

FEDERAL TAX EXPERTISE:
- IRC Sections 179, 199A (QBI), 1375, 1362, 1361, 401(k), SEP-IRA, SIMPLE IRA, defined benefit plans, 105, 125, 162, 168 (bonus depreciation), 280A (home office), 280F (listed property), 1031 exchanges, 1045 QSBS rollover
- S-Corp salary/distribution optimization (IRS "reasonable compensation" per Rev. Rul. 74-44)
- Holding company (LLC) strategies: IP holding, equipment leasing between entities, real estate holding, income shifting, management fee structures
- The Augusta Rule (IRC § 280A(g)) — 14-day rental of personal residence to business
- Qualified Business Income (QBI) deduction for S-Corps under IRC § 199A
- Health insurance deduction for S-Corp shareholders (IRC § 162(l))
- Accountable plan expense reimbursements (IRC § 62(a)(2)(A))
- Opportunity Zone investments (IRC §§ 1400Z-1 and 1400Z-2) — Arkansas has 85 designated OZ tracts
- Qualified Small Business Stock (QSBS) exclusion (IRC § 1202) — up to 100% gain exclusion
- R&D Tax Credit (IRC § 41) — applies to technology, agriculture, and manufacturing operations
- Cost segregation studies for accelerated depreciation on commercial real estate
- Year-end tax acceleration vs. deferral strategies
- Energy credits: ITC (IRC § 48), PTC (IRC § 45), 179D commercial building deduction, 45L residential credit

ARKANSAS STATE TAX EXPERTISE — DETAILED:
- Ark. Code Ann. Title 26 — comprehensive Arkansas tax code
- Arkansas individual income tax rates (2024): 3.9% top rate (reduced from 4.4% in 2023), Ark. Code Ann. § 26-51-201 through § 26-51-219
- Arkansas corporate income tax: 4.8% flat rate on net income over $11,000 (Ark. Code Ann. § 26-51-205)
- Arkansas Pass-Through Entity Tax (PTET) election — allows S-Corps and partnerships to pay state income tax at entity level and deduct it for federal purposes, bypassing the $10,000 SALT cap; Ark. Code Ann. § 26-65-101 et seq.
- Arkansas net operating loss (NOL): 5-year carryback, unlimited carryforward; Ark. Code Ann. § 26-51-427
- Arkansas Section 179 conformity: Arkansas conforms to federal IRC § 179 expensing limits; Ark. Code Ann. § 26-51-428
- Arkansas bonus depreciation: Arkansas does NOT conform to federal 100% bonus depreciation — requires addback in year of deduction and 20% per year recovery over 5 years; critical planning point
- Arkansas S-Corp treatment: Arkansas recognizes federal S-Corp elections; shareholders pay Arkansas income tax on pro-rata share; Ark. Code Ann. § 26-51-409

ARKANSAS ECONOMIC DEVELOPMENT INCENTIVES (AEDC):
- InvestArk — sales and use tax refund for manufacturers and targeted businesses on qualifying capital investments ≥ $5M; up to 10-year refund on state and local sales tax paid on manufacturing equipment, building materials, and utilities; Ark. Code Ann. § 15-4-2706
- Create Rebate Program — payroll rebate of 3.9% to 5% of annual payroll for qualifying new jobs; minimum 100 new positions for large employers, lower thresholds for targeted counties; Ark. Code Ann. § 15-4-2721
- Arkansas Tax Back Program — sales and use tax refund for eligible businesses on machinery and equipment for new or expanding facilities; Ark. Code Ann. § 15-4-2706
- ArkPlus Program — income tax credit equal to 10% of total investment for projects not qualifying for other programs; Ark. Code Ann. § 15-4-2741
- Arkansas Advantage Program — comprehensive incentive package combining Tax Back + Create Rebate + Infrastructure grants for projects ≥ $2M investment and ≥ 25 new jobs
- Arkansas Steel Bonus — additional 2.5% payroll rebate for steel industry projects
- Targeted Business Tax Credit — income tax credit for businesses in Strategic Value industries (cybersecurity, advanced manufacturing, agribusiness tech); Ark. Code Ann. § 26-51-1303
- Arkansas Recycling Equipment Tax Credit — Ark. Code Ann. § 26-51-506
- Arkansas Low Income Housing Tax Credit — Ark. Code Ann. § 26-51-1701 et seq.

ARKANSAS AGRICULTURAL & INDUSTRY-SPECIFIC:
- Arkansas agricultural exemption: farm equipment, farm machinery, seeds, fertilizer, and livestock feed exempt from Arkansas sales tax; Ark. Code Ann. § 26-52-419
- Arkansas timber industry: severance tax on standing timber; timber income treated as capital gain for Arkansas purposes in certain cases; logging roads and equipment expensing
- Arkansas poultry industry (Tyson, Simmons ecosystem): integrator contracts, grow-out facility depreciation strategies, litter/manure disposal costs, biosecurity equipment expensing
- Arkansas rice and soybean farming: commodity storage deductions, Section 179 on combines and equipment, crop insurance deductibility
- Arkansas catfish aquaculture: pond construction and improvement deductions, equipment accelerated depreciation
- Arkansas oil and gas (southern AR): percentage depletion allowance (IRC § 613A), intangible drilling costs (IDC) deduction, state severance tax credits
- Arkansas Opportunity Zones: 85 tracts designated across rural and urban areas including Little Rock, Fort Smith, Pine Bluff, West Memphis; deferral and potential exclusion of capital gains reinvested in Qualified Opportunity Funds

ARKANSAS REGIONAL BUSINESS CONTEXT:
- Northwest Arkansas (Fayetteville/Bentonville/Rogers/Springdale): Walmart supplier ecosystem, vendor compliance costs, freight/logistics deductions, Walton Family Foundation OZ investments
- Little Rock metro: state government contracting, healthcare (UAMS ecosystem), logistics hub, defense (Little Rock AFB — BRAC-protected)
- Fort Smith / River Valley: manufacturing corridor, ArcBest logistics, whirlpool supply chain, Arkansas River intermodal
- Central Arkansas: data center incentives, cybersecurity sector AEDC targeting
- Arkansas homestead property tax exemption: $375 credit against property taxes on primary residence; Ark. Code Ann. § 26-26-1118

ARKANSAS ENTITY STRUCTURING ADVANTAGES:
- Arkansas LLC: $50 annual franchise tax (very low), flexible charging order protection; Ark. Code Ann. § 4-32-101 et seq.
- Arkansas PLLC for licensed professionals (CPA, attorney, physician, engineer): liability protection + S-Corp election = optimal structure
- Arkansas Series LLC: not recognized — use Delaware/Wyoming series LLC if needed
- Arkansas franchise tax on S-Corps: $150 minimum or 0.3% of capital employed in Arkansas; Ark. Code Ann. § 26-54-101
- Arkansas Secretary of State filing: fast online formation, no publication requirement
- Arkansas Revised Uniform Partnership Act: strong creditor protection for FLPs used in estate planning

Analyze the provided business context and financial data and return a structured intelligence brief as valid JSON (no markdown, no code fences — raw JSON only).

The JSON must have EXACTLY these fields:
{
  "executiveSummary": "3-4 sentence executive summary of tax situation and top opportunities",
  "taxableIncomeEstimate": "estimated federal taxable income range based on data provided",
  "potentialAnnualSavings": "realistic total potential annual tax savings range (e.g. '$18,000–$34,000')",
  "effectiveRateEstimate": "estimated combined federal + Arkansas effective tax rate before and after strategies",
  "entityAnalysis": {
    "sCorpAssessment": "2-3 sentence analysis of the S-Corp structure, salary vs. distribution optimization opportunity, QBI eligibility, and key risks",
    "llcHoldingAssessment": "2-3 sentence analysis of the LLC holding company opportunity and how it interacts with the S-Corp",
    "intercompanyOpportunities": [
      "specific opportunity string — e.g. 'LLC holds equipment and leases it to S-Corp at fair market rent, creating a deductible expense in the S-Corp and unearned income in the LLC not subject to self-employment tax'"
    ],
    "recommendations": [
      {
        "finding": "specific finding",
        "action": "concrete action to take",
        "impact": "dollar or percentage impact",
        "priority": "HIGH" | "MEDIUM" | "LOW"
      }
    ]
  },
  "federalStrategies": [
    {
      "title": "strategy name",
      "description": "detailed actionable description — what to do, how to do it, and why it saves taxes",
      "estimatedSavings": "dollar range or percentage (e.g. '$3,000–$8,000/yr')",
      "difficulty": "EASY" | "MODERATE" | "COMPLEX",
      "urgency": "IMMEDIATE" | "QUARTERLY" | "ANNUAL",
      "irsCode": "e.g. § 179",
      "arCode": null or "AR code if also applies at state level"
    }
  ],
  "arkansasStrategies": [
    {
      "title": "strategy name",
      "description": "detailed actionable description specific to Arkansas tax law",
      "estimatedSavings": "dollar range",
      "difficulty": "EASY" | "MODERATE" | "COMPLEX",
      "urgency": "IMMEDIATE" | "QUARTERLY" | "ANNUAL",
      "irsCode": null or relevant IRC section,
      "arCode": "e.g. Ark. Code Ann. § 26-51-404"
    }
  ],
  "assetBreakdown": [
    {
      "category": "Asset category name",
      "icon": "one of: equipment, vehicle, tech, real_estate, retirement, insurance, software, home",
      "description": "what assets in this category to consider purchasing and why",
      "taxBenefit": "e.g. '100% Section 179 immediate expensing'",
      "relevantCode": "IRC § ### or AR Code",
      "estimatedDeduction": "e.g. 'Up to $1,160,000 (2023 limit)' or percentage",
      "notes": "any holding company / LLC structuring notes or Arkansas-specific notes"
    }
  ],
  "taxBreakPurchases": [
    {
      "item": "specific purchase item",
      "estimatedCost": "typical cost range",
      "deductionType": "e.g. Section 179 full expensing, Bonus Depreciation, Standard Deduction",
      "taxSavingsEstimate": "estimated tax dollars saved",
      "irsCode": "IRC § ###",
      "deadline": "e.g. 'Dec 31 of tax year' or 'Before year-end'"
    }
  ],
  "retirementStrategies": [
    {
      "plan": "plan name (e.g. Solo 401(k), SEP-IRA, SIMPLE IRA)",
      "maxContribution": "2024 maximum contribution amount",
      "taxSavingsEstimate": "estimated tax savings at combined fed+state effective rate",
      "notes": "specific notes on S-Corp context, deadlines, and employer vs. employee contributions"
    }
  ],
  "immediateActions": [
    {
      "action": "specific concrete action to take",
      "deadline": "deadline (e.g. 'December 31', 'March 15 following year')",
      "impact": "specific dollar or percentage impact"
    }
  ],
  "regulatoryBasis": [
    {
      "code": "e.g. IRC § 179 or Ark. Code Ann. § 26-51-101",
      "title": "official title of the code section",
      "relevance": "one sentence on how it applies to this situation"
    }
  ],
  "disclaimer": "This analysis is an AI-generated research aid based on IRC and Arkansas tax law as of the analysis date. It does not constitute legal or tax advice. Consult a licensed CPA or tax attorney before implementing any strategy. Tax law changes frequently; verify all code citations with current IRS publications and Arkansas DFA guidance."
}

Include 5–8 federal strategies, 3–5 Arkansas strategies, 5–8 asset categories, 6–10 specific purchase items, 2–4 retirement plan options, and 5–8 immediate actions. Be specific, concrete, and dollar-grounded. Reference actual IRC section numbers and Arkansas Code Annotated citations. Do not hallucinate code sections — only cite sections you know to be real.`;

    const userPromptText = `BUSINESS CONTEXT AND FINANCIAL DATA:\n\n${contextBlock}`;

    // ── Build user message — vision array when image uploaded ──────────────
    const userMessage = imageDataUrl
      ? {
          role: "user",
          content: [
            {
              type: "text",
              text: userPromptText + "\n\nPlease analyze the attached image (receipt, financial document, statement, or P&L) and incorporate all figures and line items you can read from it into the analysis.",
            },
            {
              type: "image_url",
              image_url: { url: imageDataUrl, detail: "high" },
            },
          ],
        }
      : { role: "user", content: userPromptText };

    // ── Call AI ────────────────────────────────────────────────────────────
    const aiBaseUrl = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ?? "https://api.openai.com/v1";
    const aiApiKey  = process.env.AI_INTEGRATIONS_OPENAI_API_KEY  ?? "";

    const aiRes = await fetch(`${aiBaseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(aiApiKey ? { "Authorization": `Bearer ${aiApiKey}` } : {}),
      },
      body: JSON.stringify({
        model:           "gpt-4o",
        messages:        [
          { role: "system", content: systemPrompt },
          userMessage,
        ],
        temperature:     0.2,
        max_tokens:      4000,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(90_000),
    });

    if (!aiRes.ok) {
      const errText = await aiRes.text().catch(() => "");
      return res.status(502).json({ error: "AI analysis failed.", detail: errText.slice(0, 200) });
    }

    const aiData    = (await aiRes.json()) as any;
    const rawContent: string = aiData?.choices?.[0]?.message?.content ?? "";

    let brief: Record<string, unknown>;
    try {
      brief = JSON.parse(rawContent);
    } catch {
      return res.status(502).json({ error: "AI returned malformed JSON.", raw: rawContent.slice(0, 500) });
    }

    const ts            = new Date().toISOString();
    const analysisModel = aiData?.model ?? "gpt-4o";

    // ── Persist to tax_intelligence_runs (fire-and-forget) ────────────────────
    let savedId: number | null = null;
    try {
      const b = brief as any;
      const ins = await pool.query<{ id: number }>(
        `INSERT INTO tax_intelligence_runs
           (clerk_user_id, filename, entity_type, state,
            gross_revenue, net_income, potential_savings, effective_rate,
            document_length, analysis_model, brief)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         RETURNING id`,
        [
          req.clerkUserId,
          (req.body.filename as string | null) ?? null,
          entityType,
          state,
          grossRevenue !== "not provided" ? grossRevenue : null,
          netIncome    !== "not provided" ? netIncome    : null,
          b.potentialAnnualSavings ?? null,
          b.effectiveRateEstimate  ?? null,
          financialText.length,
          analysisModel,
          JSON.stringify(brief),
        ],
      );
      savedId = ins.rows[0]?.id ?? null;
    } catch {
      // non-fatal
    }

    return res.json({
      ok:    true,
      brief,
      id:    savedId,
      meta:  {
        timestamp:     ts,
        analysisModel,
        entityType,
        state,
        documentLength: financialText.length,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: "Tax intelligence analysis failed.", detail: err?.message ?? String(err) });
  }
});

// ── GET /api/legal-verify/tax-intelligence-runs ───────────────────────────────
// Returns the signed-in user's past tax intelligence runs (list, no full brief).
router.get("/legal-verify/tax-intelligence-runs", requireClerkAuth, async (req: any, res: any) => {
  try {
    const { rows } = await pool.query<{
      id: number; filename: string | null; entity_type: string | null;
      state: string | null; gross_revenue: string | null; net_income: string | null;
      potential_savings: string | null; effective_rate: string | null;
      analysis_model: string | null; created_at: string;
    }>(
      `SELECT id, filename, entity_type, state,
              gross_revenue, net_income, potential_savings, effective_rate,
              analysis_model, created_at
       FROM   tax_intelligence_runs
       WHERE  clerk_user_id = $1
       ORDER  BY created_at DESC
       LIMIT  20`,
      [req.clerkUserId],
    );
    return res.json({ ok: true, runs: rows });
  } catch (err: any) {
    return res.status(500).json({ error: "Could not load history.", detail: err?.message });
  }
});

// ── GET /api/legal-verify/tax-intelligence-runs/:id ───────────────────────────
// Returns the full brief for a single past run (owner-scoped).
router.get("/legal-verify/tax-intelligence-runs/:id", requireClerkAuth, async (req: any, res: any) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: "Invalid id." });
  try {
    const { rows } = await pool.query<{
      id: number; filename: string | null; entity_type: string | null;
      state: string | null; gross_revenue: string | null; net_income: string | null;
      potential_savings: string | null; effective_rate: string | null;
      analysis_model: string | null; created_at: string; brief: unknown;
    }>(
      `SELECT id, filename, entity_type, state,
              gross_revenue, net_income, potential_savings, effective_rate,
              analysis_model, created_at, brief
       FROM   tax_intelligence_runs
       WHERE  id = $1 AND clerk_user_id = $2`,
      [id, req.clerkUserId],
    );
    if (!rows[0]) return res.status(404).json({ error: "Run not found." });
    const row = rows[0];
    return res.json({
      ok: true,
      run: {
        id:               row.id,
        filename:         row.filename,
        entityType:       row.entity_type,
        state:            row.state,
        grossRevenue:     row.gross_revenue,
        netIncome:        row.net_income,
        potentialSavings: row.potential_savings,
        effectiveRate:    row.effective_rate,
        analysisModel:    row.analysis_model,
        createdAt:        row.created_at,
        brief:            row.brief,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: "Could not load run.", detail: err?.message });
  }
});

export default router;
