import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { AskEvidenceJacobBody } from "@workspace/api-zod";
import { requireAuth, getUserEmail } from "../middleware/security.js";
import { draftEvidenceJacobAnswer, EvidenceJacobError } from "../services/evidenceJacob.js";

const router = Router();
router.post("/evidence/jacob/ask", requireAuth,
  rateLimit({ windowMs: 60_000, limit: 6, standardHeaders: "draft-7", legacyHeaders: false }),
  async (req, res): Promise<void> => {
    res.set("Cache-Control", "private, no-store");
    if (!getUserEmail(req)) { res.status(401).json({ error: "A signed-in account is required for AI questions." }); return; }
    const input = AskEvidenceJacobBody.strict().safeParse(req.body);
    if (!input.success || input.data.question.trim().length < 5) {
      res.status(400).json({ error: "Provide a general public question, framework, topic and explicit public-question confirmation. Evidence attachments and private record context are not accepted." }); return;
    }
    const controller = new AbortController();
    const cancel = () => { if (!res.writableEnded) controller.abort(); };
    res.on("close", cancel);
    try {
      res.json(await draftEvidenceJacobAnswer(input.data, controller.signal));
    } catch (error) {
      if (controller.signal.aborted) return;
      const status = error instanceof EvidenceJacobError ? error.status : 503;
      // Never log question text, provider payloads, identity or evidence.
      req.log.warn({ status }, "Evidence preparation answer unavailable");
      res.status(status).json({ error: error instanceof EvidenceJacobError ? error.message : "Jacob is unavailable. The reference guide remains available." });
    } finally { res.off("close", cancel); }
  });
export default router;
