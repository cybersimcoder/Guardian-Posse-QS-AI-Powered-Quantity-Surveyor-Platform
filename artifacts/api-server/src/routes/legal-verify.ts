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
import { retrieveCorpus, type RetrievedPassage } from "../services/legalCorpus.js";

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
  grounded?: boolean; // true when this citation matches an uploaded knowledgebase authority
}

type Verdict = "verified" | "caveated" | "abstained";

// ── Knowledgebase grounding ─────────────────────────────────────────────────
interface GroundingPassage {
  title: string;
  citation: string | null;
  jurisdiction: string | null;
  authorityType: string | null;
  goodLawStatus: string;
  sectionRef: string;
  excerpt: string;
}

interface Grounding {
  used: boolean;        // true when matching corpus passages were retrieved + injected
  passageCount: number;
  passages: GroundingPassage[];
}

interface VerificationResult {
  source: "ai" | "curated";
  question: string;
  jurisdiction: string;
  draftThesis: string;
  verifiedAnswer: string;
  confidence: number;
  confidenceLabel: string;
  verdict: Verdict;
  passes: string[];
  agents: AgentReport[];
  citations: Citation[];
  caveats: string[];
  provenance: string[];
  grounding: Grounding;
}

// ── Curated scenarios (safe fallback + seed examples) ──────────────────────────
const CURATED: Record<string, Omit<VerificationResult, "source" | "question" | "jurisdiction" | "verdict" | "passes" | "grounding">> = {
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

// ── Deterministic reconciliation layer ──────────────────────────────────────────
// The verification layer — not the model — has the final say on the verdict.
//
// Semantics note: an agent "fail" means a *defect in the untrusted draft* was
// caught and corrected. That is the system working as intended, NOT a reason to
// abstain. Abstention is driven by genuine LOW CONFIDENCE in the corrected answer.
const BAD_LAW = /overrul|reversed|vacat|set aside|superseded|inoperative|repealed|abrogat|depublish/i;
const REQUIRED_AGENT_IDS = ["citation", "good-law", "adversarial", "provenance"] as const;

function deriveVerdict(confidence: number, agents: AgentReport[], citations: Citation[]): Verdict {
  if (confidence < 50) return "abstained";
  if (confidence < 85) return "caveated";
  // High confidence still earns only "caveated" if any check is unresolved or any
  // cited authority is no longer good law.
  const unresolved = agents.some((a) => a.status !== "pass");
  const badLaw = citations.some((c) => BAD_LAW.test(c.treatment));
  return unresolved || badLaw ? "caveated" : "verified";
}

function finalize(
  base: Omit<VerificationResult, "source" | "question" | "jurisdiction" | "verdict" | "passes" | "confidenceLabel" | "grounding"> & {
    confidenceLabel?: string;
  },
  meta: { source: "ai" | "curated"; question: string; jurisdiction: string; passes: string[]; grounding?: Grounding },
): VerificationResult {
  const failCount = base.agents.filter((a) => a.status === "fail").length;
  const flagCount = base.agents.filter((a) => a.status === "flag").length;
  const badLawCites = base.citations.filter((c) => BAD_LAW.test(c.treatment));

  let confidence = Math.max(0, Math.min(100, Math.round(Number(base.confidence) || 0)));
  // Guardrail applies ONLY to live model output (curated fixtures are hand-tuned and
  // internally consistent — re-capping them would contradict their own narrative).
  if (meta.source === "ai") {
    if (failCount > 0) confidence = Math.min(confidence, 84); // a caught defect ⇒ not "certain"
    if (badLawCites.length > 0) confidence = Math.min(confidence, 80);
    confidence = Math.max(0, Math.min(100, Math.round(confidence)));
  }

  const caveats = [...base.caveats];
  if (badLawCites.length > 0 && !caveats.some((c) => /no-longer-good-law/i.test(c))) {
    caveats.push(
      `Authority no longer good law was excluded from the basis: ${badLawCites.map((c) => c.authority).join("; ")}.`,
    );
  }

  const verdict = deriveVerdict(confidence, base.agents, base.citations);
  const provenance = [
    ...base.provenance,
    `Reconciliation layer: ${failCount} failed, ${flagCount} flagged, ${badLawCites.length} no-longer-good-law; final confidence ${confidence}% → ${verdict}.`,
  ];

  return {
    source: meta.source,
    question: meta.question,
    jurisdiction: meta.jurisdiction || "United States (general)",
    draftThesis: base.draftThesis,
    verifiedAnswer: base.verifiedAnswer,
    confidence,
    confidenceLabel: confidenceLabel(confidence),
    verdict,
    passes: meta.passes,
    agents: base.agents,
    citations: base.citations,
    caveats,
    provenance,
    grounding: meta.grounding ?? { used: false, passageCount: 0, passages: [] },
  };
}

// ── Pass 1: independent drafting model ──────────────────────────────────────────
// A deliberately naive single-pass model. It answers fast and confidently with no
// self-checking — exactly the failure mode the verification layer exists to catch.
const DRAFT_SYSTEM = `You are a fast, confident single-pass legal drafting model with NO verification step. Answer the question directly the way an unchecked LLM would: state a thesis and list the authorities you would cite. Do NOT hedge, do NOT self-critique, do NOT verify whether your citations are real or still good law. This draft will be independently audited by a separate system. Respond ONLY with JSON.`;

function buildDraftPrompt(question: string, jurisdiction: string): string {
  return `Legal question: ${JSON.stringify(question)}
Jurisdiction context: ${JSON.stringify(jurisdiction || "United States (general)")}

Give: "draftThesis" (1-2 sentence confident answer), "naiveAnswer" (2-4 sentences), and "candidateCitations" (authorities you'd cite, each with authority + type + the proposition you think it supports). Do not verify anything.`;
}

const DRAFT_SCHEMA = {
  type: "object",
  properties: {
    draftThesis: { type: "string" },
    naiveAnswer: { type: "string" },
    candidateCitations: {
      type: "array",
      items: {
        type: "object",
        properties: {
          authority: { type: "string" },
          type: { type: "string" },
          proposition: { type: "string" },
        },
        required: ["authority", "type", "proposition"],
      },
    },
  },
  required: ["draftThesis", "naiveAnswer", "candidateCitations"],
};

interface DraftResult {
  draftThesis: string;
  naiveAnswer: string;
  candidateCitations: { authority: string; type: string; proposition: string }[];
}

async function runDraft(question: string, jurisdiction: string): Promise<DraftResult> {
  const resp = await Promise.race([
    getGemini().models.generateContent({
      model: "gemini-2.5-flash",
      contents: [{ role: "user", parts: [{ text: buildDraftPrompt(question, jurisdiction) }] }],
      config: {
        systemInstruction: DRAFT_SYSTEM,
        responseMimeType: "application/json",
        responseSchema: DRAFT_SCHEMA as any,
        maxOutputTokens: 1536,
        temperature: 0.7,
      },
    }),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("draft_timeout")), 11_000)),
  ]);

  const text = (resp as any).text;
  if (!text) throw new Error("empty_draft_response");
  const parsed = JSON.parse(text);
  return {
    draftThesis: String(parsed.draftThesis ?? ""),
    naiveAnswer: String(parsed.naiveAnswer ?? ""),
    candidateCitations: Array.isArray(parsed.candidateCitations)
      ? parsed.candidateCitations.slice(0, 8).map((c: any) => ({
          authority: String(c.authority ?? ""),
          type: String(c.type ?? ""),
          proposition: String(c.proposition ?? ""),
        }))
      : [],
  };
}

