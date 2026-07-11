// ─── Verified Legal AI — two-pass verification engine ────────────────────────
//
// The core thesis: an answer is never trusted on a single model pass.
//   Pass 1 — an independent, unchecked drafting model proposes an answer.
//   Pass 2 — an independent verification model runs four agents against it.
//   Pass 3 — a DETERMINISTIC reconciliation layer (legalVerifyContract) caps
//            confidence, calibrates it, and derives the final verdict.
//
// This module owns the live-model machinery (prompts, schemas, Gemini calls,
// retrieval grounding) and emits BOTH the user-facing VerificationResult and a
// RunManifest — everything the ledger needs to persist + replay the run. It is
// deliberately separate from the HTTP route so the replay endpoint and the eval
// harness can call runGemini() directly.

import { randomUUID } from "node:crypto";
import { getGemini } from "../lib/geminiClient.js";
import { retrieveCorpus, type RetrievedPassage } from "./legalCorpus.js";
import { calibrateConfidence } from "./legalVerifyCalibration.js";
import { sha256, canonicalJson, getLatestBundleRoot } from "./legalVerifyLedger.js";
import { buildBundle, type VerifiableBundle } from "./legalVerifyBundle.js";
import { buildAssuranceCase, type AssuranceCase } from "./assuranceCase.js";
import { lcraTag, DEMO_LCRA_KEY, type LcraAttestation } from "@workspace/verigate-contract";
import {
  buildRegulatoryEvidence,
  type RegulatoryEvidenceItem,
} from "./legalRegulatoryMap.js";
import {
  ENGINE_VERSION,
  MODEL_ID,
  DRAFT_PROMPT_VERSION,
  VERIFY_PROMPT_VERSION,
  DRAFT_TEMPERATURE,
  VERIFY_TEMPERATURE,
  REQUIRED_AGENT_IDS,
  applyConfidenceCaps,
  finalize,
  type AgentReport,
  type AgentStatus,
  type Citation,
  type DraftResult,
  type Grounding,
  type VerificationResult,
} from "./legalVerifyContract.js";

// What the ledger stores. Carries the full reproduction manifest plus the raw
// pass-1/pass-2 JSON and the reconciled output summary.
export interface RunManifest {
  runId: string;
  source: "ai" | "curated";
  question: string;
  jurisdiction: string;
  inputHash: string;
  engineVersion: string;
  modelId: string;
  draftPromptVersion: string;
  verifyPromptVersion: string;
  draftTemperature: number | null;
  verifyTemperature: number | null;
  retrievedPassages: { docId: number; sectionRef: string; rank: number }[];
  groundingHash: string | null;
  passageCount: number;
  rawDraft: unknown;
  rawVerify: unknown;
  verdict: string;
  rawConfidence: number;
  confidence: number;
  calibrationApplied: string;
  citationCount: number;
  groundedCitationCount: number;
  // Normalized authority identifiers of the grounded citations (sorted, unique)
  // — the stable replay contract: the SET must match, not just the count.
  groundedCitations: string[];
  /** LCRA evidence chain — each grounded citation HMAC-bound to its corpus content hash.
   *  Formal proofs: formal/LegalVerify/LCRA_Properties.thy (Invention #07)
   *  Public marker: Patent application filed 2026-07-07. Live production backing: lcraChain on every VerificationResult. */
  lcraChain: LcraAttestation[];
  outputHash: string;
  latencyMs: number;
  /** Regulatory evidence annotations — ABA Model Rules + NIST AI RMF 1.0 + EU AI Act,
   *  computed deterministically from this run's actual output. Every item names the
   *  specific audit field that evidences it so the attorney can locate the record. */
  regulatoryEvidence: RegulatoryEvidenceItem[];
  /** Verifiable Compliance Bundle — Merkle commitment over the six per-run
   *  compliance leaves, with selective-disclosure proofs and the cross-run
   *  transparency-chain link. Combination claim only; primitives are classical.
   *  Formal proofs: formal/LegalVerify/Compliance_Bundle_Properties.thy (#11)
   *  Public marker: Patent application filed 2026-07-07. Live production backing: bundle field on every run. */
  bundle: VerifiableBundle;
  /** Assurance Case — per-run GSN/SACM-aligned claim→argument→evidence graph,
   *  each node grounded in a theorem (#07/#08/#09/#11) or a crypto artifact, the
   *  whole argument folded into one digest BOUND to the #11 bundle root.
   *  ARCOS-methodology-aligned; combination claim only; tamper-EVIDENT.
   *  Formal proofs: formal/LegalVerify/Assurance_Case_Properties.thy (#12)
   *  Public marker: Patent application filed 2026-07-07. Live production backing: assuranceCase field on every run. */
  assuranceCase: AssuranceCase;
  /** EU AI Act Art. 22 — human oversight signal.
   *  True when the run's confidence or verdict indicates a human reviewer should
   *  examine the output before it is acted upon. Computed deterministically from
   *  the reconciled confidence and verdict; does NOT block delivery, it surfaces
   *  a machine-readable flag the UI and audit record can route on. */
  humanOversightRequired: boolean;
  /** Plain-English reason for the oversight flag, or null when not required. */
  humanOversightReason: string | null;
}

