import { Router, type Express, type IRouter } from "express";
import { GetLandingTelemetryResponse } from "@workspace/api-zod";
import { landingTelemetrySnapshot, observePublicBoundary } from "../services/landingTelemetry.js";
import { loadPublicTelemetryWindow } from "../services/landingTelemetryStore.js";

const router: IRouter = Router();
router.get("/public/landing-telemetry", async (req, res, next): Promise<void> => {
  // Express aliases HEAD to GET. Only the explicitly public GET is admitted.
  if (req.method !== "GET") { next(); return; }
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (Object.keys(req.query).length) {
    res.status(400).json({ error: "This public projection accepts no query parameters" });
    return;
  }
  try {
    const published = await loadPublicTelemetryWindow();
    res.json(GetLandingTelemetryResponse.parse(landingTelemetrySnapshot(new Date(), published)));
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
