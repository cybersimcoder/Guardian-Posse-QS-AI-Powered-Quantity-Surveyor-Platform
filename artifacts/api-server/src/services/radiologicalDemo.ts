import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import OpenAI from "openai";
import { z } from "zod";
import fixture from "../data/radiological-demo-inputs.json";

export const RADIOLOGICAL_DOMAIN = "gp.radiological-demo.run.v1\n";
export function canonicalRadiological(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalRadiological).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonicalRadiological(record[key])}`).join(",")}}`;
}
export const radiologicalHash = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
const keyPair = generateKeyPairSync("ed25519");
const publicDer = keyPair.publicKey.export({ format: "der", type: "spki" });
export const radiologicalTrust = {
  keyFingerprint: radiologicalHash(publicDer),
  publicKeySpkiBase64: publicDer.toString("base64"),
  scope: "Process-scoped ephemeral DEMONSTRATION key, obtained separately from the run. Not an enrolled production, instrument or human identity. Pin its fingerprint independently for offline verification.",
};

/** Independent numeric integration of the normal density, not the UI CDF approximation. */
export function normalUpperTail(zValue: number): number {
  const z = Math.abs(zValue), intervals = 2048;
  const h = z / intervals;
  let total = 1 + Math.exp(-z * z / 2);
  for (let i = 1; i < intervals; i++) total += (i % 2 ? 4 : 2) * Math.exp(-((i * h) ** 2) / 2);
  const area = total * h / (3 * Math.sqrt(2 * Math.PI));
  return zValue >= 0 ? Math.max(0, 0.5 - area) : Math.min(1, 0.5 + area);
}

export function radiologicalStatistics() {
  return fixture.cases.map(test => {
    const transform = (row: typeof fixture.inputs.reference[number]) =>
      Object.entries(test.levels).reduce((sum, [id, level]) => sum + row.values[id as keyof typeof row.values] / level, 0);
    const values = [
      ...fixture.inputs.reference.map(row => ({ group: "R", value: transform(row) + 1 })),
      ...fixture.inputs.survey.map(row => ({ group: "S", value: transform(row) })),
    ].sort((a, b) => a.value - b.value);
    let referenceRankSum = 0, surveyRankSum = 0, tieCorrection = 0;
    for (let i = 0; i < values.length;) {
      let j = i + 1;
      while (j < values.length && values[j].value === values[i].value) j++;
      const rank = (i + 1 + j) / 2, size = j - i;
      tieCorrection += size ** 3 - size;
      for (let k = i; k < j; k++) {
        if (values[k].group === "R") referenceRankSum += rank;
        else surveyRankSum += rank;
      }
      i = j;
    }
    const n = fixture.inputs.reference.length, m = fixture.inputs.survey.length, N = n + m;
    const mean = n * (N + 1) / 2;
    const sigma = Math.sqrt(n * m / 12 * (N + 1 - tieCorrection / (N * (N - 1))));
    const criticalRankSum = mean + 1.645 * sigma;
    const pValue = sigma ? normalUpperTail((referenceRankSum - mean) / sigma) : 1;
    const referenceAgreement = referenceRankSum === test.expected.W_r && surveyRankSum === test.expected.W_s
      && Math.abs(criticalRankSum - test.expected.W_critical) < 1e-8
      && Math.abs(pValue - test.expected.pValue) < 1e-6;
    if (!referenceAgreement) throw Error("independent_reference_disagreement");
    return {
      id: test.id, basis: test.basis, levels: test.levels,
      referenceRankSum, surveyRankSum, criticalRankSum, pValue,
      screeningNullRejected: sigma > 0 && referenceRankSum > criticalRankSum,
      rankSumCheck: referenceRankSum + surveyRankSum,
      method: "Adjusted multi-nuclide unity rule; normal approximation with tie correction, no continuity correction; rounded one-sided alpha=0.05 z=1.645. Independent normal-density quadrature; p-value agreement tolerance 0.000001.",
      referenceAgreement,
    };
  });
}