export interface EngineRun {
  result: VerificationResult;
  manifest: RunManifest;
}

// Live-call wall-clock budgets. These are PRODUCTION defaults: the interactive
// demo cannot hang, so a slow pass fails fast and falls back to curated. The
// offline eval harness needs full-quality runs to complete (gemini-2.5-flash
// runs with thinking enabled, so the verify pass routinely takes >17s), so it
// overrides these with a generous budget — without changing what the live
// product does.
export const DRAFT_TIMEOUT_MS = 11_000;
export const VERIFY_TIMEOUT_MS = 17_000;

// Replay support: a stored run can be re-executed under ITS pinned config rather
// than whatever the current global constants happen to be. Model id and pass
// temperatures are honored exactly; prompt/engine versions are reproducible only
// when they still match the current source (we do not store historical prompt
// text), so the replay diff surfaces version drift explicitly.
export interface EngineConfigOverride {
  modelId?: string;
  draftTemperature?: number | null;
  verifyTemperature?: number | null;
  /** Wall-clock budget overrides (ms). Default to the production constants. */
  draftTimeoutMs?: number;
  verifyTimeoutMs?: number;
}

interface ResolvedConfig {
  modelId: string;
  draftTemperature: number | null;
  verifyTemperature: number | null;
  draftTimeoutMs: number;
  verifyTimeoutMs: number;
}

function resolveConfig(override?: EngineConfigOverride): ResolvedConfig {
  return {
    modelId: override?.modelId ?? MODEL_ID,
    draftTemperature: override?.draftTemperature !== undefined ? override.draftTemperature : DRAFT_TEMPERATURE,
    verifyTemperature: override?.verifyTemperature !== undefined ? override.verifyTemperature : VERIFY_TEMPERATURE,
    draftTimeoutMs: override?.draftTimeoutMs ?? DRAFT_TIMEOUT_MS,
    verifyTimeoutMs: override?.verifyTimeoutMs ?? VERIFY_TIMEOUT_MS,
  };
}

// ── Input hash: replay identity ───────────────────────────────────────────────
// Two runs with the same input hash asked the same question under the same
// pinned config. (Grounding can still differ if the corpus changed — that is
// captured separately by groundingHash.)
//
// The hash is derived from the EFFECTIVE config of a specific run, never from
// the module-level defaults. This is what makes the identity check honest: a run
// recorded with an override (or recorded before the defaults drifted) still
// hashes to the config it actually used, so a replay can recompute the hash from
// the STORED config and the match is immune to later default changes.
export interface InputHashConfig {
  engineVersion: string;
  modelId: string;
  draftPromptVersion: string;
  verifyPromptVersion: string;
  draftTemperature: number | null;
  verifyTemperature: number | null;
}

