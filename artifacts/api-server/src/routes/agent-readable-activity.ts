import { Router } from "express";
import { GetAgentActivityFeedQueryParams, GetAgentActivityFeedResponse } from "@workspace/api-zod";
import { getApiAuditActor, requireAuth, verifyToken } from "../middleware/security.js";
import { spiderclawInferenceActor } from "../lib/spiderclawIdentity.js";
import { readAgentActivity } from "../services/agentReadableActivity.js";

const router = Router();
router.get("/agent-activity", requireAuth, async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  // Orval's numeric literal unions are not coerced by its query-number override.
  const query: Record<string, unknown> = { ...req.query };
  if (typeof query.hours === "string" && /^\d+$/.test(query.hours)) query.hours = Number(query.hours);
  const params = GetAgentActivityFeedQueryParams.strict().safeParse(query);
  if (!params.success) { res.status(400).json({ error: "Choose a supported history window and limit." }); return; }
  const actor = spiderclawInferenceActor(req);
  if (!actor) { res.status(401).json({ error: "A verified agent session is required." }); return; }
  const apiActor = getApiAuditActor(req);
  // Never fall back from a verified Clerk subject to the same contact email.
  const verified = verifyToken(req.headers.authorization!.slice(7));
  if (verified?.verifiedClerkUserId) apiActor.subject = verified.verifiedClerkUserId;
  if (!apiActor.subject || !["authenticated-account", "installation-operator"].includes(apiActor.kind)) {
    res.status(403).json({ error: "An attributable account or installed-Hub operator is required." }); return;
  }
  try {
    const feed = await readAgentActivity({ actor, apiActor, hours: params.data.hours ?? 24, limit: params.data.limit ?? 100 });
    res.json(GetAgentActivityFeedResponse.parse(feed));
  } catch {
    req.log.warn("Agent activity readback unavailable");
    res.status(503).json({ error: "Activity could not be safely read. No empty or complete history is inferred." });
  }
});
export default router;
