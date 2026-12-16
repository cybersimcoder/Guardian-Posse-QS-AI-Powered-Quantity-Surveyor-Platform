import { Router } from "express";
import { GetNativeHubLogsQueryParams, GetNativeHubLogsResponse, GetLocalNetworkInventoryResponse } from "@workspace/api-zod";
import { guardLocalOperatorToken, isAdmin, isVerifiedLocalOperatorRequest, requireAuth } from "../middleware/security.js";
import { isLocalOperatorRequest, localOperatorRuntimeEnabled } from "../lib/localOperatorAccess.js";
import { readNativeHubLogs } from "../services/nativeHubLogs.js";
import { readLocalNetworkInventory } from "../services/localNetworkInventory.js";
import { spiderclawInferenceActor } from "../lib/spiderclawIdentity.js";
import { logInference } from "../lib/inferenceAudit.js";

const router = Router();
router.get("/local/network-inventory", requireAuth, guardLocalOperatorToken, async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (!localOperatorRuntimeEnabled() || !isLocalOperatorRequest(req) ||
    !(isVerifiedLocalOperatorRequest(req) || isAdmin((req as typeof req & { verifiedEmail?: string }).verifiedEmail ?? null))) {
    res.status(403).json({ error: "Open network inventory in the installed Hub's verified local session." }); return;
  }
  if (Object.keys(req.query).length) {
    res.status(400).json({ error: "Network inventory accepts no commands or remote targets." }); return;
  }
  try {
    const observed = await readLocalNetworkInventory();
    // The generated server validator expects Date; JSON serialization returns ISO text.
    const snapshot = GetLocalNetworkInventoryResponse.parse({ ...observed, capturedAt: new Date(observed.capturedAt) });
    const actor = spiderclawInferenceActor(req);
    if (actor) {
      try {
        await logInference({ userLabel: actor, model: "local-network-inventory", route: "sc-jill/networking/inventory",
          prompt: "Read local OS interfaces, configured VLANs and route tables", response: JSON.stringify(snapshot),
          durationMs: snapshot.collectionDurationMs, sourceKind: "tool", outcome: "succeeded" });
      } catch { req.log.warn("Local network inventory audit delivery needs a retry"); }
    }
    res.json(snapshot);
  } catch {
    req.log.warn("Local network inventory read needs a retry");
    res.status(503).json({ error: "Refresh to retry the local network inventory." });
  }
});
router.get("/local/hub-logs", requireAuth, guardLocalOperatorToken, async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (!localOperatorRuntimeEnabled() || !isLocalOperatorRequest(req) ||
      !(isVerifiedLocalOperatorRequest(req) || isAdmin((req as typeof req & { verifiedEmail?: string }).verifiedEmail ?? null))) {
    res.status(403).json({ error: "Native log files are available only on the installed Hub computer through its verified local session." }); return;
  }
  const params = GetNativeHubLogsQueryParams.strict().safeParse(req.query);
  if (!params.success) { res.status(400).json({ error: "Choose one of the supported Hub log files." }); return; }
  try { res.json(GetNativeHubLogsResponse.parse(await readNativeHubLogs(params.data.file))); }
  catch {
    req.log.warn("Native Hub log file could not be safely read");
    res.status(503).json({ error: "The local log could not be safely read. Check its directory, ownership and private permissions; no files or services were changed." });
  }
});
export default router;
