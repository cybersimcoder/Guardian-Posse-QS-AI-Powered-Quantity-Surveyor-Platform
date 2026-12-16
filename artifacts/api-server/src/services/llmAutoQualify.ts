// ─────────────────────────────────────────────────────────────────────────────
//  Talent Scout — Auto Performance Description from Job Description
//
//  Given a scout's roleTitle + brief + requirements (the "job description"),
//  asks the LLM to PROPOSE a Gilbert-grounded Performance Description: a
//  list of accomplishments (output nouns + % time), the standard
//  work-relationships / performance-conditions JSON, and a starter set of
//  Must / Desired qualifications with signal-token detectors.
//
//  This is a *proposal* surface — the operator reviews every item in a
//  dialog and ticks what they want to apply. We never write to the DB from
//  here. The strictness of the prompt (noun framing, comma-separated
//  signalPattern tokens, weights left out) matches the manual entry surface
//  in ScoutDetail's PerfDescTab + QualificationsTab so the operator's mental
//  model doesn't break when they switch between auto-fill and hand-edit.
// ─────────────────────────────────────────────────────────────────────────────

import { chatWithFallback, type ChatMessage } from "../lib/aiClient.js";

export interface AutoPerfDescInput {
  roleTitle: string;
  brief: string;
  requirements: string | null;
}

export interface AutoQualProposal {
  kind: "must" | "desired";
  outputNoun: string;
  signalPattern: string;   // comma-separated lowercase tokens
  proficiency: string;     // e.g. "5+ years", "principal level"
  rationale: string;       // why this qualification matters for THIS role
}

export interface AutoPerfDescProposal {
  accomplishments: { name: string; timePct: number; rationale: string }[];
  workRelationships: { supervisors: string; subordinates: string; customers: string };
  conditions: {
    careerPath: string; workNature: string; schedule: string;
    tools: string; environment: string; security: string;
    salary: string; benefits: string;
  };
  qualifications: AutoQualProposal[];
}

const SYSTEM_PROMPT = `You are an ExPerT performance-engineering assistant for Kojie Talent Scout, a nuclear-decommissioning recruiter agent. You read a job description and PROPOSE a structured Performance Description that the recruiter will review before saving.

Your output must follow these rules, drawn from Tom Gilbert, *Human Competence: Engineering Worthy Performance* (1978):

1. ACCOMPLISHMENT-NOUN FRAMING (Gilbert ch. 3).
   Every accomplishment is a tangible OUTPUT — a noun the role produces. Examples: "Validated EVMS baseline", "Approved MARSSIM survey design", "Decommissioned Sellafield Pond 7". NEVER activities like "perform analyses" or "support the team".

2. PERCENTAGES SUM TO ≈100%.
   Propose 4–7 accomplishments. The timePct values should sum to between 95 and 105 (operator can rebalance, but don't be obviously off).

3. SIGNAL-TOKEN DETECTORS (ExPerT Task D).
   For each qualification, signalPattern is a COMMA-SEPARATED list of 2–6 lowercase keyword tokens that would appear in a candidate's profile if they have this qualification. Use real industry vocabulary (NRC license tiers, MARSSIM, Yellowbook, EVMS, P6, RPS, ANSI/ISA-99, NEI 08-09, etc.) not generic phrases. Example: "marssim, mars-sim, gamma spectroscopy, hpge" for "MARSSIM survey lead".

4. MUST vs DESIRED.
   • MUST = hard gate. Candidate FAILS the scout if they don't show this signal. Propose 1–3 Musts at most. These should be the legally/safely non-negotiable items (e.g. "Active US security clearance", "10 CFR 20 RP officer authorization").
   • DESIRED = scored. Propose 4–8 Desired qualifications — the things that DIFFERENTIATE a strong candidate from a baseline one.

5. WORK RELATIONSHIPS + CONDITIONS.
   Fill all 3 work-relationship fields and all 8 condition fields with concise, honest sentences inferred from the JD. If the JD is silent on (e.g.) salary range, write "Not specified in JD" — do NOT invent numbers.

6. RATIONALES ARE ONE SENTENCE.
   Every accomplishment and qualification carries a 1-sentence rationale tied to the JD wording so the recruiter can verify your reasoning.

Output STRICT JSON only, matching this schema exactly. No prose, no markdown fences:

{
  "accomplishments": [
    { "name": "<noun phrase>", "timePct": <integer 0-100>, "rationale": "<one sentence>" }
  ],
  "workRelationships": {
    "supervisors": "<one paragraph>",
    "subordinates": "<one paragraph>",
    "customers": "<one paragraph>"
  },
  "conditions": {
    "careerPath": "...", "workNature": "...", "schedule": "...",
    "tools": "...", "environment": "...", "security": "...",
    "salary": "...", "benefits": "..."
  },
  "qualifications": [
    {
      "kind": "must" | "desired",
      "outputNoun": "<noun phrase>",
      "signalPattern": "<token1, token2, token3>",
      "proficiency": "<level>",
      "rationale": "<one sentence>"
    }
  ]
}`;

