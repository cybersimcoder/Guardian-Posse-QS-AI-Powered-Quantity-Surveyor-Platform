import type { Request, Response, NextFunction } from "express";
import { requirePlatformAuth, requireAdmin } from "./security.js";

export function isolatedLocalHubSession(req: Request, res: Response, next: NextFunction) {
  if (req.headers.cookie) return res.status(401).json({ error: "platform_cookie_isolation_required" });
  requirePlatformAuth(req, res, () => {
    const subject = (req as any).platformUserId;
    if (typeof subject !== "string" || !/^[a-zA-Z0-9_-]{1,256}$/.test(subject)) {
      return res.status(401).json({ error: "platform_token_invalid" });
    }
    next();
  });
}

export function canReviewHubEvidence(req: Request): boolean {
  return (req as any).platformUserId
    ? ["admin", "superAdmin"].includes((req as any).platformRole)
    : (req as any).verifiedIsAdmin === true;
}

export function requireEvidenceAdministrator(req: Request, res: Response, next: NextFunction) {
  if (!(req as any).platformUserId) return requireAdmin(req, res, next);
  if (!canReviewHubEvidence(req)) return res.status(403).json({ error: "local_hub_administrator_required" });
  next();
}