export function computeInputHash(question: string, jurisdiction: string, cfg: InputHashConfig): string {
  return sha256(
    canonicalJson({
      question: question.trim(),
      jurisdiction: (jurisdiction || "").trim(),
      engineVersion: cfg.engineVersion,
      modelId: cfg.modelId,
      draftPromptVersion: cfg.draftPromptVersion,
      verifyPromptVersion: cfg.verifyPromptVersion,
      draftTemperature: cfg.draftTemperature ?? null,
      verifyTemperature: cfg.verifyTemperature ?? null,
    }),
  );
}

// ── Pass 1: independent drafting model ──────────────────────────────────────────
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

async function runDraft(question: string, jurisdiction: string, cfg: ResolvedConfig): Promise<DraftResult> {
  const resp = await Promise.race([
    getGemini().models.generateContent({
      model: cfg.modelId,
      contents: [{ role: "user", parts: [{ text: buildDraftPrompt(question, jurisdiction) }] }],
      config: {
        systemInstruction: DRAFT_SYSTEM,
        responseMimeType: "application/json",
        responseSchema: DRAFT_SCHEMA as any,
        maxOutputTokens: 1536,
        ...(cfg.draftTemperature !== null ? { temperature: cfg.draftTemperature } : {}),
      },
    }),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("draft_timeout")), cfg.draftTimeoutMs)),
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

interface VerifyRaw {
  draftThesis: string;
  verifiedAnswer: string;
  confidence: number;
  agents: AgentReport[];
  citations: Citation[];
  caveats: string[];
  provenance: string[];
}

async function runVerify(question: string, jurisdiction: string, draft: DraftResult, cfg: ResolvedConfig, passages: RetrievedPassage[] = []): Promise<VerifyRaw> {
  const resp = await Promise.race([
    getGemini().models.generateContent({
      model: cfg.modelId,
      contents: [{ role: "user", parts: [{ text: buildVerifyPrompt(question, jurisdiction, draft, passages) }] }],
      config: {
        systemInstruction: VERIFY_SYSTEM,
        responseMimeType: "application/json",
        responseSchema: VERIFY_SCHEMA as any,
        maxOutputTokens: 8192,
        ...(cfg.verifyTemperature !== null ? { temperature: cfg.verifyTemperature } : {}),
      },
    }),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("verify_timeout")), cfg.verifyTimeoutMs)),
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

  // Fail closed: the verification contract requires all four named agents.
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

// ── Grounding helpers ─────────────────────────────────────────────────────────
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