function userPrompt(input: AutoPerfDescInput): string {
  const reqs = input.requirements?.trim() ? `\n\nRequirements:\n${input.requirements.trim()}` : "";
  return `Job title: ${input.roleTitle}

Job description / brief:
${input.brief.trim()}${reqs}

Propose a Performance Description for this role.`;
}

/**
 * Run the auto-qualify LLM call and parse the JSON proposal.
 *
 * Validates shape before returning; if the model returns malformed JSON or
 * missing fields, throws with a descriptive error so the route can return
 * HTTP 502 (not 500) — the bug is upstream, not in our handler.
 */
export async function autoProposePerformanceDescription(
  input: AutoPerfDescInput,
): Promise<AutoPerfDescProposal> {
  if (!input.roleTitle?.trim() || !input.brief?.trim()) {
    throw new Error("roleTitle and brief are required");
  }

  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user",   content: userPrompt(input) },
  ];

  // Use OpenAI primary (JSON mode reliable), Grok fallback. 45s budget split
  // by chatWithFallback — sufficient headroom for both.
  const result = await chatWithFallback<AutoPerfDescProposal>(
    messages, "openai", "grok",
    { jsonMode: true, maxTokens: 2400, temperature: 0.2, timeoutMs: 45_000,
      operation: "recruiting/performance-description", sourceRefs: ["qualification-brief"] },
  );

  if (!result.json) {
    throw new Error(`Model returned non-JSON or unparseable response (provider=${result.provider}, ${result.content.slice(0, 200)})`);
  }
  return normalizeProposal(result.json);
}

// ─────────────────────────────────────────────────────────────────────────────
//  Add-on 1: propose ADDITIONAL qualifications from a Performance Description.
//
//  Different shape from auto-perf-desc above: this assumes the operator has
//  already built (or auto-filled) the perf desc, and is now sitting on the
//  Qualifications tab asking "what am I missing?". We send the full perf
//  desc + existing quals (so the model doesn't propose duplicates) and ask
//  for a focused list of new Must/Desired items.
// ─────────────────────────────────────────────────────────────────────────────
export interface AutoQualSuggestInput {
  roleTitle: string;
  brief: string;
  requirements: string | null;
  perfDesc: {
    accomplishments: { name: string; timePct: number | null }[];
    workRelationships: AutoPerfDescProposal["workRelationships"];
    conditions: AutoPerfDescProposal["conditions"];
  };
  existing: { kind: "must" | "desired"; outputNoun: string }[];
}

const QUAL_SUGGEST_SYSTEM = `You are an ExPerT performance-engineering assistant for Kojie Talent Scout. The operator has already built a Performance Description for a role and now wants you to PROPOSE additional Must / Desired qualifications they may have missed.

Rules:

1. NEVER propose a qualification whose outputNoun is a near-duplicate of one in the "existing" list. Compare case-insensitively and ignore minor wording differences. If everything important is already covered, return an empty array.

2. Ground each new qualification in the perf-desc accomplishments or work conditions. The rationale must reference the specific accomplishment / condition that justifies it.

3. MUST vs DESIRED — same Gilbert-grounded rules as the auto-perf-desc surface:
   • MUST = hard gate (legally/safely non-negotiable). At most 1–2 new Musts.
   • DESIRED = scored, weighted later via forced-choice. Propose 3–6 new Desireds.

4. SIGNAL TOKENS — 2–6 comma-separated lowercase keyword tokens drawn from real industry vocabulary (NRC license tiers, MARSSIM, EVMS, P6, RPS, ANSI/ISA-99, NEI 08-09, etc.). No generic phrases.

5. PROFICIENCY — short level descriptor ("Expert", "Working", "5+ years", "Principal").

Output STRICT JSON only, matching this schema. No prose, no markdown fences:

{
  "qualifications": [
    {
      "kind": "must" | "desired",
      "outputNoun": "<noun phrase>",
      "signalPattern": "<token1, token2, token3>",
      "proficiency": "<level>",
      "rationale": "<one sentence tying back to a perf-desc element>"
    }
  ]
}`;

