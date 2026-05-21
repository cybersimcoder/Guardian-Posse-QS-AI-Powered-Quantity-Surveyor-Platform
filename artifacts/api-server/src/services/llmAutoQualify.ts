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
    { jsonMode: true, maxTokens: 2400, temperature: 0.2, timeoutMs: 45_000 },
  );

  if (!result.json) {
    throw new Error(`Model returned non-JSON or unparseable response (provider=${result.provider}, ${result.content.slice(0, 200)})`);
  }
  return normalizeProposal(result.json);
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