// ── Orchestration ─────────────────────────────────────────────────────────────
// Two independent passes → deterministic reconciliation → calibration → ledger
// manifest. Returns the user-facing result and everything the ledger needs.
export async function runGemini(question: string, jurisdiction: string, override?: EngineConfigOverride): Promise<EngineRun> {
  const startedAt = Date.now();
  const cfg = resolveConfig(override);

  // Retrieval-grounding: never let a corpus error break verify.
  let passages: RetrievedPassage[] = [];
  try {
    passages = await retrieveCorpus(question, jurisdiction, 6);
  } catch (err: any) {
    console.warn("[legal-verify] corpus retrieval failed, proceeding ungrounded:", err?.message ?? err);
  }

  const draft = await runDraft(question, jurisdiction, cfg);
  const verified = await runVerify(question, jurisdiction, draft, cfg, passages);

  const citations = verified.citations.map((c) => ({ ...c, grounded: isGrounded(c, passages) }));
  const groundedCount = citations.filter((c) => c.grounded).length;
  // Stable set identity for replay diffing: normalized, unique, sorted authority
  // ids of the citations that actually grounded to the corpus.
  const groundedCitations = Array.from(
    new Set(citations.filter((c) => c.grounded).map((c) => normalizeForMatch(c.authority)).filter((s) => s.length > 0)),
  ).sort();

  // ── LCRA citation attestation chain ─────────────────────────────────────────
  // Bind each grounded citation to the corpus document it was verified against.
  // Detects corpus drift, citation reordering, and forgery.
  // Formal proofs: formal/LegalVerify/LCRA_Properties.thy (Invention #07)
  // Public-facing math: Patent application filed 2026-07-07 (Invention #07).
  const lcraChain: LcraAttestation[] = [];
  {
    const qHash = computeInputHash(question, jurisdiction, {
      engineVersion: ENGINE_VERSION,
      modelId: cfg.modelId,
      draftPromptVersion: DRAFT_PROMPT_VERSION,
      verifyPromptVersion: VERIFY_PROMPT_VERSION,
      draftTemperature: cfg.draftTemperature,
      verifyTemperature: cfg.verifyTemperature,
    });
    let prevTag: string | undefined;
    for (let pos = 0; pos < citations.length; pos++) {
      const c = citations[pos];
      if (!c.grounded) continue;
      const cite = normalizeForMatch(c.authority);
      const matched = passages.find((p) => {
        if (cite.length < 4) return false;
        const cands = [p.citation, p.title].filter(Boolean).map((x) => normalizeForMatch(String(x)));
        return cands.some((cand) => cand.includes(cite) || cite.includes(cand));
      });
      const contentHash = matched ? sha256(matched.body) : sha256(cite);
      const docId = matched ? String(matched.docId) : `unmatched:${pos}`;
      const tag = lcraTag(DEMO_LCRA_KEY, { queryHash: qHash, docId, contentHash, citationText: cite, position: pos, prevTag });
      lcraChain.push({ tag, citationText: c.authority, docId, contentHash, position: pos, prevTag, chained: prevTag !== undefined });
      prevTag = tag;
    }
  }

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

  // Deterministic reconciliation: cap the model self-report, THEN calibrate.
  const capped = applyConfidenceCaps(verified.confidence, verified.agents, citations);
  const calib = calibrateConfidence(capped);

  const result = finalize(
    {
      draftThesis: verified.draftThesis || draft.draftThesis,
      verifiedAnswer: verified.verifiedAnswer,
      confidence: calib.value,
      agents: verified.agents,
      citations,
      caveats: verified.caveats,
      provenance,
      rawConfidence: capped,
      calibration: calib.info,
    },
    {
      source: "ai",
      question,
      jurisdiction,
      passes,
      grounding: buildGrounding(passages),
    },
  );

  const grounding = result.grounding;
  const groundingHash = passages.length > 0 ? sha256(canonicalJson(passages.map((p) => ({ docId: p.docId, sectionRef: p.sectionRef, body: p.body })))) : null;
  const outputHash = sha256(
    canonicalJson({
      verdict: result.verdict,
      confidence: result.confidence,
      verifiedAnswer: result.verifiedAnswer,
      citations: result.citations.map((c) => ({ authority: c.authority, treatment: c.treatment, grounded: c.grounded })),
      agents: result.agents.map((a) => ({ id: a.id, status: a.status })),
    }),
  );

  const runId = randomUUID();
  const inputHash = computeInputHash(question, jurisdiction, {
    engineVersion: ENGINE_VERSION,
    modelId: cfg.modelId,
    draftPromptVersion: DRAFT_PROMPT_VERSION,
    verifyPromptVersion: VERIFY_PROMPT_VERSION,
    draftTemperature: cfg.draftTemperature,
    verifyTemperature: cfg.verifyTemperature,
  });
  const calibrationApplied = result.calibration.applied
    ? result.calibration.basis
    : `false: ${result.calibration.basis}`;

  const regulatoryEvidence = buildRegulatoryEvidence({
    runId,
    verdict: result.verdict,
    confidence: result.confidence,
    rawConfidence: result.rawConfidence,
    calibrationApplied,
    citationCount: result.citations.length,
    groundedCitationCount: groundedCount,
    lcraChainLength: lcraChain.length,
    inputHash,
    outputHash,
    engineVersion: ENGINE_VERSION,
    modelId: cfg.modelId,
    jurisdiction,
    source: "ai",
    hasCaveats: result.caveats.length > 0,
  });

  // Verifiable Compliance Bundle (#11): commit the six compliance leaves and
  // chain to the prior run. Best-effort prev-root read; degrades to genesis.
  const prevRoot = await getLatestBundleRoot();
  const bundle = buildBundle(
    {
      inputHash,
      outputHash,
      groundingHash,
      lcraChain,
      rawConfidence: result.rawConfidence,
      confidence: result.confidence,
      calibrationApplied,
      verdict: result.verdict,
      regulatoryEvidence,
    },
    prevRoot,
  );

  // Assurance Case (#12): argue over the bundle's evidence and bind the whole
  // argument graph to the bundle root.
  const assuranceCase = buildAssuranceCase({
    runId,
    jurisdiction,
    engineVersion: ENGINE_VERSION,
    modelId: cfg.modelId,
    source: "ai",
    verdict: result.verdict,
    rawConfidence: result.rawConfidence,
    confidence: result.confidence,
    calibrationApplied,
    citationCount: result.citations.length,
    groundedCitationCount: groundedCount,
    regulatoryItemCount: regulatoryEvidence.length,
    bundle,
  });

  const manifest: RunManifest = {
    runId,
    source: "ai",
    question,
    jurisdiction,
    inputHash,
    engineVersion: ENGINE_VERSION,
    modelId: cfg.modelId,
    draftPromptVersion: DRAFT_PROMPT_VERSION,
    verifyPromptVersion: VERIFY_PROMPT_VERSION,
    draftTemperature: cfg.draftTemperature,
    verifyTemperature: cfg.verifyTemperature,
    retrievedPassages: passages.map((p) => ({ docId: p.docId, sectionRef: p.sectionRef, rank: p.rank })),
    groundingHash,
    passageCount: grounding.passageCount,
    rawDraft: draft,
    rawVerify: verified,
    verdict: result.verdict,
    rawConfidence: result.rawConfidence,
    confidence: result.confidence,
    calibrationApplied,
    citationCount: result.citations.length,
    groundedCitationCount: groundedCount,
    groundedCitations,
    lcraChain,
    outputHash,
    latencyMs: Date.now() - startedAt,
    regulatoryEvidence,
    bundle,
    assuranceCase,
    humanOversightRequired:
      result.verdict === "abstained" || result.confidence < 70 || result.caveats.length > 0,
    humanOversightReason:
      result.verdict === "abstained"
        ? "Verdict is abstained — confidence fell below the abstention threshold. Human determination required before acting on this output."
        : result.confidence < 70
        ? `Confidence ${result.confidence}% is below the 70% oversight gate. A supervising attorney must review before reliance.`
        : result.caveats.length > 0
        ? `${result.caveats.length} caveat${result.caveats.length !== 1 ? "s" : ""} surfaced. Human review required before acting on this output.`
        : null,
  };

  return { result, manifest };
}