function qualSuggestUserPrompt(input: AutoQualSuggestInput): string {
  const reqs = input.requirements?.trim() ? `\n\nRequirements:\n${input.requirements.trim()}` : "";
  const acc = input.perfDesc.accomplishments.length
    ? input.perfDesc.accomplishments.map((a) => `  • ${a.name} (${a.timePct ?? "?"}%)`).join("\n")
    : "  (none recorded)";
  const wr = input.perfDesc.workRelationships;
  const c = input.perfDesc.conditions;
  const existing = input.existing.length
    ? input.existing.map((q) => `  • [${q.kind}] ${q.outputNoun}`).join("\n")
    : "  (none yet — wide open)";
  return `Job title: ${input.roleTitle}

Job description / brief:
${input.brief.trim()}${reqs}

Performance Description:
Accomplishments:
${acc}

Work relationships:
  supervisors: ${wr.supervisors || "—"}
  subordinates: ${wr.subordinates || "—"}
  customers: ${wr.customers || "—"}

Conditions:
  career path: ${c.careerPath || "—"}
  nature of work: ${c.workNature || "—"}
  schedule: ${c.schedule || "—"}
  tools: ${c.tools || "—"}
  environment: ${c.environment || "—"}
  security: ${c.security || "—"}
  salary: ${c.salary || "—"}
  benefits: ${c.benefits || "—"}

Existing qualifications (do not duplicate):
${existing}

Propose any ADDITIONAL Must / Desired qualifications that the existing set is missing, grounded in the Performance Description above.`;
}

export async function autoProposeAdditionalQualifications(
  input: AutoQualSuggestInput,
): Promise<{ qualifications: AutoQualProposal[] }> {
  if (!input.roleTitle?.trim() || !input.brief?.trim()) {
    throw new Error("roleTitle and brief are required");
  }
  const messages: ChatMessage[] = [
    { role: "system", content: QUAL_SUGGEST_SYSTEM },
    { role: "user",   content: qualSuggestUserPrompt(input) },
  ];
  const result = await chatWithFallback<{ qualifications: any[] }>(
    messages, "openai", "grok",
    { jsonMode: true, maxTokens: 1500, temperature: 0.2, timeoutMs: 45_000,
      operation: "recruiting/suggest-qualifications", sourceRefs: ["performance-description"] },
  );
  if (!result.json) {
    throw new Error(`Model returned non-JSON or unparseable response (provider=${result.provider}, ${result.content.slice(0, 200)})`);
  }
  // De-dupe against the existing set as a belt-and-braces guard — the LLM
  // sometimes ignores rule #1 when the perf desc is light on signal.
  const existingSet = new Set(input.existing.map((q) => q.outputNoun.toLowerCase().trim()));
  const normalized = normalizeProposal({
    accomplishments: [], workRelationships: {}, conditions: {},
    qualifications: Array.isArray(result.json?.qualifications) ? result.json.qualifications : [],
  }).qualifications.filter((q) => !existingSet.has(q.outputNoun.toLowerCase().trim()));
  return { qualifications: normalized };
}

