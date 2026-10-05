import type { NextFunction, Request, Response } from "express";
import { requirePlatformAuth } from "./security.js";

/** Only the two existing codec POSTs, never the Nucleus parent namespace. */
export function isOfflineNucleusCodecPath(method: string, url: string): boolean {
  return method === "POST" &&
    /^\/(?:api|api-server\/api)\/nucleus\/(?:compress-transfer|decode)$/.test(url.split("?")[0]!);
}

/**
 * Handle local-account authentication only when Clerk is not configured.
 * Returns true when it authenticated or rejected the request. Call at BOTH
 * Clerk passes. Cloud Clerk behavior and all other paths remain unchanged.
 */
export function handleOfflineNucleusAuth(
  req: Request, res: Response, next: NextFunction,
): boolean {
  if (process.env.CLERK_SECRET_KEY ||
      !isOfflineNucleusCodecPath(req.method, req.originalUrl)) return false;
  // A verified local bearer is the sole identity here. Do not silently combine
  // it with a cookie identity from a different account/provider.
  if (req.headers.cookie) {
    res.status(401).json({
      error: "platform_cookie_isolation_required",
      message: "Use the local Hub session without browser cookies for this request.",
    });
    return true;
  }
  requirePlatformAuth(req, res, next);
  return true;
}
