import { Router, type Request } from "express";
import { requirePlatformAuth } from "../middleware/security.js";
import { isNativeGovernanceReadHost } from "../middleware/offlineNucleusAuth.js";
import { CollectNetworkNucleusEvidenceBody, GetNetworkNucleusPathResponse, CollectNetworkNucleusEvidenceResponse, GetNetworkNucleusEvidenceResponse } from "@workspace/api-zod";
import { createNetworkNucleusEvidence, findNetworkCollector } from "../services/networkNucleusEvidence.js";

export function createNetworkNucleusRouter(
  service = createNetworkNucleusEvidence(),
  nativeAllowed = (req: Request) => process.env.SPIDERCLAW_LOCAL_COMMANDS === "1" &&
    isNativeGovernanceReadHost(process.platform, process.arch, req.socket.remoteAddress, req.ip),
  available = () => Boolean(findNetworkCollector() && process.env.SESSION_SECRET),
) {
  const router = Router();
  const busy = new Set<string>();
  const recent = new Map<string, number>();
  const owner = (req: Request) => `platform:${(req as Request & { platformUserId: string }).platformUserId}`;
  router.use("/platform/network-nucleus", (req, res, next) => {
    res.setHeader("Cache-Control", "private, no-store");
    if (req.headers.cookie) { res.status(401).json({ error: "platform_cookie_isolation_required" }); return; }
    requirePlatformAuth(req, res, () => {
      if (!nativeAllowed(req)) { res.status(409).json({ error: "native_mac_loopback_required" }); return; }
      next();
    });
  });
  router.get("/platform/network-nucleus", async (req, res) => {
    try {
      const ready = available();
      const records = await service.list(owner(req));
      res.json(GetNetworkNucleusPathResponse.parse({
        available: ready, reason: ready ? "read_only_observation_path" : "collector_or_custody_key_unavailable", records,
      }));
    } catch { res.status(503).json({ error: "evidence_storage_or_integrity_unavailable" }); }
  });
  router.post("/platform/network-nucleus", async (req, res) => {
    if (!CollectNetworkNucleusEvidenceBody.safeParse(req.body).success ||
      !req.body || Object.keys(req.body).some(key => !["confirmReadOnly", "previousRecordId"].includes(key)) ||
      req.body.confirmReadOnly !== true) {
      res.status(400).json({ error: "explicit_read_only_confirmation_required" }); return;
    }
    const scope = owner(req);
    if (busy.has(scope)) { res.status(409).json({ error: "collection_in_progress" }); return; }
    if (Date.now() - (recent.get(scope) ?? 0) < 15000) { res.status(429).json({ error: "collection_rate_limited" }); return; }
    if (!available()) { res.status(503).json({ error: "collector_or_custody_key_unavailable" }); return; }
    busy.add(scope);
    recent.set(scope, Date.now());
    try { res.json(CollectNetworkNucleusEvidenceResponse.parse(await (req.body.previousRecordId
      ? service.capture(scope, req.body.previousRecordId) : service.capture(scope)))); }
    catch { res.status(503).json({ error: "network_evidence_capture_or_retention_failed" }); }
    finally { busy.delete(scope); }
  });
  router.get("/platform/network-nucleus/:id", async (req, res) => {
    try {
      const result = await service.get(owner(req), String(req.params.id));
      if (!result) { res.status(404).json({ error: "evidence_not_found" }); return; }
      res.json(GetNetworkNucleusEvidenceResponse.parse({ record: result.record, report: result.report }));
    } catch { res.status(503).json({ error: "evidence_integrity_unavailable" }); }
  });
  router.get("/platform/network-nucleus/:id/payload", async (req, res) => {
    try {
      const result = await service.get(owner(req), String(req.params.id));
      if (!result) { res.status(404).json({ error: "evidence_not_found" }); return; }
      res.setHeader("Content-Type", "application/octet-stream");
      res.setHeader("Content-Disposition", `attachment; filename="network-${result.record.id}.nc2"`);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.send(result.payload);
    } catch { res.status(503).json({ error: "evidence_integrity_unavailable" }); }
  });
  return router;
}

export default createNetworkNucleusRouter();