// ── Pass 2: independent verification model ───────────────────────────────────────
// Receives ONLY the draft as evidence and interrogates it. It does not assume the
// draft is correct — its job is to break it.
const VERIFY_SYSTEM = `You are the verification engine behind Verified Legal AI, a product of Guardian Posse, LLC. A SEPARATE, unchecked drafting model has produced a draft answer and a list of candidate citations. Treat that draft as an untrusted claim to be audited — NOT as truth.

Run FOUR independent verification agents against the draft:
1. "Citation Verifier" — does each candidate authority actually exist and stand for the proposition the draft claims? Reject fabricated or misread authority (status "fail" if the core claim rests on unsupported citation).
2. "Good-Law Citator" — is each surviving authority still good law (not overruled, reversed, vacated, superseded, repealed)? Use treatment language like "Good law", "Set aside / inoperative", "Overruled in part".
3. "Adversarial Reviewer" — argue the opposing side: missing exceptions, overreach, jurisdictional dependence, contrary authority.
4. "Provenance & Confidence" — assemble the audit trail and propose a confidence 0-100; prefer ABSTENTION over a confident guess when verified support is thin.

Then write the corrected "verifiedAnswer" (2-5 sentences) that survives all four checks. Output ONLY authorities you are genuinely confident exist; if unsure, drop the citation rather than inventing a treatment. You are a verification methodology demo, NOT a licensed attorney; this is NOT legal advice. Respond ONLY with JSON.`;