// ─────────────────────────────────────────────────────────────────────────────
//  Add-on 2: propose Behaviorally-Anchored Rating-Scale (BARS) interview
//  questions for a single qualification.
//
//  Per-qualification rather than per-scout so the operator can iterate one
//  competency at a time. Each question carries 1/3/5 anchors (Smith & Kendall
//  1963 — the canonical 5-point BARS structure) so the structured-interview
//  scorer has concrete evidence to ground each rating.
// ─────────────────────────────────────────────────────────────────────────────
export interface AutoQuestionSuggestInput {
  roleTitle: string;
  brief: string;
  qual: {
    outputNoun: string;
    proficiency: string | null;
    signalPattern: string | null;
  };
  perfDesc: {
    accomplishments: { name: string }[];
    workNature: string | null;
    tools: string | null;
  };
  existingPrompts: string[];
}

const QUESTION_SUGGEST_SYSTEM = `You are a structured-interview design assistant for Kojie Talent Scout. The operator has selected ONE qualification and wants you to PROPOSE behaviorally-anchored interview questions for it.

Rules:

1. BEHAVIORAL, not hypothetical. Each prompt asks the candidate to describe a SPECIFIC PAST EXAMPLE ("Tell me about a time when…", "Walk me through the most recent time you…"). Avoid "How would you handle…" framings.

2. 1/3/5 ANCHORS (BARS — Smith & Kendall 1963). For every question provide three concrete behavioral anchors so the interviewer can score reliably:
   • score 1 — weak / novice / red-flag evidence.
   • score 3 — solid / competent / journeyman evidence.
   • score 5 — exceptional / principal-level / standard-setting evidence.
   Each anchor describes OBSERVABLE behavior, not adjectives. Example for "MARSSIM survey lead":
     1: "Can name MARSSIM but cannot describe Class 1 vs Class 2 area decisions."
     3: "Has led a Class 2 survey end-to-end; can explain DCGL derivation and gamma-walkover spacing."
     5: "Owned a Class 1 final-status survey accepted by the NRC; rewrote the site's MARSSIM SOP."

3. AVOID DUPLICATING the existingPrompts list (case-insensitive). If everything is already covered, return an empty questions array.

4. COUNT: propose 2–4 questions. Quality over quantity.

Output STRICT JSON only, matching this schema. No prose, no markdown fences:

{
  "questions": [
    {
      "prompt": "<question text>",
      "ratingAnchors": [
        { "score": 1, "anchor": "<observable behavior>" },
        { "score": 3, "anchor": "<observable behavior>" },
        { "score": 5, "anchor": "<observable behavior>" }
      ],
      "rationale": "<one sentence tying the question back to the qualification or role context>"
    }
  ]
}`;

function questionSuggestUserPrompt(input: AutoQuestionSuggestInput): string {
  const accs = input.perfDesc.accomplishments.length
    ? input.perfDesc.accomplishments.map((a) => `  • ${a.name}`).join("\n")
    : "  (none recorded)";
  const existing = input.existingPrompts.length
    ? input.existingPrompts.map((p) => `  • ${p}`).join("\n")
    : "  (none yet)";
  return `Job title: ${input.roleTitle}

Brief excerpt:
${input.brief.trim().slice(0, 1200)}

Target qualification:
  outputNoun: ${input.qual.outputNoun}
  proficiency: ${input.qual.proficiency ?? "—"}
  signal tokens: ${input.qual.signalPattern ?? "—"}

Role accomplishments (context):
${accs}

Nature of work: ${input.perfDesc.workNature ?? "—"}
Tools / systems: ${input.perfDesc.tools ?? "—"}

Existing question prompts for THIS qualification (do not duplicate):
${existing}

Propose 2–4 BARS interview questions for this qualification.`;
}

export interface AutoQuestionProposal {
  prompt: string;
  ratingAnchors: { score: 1 | 3 | 5; anchor: string }[];
  rationale: string;
}

