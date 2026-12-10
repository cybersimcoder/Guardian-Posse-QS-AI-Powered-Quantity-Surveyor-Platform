import { Router } from "express";
import { RequestJillCloudNetworkGuidanceBody, RequestJillCloudNetworkGuidanceResponse } from "@workspace/api-zod";
import { requireAuth } from "../middleware/security.js";
import { spiderclawInferenceActor } from "../lib/spiderclawIdentity.js";
import { HostedInferenceError, runGovernedHostedInference } from "../services/governedHostedInference.js";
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
    model: "gpt-5-mini", max_completion_tokens: 8192, store: false as const, stream: false as const,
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
  try {
    const execution = await runGovernedHostedInference({
      actor, policyRoute: "sc-jill/cloud-network-guide", executionRoute: route,
      workflow: `jill-networking/${plan.id}`, request, decode: text => text,
    });
    const result = {
      topic: plan.id, plan, answer: execution.value, source: "cloud-model" as const,
      model: execution.model, generatedAt: new Date().toISOString(), execution: execution.trace,
      deviceObserved: false as const, changesExecuted: false as const, rawContentRetained: false as const,
    };
    res.json(RequestJillCloudNetworkGuidanceResponse.parse({ ...result, evidence: execution.evidence }));
  } catch (error) {
    if (error instanceof HostedInferenceError)
      res.status(error.status).json({ error: error.message, trace: error.trace, evidence: error.evidence });
    else res.status(503).json({ error: "Jill's cloud consultation is temporarily unavailable. Please retry." });
  } finally {
    active.delete(actor);
  }
});

export default router;