function buildGroundingBlock(passages: RetrievedPassage[]): string {
  if (passages.length === 0) return "";
  const excerpts = passages
    .map((p, i) => {
      const head = [p.citation || p.title, p.sectionRef && `(${p.sectionRef})`, p.jurisdiction && `[${p.jurisdiction}]`, `good-law: ${p.goodLawStatus}`]
        .filter(Boolean)
        .join(" ");
      const body = p.body.length > 1200 ? p.body.slice(0, 1200) + "…" : p.body;
      return `[[${i + 1}]] ${head}\n${body}`;
    })
    .join("\n\n");
  return `

AUTHORITATIVE KNOWLEDGEBASE EXCERPTS (retrieved from the firm's verified corpus — treat these as the ground truth for whether a cited authority EXISTS and what it SAYS; do NOT trust authorities that contradict or are absent from these excerpts unless they are universally known):
${excerpts}

When an authority you would cite is supported by a knowledgebase excerpt above, ground your "citations" in it — match its citation text and pinpoint to the excerpt, and reflect its stated good-law status. Prefer grounded authorities; if the draft cites something neither in these excerpts nor universally established, flag it.`;
}

function buildVerifyPrompt(question: string, jurisdiction: string, draft: DraftResult, passages: RetrievedPassage[] = []): string {
  return `Legal question: ${JSON.stringify(question)}
Jurisdiction context: ${JSON.stringify(jurisdiction || "United States (general)")}

UNTRUSTED DRAFT TO AUDIT:
${JSON.stringify(
  { draftThesis: draft.draftThesis, naiveAnswer: draft.naiveAnswer, candidateCitations: draft.candidateCitations },
  null,
  2,
)}${buildGroundingBlock(passages)}

Audit this draft. Echo back the "draftThesis" you were given (verbatim). Run ALL FOUR agents — use exactly these "id" values, in this order: "citation" (Citation Verifier), "good-law" (Good-Law Citator), "adversarial" (Adversarial Reviewer), "provenance" (Provenance & Confidence). Each agent: id, name, role, status "pass"|"flag"|"fail", one-sentence summary, 2-4 concrete findings. Then produce the corrected "verifiedAnswer", an integer "confidence" 0-100, verified "citations" (authority, type, treatment, pinpoint), "caveats", and an ordered "provenance" trail of 4-6 steps describing how the draft was interrogated and corrected.`;
}

const VERIFY_SCHEMA = {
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

async function runVerify(question: string, jurisdiction: string, draft: DraftResult, passages: RetrievedPassage[] = []) {
  const resp = await Promise.race([
    getGemini().models.generateContent({
      model: "gemini-2.5-flash",
      contents: [{ role: "user", parts: [{ text: buildVerifyPrompt(question, jurisdiction, draft, passages) }] }],
      config: {
        systemInstruction: VERIFY_SYSTEM,
        responseMimeType: "application/json",
        responseSchema: VERIFY_SCHEMA as any,
        maxOutputTokens: 8192,
        temperature: 0.3,
      },
    }),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("verify_timeout")), 17_000)),
  ]);

  const text = (resp as any).text;
  if (!text) throw new Error("empty_verify_response");
  const parsed = JSON.parse(text);
  if (!Array.isArray(parsed.agents)) throw new Error("no_agents");

  const agents = parsed.agents.slice(0, 4).map((a: any) => ({
    id: String(a.id ?? ""),
    name: String(a.name ?? ""),
    role: String(a.role ?? ""),
    status: (["pass", "flag", "fail"].includes(a.status) ? a.status : "flag") as AgentStatus,
    summary: String(a.summary ?? ""),
    findings: Array.isArray(a.findings) ? a.findings.map(String).slice(0, 5) : [],
  })) as AgentReport[];

  // Fail closed: the verification contract requires all four named agents. A partial
  // audit must NOT be presented as verified — fall back to a curated scenario instead.
  const ids = new Set(agents.map((a) => a.id));
  const hasAllAgents = REQUIRED_AGENT_IDS.every((id) => ids.has(id));
  if (agents.length < 4 || !hasAllAgents) throw new Error("incomplete_agents");

  return {
    draftThesis: String(parsed.draftThesis ?? draft.draftThesis ?? ""),
    verifiedAnswer: String(parsed.verifiedAnswer ?? ""),
    confidence: Math.max(0, Math.min(100, Math.round(Number(parsed.confidence) || 0))),
    agents,
    citations: (Array.isArray(parsed.citations) ? parsed.citations : []).map((c: any) => ({
      authority: String(c.authority ?? ""),
      type: String(c.type ?? ""),
      treatment: String(c.treatment ?? ""),
      pinpoint: String(c.pinpoint ?? ""),
    })) as Citation[],
    caveats: Array.isArray(parsed.caveats) ? parsed.caveats.map(String) : [],
    provenance: Array.isArray(parsed.provenance) ? parsed.provenance.map(String) : [],
  };
}

