import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { pool } from "@workspace/db";
import { requirePlatformAuth } from "../middleware/security.js";
import { createLocalProject, listLocalProjects, readLocalEvidence, LocalGovernorError } from "../lib/local-governor.js";
import type { LocalGovernorDatabase } from "../lib/local-governor.js";
import { nativeBridgeResults } from "../lib/native-bridge-results.js";

export function createLocalGovernorRouter(database: LocalGovernorDatabase = pool, authenticate: RequestHandler = requirePlatformAuth) {
  const router = Router();
  const prefix = "/platform/hub-governor";
  const principal: RequestHandler = (req: any, res, next) => {
    if (!z.string().uuid().safeParse(req.platformUserId).success || req.headers.cookie ||
        (req.user && (req.user.claims?.source !== "platform" || req.user.claims?.sub !== req.platformUserId))) {
      res.status(401).json({ error: "unambiguous_local_session_required" }); return;
    }
    next();
  };
  const fail = (req: any, res: any, error: unknown) => {
    if (error instanceof LocalGovernorError) { res.status(error.status).json({ error: error.code }); return; }
    req.log?.error(error, "local Governor storage unavailable");
    res.status(503).json({ error: "local_governor_storage_unavailable" });
  };
  router.get(`${prefix}/projects`, authenticate, principal, async (req: any, res) => {
    if (!z.object({}).strict().safeParse(req.query).success) { res.status(400).json({ error: "invalid_request" }); return; }
    try { res.json(await listLocalProjects(database, req.platformUserId)); }
    catch (error) { fail(req, res, error); }
  });
  router.post(`${prefix}/projects`, authenticate, principal, async (req: any, res) => {
    const input = z.object({
      name: z.string().trim().min(1).max(160).refine(s => !/[\u0000-\u001f\u007f]/.test(s)),
      requestId: z.string().uuid(),
    }).strict().safeParse(req.body);
    if (!input.success) { res.status(400).json({ error: "invalid_request" }); return; }
    try {
      const result = await createLocalProject(database, req.platformUserId, input.data.name, input.data.requestId);
      res.status(result.replayed ? 200 : 201).json(result);
    } catch (error) { fail(req, res, error); }
  });
  router.get(`${prefix}/evidence`, authenticate, principal, async (req: any, res) => {
    const input = z.object({ projectId: z.coerce.number().int().positive().safe() }).strict().safeParse(req.query);
    if (!input.success) { res.status(400).json({ error: "invalid_request" }); return; }
    try { res.json(await readLocalEvidence(database, req.platformUserId, input.data.projectId)); }
    catch (error) { fail(req, res, error); }
  });
  router.get(`${prefix}/native-results`, authenticate, principal, async (req: any, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (!z.object({}).strict().safeParse(req.query).success) {
      res.status(400).json({ error: "invalid_request" }); return;
    }
    try { res.json(await nativeBridgeResults(database, req.platformUserId)); }
    catch (error) { fail(req, res, error); }
  });
  return router;
}
export default createLocalGovernorRouter();