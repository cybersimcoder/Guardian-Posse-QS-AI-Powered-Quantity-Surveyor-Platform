import { Router, type Express, type IRouter } from "express";
import { GetLandingTelemetryResponse } from "@workspace/api-zod";
import { landingTelemetrySnapshot, publicProcessObservations, observePublicBoundary } from "../services/landingTelemetry.js";
import { loadPublicTelemetryWindow, loadPublicResponseMetadata } from "../services/landingTelemetryStore.js";
import { rateLimit } from "express-rate-limit";
import { admitRtosTiming, TimingAdmissionError } from "../services/rtosTimingAdmission.js";

const router: IRouter = Router();
// Signature-authorized metadata publication only. No public key registration,
// bearer-to-device authority conversion, execution, or customer-data readback.
router.post("/public/landing-telemetry/rtos-timing",
  rateLimit({ windowMs: 60000, limit: 30, keyGenerator: () => "rtos-timing-publication",
    standardHeaders: true, legacyHeaders: false }),
  async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    if (Object.keys(req.query).length) { res.status(400).json({ error: "No query parameters accepted" }); return; }
    if (JSON.stringify(req.body ?? null).length > 8192) { res.status(400).json({ error: "Measurement too large" }); return; }
    try {
      const { pool } = await import("@workspace/db");
      await admitRtosTiming(pool, req.body);
      res.status(201).end();
    } catch (error) {
      const status = error instanceof TimingAdmissionError ? error.status : 503;
      res.status(status).json({ error: status === 503 ? "Timing admission temporarily unavailable" : "Timing admission rejected" });
    }
  });
// Read-only, bounded publication projection. No public knobs, writes, tenant
// lookups, private receipt readback or background task execution.
router.get("/public/landing-telemetry", async (req, res, next): Promise<void> => {
  // Express otherwise aliases HEAD to this deliberately GET-only publication.
  if (req.method !== "GET") { next(); return; }
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (Object.keys(req.query).length) {
    res.status(400).json({ error: "This public projection accepts no query parameters" });
    return;
  }
  try {
    const published = await loadPublicTelemetryWindow();
    const now = new Date();
    const observations = published ?? publicProcessObservations();
    const linked = await loadPublicResponseMetadata(observations, now);
    res.json(GetLandingTelemetryResponse.parse(landingTelemetrySnapshot(now, linked, !!published)));
  } catch {
    res.status(503).json({ error: "Durable publication window is temporarily unavailable" });
  }
});

/** Only public GET; all other methods/paths continue to existing auth guards. */
export function mountPublicLandingTelemetry(app: Express) {
  app.use(["/api", "/api-server/api"], router);
}

/** Observe outcomes without changing authorization or exposing request data. */
export function observeLandingHttpResponses(app: Express) {
  app.use((req, res, next) => {
    const method = req.method, path = req.path;
    res.once("finish", () => observePublicBoundary(method, path, res.statusCode));
    next();
  });
}
export default router;