// Normalize a citation/title string for fuzzy grounding match (strip punctuation,
// collapse whitespace, lowercase). A citation is considered "grounded" when it
// shares a meaningful token-run with a retrieved corpus authority.
function normalizeForMatch(s: string): string {
  return s.toLowerCase().replace(/[^\w\s§]/g, " ").replace(/\s+/g, " ").trim();
}

function isGrounded(citation: Citation, passages: RetrievedPassage[]): boolean {
  const cite = normalizeForMatch(citation.authority);
  if (cite.length < 4) return false;
  for (const p of passages) {
    const candidates = [p.citation, p.title].filter(Boolean).map((x) => normalizeForMatch(String(x)));
    for (const cand of candidates) {
      if (!cand) continue;
      if (cand.includes(cite) || cite.includes(cand)) return true;
    }
  }
  return false;
}

function buildGrounding(passages: RetrievedPassage[]): Grounding {
  return {
    used: passages.length > 0,
    passageCount: passages.length,
    passages: passages.map((p) => ({
      title: p.title,
      citation: p.citation,
      jurisdiction: p.jurisdiction,
      authorityType: p.authorityType,
      goodLawStatus: p.goodLawStatus,
      sectionRef: p.sectionRef,
      excerpt: p.body.length > 320 ? p.body.slice(0, 320) + "…" : p.body,
    })),
  };
}

// Two independent passes → deterministic reconciliation.
async function runGemini(question: string, jurisdiction: string): Promise<VerificationResult> {
  // Retrieval-grounding: pull the most relevant uploaded authorities so Pass 2
  // checks citations against real text. Never let a corpus error break verify —
  // an empty corpus simply means the model verifies unaided (as before).
  let passages: RetrievedPassage[] = [];
  try {
    passages = await retrieveCorpus(question, jurisdiction, 6);
  } catch (err: any) {
    console.warn("[legal-verify] corpus retrieval failed, proceeding ungrounded:", err?.message ?? err);
  }

  const draft = await runDraft(question, jurisdiction);
  const verified = await runVerify(question, jurisdiction, draft, passages);

  const citations = verified.citations.map((c) => ({ ...c, grounded: isGrounded(c, passages) }));
  const groundedCount = citations.filter((c) => c.grounded).length;

  const passes = [
    "Pass 1 — independent drafting model (gemini-2.5-flash, unchecked)",
    passages.length > 0
      ? `Pass 2 — independent verification model (gemini-2.5-flash, 4-agent audit grounded on ${passages.length} knowledgebase excerpt${passages.length === 1 ? "" : "s"})`
      : "Pass 2 — independent verification model (gemini-2.5-flash, 4-agent audit)",
    "Pass 3 — deterministic reconciliation layer (rule-based confidence + verdict)",
  ];

  const provenance = [...verified.provenance];
  if (passages.length > 0) {
    provenance.push(
      `Knowledgebase grounding: retrieved ${passages.length} authoritative excerpt${passages.length === 1 ? "" : "s"} from the verified corpus; ${groundedCount} of ${citations.length} citation${citations.length === 1 ? "" : "s"} matched an uploaded authority.`,
    );
  }

  return finalize(
    {
      draftThesis: verified.draftThesis || draft.draftThesis,
      verifiedAnswer: verified.verifiedAnswer,
      confidence: verified.confidence,
      agents: verified.agents,
      citations,
      caveats: verified.caveats,
      provenance,
    },
    {
      source: "ai",
      question,
      jurisdiction,
      passes,
      grounding: buildGrounding(passages),
    },
  );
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
    // HYBRID fallback — never break the demo. Curated answers run through the same
    // deterministic reconciliation layer so the verdict + provenance stay consistent.
    console.warn("[legal-verify] Gemini path failed, using curated fallback:", err?.message ?? err);
    const curated = pickCurated(question);
    return res.json(
      finalize(curated, {
        source: "curated",
        question,
        jurisdiction,
        passes: [
          "Curated verification scenario (live model unavailable)",
          "Deterministic reconciliation layer (rule-based confidence + verdict)",
        ],
      }),
    );
  }
});

export default router;
