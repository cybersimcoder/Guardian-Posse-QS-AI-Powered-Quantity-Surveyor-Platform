import type { NextFunction, Request, Response } from "express";
import { requireClerkAdminOrLegacyAuth } from "./clerkOrLegacyAdmin.js";
import {
  requireAdmin,
  requireFreshPlatformMfa,
  requirePlatformAdmin,
  requirePlatformAuth,
  requirePlatformSuperAdmin,
  requireSuperAdmin,
  verifyPlatformToken,
} from "./security.js";

function isCmmcMfaEnforced(): boolean {
  const raw = (process.env.PLATFORM_ENFORCE_CMMC_MFA ?? "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}

function bearerToken(req: Request): string | null {
  const authorization = req.headers.authorization;
  const match = (Array.isArray(authorization) ? authorization[0] : authorization)
    ?.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

/**
 * Operator access for Pi fleet controls. Platform JWTs are selected explicitly
 * by their verified source claim; all other requests use the established
 * allowlisted-Clerk-or-legacy-session admin chain.
 */
export function requirePiOperatorAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const token = bearerToken(req);
  if (token && verifyPlatformToken(token)) {
    const freshMfa = requireFreshPlatformMfa();
    requirePlatformAuth(req, res, () =>
      requirePlatformAdmin(req, res, () => {
        if (isCmmcMfaEnforced()) {
          freshMfa(req, res, next);
          return;
        }
        next();
      }),
    );
    return;
  }

  void requireClerkAdminOrLegacyAuth(req, res, () => requireAdmin(req, res, next));
}

/** Cross-owner Pi fleet access is reserved for explicit global super-admins. */
export function requirePiGlobalOperatorAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const token = bearerToken(req);
  if (token && verifyPlatformToken(token)) {
    const freshMfa = requireFreshPlatformMfa();
    requirePlatformAuth(req, res, () =>
      requirePlatformSuperAdmin(req, res, () => {
        if (isCmmcMfaEnforced()) {
          freshMfa(req, res, next);
          return;
        }
        next();
      }),
    );
    return;
  }

  void requireClerkAdminOrLegacyAuth(req, res, () => requireSuperAdmin(req, res, next));
}