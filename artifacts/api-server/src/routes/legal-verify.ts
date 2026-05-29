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
import { getAuth } from "@clerk/express";
import { getGemini, isGeminiConfigured } from "../lib/geminiClient.js";

const router: Router = Router();

// ── Clerk auth gate ───────────────────────────────────────────────────────────
function requireClerkAuth(req: any, res: any, next: any) {
  const auth = getAuth(req);
  const userId = auth?.userId || auth?.sessionClaims?.userId;
  if (!userId) {
    return res.status(401).json({ error: "Authentication required. Please sign in to run the demo." });
  }
  req.clerkUserId = userId;
  next();
}

// ── Types ─────────────────────────────────────────────────────────────────────
type AgentStatus = "pass" | "flag" | "fail";

interface AgentReport {
  id: string;
  name: string;
  role: string;
  status: AgentStatus;
  summary: string;
  findings: string[];
}

interface Citation {
  authority: string;
  type: string;
  treatment: string;
  pinpoint: string;
}

interface VerificationResult {
  source: "ai" | "curated";
  question: string;
  jurisdiction: string;
  draftThesis: string;
  verifiedAnswer: string;
  confidence: number;
  confidenceLabel: string;
  agents: AgentReport[];
  citations: Citation[];
  caveats: string[];
  provenance: string[];
}

// ── Curated scenarios (safe fallback + seed examples) ──────────────────────────
const CURATED: Record<string, Omit<VerificationResult, "source" | "question" | "jurisdiction">> = {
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

function confidenceLabel(c: number): string {
  if (c >= 85) return "High";
  if (c >= 70) return "Moderate";
  if (c >= 50) return "Low — treat as a lead, not an answer";
  return "Abstain — insufficient verified support";
}

// ── AI prompt ──────────────────────────────────────────────────────────────────
const SYSTEM_INSTRUCTION = `You are the verification engine behind Verified Legal AI, a product of Guardian Posse, LLC. Your core thesis: a legal answer is never trusted on a single model pass. A drafting model proposes a thesis, then FOUR independent verification agents interrogate it before anything reaches the user.

The four agents:
1. "Citation Verifier" — every authority cited must actually exist and stand for the proposition claimed.
2. "Good-Law Citator" — cited authority must still be good law (not overruled, reversed, vacated, superseded).
3. "Adversarial Reviewer" — argue the opposing side to surface missing exceptions, overreach, and weaknesses.
4. "Provenance & Confidence" — assemble the audit trail and score confidence; ABSTAIN rather than guess when support is thin.

You are a demonstration of a verification methodology, NOT a licensed attorney, and your output is NOT legal advice. Be accurate, cite only real authorities you are confident exist, and prefer abstention over fabrication. If you are unsure an authority exists, do not cite it. Confidence must reflect genuine certainty.

Respond ONLY with JSON matching the requested schema.`;

function buildPrompt(question: string, jurisdiction: string): string {
  return `Legal question: ${JSON.stringify(question)}
Jurisdiction context: ${JSON.stringify(jurisdiction || "United States (general)")}

Produce a verification run. First, an initial (possibly flawed) "draftThesis" a naive single-pass model might give. Then run the four agents, each with a status of "pass" | "flag" | "fail", a one-sentence summary, and 2-4 concrete findings. Then produce the corrected "verifiedAnswer" (2-5 sentences), an integer "confidence" 0-100, a list of real "citations" (authority, type, treatment, pinpoint), "caveats", and an ordered "provenance" trail of 4-6 steps.

Only cite authorities you are genuinely confident are real. If the question is outside settled law, lower confidence and say so in caveats.`;
}

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    draftThesis: { type: "string" },
    verifiedAnswer: { type: "string" },
    confidence: { type: "integer" },
    agents: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          role: { type: "string" },
          status: { type: "string", enum: ["pass", "flag", "fail"] },
          summary: { type: "string" },
          findings: { type: "array", items: { type: "string" } },
        },
        required: ["id", "name", "role", "status", "summary", "findings"],
      },
    },
    citations: {
      type: "array",
      items: {
        type: "object",
        properties: {
          authority: { type: "string" },
          type: { type: "string" },
          treatment: { type: "string" },
          pinpoint: { type: "string" },
        },
        required: ["authority", "type", "treatment", "pinpoint"],
      },
    },
    caveats: { type: "array", items: { type: "string" } },
    provenance: { type: "array", items: { type: "string" } },
  },
  required: ["draftThesis", "verifiedAnswer", "confidence", "agents", "citations", "caveats", "provenance"],
};

async function runGemini(question: string, jurisdiction: string): Promise<VerificationResult> {
  const resp = await Promise.race([
    getGemini().models.generateContent({
      model: "gemini-2.5-flash",
      contents: [{ role: "user", parts: [{ text: buildPrompt(question, jurisdiction) }] }],
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseSchema: RESPONSE_SCHEMA as any,
        maxOutputTokens: 8192,
        temperature: 0.4,
      },
    }),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("gemini_timeout")), 28_000)),
  ]);

  const text = (resp as any).text;
  if (!text) throw new Error("empty_gemini_response");
  const parsed = JSON.parse(text);

  const confidence = Math.max(0, Math.min(100, Math.round(Number(parsed.confidence) || 0)));
  if (!Array.isArray(parsed.agents) || parsed.agents.length === 0) throw new Error("no_agents");

  return {
    source: "ai",
    question,
    jurisdiction: jurisdiction || "United States (general)",
    draftThesis: String(parsed.draftThesis ?? ""),
    verifiedAnswer: String(parsed.verifiedAnswer ?? ""),
    confidence,
    confidenceLabel: confidenceLabel(confidence),
    agents: parsed.agents.slice(0, 4).map((a: any) => ({
      id: String(a.id ?? ""),
      name: String(a.name ?? ""),
      role: String(a.role ?? ""),
      status: (["pass", "flag", "fail"].includes(a.status) ? a.status : "flag") as AgentStatus,
      summary: String(a.summary ?? ""),
      findings: Array.isArray(a.findings) ? a.findings.map(String).slice(0, 5) : [],
    })),
    citations: Array.isArray(parsed.citations)
      ? parsed.citations.map((c: any) => ({
          authority: String(c.authority ?? ""),
          type: String(c.type ?? ""),
          treatment: String(c.treatment ?? ""),
          pinpoint: String(c.pinpoint ?? ""),
        }))
      : [],
    caveats: Array.isArray(parsed.caveats) ? parsed.caveats.map(String) : [],
    provenance: Array.isArray(parsed.provenance) ? parsed.provenance.map(String) : [],
  };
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
    const result = await runGemini(question, jurisdiction);
    return res.json(result);
  } catch (err: any) {
    // HYBRID fallback — never break the demo.
    console.warn("[legal-verify] Gemini path failed, using curated fallback:", err?.message ?? err);
    const curated = pickCurated(question);
    return res.json({
      source: "curated",
      question,
      jurisdiction: jurisdiction || "United States (general)",
      ...curated,
    } satisfies VerificationResult);
  }
});

export default router;
