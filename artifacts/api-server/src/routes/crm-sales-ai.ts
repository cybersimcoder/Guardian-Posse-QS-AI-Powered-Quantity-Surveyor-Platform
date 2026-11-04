import { Router, type Request } from "express";
import { z } from "zod/v4";
import { PreviewCrmSalesAiRunBody, GenerateCrmSalesAiRunBody, ReviewCrmSalesAiRunBody, ResolveCrmSalesAiRunBody } from "@workspace/api-zod";
import { requireAuth, verifyToken } from "../middleware/security.js";
import { SalesAiError, previewSalesAi, generateSalesAi, listSalesAi, reviewSalesAi, resolveSalesAi, handoffSalesAi } from "../services/crmSalesAi.js";

export const crmSalesAiRouter = Router();
crmSalesAiRouter.use("/sales-ai", requireAuth);
const idInput = z.coerce.number().int().positive().max(2147483647);
const listInput = z.object({ contactId: idInput, dealId: idInput.optional() }).strict();
function actor(req: Request) {
  const identity = verifyToken(req.headers.authorization?.slice(7) ?? "");
  if (!identity) throw new SalesAiError(401, "An authenticated API session is required.");
  // Matching platform-token email never joins Clerk-owned governance history.
  return {
    owner: identity.verifiedClerkUserId ? `clerk:${identity.verifiedClerkUserId}` : `api:${identity.email.trim().toLowerCase()}`,
    label: identity.email.trim().toLowerCase(),
  };
}
const handle = (fn: (req: Request) => Promise<unknown>, status = 200) =>
  async (req: Request, res: import("express").Response) => {
    res.setHeader("Cache-Control", "no-store");
    try { res.status(status).json(await fn(req)); }
    catch (error) {
      if (error instanceof z.ZodError) return res.status(400).json({ error: "Invalid or missing fields, approval, or human-review attestation." });
      if (error instanceof SalesAiError) return res.status(error.status).json({ error: error.message });
      // Never log source content, provider responses, bearer tokens, or API URLs.
      console.error("[CRM sales AI] operation could not be durably completed");
      return res.status(503).json({ error: "The governance record could not be loaded or saved. Refresh history before trying another run; no success is assumed." });
    }
  };
crmSalesAiRouter.get("/sales-ai/runs", handle(async req => {
  const { owner } = actor(req);
  const query = listInput.parse(req.query);
  return listSalesAi(owner, query.contactId, query.dealId);
}));
crmSalesAiRouter.post("/sales-ai/runs", handle(async req => {
  const { owner, label } = actor(req);
  const body = PreviewCrmSalesAiRunBody.strict().parse(req.body);
  return previewSalesAi(owner, label, body.contactId, body.dealId);
}, 201));
crmSalesAiRouter.post("/sales-ai/runs/:id/generate", handle(async req => {
  const { owner, label } = actor(req);
  const body = GenerateCrmSalesAiRunBody.strict().parse(req.body);
  return generateSalesAi(owner, label, idInput.parse(req.params.id), body.inputHash);
}));
crmSalesAiRouter.post("/sales-ai/runs/:id/review", handle(async req => {
  const { owner, label } = actor(req);
  const body = ReviewCrmSalesAiRunBody.strict().parse(req.body);
  return reviewSalesAi(owner, label, idInput.parse(req.params.id), body.outputHash);
}));
crmSalesAiRouter.post("/sales-ai/runs/:id/resolve", handle(async req => {
  const { owner, label } = actor(req);
  const body = ResolveCrmSalesAiRunBody.strict().parse(req.body);
  return resolveSalesAi(owner, label, idInput.parse(req.params.id), body.inputHash);
}));
crmSalesAiRouter.get("/sales-ai/runs/:id/handoff", handle(async req => {
  const { owner } = actor(req);
  return handoffSalesAi(owner, idInput.parse(req.params.id));
}));