export const radiologicalQaRows = [
  { rowId: "QA-01", recordId: "SYN-001", value: "0.8", unit: "pCi/g", qualifier: "EST" },
  { rowId: "QA-02", recordId: "SYN-002", value: "-0.03", unit: "pCi/g", qualifier: "EST" },
  { rowId: "QA-03", recordId: "SYN-003", value: "", unit: "pCi/g", qualifier: "EST" },
  { rowId: "QA-04", recordId: "SYN-004", value: "not-numeric", unit: "pCi/g", qualifier: "EST" },
  { rowId: "QA-05", recordId: "SYN-005", value: "0.7", unit: "", qualifier: "EST" },
  { rowId: "QA-06", recordId: "SYN-006", value: "125", unit: "CPM", qualifier: "EST" },
  { rowId: "QA-07", recordId: "SYN-007", value: "<0.10", unit: "pCi/g", qualifier: "ND" },
  { rowId: "QA-08", recordId: "SYN-001", value: "0.8", unit: "pCi/g", qualifier: "EST" },
];
export function radiologicalQa() {
  const seen = new Set<string>();
  const findings = radiologicalQaRows.map(row => {
    const codes: string[] = [];
    if (seen.has(row.recordId)) codes.push("DUPLICATE_RECORD_ID");
    seen.add(row.recordId);
    if (!row.unit) codes.push("MISSING_UNIT");
    else if (row.unit !== "pCi/g") codes.push("UNSUPPORTED_UNIT");
    if (row.qualifier === "ND") codes.push("NONDETECT_REQUIRES_DISPOSITION");
    else if (row.value.trim() === "") codes.push("MISSING_VALUE");
    else if (!Number.isFinite(Number(row.value))) codes.push("INVALID_NUMERIC");
    return { rowId: row.rowId, codes };
  });
  const flaggedRows = findings.filter(row => row.codes.length).length;
  if (flaggedRows !== 6) throw Error("qa_reference_disagreement");
  return { rows: radiologicalQaRows.length, validRows: radiologicalQaRows.length - flaggedRows, flaggedRows, findings, sourceRows: radiologicalQaRows };
}

/** Gate counts bounded fixture retrievals only; never claims independent OS/file instrumentation. */
export function retrieveSurveyFixture(resource: string, expiresAt: number, retrieve: () => unknown, now = Date.now()) {
  if (resource !== "survey-reference") return { decision: "denied" as const, fixtureReads: 0, data: null };
  if (expiresAt <= now) return { decision: "expired" as const, fixtureReads: 0, data: null };
  return { decision: "allowed" as const, fixtureReads: 1, data: retrieve() };
}

const AiReview = z.object({
  summary: z.string().min(1).max(1600),
  findings: z.array(z.object({
    sourceRecordIds: z.array(z.string()).min(1).max(32),
    observation: z.string().min(1).max(900),
    reviewAction: z.string().min(1).max(600),
  }).strict()).min(2).max(5),
}).strict();
export type DemoAiReview = z.infer<typeof AiReview> & {
  provider: string; model: string; responseId: string; createdAt: string;
};
export function radiologicalReviewFormat(validIds: string[]) {
  return {
    type: "json_schema" as const,
    json_schema: {
      name: "radiological_reference_review", strict: true,
      schema: {
        type: "object", additionalProperties: false, required: ["summary", "findings"],
        properties: {
          summary: { type: "string", minLength: 1, maxLength: 1600 },
          findings: {
            type: "array", minItems: 2, maxItems: 4,
            items: {
              type: "object", additionalProperties: false,
              required: ["sourceRecordIds", "observation", "reviewAction"],
              properties: {
                sourceRecordIds: { type: "array", minItems: 1, maxItems: 6,
                  items: { type: "string", enum: validIds } },
                observation: { type: "string", minLength: 1, maxLength: 900 },
                reviewAction: { type: "string", minLength: 1, maxLength: 600 },
              },
            },
          },
        },
      },
    },
  };
}
export async function executeRadiologicalAi(input: unknown): Promise<DemoAiReview> {
  if (!process.env.AI_INTEGRATIONS_OPENAI_BASE_URL || !process.env.AI_INTEGRATIONS_OPENAI_API_KEY)
    throw Error("ai_provider_not_configured");
  const client = new OpenAI({
    apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
    baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
    timeout: 60_000, maxRetries: 0,
  });
  const model = "gpt-5.4-mini";
  const validIds = new Set([...fixture.inputs.reference, ...fixture.inputs.survey].map(row => row.recordId));
  const completion = await client.chat.completions.create({
    model, max_completion_tokens: 4000,
    response_format: radiologicalReviewFormat([...validIds]),
    messages: [
      { role: "system", content: "Review this fixed radiological DEMONSTRATION reference dataset. Return JSON only: {summary:string,findings:[{sourceRecordIds:string[],observation:string,reviewAction:string}]}. Cite exact recordId values from source.reference or source.survey in every finding. Prefer 1-6 representative source records per finding; there are only 32 valid records total. Explain only observed negative results, repeated locations, unverified unit/site basis and data-quality limitations. Never infer calibration, sampling independence, dose, regulatory approval, clearance, release or human review. Do not change values or calculate a legal decision. No private files or tools are available. Keep 2-4 concise advisory findings. This is not operational or regulatory advice." },
      { role: "user", content: canonicalRadiological(input) },
    ],
  });
  if (completion.choices[0]?.finish_reason !== "stop") throw Error("ai_review_incomplete");
  const parsed = AiReview.parse(JSON.parse(completion.choices[0].message.content ?? ""));
  if (parsed.findings.some(finding => finding.sourceRecordIds.some(id => !validIds.has(id))))
    throw Error("ai_review_has_unknown_source_citation");
  return { ...parsed, provider: "OpenAI via Replit AI Integrations", model, responseId: completion.id, createdAt: new Date().toISOString() };
}

