import type { NextFunction, Request, Response } from "express";
import { isOfflineIdentityMode } from "../lib/offlineIdentityMode.js";
import { requireAuth, requireSuperAdmin, requirePlatformAuth, requirePlatformSuperAdmin, verifyPlatformToken } from "./security.js";

/** Exact codec POSTs only, never the Nucleus parent namespace. */
export function isOfflineNucleusCodecPath(method: string, url: string): boolean {
  return method === "POST" &&
    /^\/(?:api|api-server\/api)\/nucleus\/(?:encode|compress-transfer|decode|failure-reports)$/.test(url.split("?")[0]!);
}

export function isOfflineNucleusReportReadPath(method: string, url: string): boolean {
  return method === "GET" && /^\/(?:api|api-server\/api)\/nucleus\/(?:failure-reports|bandwidth-measurement)$/.test(url.split("?")[0]!);
}

/** Exact read-only operator routes; no lifecycle, export or execution namespace.
 * VeriGate summary reads share this native gate, not a broad /verigate exemption.
 */
export function isOfflineGovernanceReadPath(method: string, url: string): boolean {
  return method === "GET" &&
    /^\/(?:api|api-server\/api)\/(?:nucleus\/(?:codebooks\/status|catalog-readiness)|spiderclaw\/health|spiderclaw\/governance\/journal\/verify|verigate\/(?:relay-status|operational-evidence))$/.test(url.split("?")[0]!);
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

/**
 * Separate native local authority from Clerk configuration. Never infer identity
 * from an unverified JWT claim or a local account's email. Cookie/SSO requests,
 * cloud hosts and non-loopback peers keep the hosted path.
 */
function isNativeLocalRequest(req: Request): boolean {
  if (!isNativeGovernanceReadHost(process.platform, process.arch, req.socket?.remoteAddress, req.ip) ||
      req.headers?.cookie) return false;
  const authorization = req.headers?.authorization;
  if (!authorization) return true; // Reach the local 401 gate, never admit.
  return typeof authorization === "string" && authorization.startsWith("Bearer ") &&
    verifyPlatformToken(authorization.slice(7)) !== null;
}

/** Bounded native capture is an operator action, not a human approval or an
 * administrator grant. The route still enforces server input and roundtrip
 * verification, loopback field destinations and no embedded fallback.
 */
export function requireNativeNucleusCaptureAccess(req: Request, res: Response, next: NextFunction): void {
  if (!isNativeGovernanceReadHost(process.platform, process.arch, req.socket?.remoteAddress, req.ip)) {
    res.status(409).json({ ok: false, error: "native_mac_loopback_required" });
    return;
  }
  if (req.headers.cookie) {
    res.status(401).json({ ok: false, error: "platform_cookie_isolation_required" });
    return;
  }
  requirePlatformAuth(req, res, () => {
    const role = (req as Request & { platformRole?: string }).platformRole;
    if (!role || !["operator", "admin", "superAdmin"].includes(role)) {
      res.status(403).json({ ok: false, error: "platform_operator_required" });
      return;
    }
    res.setHeader("Cache-Control", "private, no-store");
    next();
  });
}

export function requireNucleusCodecAccess(req: Request, res: Response, next: NextFunction): void {
  if (isOfflineIdentityMode() || !process.env.CLERK_SECRET_KEY ||
      (isOfflineNucleusCodecPath(req.method, req.originalUrl) ||
        isOfflineNucleusReportReadPath(req.method, req.originalUrl)) && isNativeLocalRequest(req)) {
    requirePlatformAuth(req, res, next);
    return;
  }
  requireAuth(req, res, next);
}

/** Status read only: native local authority or the unchanged hosted authority. */
export function requireCodebookStatusAccess(req: Request, res: Response, next: NextFunction): void {
  if (isOfflineGovernanceReadPath(req.method, req.originalUrl) &&
      (isOfflineIdentityMode() || !process.env.CLERK_SECRET_KEY || isNativeLocalRequest(req))) {
    requireNativeGovernanceRead(req, res, next);
    return;
  }
  requireAuth(req, res, () => requireSuperAdmin(req, res, next));
}

/**
 * Handle exact native local requests independently of optional Clerk keys.
 * With no Clerk configuration, preserve the existing offline-only behavior.
 * Returns true when it authenticated or rejected the request. Call at BOTH
 * Clerk passes. Cloud Clerk behavior and all other paths remain unchanged.
 */
export function handleOfflineNucleusAuth(
  req: Request, res: Response, next: NextFunction,
): boolean {
  const read = isOfflineGovernanceReadPath(req.method, req.originalUrl);
  const codec = isOfflineNucleusCodecPath(req.method, req.originalUrl) ||
    isOfflineNucleusReportReadPath(req.method, req.originalUrl);
  if (!read && !codec) return false;
  if (!isOfflineIdentityMode() && process.env.CLERK_SECRET_KEY && !isNativeLocalRequest(req)) return false;
  if (read) {
    requireNativeGovernanceRead(req, res, next);
    return true;
  }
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
