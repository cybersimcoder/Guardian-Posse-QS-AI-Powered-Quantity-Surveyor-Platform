import { Router, type RequestHandler } from "express";
import { createHash } from "node:crypto";
import path from "node:path";
import { z } from "zod";
import { requireAuth, requireAdmin, getUserEmail, requirePlatformAuth } from "../middleware/security.js";
import { SpiderClawV2, V2Error, V2_POLICY } from "../lib/spiderclaw-v2.js";
import { jacobRequest } from "../lib/spiderclaw-jacob.js";
import { isGpReadSigningKeyConfigured } from "../services/gpRelayReadClient.js";
import { readSpiderClawRelayManifest } from "../services/spiderclawRelayRead.js";
import { ACTIVE_GP_BASE, isRelayTransportConnected, recoverExistingRelay, relayPersistence, relayState } from "../lib/guardianPosseRelay.js";
import { heartbeatCustodySummary, heartbeatRecovery } from "../lib/relayHeartbeatV1.js";
import { localInventoryHubId, readLocalPiInventory, requirePiTelemetryOwner } from "./pi-telemetry.js";

const approval = z.object({ approved: z.literal(true) }).strict();
const previewBody = z.object({ artifactIds: z.array(z.string().min(1)).min(1).max(3) }).strict();
const baselineBody = z.object({ previewId: z.string().uuid(), approved: z.literal(true), policy: z.literal(V2_POLICY) }).strict();
const jobBody = z.object({
  baselineId: z.string().uuid(), operation: z.enum(["verify-baseline", "relay-readonly"]),
  requestId: z.string().uuid(), approved: z.boolean().default(false),
}).strict();
const jobId = z.string().uuid();
const credential = (req: Parameters<RequestHandler>[0]) => createHash("sha256").update(req.headers.authorization?.slice(7) ?? "").digest("hex");

/** Production uses the fixed source allowlist and fixed signed manifest reader;
 * caller bodies cannot select a target, credential or native executor. */
export function createSpiderClawV2Router(service: () => SpiderClawV2) {
  const router = Router();
  router.use(requireAuth);
  const handle = (run: (req: Parameters<RequestHandler>[0], res: Parameters<RequestHandler>[1], owner: string) => Promise<void> | void): RequestHandler => async (req, res) => {
    try {
      const owner = getUserEmail(req)?.trim().toLowerCase();
      if (!owner || owner.startsWith("unverified:")) throw new V2Error(401, "Verified owner required.");
      await run(req, res, owner);
    } catch (error) {
      if (error instanceof z.ZodError) { res.status(400).json({ error: "Invalid SpiderClaw V2 request.", issues: error.issues.map(i => i.path.join(".")) }); return; }
      res.status(error instanceof V2Error ? error.status : 503).json({ error: error instanceof V2Error ? error.message : "Local integrity service unavailable; no operation authorized." });
    }
  };
  router.get("/", handle((_req, res, owner) => { res.json(service().snapshot(owner)); }));
  const relaySnapshot = async () => ({ connected: isRelayTransportConnected(), persistence: { ...relayPersistence },
    heartbeat: { ...heartbeatRecovery }, delivery: await heartbeatCustodySummary(ACTIVE_GP_BASE, relayState.relayId) });
  // Transport recovery is independent of optional source-integrity provisioning.
  router.get("/relay", requireAdmin, handle(async (_req, res) => { res.set("Cache-Control", "no-store").json(await relaySnapshot()); }));
  router.get("/jobs/:id", handle((req, res, owner) => { res.json({ job: service().inspect(owner, jobId.parse(req.params.id)) }); }));
  // Cancellation grants no new execution authority. An authenticated owner
  // must retain stop even after losing the administrator/executor role.
  router.post("/jobs/:id/stop", handle((req, res, owner) => {
    z.object({}).strict().parse(req.body);
    res.json({ job: service().stop(owner, jobId.parse(req.params.id)) });
  }));
  router.post("/jobs/:id/jacob/revoke", handle((req, res, owner) => {
    approval.parse(req.body);
    res.json(service().revokeJacob(owner, jobId.parse(req.params.id)));
  }));
  router.use(requireAdmin);
  router.post("/relay/recover", handle(async (req, res) => {
    approval.parse(req.body);
    const recovered = await recoverExistingRelay();
    res.status(recovered ? 200 : 503).json({ ...await relaySnapshot(), recovered });
  }));
  router.post("/baselines/preview", handle(async (req, res, owner) => {
    const input = previewBody.parse(req.body);
    res.status(201).json({ preview: await service().preview(owner, input.artifactIds, credential(req)) });
  }));
  router.post("/baselines", handle(async (req, res, owner) => {
    const input = baselineBody.parse(req.body);
    res.status(201).json({ baseline: await service().approve(owner, input.previewId, credential(req)) });
  }));
  router.post("/jobs", handle((req, res, owner) => {
    const job = service().start(owner, jobBody.parse(req.body), credential(req));
    res.status(job.status === "denied" ? 403 : job.status === "unavailable" ? 503 : 202).json({ job });
  }));
  router.post("/jobs/:id/jacob", handle((req, res, owner) => {
    approval.parse(req.body);
    res.status(201).json({ handoff: service().prepareJacob(owner, jobId.parse(req.params.id), credential(req)) });
  }));
  router.post("/jobs/:id/jacob/recipient", handle((req, res, owner) => {
    const input = z.object({ approved: z.literal(true), publicKey: z.string().min(1).max(1024) }).strict().parse(req.body);
    res.status(201).json(service().bindJacob(owner, jobId.parse(req.params.id), input.publicKey, credential(req)));
  }));
  return router;
}

