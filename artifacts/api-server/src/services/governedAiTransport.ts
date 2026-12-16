import { createHash, randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { db, projectsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { getUserEmail, isAdmin, localOperatorTokenRequestAllowed } from "../middleware/security.js";
import { spiderclawInferenceActor } from "../lib/spiderclawIdentity.js";
import { inferenceRequests } from "../lib/inferenceRequestContext.js";
import { appendGovernanceAction } from "../lib/governance-action.js";
import { logInference } from "../lib/inferenceAudit.js";
import type { AdapterInferenceTrace } from "./adapterInferenceTrace.js";

export const inferenceFingerprint = (text: string) => createHash("sha256").update(text).digest("hex");
const id = (v: unknown): string | null => typeof v === "string" && /^[\w.:-]{1,250}$/.test(v) ? v : null;
const count = (v: unknown): number | null => Number.isSafeInteger(v) && Number(v) >= 0 ? Number(v) : null;

export class AdapterInferenceError extends Error {
  constructor(message: string, public status = 503, public noFallback = true,
    public approval?: { sourcesHash: string; messages: unknown }) { super(message); }
}
export function sendAdapterInferenceError(error: unknown, res: Response): boolean {
  if (!(error instanceof AdapterInferenceError)) return false;
  res.setHeader("Cache-Control", "no-store");
  res.status(error.status).json({ error: error.message, ...(error.approval ? { sourceReview: error.approval } : {}) });
  return true;
}

/** Match the existing project owner/admin policy; never adopt or reassign ownership. */
export async function inferenceProject(req: Request, raw: unknown) {
  const projectId = Number(raw);
  if (!Number.isSafeInteger(projectId) || projectId <= 0)
    throw new AdapterInferenceError("A valid project is required.", 400);
  const actor = spiderclawInferenceActor(req);
  const email = getUserEmail(req);
  if (!actor || !email || email.startsWith("unverified:"))
    throw new AdapterInferenceError("A verified API session is required.", 401);
  const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, projectId)).limit(1);
  if (!project || (!isAdmin(email) && project.ownerEmail !== email))
    throw new AdapterInferenceError("Project not found.", 404);
  return project;
}

/**
 * Shared fetch adapter: exact effective body, one record per actual attempt,
 * no SDK retries. Source approval covers messages, not provider choice, so a
 * fallback can use the same approved sources without changing their custody.
 */
