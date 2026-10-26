import { createHash } from "node:crypto";

const sha256 = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
const label = (value: unknown): string | null =>
  typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,199}$/.test(value) ? value : null;
const number = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

/** Hash the exact body sent, not an earlier request before compatibility adaptation. */
export function observeInferenceAttempt(requestBody: string, httpStatus: number) {
  const body = JSON.parse(requestBody) as Record<string, unknown>;
  return {
    requestSha256: sha256(requestBody),
    requestBytes: Buffer.byteLength(requestBody, "utf8"),
    requestedModel: label(body.model),
    temperature: number(body.temperature),
    seed: number(body.seed),
    maxTokens: number(body.max_tokens),
    maxCompletionTokens: number(body.max_completion_tokens),
    jsonModeRequested: (body.response_format as { type?: unknown } | undefined)?.type === "json_object",
    httpStatus,
  };
}

export type InferenceAttempt = ReturnType<typeof observeInferenceAttempt>;

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") {
    return `{${Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
      .map(([key, entry]) => `${JSON.stringify(key)}:${canonical(entry)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/** Observation only: no authority key, no inference receipt issuance, no raw prompt retention. */
export function makeInferenceObservation(input: {
  isLocal: boolean; attempts: InferenceAttempt[]; assistantContent: string;
  draft: string; reportedModel?: unknown;
}) {
  if (!input.attempts.length || input.attempts.length > 2) throw new Error("invalid_inference_attempt_count");
  const final = input.attempts.at(-1)!;
  const reportedModel = label(input.reportedModel);
  const observation = {
    schema: "ai-inference-observation-v1",
    attempts: input.attempts,
    configuredProvider: input.isLocal ? "local" : "hosted",
    networkIsolation: "NOT_VERIFIED",
    reportedModel,
    modelLabelAgreement: !reportedModel || !final.requestedModel ? "UNKNOWN"
      : reportedModel === final.requestedModel ? "MATCH" : "DIFFERENT",
    modelIdentity: "UNMEASURED",
    weightsSha256: null, tokenizerSha256: null, runtimeSha256: null,
    assistantContentSha256: sha256(input.assistantContent),
    draftSha256: sha256(input.draft),
    mathematicalVerification: "NOT_PERFORMED",
    signatureVerification: "NOT_PERFORMED",
    crossRunReproducibility: "NOT_TESTED",
    authority: "ADVISORY_DRAFT_ONLY",
    evidenceScope: "server-observed-inference-not-model-qualification",
  } as const;
  return { ...observation, observationSha256: sha256(canonical(observation)) };
}

/** Bound only this acknowledgement; a timed-out write may still commit later. No retry. */
export async function observeAuditPersistence(write: () => PromiseLike<unknown>, timeoutMs = 2_000):
  Promise<"RECORDED" | "UNAVAILABLE" | "OUTCOME_UNKNOWN"> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve().then(write).then(() => "RECORDED" as const, () => "UNAVAILABLE" as const),
      new Promise<"OUTCOME_UNKNOWN">(resolve => {
        timer = setTimeout(() => resolve("OUTCOME_UNKNOWN"), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
