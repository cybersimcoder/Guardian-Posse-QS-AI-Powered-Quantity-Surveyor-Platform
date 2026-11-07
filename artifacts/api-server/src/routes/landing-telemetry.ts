import { Router, type IRouter } from "express";
import { GetLandingTelemetryResponse } from "@workspace/api-zod";
import { landingTelemetrySnapshot } from "../services/landingTelemetry.js";

const router: IRouter = Router();
// Read-only, bounded in-memory projection. No public knobs, writes, tenant
// lookups, private receipt readback or background task execution.
router.get("/public/landing-telemetry", (req, res): void => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (Object.keys(req.query).length) {
    res.status(400).json({ error: "This public projection accepts no query parameters" });
    return;
  }
  res.json(GetLandingTelemetryResponse.parse(landingTelemetrySnapshot()));
});
export default router;
