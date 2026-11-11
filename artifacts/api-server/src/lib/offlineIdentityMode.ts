import type { NextFunction, Request, Response } from "express";

/** Server configuration only: missing keys or client headers never select offline authority. */
export function isOfflineIdentityMode(): boolean {
  return process.env.GP_AUTH_MODE?.trim() === "local";
}

/**
 * Disable cloud session decoration, not route authorization. Protected routes
 * still verify local sessions, roles, enrollment tickets and device signatures.
 */
export function skipOfflineClerkDecoration(
  _req: Request, _res: Response, next: NextFunction,
): boolean {
  if (!isOfflineIdentityMode()) return false;
  next();
  return true;
}
