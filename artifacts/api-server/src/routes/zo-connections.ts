import { Router, type Request, type Response, type NextFunction } from "express";
import rateLimit from "express-rate-limit";
import { pool } from "@workspace/db";
import { StartZoConnectionBody, ApproveZoConnectionBody, StartZoConnectionResponse,
  ListZoConnectionsResponse, GetZoConnectionResponse, ApproveZoConnectionResponse,
  CheckZoConnectionResponse } from "@workspace/api-zod";
import { requirePiTelemetryOwner } from "./pi-telemetry.js";
import { ZoConnections } from "../services/zoConnections.js";
import { ObserverError } from "../services/governanceObserver.js";

const router = Router(), service = new ZoConnections(pool);
const base = "/governance-observer/zo-connections";
const check = "/governance-observer/zo-connection-check";
const ownerId = (req: Request) => (req as Request & {piTelemetryOwnerId:string}).piTelemetryOwnerId;
function owner(req: Request, res: Response, next: NextFunction) {
  requirePiTelemetryOwner(req,res,() => {
    if (!ownerId(req)?.startsWith("clerk:")) { res.status(403).json({error:"cloud_owner_required"}); return; }
    next();
  });
}
function failed(req: Request, res: Response, error: unknown) {
  if (error instanceof ObserverError) { res.status(error.status).json({error:error.code}); return; }
  req.log?.warn("Zo synthetic connection store unavailable");
  res.status(503).json({error:"zo_connection_store_unavailable"});
}
function validId(req: Request, res: Response, next: NextFunction) {
  if (typeof req.params.connectionId !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(req.params.connectionId)) {
    res.status(400).json({error:"invalid_zo_connection_id"}); return;
  }
  next();
}
router.use([base,check], (req,res,next) => {
  res.setHeader("Cache-Control","private, no-store");
  res.setHeader("Vary","Authorization, Cookie");
  if (Object.keys(req.query).length) { res.status(400).json({error:"zo_query_parameters_refused"}); return; }
  if (req.method !== "GET" && req.get("Sec-Fetch-Site") === "cross-site") {
    res.status(403).json({error:"zo_cross_site_write_refused"}); return;
  }
  next();
}, rateLimit({windowMs:60_000,limit:60,standardHeaders:true,legacyHeaders:false}));
router.post(`${base}/start`, rateLimit({windowMs:60*60_000,limit:10,standardHeaders:true,legacyHeaders:false}), async(req,res) => {
  const p = StartZoConnectionBody.strict().safeParse(req.body);
  if (!p.success) { res.status(400).json({error:"invalid_zo_start"}); return; }
  if (req.headers.cookie || req.headers.authorization) { res.status(400).json({error:"zo_start_must_be_credential_free"}); return; }
  try { res.status(201).json(StartZoConnectionResponse.parse(await service.start(p.data.secretSha256))); }
  catch(e) { failed(req,res,e); }
});
router.get(base, owner, async(req,res) => {
  try { res.json(ListZoConnectionsResponse.parse(await service.list(ownerId(req)))); }
  catch(e) { failed(req,res,e); }
});
router.get(`${base}/:connectionId`,owner,validId,async(req,res) => {
  try { res.json(GetZoConnectionResponse.parse(await service.get(ownerId(req),req.params.connectionId as string))); }
  catch(e) { failed(req,res,e); }
});
router.post(`${base}/:connectionId/approve`,owner,validId,async(req,res) => {
  const p = ApproveZoConnectionBody.strict().safeParse(req.body);
  if (!p.success) { res.status(400).json({error:"synthetic_only_acknowledgement_required"}); return; }
  try { res.json(ApproveZoConnectionResponse.parse(await service.approve(ownerId(req),req.params.connectionId as string))); }
  catch(e) { failed(req,res,e); }
});
router.delete(`${base}/:connectionId`,owner,validId,async(req,res) => {
  try { await service.revoke(ownerId(req),req.params.connectionId as string); res.sendStatus(204); }
  catch(e) { failed(req,res,e); }
});
router.get(check,async(req,res) => {
  if (req.headers.cookie !== undefined) { res.status(400).json({error:"zo_cookie_isolation_required"}); return; }
  if (!req.headers.authorization?.startsWith("Bearer ")) { res.status(401).json({error:"zo_connection_credential_required"}); return; }
  try {
    const result = CheckZoConnectionResponse.parse(await service.check(req.headers.authorization.slice(7)));
    res.status(result.status === "PENDING_APPROVAL" ? 202 : 200).json(result);
  } catch(e) { failed(req,res,e); }
});
export default router;
