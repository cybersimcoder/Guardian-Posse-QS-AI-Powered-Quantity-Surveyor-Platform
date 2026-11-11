import type { Request, Response, NextFunction } from "express";
import { requireAuth, requireAdmin } from "./security.js";

/** Browser sessions use verified admin authority; retain the existing private service-key path. */
export function adminDashboardAccess(legacyKey: string | null) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (legacyKey && req.headers["x-admin-key"] === legacyKey) { next(); return; }
    requireAuth(req, res, () => requireAdmin(req, res, next));
  };
}
