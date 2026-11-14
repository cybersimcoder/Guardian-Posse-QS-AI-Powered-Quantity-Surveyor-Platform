import { Router } from "express";
import { GetNativeHubLogsQueryParams, GetNativeHubLogsResponse } from "@workspace/api-zod";
import { guardLocalOperatorToken, isAdmin, isVerifiedLocalOperatorRequest, requireAuth } from "../middleware/security.js";
import { isLocalOperatorRequest, localOperatorRuntimeEnabled } from "../lib/localOperatorAccess.js";
import { readNativeHubLogs } from "../services/nativeHubLogs.js";

const router = Router();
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
