import { Router, type Request, type Response } from "express";
import { requireAuth } from "../middleware/security.js";
import { evaluateMintLayer3Support, getMintLayer3SupportManifest } from "../services/mintLayer3Support.js";

const router = Router();

router.get("/mint-layer3/support-manifest", requireAuth, (_req: Request, res: Response) => {
  res.json({ ok: true, manifest: getMintLayer3SupportManifest() });
});

router.post("/mint-layer3/support-decision", requireAuth, (req: Request, res: Response) => {
  const body = req.body as Record<string, unknown>;
  const requiredStrings = ["hardware", "storageClass", "powerProfile", "operatingSystem", "architecture", "networkMode"];
  const requiredNumbers = ["ramGb", "storageGb"];
  if (
    requiredStrings.some((key) => typeof body[key] !== "string") ||
    requiredNumbers.some((key) => typeof body[key] !== "number" || !Number.isFinite(body[key]))
  ) {
    res.status(400).json({
      ok: false,
      error: "hardware, ramGb, storageGb, storageClass, powerProfile, operatingSystem, architecture, and networkMode are required",
    });
    return;
  }
  const decision = evaluateMintLayer3Support({
    hardware: body.hardware as string,
    ramGb: body.ramGb as number,
    storageGb: body.storageGb as number,
    storageClass: body.storageClass as string,
    powerProfile: body.powerProfile as string,
    operatingSystem: body.operatingSystem as string,
    architecture: body.architecture as string,
    networkMode: body.networkMode as string,
    use: typeof body.use === "string" ? body.use : undefined,
    releaseState: typeof body.releaseState === "string" ? body.releaseState : undefined,
    signatureStatus: typeof body.signatureStatus === "string" ? body.signatureStatus : undefined,
    digest: typeof body.digest === "string" ? body.digest : undefined,
    heartbeat: body.heartbeat === true,
    receipt: body.receipt === true,
  });
  res.json({ ok: true, decision });
});

export default router;