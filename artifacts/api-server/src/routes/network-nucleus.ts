import { Router, type Request } from "express";
import { requirePlatformAuth } from "../middleware/security.js";
import { isNativeGovernanceReadHost } from "../middleware/offlineNucleusAuth.js";
import { CollectNetworkNucleusEvidenceBody, GetNetworkNucleusPathResponse, CollectNetworkNucleusEvidenceResponse, GetNetworkNucleusEvidenceResponse } from "@workspace/api-zod";
import { createNetworkNucleusEvidence, findNetworkCollector } from "../services/networkNucleusEvidence.js";
import { z } from "zod";
import { projectNetworkSummary } from "../lib/spiderclaw-network-summary.js";
import { createHash } from "node:crypto";
import type { SpiderClawV2 } from "../lib/spiderclaw-v2.js";

export function createNetworkNucleusRouter(
  service = createNetworkNucleusEvidence(),
  nativeAllowed = (req: Request) => process.env.SPIDERCLAW_LOCAL_COMMANDS === "1" &&
    isNativeGovernanceReadHost(process.platform, process.arch, req.socket.remoteAddress, req.ip),
  available = () => Boolean(findNetworkCollector() && process.env.SESSION_SECRET),
  bridge: () => SpiderClawV2 | Promise<SpiderClawV2> = async () => (await import("./spiderclaw-v2.js")).spiderClawV2Service(),
  hubIdentity: () => string | null | Promise<string | null> = async () => (await import("./pi-telemetry.js")).localInventoryHubId(),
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
  router.post("/platform/network-nucleus/:id/jacob", async (req, res) => {
    const input = z.object({ approved: z.literal(true), publicKey: z.string().min(1).max(1024) }).strict().safeParse(req.body);
    if (!input.success || !z.string().uuid().safeParse(req.params.id).success) {
      res.status(400).json({ error: "exact_network_handoff_approval_required" }); return;
    }
    try {
      const hubId = await hubIdentity();
      if (!hubId) { res.status(503).json({ error: "configured_local_hub_required" }); return; }
      // get() verifies owner, manifest, encrypted artifact and exact restored bytes.
      // This path never calls capture(), scans a network or sends the raw report.
      const evidence = await service.get(owner(req), String(req.params.id));
      if (!evidence) { res.status(404).json({ error: "evidence_not_found" }); return; }
      const summary = projectNetworkSummary(evidence.record, evidence.report, hubId);
      const scoped = req as unknown as Request & { platformEmail: string };
      const credentialDigest = createHash("sha256").update(req.headers.authorization!.slice(7)).digest("hex");
      res.status(201).json((await bridge()).prepareNetwork(scoped.platformEmail.trim().toLowerCase(), owner(req),
        credentialDigest, input.data.publicKey, summary));
    } catch { res.status(409).json({ error: "network_handoff_unavailable_stale_or_integrity_failed" }); }
  });
  router.post("/platform/network-nucleus/jacob/:id/revoke", async (req, res) => {
    if (!z.object({ approved: z.literal(true) }).strict().safeParse(req.body).success ||
        !z.string().uuid().safeParse(req.params.id).success) {
      res.status(400).json({ error: "explicit_revocation_required" }); return;
    }
    try {
      const scoped = req as unknown as Request & { platformEmail: string };
      res.json((await bridge()).revokeNetwork(scoped.platformEmail.trim().toLowerCase(), owner(req), String(req.params.id)));
    } catch { res.status(404).json({ error: "network_handoff_not_found" }); }
  });
  return router;
}

export default createNetworkNucleusRouter();
