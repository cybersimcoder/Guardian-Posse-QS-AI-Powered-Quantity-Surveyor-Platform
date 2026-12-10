import { createHash, randomUUID } from "node:crypto";
import { appendGovernanceAction } from "./governance-action.js";

const RULES = {
  "sc-audit/model-check": { tokens: 40, hosted: true },
  "sc-rag/query": { tokens: 800, hosted: false },
  "sc-rag/embedding": { tokens: 0, hosted: false },
  "sc-relay-chat/send": { tokens: 600, hosted: false },
  "sc-command/propose": { tokens: 150, hosted: false },
  "sc-daily-briefing": { tokens: 800, hosted: false },
  "sc-jill/network-guide": { tokens: 600, hosted: false },
  "sc-jill/cloud-network-guide": { tokens: 8192, hosted: true },
  "sc-jacob/cloud-consult": { tokens: 8192, hosted: true },
} as const;
export type GovernedInferenceRoute = keyof typeof RULES;

export class InferencePolicyError extends Error {
  constructor(message: string, public readonly status: number) { super(message); }
}

/** A bounded provider-call policy, NOT command/device/receiver authority.
 * No public endpoint accepts or reuses this authorization as an execution token.
 * The caller supplies exact server-built request bytes and an authenticated
 * namespaced principal. A durable decision is required before provider I/O.
 */
export async function authorizeSpiderclawInference(input: {
  actor: string | null;
  route: GovernedInferenceRoute;
  requestBody: string;
  provider: "local" | "configured-hosted";
  /** Exact retained operation route, when finer-grained than the policy target. */
  executionRoute?: string;
}): Promise<string> {
  if (!input.actor || !/^(clerk:|platform:|legacy:|hub-owner:|hub-operator:)/.test(input.actor))
    throw new InferencePolicyError("Verified API-session principal required for governed inference", 401);
  const rule = Object.hasOwn(RULES, input.route) ? RULES[input.route] : null;
  if (!rule || (!rule.hosted && input.provider !== "local"))
    throw new InferencePolicyError("This operation requires the configured local model; no hosted fallback is authorized", 403);
  if (Buffer.byteLength(input.requestBody, "utf8") > 262_144)
    throw new InferencePolicyError("Model request exceeds the 256 KiB policy bound", 413);
  let request: Record<string, unknown>;
  try { request = JSON.parse(input.requestBody); }
  catch { throw new InferencePolicyError("Invalid model request", 400); }
  if (!request || typeof request.model !== "string" || !request.model.trim() || request.model.length > 200)
    throw new InferencePolicyError("Configured model required", 400);
  const hostedAdvice = input.route === "sc-jill/cloud-network-guide" || input.route === "sc-jacob/cloud-consult";
  const tokenLimit = hostedAdvice ? request.max_completion_tokens : request.max_tokens;
  if (hostedAdvice &&
      (input.provider !== "configured-hosted" || request.model !== "gpt-5-mini" || request.max_tokens !== undefined ||
       request.tools !== undefined || request.tool_choice !== undefined || request.store !== false ||
       (request.stream !== undefined && request.stream !== false) ||
       Object.keys(request).some(key => !["model", "max_completion_tokens", "messages", "store", "stream", "response_format"].includes(key)) ||
       (request.response_format !== undefined && (
         !request.response_format || typeof request.response_format !== "object" ||
         Object.keys(request.response_format).length !== 1 ||
         (request.response_format as { type?: string }).type !== "json_object"))))
    throw new InferencePolicyError("Cloud guidance requires the approved advisory-only hosted request", 403);
  if (input.executionRoute !== undefined) {
    const allowed = input.route === "sc-jacob/cloud-consult"
      ? /^sc-jacob\/cloud\/(jacob|cmmc|calculator-engineering|calculator-nuclear)$/.test(input.executionRoute)
      : input.route === "sc-jill/cloud-network-guide"
        ? /^sc-jill\/networking\/cloud\/(layer2|layer3|firewall|evidence|platform)$/.test(input.executionRoute)
        : input.route === "sc-jill/network-guide"
          ? /^sc-jill\/networking\/(layer2|layer3|firewall|evidence|platform)$/.test(input.executionRoute)
          : false;
    if (!allowed) throw new InferencePolicyError("Operation route does not match the approved inference policy", 403);
  }
  if (rule.tokens === 0 ? typeof request.input !== "string" || !request.input.trim() :
      !Number.isInteger(tokenLimit) || Number(tokenLimit) < 1 ||
      Number(tokenLimit) > rule.tokens || !Array.isArray(request.messages) || !request.messages.length)
    throw new InferencePolicyError("Request does not match this operation's inference bounds", 400);
  if (input.route === "sc-audit/model-check") {
    const messages = request.messages as { role?: string; content?: string }[];
    if (messages.length !== 1 || messages[0].role !== "user" ||
        !/^Reply with the words Jacob audit check\. Challenge: [a-f0-9-]{36}$/.test(messages[0].content ?? ""))
      throw new InferencePolicyError("Only the fixed synthetic diagnostic is permitted here", 403);
  }
  const actionId = randomUUID(), requestId = `${actionId}:authorization`;
  try {
    const decision = await appendGovernanceAction({
      actionId, requestId, agent: "SpiderClaw inference", actor: input.actor,
      actionType: "BOUNDED_MODEL_REQUEST", target: input.route,
      phase: "authorization", decision: "allowed", outcome: "allowed",
      payloadHashes: { inputHash: createHash("sha256").update(input.requestBody).digest("hex") },
      context: { policy: "spiderclaw.bounded-inference.v1", maxTokens: rule.tokens,
        ...(input.executionRoute ? { executionRoute: input.executionRoute } : {}),
        maxInputBytes: 262_144, provider: input.provider,
        commandAuthority: false, receiverAdmission: "NOT_VERIFIED" },
    });
    if (decision.rowId === null) throw Error("UNCONFIRMED");
    return requestId;
  } catch {
    throw new InferencePolicyError("Governance storage unavailable. The model was not called; restore the Hub database and retry.", 503);
  }
}
