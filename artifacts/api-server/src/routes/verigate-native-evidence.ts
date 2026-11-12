import { Router } from "express";
import { GetVerigateNativeEvidenceResponse } from "@workspace/api-zod";
import { requirePiTelemetryOwner } from "./pi-telemetry.js";
import { readVerigateNativeEvidence } from "../services/verigateNativeEvidence.js";

const router = Router();
router.get("/verigate/native-evidence", requirePiTelemetryOwner, async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Vary", "Authorization, Cookie");
  try {
    const ownerId = (req as typeof req & { piTelemetryOwnerId: string }).piTelemetryOwnerId;
    const evidence = GetVerigateNativeEvidenceResponse.parse(await readVerigateNativeEvidence(ownerId));
    res.status(evidence.sources.every(s => s.state === "unavailable") ? 503 : 200).json(evidence);
  } catch {
    req.log?.warn("VeriGate native source evidence unavailable");
    res.status(503).json({ error: "verigate_native_evidence_unavailable" });
  }
});
export default router;