let instance: SpiderClawV2 | undefined;
const service = () => {
  if (!process.env.SPIDERCLAW_V2_STATE_DIR) throw new V2Error(503, "Unavailable: provision a private persistent SPIDERCLAW_V2_STATE_DIR; native activation remains disabled.");
  if (!process.env.SPIDERCLAW_V2_SOURCE_ROOT) throw new V2Error(503, "Unavailable: provision an explicit read-only SPIDERCLAW_V2_SOURCE_ROOT containing the approved source tree.");
  if (!path.isAbsolute(process.env.SPIDERCLAW_V2_STATE_DIR) || !path.isAbsolute(process.env.SPIDERCLAW_V2_SOURCE_ROOT)) throw new V2Error(503, "Unavailable: V2 state and approved source paths must be absolute operator-provisioned paths.");
  return instance ??= new SpiderClawV2({
    directory: process.env.SPIDERCLAW_V2_STATE_DIR,
    key: process.env.SPIDERCLAW_V2_SIGNING_KEY ?? "",
    root: process.env.SPIDERCLAW_V2_SOURCE_ROOT,
    relayRead: isGpReadSigningKeyConfigured() ? readSpiderClawRelayManifest : undefined,
    revoked: () => (process.env.SPIDERCLAW_V2_REVOKED_OWNERS ?? "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean),
    revokedCredentials: () => (process.env.SPIDERCLAW_V2_REVOKED_CREDENTIAL_SHA256 ?? "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean),
  });
};
export { service as spiderClawV2Service };
export default createSpiderClawV2Router(service);

export function createSpiderClawPiInventoryRouter(service: () => SpiderClawV2, source = {
  hubId: localInventoryHubId, read: readLocalPiInventory,
}) {
  const router = Router();
  // Local platform sessions are not legacy email-only/spiderclaw V2 sessions.
  // Apply these guards only to the exact inventory handlers.
  const handle = (run: (req: Parameters<RequestHandler>[0], res: Parameters<RequestHandler>[1],
    context: { owner: string; scope: string; hubId: string }) => Promise<void> | void): RequestHandler[] => [
    requirePlatformAuth, requirePiTelemetryOwner, async (req, res) => {
      try {
        const scoped = req as typeof req & { platformEmail: string; piTelemetryOwnerId: string };
        const hubId = source.hubId();
        if (!hubId) throw new V2Error(503, "Pi inventory requires a configured local Mac Hub; no cloud fallback.");
        await run(req, res, { owner: scoped.platformEmail.trim().toLowerCase(), scope: scoped.piTelemetryOwnerId, hubId });
      } catch (error) {
        res.status(error instanceof V2Error ? error.status : error instanceof z.ZodError ? 400 : 503)
          .json({ error: error instanceof V2Error ? error.message : error instanceof z.ZodError ? "Invalid Pi inventory request." : "Local Pi inventory unavailable; no cloud fallback." });
      }
    },
  ];
  router.post("/preview", ...handle(async (req, res, { owner, scope, hubId }) => {
    approval.parse(req.body);
    res.status(201).json(await service().previewPiInventory(owner, scope, credential(req), () => source.read(scope, hubId)));
  }));
  router.post("/:id/recipient", ...handle((req, res, { owner, scope, hubId }) => {
    const { publicKey } = z.object({ approved: z.literal(true), publicKey: z.string().min(1).max(1024) }).strict().parse(req.body);
    res.status(201).json(service().approvePiInventory(owner, scope, credential(req), hubId, jobId.parse(req.params.id), publicKey));
  }));
  router.get("/:id/status", ...handle((req, res, { owner, scope, hubId }) => {
    res.json(service().piInventoryStatus(owner, scope, hubId, jobId.parse(req.params.id)));
  }));
  return router;
}
export const spiderclawPiInventoryRouter = createSpiderClawPiInventoryRouter(service);

// Only this exact route bypasses browser-owner authentication. Every request
// proves possession of the separately human-pinned recipient Ed25519 key.
export function createSpiderClawJacobRouter(service: () => SpiderClawV2, hubId = localInventoryHubId) {
const router = Router();
router.post("/vgs/spiderclaw-v2/jacob/exchange", (req, res) => {
  res.set("Cache-Control", "private, no-store");
  try { res.json(service().exchangeJacob(jacobRequest.parse(req.body), hubId())); }
  catch (error) {
    res.status(error instanceof V2Error ? error.status : error instanceof z.ZodError ? 400 : 503)
      .json({ error: error instanceof V2Error ? error.message : "Jacob exchange unavailable or invalid." });
  }
});
return router;
}
export const spiderclawJacobRouter = createSpiderClawJacobRouter(service);
