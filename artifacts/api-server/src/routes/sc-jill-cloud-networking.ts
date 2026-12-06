import { Router } from "express";
import { RequestJillCloudNetworkGuidanceBody, RequestJillCloudNetworkGuidanceResponse } from "@workspace/api-zod";
import { requireAuth } from "../middleware/security.js";
import { spiderclawInferenceActor } from "../lib/spiderclawIdentity.js";
import { authorizeSpiderclawInference, InferencePolicyError } from "../lib/spiderclawInferencePolicy.js";
import { logInference } from "../lib/inferenceAudit.js";
import { JILL_NETWORK_PLANS } from "../services/jillNetworkGuidance.js";

const router = Router();
const active = new Set<string>();
const cooldowns = new Map<string, number>();

router.post("/jill/networking/cloud-guidance", requireAuth, async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const actor = spiderclawInferenceActor(req);
  if (!actor) { res.status(401).json({ error: "A verified API-session principal is required." }); return; }
  const parsed = RequestJillCloudNetworkGuidanceBody.strict().safeParse(req.body);
  if (!parsed.success || !parsed.data.question.trim()) {
    res.status(400).json({ error: "Choose a topic, enter a question, and approve non-CUI cloud processing." }); return;
  }
  const started = Date.now();
  for (const [key, until] of cooldowns) if (until <= started) cooldowns.delete(key);
  if (active.has(actor) || active.size >= 4 || cooldowns.has(actor)) {
    res.setHeader("Retry-After", "10");
    res.status(429).json({ error: "A consultation is already running or was just requested. Retry shortly." }); return;
  }
  active.add(actor);
  cooldowns.set(actor, started + 10_000);
  const plan = JILL_NETWORK_PLANS.find(item => item.id === parsed.data.topic)!;
  const route = `sc-jill/networking/cloud/${plan.id}`;
  const request = {
    model: "gpt-5-mini", max_completion_tokens: 8192, store: false as const,
    messages: [
      { role: "system" as const, content: [
        "You are Jill, Guardian Posse's networking and security assistant, working with SpiderClaw.",
        "Jacob specializes in CMMC readiness; help him identify useful, reviewable network evidence.",
        "Explain Layer 2 interfaces, MAC addresses, VLANs; Layer 3 routes, subnets, VPNs; and firewall policy clearly.",
        "You are in the CLOUD NETWORKING SANDBOX. The question is operator-approved non-CUI text.",
        "You have no tools and have not inspected a Hub, Pi, firewall, route table or account.",
        "Never claim a device observation, executed action, firewall enforcement, compliance determination or autonomous coordination.",
        "Give practical, concise steps, explain what an authorized operator should collect on the local Hub, and distinguish examples from observed facts.",
        "Do not request CUI, passwords, private keys or sensitive configuration. Use synthetic addresses and placeholders.",
        "Network changes and active testing require separate human approval; provide no unapproved scanning or exploitation.",
        `Selected reference plan: ${JSON.stringify(plan)}`,
      ].join("\n") },
      { role: "user" as const, content: parsed.data.question.trim() },
    ],
  };
  const prompt = JSON.stringify(request);
  let authorizationRequestId: string | undefined;
  let providerStarted = false;
  let model = request.model;
  try {
    authorizationRequestId = await authorizeSpiderclawInference({
      actor, route: "sc-jill/cloud-network-guide", requestBody: prompt, provider: "configured-hosted",
    });
    // Lazy loading keeps offline installations independent of cloud credentials.
    const { openai } = await import("@workspace/integrations-openai-ai-server");
    providerStarted = true;
    const completion = await openai.chat.completions.create(request, { timeout: 45_000, maxRetries: 0 });
    const answer = completion.choices[0]?.message?.content;
    if (!answer?.trim() || completion.choices[0]?.finish_reason !== "stop") throw Error("MODEL_REPLY_INCOMPLETE");
    model = completion.model || request.model;
    const result = {
      topic: plan.id, plan, answer, source: "cloud-model" as const, model, generatedAt: new Date().toISOString(),
      deviceObserved: false as const, changesExecuted: false as const, rawContentRetained: false as const,
    };
    const evidence = await logInference({
      userLabel: actor, model, route, prompt, response: JSON.stringify(result),
      sourceKind: "model", outcome: "succeeded", durationMs: Date.now() - started,
      tokenCount: completion.usage?.total_tokens ?? 0, authorizationRequestId,
    });
    if (evidence.status !== "RECORDED") {
      res.status(503).json({ error: "Jill answered, but the activity record could not be retained. Retry after activity storage recovers." }); return;
    }
    res.json(RequestJillCloudNetworkGuidanceResponse.parse({ ...result, evidence }));
  } catch (error) {
    const message = error instanceof InferencePolicyError ? error.message
      : "Jill's cloud model could not complete this consultation. Retry shortly; no scripted answer was substituted.";
    await logInference({
      userLabel: actor, model, route, prompt, response: message,
      sourceKind: providerStarted ? "model" : "unclassified", outcome: "failed",
      durationMs: Date.now() - started, authorizationRequestId,
    }).catch(() => undefined);
    res.status(error instanceof InferencePolicyError ? error.status : 503).json({ error: message });
  } finally {
    active.delete(actor);
  }
});

export default router;
