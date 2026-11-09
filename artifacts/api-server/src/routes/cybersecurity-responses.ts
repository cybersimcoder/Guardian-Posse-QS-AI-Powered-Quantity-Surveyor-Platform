import { Router } from "express";
import { z } from "zod/v4";
import { CreateCybersecurityResponseBody, CreateCybersecurityResponseResponse,
  ListCybersecurityResponsesResponse, TransitionCybersecurityResponseBody,
  TransitionCybersecurityResponseResponse, TransitionCybersecurityResponseParams } from "@workspace/api-zod";
import { requireAuth, requireAdmin } from "../middleware/security.js";
import { CybersecurityResponses, ResponseEvidenceError } from "../services/cybersecurityResponses.js";
import { publicationEnvironment } from "../services/landingTelemetryStore.js";

const router = Router();
// Exact-path guards only: this router is mounted before broad browser guards.
for (const [method, path] of [["get", "/cybersecurity-responses"], ["post", "/cybersecurity-responses"],
  ["post", "/cybersecurity-responses/:id/transition"]] as const) {
  router[method](path, requireAuth, ...(path === "/cybersecurity-responses" && method === "post" ? [requireAdmin] : []),
    async (req, res): Promise<void> => {
      res.setHeader("Cache-Control", "no-store");
      const actor = String((req as any).verifiedEmail ?? "").trim().toLowerCase();
      if (!actor) { res.status(401).json({ error: "Verified session identity required" }); return; }
      if (Object.keys(req.query).length || JSON.stringify(req.body ?? {}).length > 4096) {
        res.status(400).json({ error: "Unexpected query or oversized input" }); return;
      }
      try {
        const { pool } = await import("@workspace/db");
        const service = new CybersecurityResponses(pool, publicationEnvironment());
        if (method === "get") {
          res.json(ListCybersecurityResponsesResponse.parse(await service.list(actor))); return;
        }
        if (path === "/cybersecurity-responses") {
          const input = CreateCybersecurityResponseBody.strict().parse(req.body);
          res.status(201).json(CreateCybersecurityResponseResponse.parse(await service.create(actor, input))); return;
        }
        const { id } = TransitionCybersecurityResponseParams.parse(req.params);
        const input = TransitionCybersecurityResponseBody.strict().parse(req.body);
        res.json(TransitionCybersecurityResponseResponse.parse(await service.transition(actor, id, input)));
      } catch (error) {
        const status = error instanceof z.ZodError ? 400 : error instanceof ResponseEvidenceError ? error.status : 503;
        res.status(status).json({ error: status === 503 ? "Response evidence store unavailable" :
          error instanceof ResponseEvidenceError ? error.message : "Invalid response input" });
      }
    });
}
export default router;