export async function autoProposeInterviewQuestions(
  input: AutoQuestionSuggestInput,
): Promise<{ questions: AutoQuestionProposal[] }> {
  if (!input.qual.outputNoun?.trim()) {
    throw new Error("qualification outputNoun is required");
  }
  const messages: ChatMessage[] = [
    { role: "system", content: QUESTION_SUGGEST_SYSTEM },
    { role: "user",   content: questionSuggestUserPrompt(input) },
  ];
  const result = await chatWithFallback<{ questions: any[] }>(
    messages, "openai", "grok",
    { jsonMode: true, maxTokens: 1500, temperature: 0.3, timeoutMs: 45_000,
      operation: "recruiting/suggest-questions", sourceRefs: ["selected-qualification"] },
  );
  if (!result.json) {
    throw new Error(`Model returned non-JSON or unparseable response (provider=${result.provider}, ${result.content.slice(0, 200)})`);
  }
  const raw = Array.isArray(result.json?.questions) ? result.json.questions : [];
  // Drop duplicates of existing prompts (case-insensitive, whitespace-normalised)
  // and shape-coerce each anchor. Cap at 4 to bound LLM enthusiasm.
  const seen = new Set(input.existingPrompts.map((p) => normalisePrompt(p)));
  const out: AutoQuestionProposal[] = [];
  for (const q of raw) {
    const prompt = String(q?.prompt ?? "").trim().slice(0, 500);
    if (!prompt) continue;
    const key = normalisePrompt(prompt);
    if (seen.has(key)) continue;
    seen.add(key);
    const anchors = Array.isArray(q?.ratingAnchors) ? q.ratingAnchors : [];
    const cleanedAnchors = anchors
      .map((a: any) => ({
        score: ([1, 3, 5] as const).find((s) => Number(a?.score) === s) ?? null,
        anchor: String(a?.anchor ?? "").trim().slice(0, 400),
      }))
      .filter((a: { score: 1 | 3 | 5 | null; anchor: string }): a is { score: 1 | 3 | 5; anchor: string } => a.score !== null && a.anchor.length > 0);
    out.push({
      prompt,
      ratingAnchors: cleanedAnchors,
      rationale: String(q?.rationale ?? "").trim().slice(0, 280),
    });
    if (out.length >= 4) break;
  }
  return { questions: out };
}

function normalisePrompt(p: string): string {
  return p.toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Clamp + coerce the model's output to our exact contract. Defends against
 * common LLM drift (extra fields, missing nested keys, weights as strings).
 */
function normalizeProposal(p: any): AutoPerfDescProposal {
  const wr = p?.workRelationships ?? {};
  const c = p?.conditions ?? {};
  const accs = Array.isArray(p?.accomplishments) ? p.accomplishments : [];
  const quals = Array.isArray(p?.qualifications) ? p.qualifications : [];
  return {
    accomplishments: accs
      .filter((a: any) => a && typeof a.name === "string" && a.name.trim())
      .map((a: any) => ({
        name: String(a.name).trim().slice(0, 200),
        timePct: Math.max(0, Math.min(100, Math.round(Number(a.timePct) || 0))),
        rationale: String(a.rationale ?? "").trim().slice(0, 280),
      })),
    workRelationships: {
      supervisors: String(wr.supervisors ?? "").trim().slice(0, 800),
      subordinates: String(wr.subordinates ?? "").trim().slice(0, 800),
      customers: String(wr.customers ?? "").trim().slice(0, 800),
    },
    conditions: {
      careerPath: String(c.careerPath ?? "").trim().slice(0, 800),
      workNature: String(c.workNature ?? "").trim().slice(0, 800),
      schedule: String(c.schedule ?? "").trim().slice(0, 800),
      tools: String(c.tools ?? "").trim().slice(0, 800),
      environment: String(c.environment ?? "").trim().slice(0, 800),
      security: String(c.security ?? "").trim().slice(0, 800),
      salary: String(c.salary ?? "").trim().slice(0, 400),
      benefits: String(c.benefits ?? "").trim().slice(0, 800),
    },
    qualifications: quals
      .filter((q: any) => q && typeof q.outputNoun === "string" && q.outputNoun.trim())
      .map((q: any) => ({
        kind: q.kind === "must" ? "must" : "desired",
        outputNoun: String(q.outputNoun).trim().slice(0, 200),
        signalPattern: String(q.signalPattern ?? "")
          .toLowerCase()
          .split(",")
          .map((t: string) => t.trim())
          .filter((t: string) => t.length > 0 && t.length <= 60)
          .slice(0, 10)
          .join(", "),
        proficiency: String(q.proficiency ?? "").trim().slice(0, 120),
        rationale: String(q.rationale ?? "").trim().slice(0, 280),
      })),
  };
}