export async function governedAiFetch(input: {
  req?: Request; projectId?: number | null; operation?: string; sourceRefs?: string[];
  url: string; headers: Record<string, string>; body: string; timeoutMs: number;
  provider: AdapterInferenceTrace["provider"]; runId?: string; attempt?: number;
  validate?: (text: string) => void;
}): Promise<globalThis.Response> {
  const req = input.req ?? inferenceRequests.getStore();
  const actor = req ? spiderclawInferenceActor(req) : null;
  if (!req || !actor) throw new AdapterInferenceError("Authenticated inference context required.", 401);
  if (!localOperatorTokenRequestAllowed(req, req.headers.authorization!.slice(7)))
    throw new AdapterInferenceError("Local operator sessions require the installation's local connection.", 403);
  const rawProject = input.projectId ?? req.params?.projectId ?? req.body?.projectId;
  const project = rawProject == null ? null : await inferenceProject(req, rawProject);
  const body = JSON.parse(input.body);
  const sources = JSON.stringify(body.messages);
  const sourcesHash = inferenceFingerprint(sources);
  const local = input.provider === "local";
  const approved = req.body?.approvedNonCui === true && req.body?.approvedSourcesHash === sourcesHash;
  // A bare consent boolean cannot approve automatically assembled project data.
  if (!local && !approved)
    throw new AdapterInferenceError("Review these exact sources and approve them as non-CUI before cloud processing.",
      409, true, { sourcesHash, messages: body.messages });
  if (Buffer.byteLength(input.body) > 262_144)
    throw new AdapterInferenceError("Model request exceeds the 256 KiB policy bound.", 413);
  const operation = input.operation ?? `${req.method} ${req.baseUrl}${req.path}`;
  const started = Date.now(), runId = input.runId ?? randomUUID();
  const { messages: _messages, ...generation } = body;
  const trace: AdapterInferenceTrace = {
    schema: "gp.inference.adapter-execution.v1", runId, attempt: input.attempt ?? 1,
    workflow: operation, provider: input.provider, projectId: project?.id ?? null,
    requestRoute: `${req.method} ${req.baseUrl}${req.path}`,
    sourceRefs: input.sourceRefs ?? ["adapter-messages"], sourcesHash, providerPayloadHash: null,
    requestedModel: body.model, resolvedModel: null, providerResponseId: null,
    providerRequestId: null, providerCreatedAt: null, startedAt: new Date(started).toISOString(),
    completedAt: new Date(started).toISOString(), durationMs: 0, providerInvoked: false,
    finishReason: null, inputBytes: Buffer.byteLength(input.body), outputBytes: 0,
    inputHash: inferenceFingerprint(input.body), outputHash: inferenceFingerprint(""),
    toolId: null, inputTokens: null, outputTokens: null, totalTokens: null,
    reasoningTokens: null, cachedTokens: null,
    parametersJson: JSON.stringify({ request: generation, transport: { timeoutMs: input.timeoutMs, maxRetries: 0, redirect: "error" } }),
    contextHash: sourcesHash, approvedNonCui: approved, errorCategory: null, httpStatus: null,
  };
  let response: globalThis.Response | undefined, text = "", authorizationRequestId: string | undefined;
  let failure: unknown;
  try {
    authorizationRequestId = `${randomUUID()}:authorization`;
    const authorization = await appendGovernanceAction({
      actionId: randomUUID(), requestId: authorizationRequestId,
      agent: "SpiderClaw inference", actor, actionType: "BOUNDED_MODEL_REQUEST", target: operation,
      phase: "authorization", decision: "allowed", outcome: "allowed",
      payloadHashes: { inputHash: trace.inputHash!, sourcesHash },
      context: { policy: "spiderclaw.adapter-inference.v1", projectId: trace.projectId,
        provider: trace.provider, approvedNonCui: approved, sourceRefs: trace.sourceRefs,
        commandAuthority: false, receiverAdmission: "NOT_VERIFIED" },
    });
    if (authorization.rowId === null) throw new AdapterInferenceError("Inference authorization could not be retained.");
    trace.providerInvoked = true;
    // Cover body consumption as well as headers: a provider that stalls its
    // stream must not outlive the declared attempt budget.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), input.timeoutMs);
    let payload: string;
    try {
      response = await fetch(input.url, { method: "POST", headers: input.headers, body: input.body,
        signal: controller.signal, redirect: "error" });
      trace.httpStatus = response.status;
      trace.providerRequestId = id(response.headers.get("x-request-id") ?? response.headers.get("request-id"));
      payload = await response.clone().text();
    } catch (error) {
      if (controller.signal.aborted) throw new Error(`AI request timed out after ${input.timeoutMs / 1000}s`);
      throw error;
    } finally { clearTimeout(timer); }
    trace.httpStatus = response.status;
    trace.providerRequestId = id(response.headers.get("x-request-id") ?? response.headers.get("request-id"));
    trace.providerPayloadHash = inferenceFingerprint(payload);
    if (!response.ok) {
      text = payload;
      trace.errorCategory = "provider-http-error";
    } else {
      let data: {
        model?: unknown; id?: unknown; created?: number;
        choices?: { message?: { content?: unknown }; finish_reason?: unknown }[];
        usage?: { prompt_tokens?: unknown; completion_tokens?: unknown; total_tokens?: unknown;
          completion_tokens_details?: { reasoning_tokens?: unknown }; prompt_tokens_details?: { cached_tokens?: unknown } };
      };
      try { data = JSON.parse(payload); }
      catch {
        text = payload;
        throw new AdapterInferenceError("AI provider returned invalid JSON.", 502, false);
      }
      if (!data || typeof data !== "object")
        throw new AdapterInferenceError("AI provider returned an invalid response.", 502, false);
      trace.resolvedModel = id(data.model);
      trace.providerResponseId = id(data.id);
      trace.providerCreatedAt = typeof data.created === "number" && Number.isSafeInteger(data.created) && data.created > 0 &&
        data.created <= 8_640_000_000_000 ? new Date(data.created * 1000).toISOString() : null;
      trace.finishReason = id(data.choices?.[0]?.finish_reason);
      trace.inputTokens = count(data.usage?.prompt_tokens);
      trace.outputTokens = count(data.usage?.completion_tokens);
      trace.totalTokens = count(data.usage?.total_tokens);
      trace.reasoningTokens = count(data.usage?.completion_tokens_details?.reasoning_tokens);
      trace.cachedTokens = count(data.usage?.prompt_tokens_details?.cached_tokens);
      const content = data.choices?.[0]?.message?.content;
      text = typeof content === "string" ? content : "";
      if (!text.trim()) throw new AdapterInferenceError("AI provider returned empty content.", 502, false);
      if (trace.finishReason && trace.finishReason !== "stop")
        throw new AdapterInferenceError("AI provider returned incomplete content.", 502, false);
      try { input.validate?.(text); }
      catch { throw new AdapterInferenceError("AI provider returned invalid JSON or response shape.", 502, false); }
    }
  } catch (error) {
    failure = !trace.providerInvoked ? new AdapterInferenceError("Inference authorization could not be retained.") : error;
    trace.errorCategory = !trace.providerInvoked ? "authorization-unavailable" :
      error instanceof AdapterInferenceError ? "invalid-output" :
        error instanceof Error && /timed out/.test(error.message) ? "provider-timeout" : "provider-transport-or-decode-error";
  }
  trace.completedAt = new Date().toISOString();
  trace.durationMs = Math.max(0, Date.now() - started);
  trace.outputHash = inferenceFingerprint(text);
  trace.outputBytes = Buffer.byteLength(text);
  const evidence = await logInference({
    userLabel: actor, model: trace.resolvedModel ?? trace.requestedModel, route: operation,
    prompt: input.body, response: text, durationMs: trace.durationMs,
    ...(trace.totalTokens !== null ? { tokenCount: trace.totalTokens } : {}),
    sourceKind: trace.providerInvoked ? "model" : "unclassified",
    outcome: trace.errorCategory ? "failed" : "succeeded", authorizationRequestId, execution: trace,
  }).catch(() => { throw new AdapterInferenceError("The AI governance record could not be confirmed."); });
  if (evidence.status !== "RECORDED" || evidence.governance !== "LINKED")
    throw new AdapterInferenceError("The AI governance record could not be confirmed.");
  if (failure) throw failure;
  return response!;
}
