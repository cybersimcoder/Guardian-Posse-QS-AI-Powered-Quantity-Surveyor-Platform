import type { Request, Response, NextFunction } from "express";
import { observePublicBoundary } from "../services/landingTelemetry.js";

// Mount BEFORE auth/body parsers. Capture the path before Express child routers
// mutate req.url, so early refusals and both API prefixes are observed once.
export function publicTelemetryBoundary(req: Request, res: Response, next: NextFunction) {
  const path = req.originalUrl.split(/[?#]/, 1)[0], method = req.method;
  res.once("finish", () => observePublicBoundary(method, path, res.statusCode));
  next();
}