export async function buildRadiologicalDemo(ai = executeRadiologicalAi) {
  const start = Date.now(), source = fixture.inputs;
  const sourceHash = radiologicalHash(canonicalRadiological(source));
  const access = (["allowed", "denied", "expired"] as const).map(caseId => {
    const gate = retrieveSurveyFixture(caseId === "denied" ? "other-project" : "survey-reference",
      caseId === "expired" ? start - 1 : start + 120_000, () => source, start);
    if (gate.decision !== caseId || (caseId !== "allowed" && gate.fixtureReads !== 0))
      throw Error("fixture_gate_failed");
    return { caseId, decision: gate.decision, fixtureReads: gate.fixtureReads,
      sourceHash: gate.data ? radiologicalHash(canonicalRadiological(gate.data)) : null };
  });
  const statistics = radiologicalStatistics(), qa = radiologicalQa();
  const input = { sourceHash, source, statistics, qa, access };
  const recorded = await ai(input);
  const validated = AiReview.parse({ summary: recorded.summary, findings: recorded.findings });
  const validIds = new Set([...source.reference, ...source.survey].map(row => row.recordId));
  if (!recorded.responseId || validated.findings.some(f => f.sourceRecordIds.some(id => !validIds.has(id))))
    throw Error("ai_review_evidence_incomplete");
  const runId: string = randomUUID();
  const payload = {
    schema: "gp.radiological-demo.run.v1", runId, createdAt: new Date().toISOString(),
    mode: "demo-reference", source, sourceHash, statistics, qa, access,
    ai: { ...recorded, inputHash: radiologicalHash(canonicalRadiological(input)),
      outputHash: radiologicalHash(canonicalRadiological(validated)) },
    review: { status: "PENDING_HUMAN_REVIEW", releaseAuthorized: false },
    durationMs: Date.now() - start,
    limits: [
      ...source.provenance.qualifications,
      radiologicalTrust.scope,
      "Same-process public-fixture retrieval checks only; not OS enforcement, customer-file protection or independent sensor observation.",
      "AI review is recorded and may be replayed unchanged. Its response ID is an execution record, not a provider-signed attestation or accuracy certification.",
      "A signature establishes integrity relative to the separately pinned demo key, not instrument calibration, AI correctness, independent reviewer acceptance or regulatory release.",
    ],
  };
  const payloadJson = canonicalRadiological(payload);
  return {
    runId, payloadJson, payloadHash: radiologicalHash(payloadJson),
    signatureBase64: sign(null, Buffer.from(RADIOLOGICAL_DOMAIN + payloadJson), keyPair.privateKey).toString("base64"),
    keyFingerprint: radiologicalTrust.keyFingerprint,
    publicKeySpkiBase64: radiologicalTrust.publicKeySpkiBase64,
  };
}
