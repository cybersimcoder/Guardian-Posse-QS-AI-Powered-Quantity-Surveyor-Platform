import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { pool } from "@workspace/db";
import { requirePlatformAuth } from "../middleware/security.js";
import { localActorTransaction, LocalGovernorError, type LocalGovernorDatabase } from "../lib/local-governor.js";
import { nativeNetworkStatus, observeMacNetwork, buildNetworkDraft, networkDraftSchema, HubNetworkError } from "../services/macHubNetworking.js";

/** Exact local-account routes; no unscoped middleware and no HTTP network writes. */
export function createMacHubNetworkRouter(database: LocalGovernorDatabase = pool,
  authenticate: RequestHandler = requirePlatformAuth, observe = observeMacNetwork) {
  const router = Router();
  const prefix = "/platform/hub-network";
  const admin: RequestHandler = async (req: any, res, next) => {
    if (!z.string().uuid().safeParse(req.platformUserId).success || req.headers.cookie ||
        (req.user && (req.user.claims?.source !== "platform" || req.user.claims?.sub !== req.platformUserId))) {
      res.status(401).json({ error: "unambiguous_local_session_required" }); return;
    }
    try {
      // Check the CURRENT database role, not a possibly stale JWT role.
      await localActorTransaction(database, req.platformUserId, async (_client, role) => {
        if (!["admin", "superAdmin"].includes(role)) throw new LocalGovernorError(403, "active_local_admin_required");
      });
      res.setHeader("Cache-Control", "no-store"); next();
    } catch (error) {
      if (error instanceof LocalGovernorError) { res.status(error.status).json({ error: error.code }); return; }
      req.log?.error(error, "Hub networking identity unavailable");
      res.status(503).json({ error: "local_admin_verification_unavailable" });
    }
  };
  const failure = (req: any, res: any, error: unknown) => {
    if (error instanceof HubNetworkError) { res.status(error.status).json({ error: error.code }); return; }
    req.log?.error(error, "native networking observation failed");
    res.status(503).json({ error: "native_network_observation_unavailable" });
  };
  router.get(`${prefix}/status`, authenticate, admin, (req, res) => {
    if (!z.object({}).strict().safeParse(req.query).success) { res.status(400).json({ error: "invalid_request" }); return; }
    res.json(nativeNetworkStatus());
  });
  router.post(`${prefix}/observe`, authenticate, admin, async (req, res) => {
    if (!z.object({}).strict().safeParse(req.body).success || Object.keys(req.query).length) { res.status(400).json({ error: "invalid_request" }); return; }
    try { res.json(await observe()); } catch (error) { failure(req, res, error); }
  });
  router.post(`${prefix}/draft`, authenticate, admin, async (req, res) => {
    const input = networkDraftSchema.safeParse(req.body);
    if (!input.success || Object.keys(req.query).length) { res.status(400).json({ error: "invalid_request" }); return; }
    try { res.json(buildNetworkDraft(input.data, await observe())); }
    catch (error) { failure(req, res, error); }
  });
  return router;
}
export default createMacHubNetworkRouter();
