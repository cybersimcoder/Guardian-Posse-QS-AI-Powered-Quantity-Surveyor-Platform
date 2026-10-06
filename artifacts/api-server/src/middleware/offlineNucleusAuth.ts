import type { NextFunction, Request, Response } from "express";
import { requireAuth, requireSuperAdmin, requirePlatformAuth, requirePlatformSuperAdmin } from "./security.js";

/** Only the two existing codec POSTs, never the Nucleus parent namespace. */
export function isOfflineNucleusCodecPath(method: string, url: string): boolean {
  return method === "POST" &&
    /^\/(?:api|api-server\/api)\/nucleus\/(?:compress-transfer|decode)$/.test(url.split("?")[0]!);
}

/** Exact read-only operator routes; no lifecycle, export or execution namespace. */
export function isOfflineGovernanceReadPath(method: string, url: string): boolean {
  return method === "GET" &&
    /^\/(?:api|api-server\/api)\/(?:nucleus\/codebooks\/status|spiderclaw\/health|spiderclaw\/governance\/journal\/verify)$/.test(url.split("?")[0]!);
}

export function isNativeGovernanceReadHost(
  platform: string, arch: string, peer: string | undefined, client: string | undefined,
): boolean {
  const loopback = (address: string | undefined) =>
    address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1";
  return platform === "darwin" && arch === "arm64" && loopback(peer) && loopback(client);
}

function requireNativeGovernanceRead(req: Request, res: Response, next: NextFunction): void {
  if (req.headers.cookie) {
    res.status(401).json({ error: "platform_cookie_isolation_required" });
    return;
  }
  requirePlatformAuth(req, res, () => requirePlatformSuperAdmin(req, res, () => {
    if (!isNativeGovernanceReadHost(process.platform, process.arch, req.socket.remoteAddress, req.ip)) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.setHeader("Cache-Control", "private, no-store");
    // Keep platform identity separate. Never set verifiedEmail from a local email
    // or promote a local role into the hosted/cloud super-admin allowlist.
    next();
  }));
}

/** Status read only: native local authority or the unchanged hosted authority. */
export function requireCodebookStatusAccess(req: Request, res: Response, next: NextFunction): void {
  if (!process.env.CLERK_SECRET_KEY && isOfflineGovernanceReadPath(req.method, req.originalUrl)) {
    requireNativeGovernanceRead(req, res, next);
    return;
  }
  requireAuth(req, res, () => requireSuperAdmin(req, res, next));
}

/**
 * Handle local-account authentication only when Clerk is not configured.
 * Returns true when it authenticated or rejected the request. Call at BOTH
 * Clerk passes. Cloud Clerk behavior and all other paths remain unchanged.
 */
export function handleOfflineNucleusAuth(
  req: Request, res: Response, next: NextFunction,
): boolean {
  if (process.env.CLERK_SECRET_KEY) return false;
  if (isOfflineGovernanceReadPath(req.method, req.originalUrl)) {
    requireNativeGovernanceRead(req, res, next);
    return true;
  }
  if (!isOfflineNucleusCodecPath(req.method, req.originalUrl)) return false;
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
