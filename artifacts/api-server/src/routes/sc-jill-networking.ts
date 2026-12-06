import { Router, type IRouter } from "express";
import {
  GetJillNetworkCatalogResponse, RequestJillNetworkGuidanceBody, RequestJillNetworkGuidanceResponse,
  GetJillReportingStatusResponse,
} from "@workspace/api-zod";
import { requireAuth } from "../middleware/security.js";
import { requireSpiderclawLocalRuntime } from "../middleware/spiderclawLocalRuntime.js";
import { spiderclawInferenceActor } from "../lib/spiderclawIdentity.js";
import { logInference, type InferenceSourceKind } from "../lib/inferenceAudit.js";
import { authorizeSpiderclawInference, InferencePolicyError } from "../lib/spiderclawInferencePolicy.js";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";
import { JILL_NETWORK_PLANS } from "../services/jillNetworkGuidance.js";
import { auditKeyAuthorityStatus } from "../lib/auditKeyAuthority.js";
import { APPROVED_PI_REPORTING_ORIGINS, JACOB_REPORTING_ORIGIN } from "../lib/cloudReporting.js";

const router: IRouter = Router();
const activeModels = new Set<string>();
router.use("/jill/networking", requireAuth, (req, res, next) => {
  if (!spiderclawInferenceActor(req)) {
    res.status(401).json({ error: "A verified API-session principal is required." });
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  next();
});

router.get("/jill/networking/catalog", (_req, res): void => {
  res.json(GetJillNetworkCatalogResponse.parse({ plans: JILL_NETWORK_PLANS, deviceObserved: false }));
});

router.get("/jill/networking/reporting-status", (_req, res): void => {
  const authority = auditKeyAuthorityStatus();
  res.json(GetJillReportingStatusResponse.parse({
    capturedAt: new Date().toISOString(), source: "current-api-configuration",
    approvedOrigins: [...APPROVED_PI_REPORTING_ORIGINS], jacobProductionOrigin: JACOB_REPORTING_ORIGIN,
    audit: {
      authority: authority.authority, configured: authority.configured,
      qualification: "NOT_VERIFIED", historicalUnsignedRewritten: false,
    },
    receiverAdmission: "NOT_VERIFIED",
  }));
});

router.post("/jill/networking/guidance", requireSpiderclawLocalRuntime, async (req, res): Promise<void> => {
  const parsed = RequestJillNetworkGuidanceBody.strict().safeParse(req.body);
  if (!parsed.success ||
      (parsed.data.mode === "local-model" && (!parsed.data.approvedNonCui || !parsed.data.question?.trim())) ||
      (parsed.data.mode === "reference" && (parsed.data.question !== undefined || parsed.data.approvedNonCui !== undefined))) {
    res.status(400).json({ error: "Choose a valid topic and mode. Local-model questions require approved non-CUI input; reference mode accepts no question." });
    return;
  }
  const actor = spiderclawInferenceActor(req)!;
  const plan = JILL_NETWORK_PLANS.find((item) => item.id === parsed.data.topic)!;
  const started = Date.now();
  const route = `sc-jill/networking/${plan.id}`;
  let prompt = JSON.stringify(parsed.data);
  let model = "reference-network-guide-v1";
  let sourceKind: InferenceSourceKind = "deterministic";
  let authorizationRequestId: string | undefined;
  let providerStarted = false;
  let ownsModelSlot = false;
  try {
    let answer = plan.steps.join("\n\n");
    let tokenCount = 0;
    if (parsed.data.mode === "local-model") {
      model = "not-invoked";
      sourceKind = "unclassified";
      if (activeModels.has(actor) || activeModels.size >= 2)
        throw new InferencePolicyError("A local-model consultation is already running. Retry after it finishes.", 503);
      activeModels.add(actor);
      ownsModelSlot = true;
      const ep = resolveOpenAICompatEndpoint({ forceLocal: true });
      const url = new URL(ep.baseUrl);
      if (!ep.isLocal || !["http:", "https:"].includes(url.protocol) ||
          !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
          url.username || url.password || url.search || url.hash)
        throw new InferencePolicyError("Jill consultation requires a loopback local-model endpoint. No hosted or LAN fallback was contacted.", 403);
      model = ep.model;
      prompt = JSON.stringify({
        model, max_tokens: 600, temperature: 0.2,
        messages: [
          { role: "system", content: [
            "You are Jill, Guardian Posse's networking and security guide, working through the SpiderClaw guidance service.",
            "Jacob focuses on CMMC readiness; both companions retain the same tools.",
            "This is advisory text only. You have NO tools, device observations, firewall execution or authority to run scans.",
            "Explain Layer 2/Layer 3, firewall and evidence questions clearly. Never claim you inspected a device, fixed a setting, obtained compliance or coordinated an autonomous agent.",
            "Do not request secrets or CUI. Suggest only authorized read-only observations; changes and active Pi techniques need separate exact human approval.",
            "Preserve unknowns, separate cloud synthetic examples from installed-source evidence, and keep artifacts in their owning project.",
            `Reference plan: ${JSON.stringify(plan)}`,
          ].join("\n") },
          { role: "user", content: parsed.data.question!.trim() },
        ],
      });
      authorizationRequestId = await authorizeSpiderclawInference({
        actor, route: "sc-jill/network-guide", executionRoute: route, requestBody: prompt, provider: "local",
      });
      providerStarted = true;
      sourceKind = "model";
      const provider = await fetch(`${ep.baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST", redirect: "error",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ep.apiKey}` },
        body: prompt, signal: AbortSignal.timeout(30_000),
      });
      if (!provider.ok) throw new Error("LOCAL_MODEL_UNAVAILABLE");
      const data = await provider.json() as { choices?: { message?: { content?: unknown } }[]; usage?: { total_tokens?: number } };
      const content = data.choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim() || content.length > 12_000)
        throw new Error("LOCAL_MODEL_INVALID_ANSWER");
      answer = content.trim();
      const tokens = data.usage?.total_tokens;
      tokenCount = typeof tokens === "number" && Number.isSafeInteger(tokens) && tokens >= 0 ? tokens : 0;
    }
    const result = {
      topic: plan.id, answer, plan,
      source: parsed.data.mode === "local-model" ? "local-model" : "reference-guide",
      model: parsed.data.mode === "local-model" ? model : null,
      generatedAt: new Date().toISOString(),
      deviceObserved: false, changesExecuted: false, rawContentRetained: false,
    };
    const evidence = await logInference({
      userLabel: actor, model, route, prompt, response: JSON.stringify(result),
      sourceKind, outcome: "succeeded", durationMs: Date.now() - started, tokenCount, authorizationRequestId,
    });
    if (evidence.status !== "RECORDED") {
      res.status(503).json({ error: "Guidance was generated but its audit reference could not be retained. No completed channel exchange is claimed.", evidence });
      return;
    }
    res.json(RequestJillNetworkGuidanceResponse.parse({ ...result, evidence }));
  } catch (error) {
    // Never return raw provider/DB errors or persist raw prompts/replies in logs.
    const message = error instanceof InferencePolicyError ? error.message
      : "Local-model consultation failed. No reference reply was substituted. Check the installed model service, or choose Reference guide.";
    const evidence = await logInference({
      userLabel: actor, model, route, prompt, response: message,
      sourceKind: providerStarted ? "model" : "unclassified", outcome: "failed",
      durationMs: Date.now() - started, authorizationRequestId,
    });
    res.status(error instanceof InferencePolicyError ? error.status : 503).json({ error: message, evidence });
  } finally {
    if (ownsModelSlot) activeModels.delete(actor);
  }
});

export default router;
