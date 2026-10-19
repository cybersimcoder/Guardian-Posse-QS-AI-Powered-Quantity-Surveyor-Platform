import { Router, type NextFunction, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { pool } from "@workspace/db";
import { CreateObserverDelegationBody, GetObserverReceiptFeedQueryParams,
  CreateObserverRevisionSourceBody, GetObserverRevisionFeedQueryParams,
  CheckObserverBindingPreflightBody, CheckObserverBindingPreflightResponse } from "@workspace/api-zod";
import { requirePiTelemetryOwner, ensurePiTelemetryTables } from "./pi-telemetry.js";
import { GovernanceObserverService, ObserverError } from "../services/governanceObserver.js";
import { GovernanceRevisionService } from "../services/governanceRevisions.js";
import { governanceBindingPreflight } from "../services/governanceBindingPreflight.js";

const router = Router();
const service = new GovernanceObserverService(pool);
const revisions = new GovernanceRevisionService(pool);
router.use("/governance-observer", (_req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Vary", "Authorization, Cookie");
  next();
}, rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }));

function owner(req: Request, res: Response, next: NextFunction) {
  requirePiTelemetryOwner(req, res, () => {
    const identity = (req as Request & { piTelemetryOwnerId?: string }).piTelemetryOwnerId;
    if (!identity?.startsWith("clerk:")) {
      res.status(403).json({ error: "cloud_observer_owner_required" });
      return;
    }
    next();
  });
}
const ownerId = (req: Request) => (req as Request & { piTelemetryOwnerId: string }).piTelemetryOwnerId;
function failed(req: Request, res: Response, error: unknown) {
  if (error instanceof ObserverError) {
    res.status(error.status).json({ error: error.code });
  } else {
    req.log?.warn("Observer evidence store unavailable");
    res.status(503).json({ error: "observer_evidence_store_unavailable" });
  }
}
router.post("/governance-observer/binding-preflight", owner, async (req, res) => {
  const parsed = CheckObserverBindingPreflightBody.strict().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "invalid_observer_binding_preflight" }); return; }
  try {
    res.json(CheckObserverBindingPreflightResponse.parse(
      await governanceBindingPreflight(pool, ownerId(req), parsed.data)));
  } catch (error) { failed(req, res, error); }
});
router.post("/governance-observer/delegations", owner, async (req, res) => {
  const parsed = CreateObserverDelegationBody.strict().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "invalid_observer_delegation" }); return; }
  try {
    res.status(201).json(await service.issue(ownerId(req), parsed.data.sourceNodeId, parsed.data.expiresInSeconds));
  } catch (error) { failed(req, res, error); }
});
router.get("/governance-observer/delegations", owner, async (req, res) => {
  try { res.json(await service.list(ownerId(req))); }
  catch (error) { failed(req, res, error); }
});
router.delete("/governance-observer/delegations/:id", owner, async (req, res) => {
  const id = req.params.id;
  if (typeof id !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id)) {
    res.status(400).json({ error: "invalid_observer_delegation_id" }); return;
  }
  try { await service.revoke(ownerId(req), id); res.sendStatus(204); }
  catch (error) { failed(req, res, error); }
});
router.post("/governance-observer/revision-sources", owner, async (req, res) => {
  const parsed = CreateObserverRevisionSourceBody.strict().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "invalid_observer_capture" }); return; }
  try {
    await ensurePiTelemetryTables();
    res.status(201).json(await revisions.start(ownerId(req), parsed.data.sourceNodeId, parsed.data.expiresInSeconds));
  } catch (error) { failed(req, res, error); }
});
router.get("/governance-observer/revision-sources", owner, async (req, res) => {
  try { res.json(await revisions.list(ownerId(req))); }
  catch (error) { failed(req, res, error); }
});
router.delete("/governance-observer/revision-sources/:id", owner, async (req, res) => {
  const id = req.params.id;
  if (typeof id !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id)) {
    res.status(400).json({ error: "invalid_observer_capture_id" }); return;
  }
  try { await revisions.close(ownerId(req), id); res.sendStatus(204); }
  catch (error) { failed(req, res, error); }
});
router.get(["/governance-observer/receipts", "/governance-observer/revisions"], async (req, res) => {
  if (req.headers.cookie !== undefined) {
    res.status(400).json({ error: "observer_cookie_isolation_required" }); return;
  }
  if (!req.headers.authorization?.startsWith("Bearer ")) {
    res.status(401).json({ error: "observer_delegation_required" }); return;
  }
  const isRevision = req.path === "/governance-observer/revisions";
  const schema = isRevision ? GetObserverRevisionFeedQueryParams : GetObserverReceiptFeedQueryParams;
  const parsed = schema.strict().safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: "invalid_observer_query" }); return; }
  try {
    const data = parsed.data;
    if (isRevision) {
      if (!("captureId" in data) || typeof data.captureId !== "string") {
        res.status(400).json({ error: "invalid_observer_query" }); return;
      }
      res.json(await revisions.feed(req.headers.authorization.slice(7), data.captureId,
        data.after ?? "0", data.through, data.limit ?? 50));
    } else {
      res.json(await service.feed(req.headers.authorization.slice(7),
        data.after ?? "0", data.through, data.limit ?? 50));
    }
  } catch (error) { failed(req, res, error); }
});
export default router;