// ── Curated-fallback manifest ─────────────────────────────────────────────────
// The curated path is a deterministic fixture (live model unavailable), but it
// is still a real verification run that the user saw, so it MUST be auditable.
// We emit an honest manifest: no live model, no grounding, prompt/temperature
// fields null, but the same reconciled verdict/confidence + output hash so the
// run is captured in the ledger like any other.
export const CURATED_MODEL_ID = "curated-fixture";
export const CURATED_PROMPT_VERSION = "curated";

export function buildCuratedManifest(
  result: VerificationResult,
  question: string,
  jurisdiction: string,
  prevRoot: string | null = null,
): RunManifest {
  const outputHash = sha256(
    canonicalJson({
      verdict: result.verdict,
      confidence: result.confidence,
      verifiedAnswer: result.verifiedAnswer,
      citations: result.citations.map((c) => ({ authority: c.authority, treatment: c.treatment, grounded: c.grounded })),
      agents: result.agents.map((a) => ({ id: a.id, status: a.status })),
    }),
  );
  const runId = randomUUID();
  const inputHash = computeInputHash(question, jurisdiction, {
    engineVersion: ENGINE_VERSION,
    modelId: CURATED_MODEL_ID,
    draftPromptVersion: CURATED_PROMPT_VERSION,
    verifyPromptVersion: CURATED_PROMPT_VERSION,
    draftTemperature: null,
    verifyTemperature: null,
  });
  const calibrationApplied = result.calibration.applied ? result.calibration.basis : `false: ${result.calibration.basis}`;
  const regulatoryEvidence = buildRegulatoryEvidence({
    runId,
    verdict: result.verdict,
    confidence: result.confidence,
    rawConfidence: result.rawConfidence,
    calibrationApplied,
    citationCount: result.citations.length,
    groundedCitationCount: 0,
    lcraChainLength: 0,
    inputHash,
    outputHash,
    engineVersion: ENGINE_VERSION,
    modelId: CURATED_MODEL_ID,
    jurisdiction,
    source: "curated",
    hasCaveats: result.caveats.length > 0,
  });

  // Verifiable Compliance Bundle (#11): the curated path is still a real run the
  // user saw, so it is committed and chained like any other.
  const bundle = buildBundle(
    {
      inputHash,
      outputHash,
      groundingHash: null,
      lcraChain: [],
      rawConfidence: result.rawConfidence,
      confidence: result.confidence,
      calibrationApplied,
      verdict: result.verdict,
      regulatoryEvidence,
    },
    prevRoot,
  );

  const assuranceCase = buildAssuranceCase({
    runId,
    jurisdiction,
    engineVersion: ENGINE_VERSION,
    modelId: CURATED_MODEL_ID,
    source: "curated",
    verdict: result.verdict,
    rawConfidence: result.rawConfidence,
    confidence: result.confidence,
    calibrationApplied,
    citationCount: result.citations.length,
    groundedCitationCount: 0,
    regulatoryItemCount: regulatoryEvidence.length,
    bundle,
  });

  return {
    runId,
    source: "curated",
    question,
    jurisdiction,
    inputHash,
    engineVersion: ENGINE_VERSION,
    modelId: CURATED_MODEL_ID,
    draftPromptVersion: CURATED_PROMPT_VERSION,
    verifyPromptVersion: CURATED_PROMPT_VERSION,
    draftTemperature: null,
    verifyTemperature: null,
    retrievedPassages: [],
    groundingHash: null,
    passageCount: 0,
    rawDraft: null,
    rawVerify: null,
    verdict: result.verdict,
    rawConfidence: result.rawConfidence,
    confidence: result.confidence,
    calibrationApplied,
    citationCount: result.citations.length,
    groundedCitationCount: 0,
    groundedCitations: [],
    lcraChain: [],
    outputHash,
    latencyMs: 0,
    regulatoryEvidence,
    bundle,
    assuranceCase,
    humanOversightRequired:
      result.verdict === "abstained" || result.confidence < 70 || result.caveats.length > 0,
    humanOversightReason:
      result.verdict === "abstained"
        ? "Verdict is abstained — curated fixture. Human determination required before acting on this output."
        : result.confidence < 70
        ? `Confidence ${result.confidence}% is below the 70% oversight gate. A supervising attorney must review before reliance.`
        : result.caveats.length > 0
        ? `${result.caveats.length} caveat${result.caveats.length !== 1 ? "s" : ""} surfaced. Human review required before acting on this output.`
        : null,
  };
}
