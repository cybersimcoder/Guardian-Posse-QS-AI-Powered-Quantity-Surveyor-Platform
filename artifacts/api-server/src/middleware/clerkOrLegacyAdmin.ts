import { clerkClient, getAuth } from "@clerk/express";
import { isAdminEmail } from "@workspace/admin-emails";
import type { NextFunction, Request, Response } from "express";
import { requireAuth } from "./security.js";

function getClerkUserId(req: Request): string | null {
  try {
    const auth = getAuth(req);
    const claimUserId = auth.sessionClaims?.userId;
    return auth.userId || (typeof claimUserId === "string" ? claimUserId : null);
  } catch {
    return null;
  }
}

/**
 * Accepts either:
 * - a server-verified Clerk browser session belonging to an allowlisted admin, or
 * - the existing signed legacy bearer session.
 *
 * The legacy branch intentionally preserves the current authorization contract
 * for offline/customer Hub deployments.
 */
export async function requireClerkAdminOrLegacyAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const clerkUserId = getClerkUserId(req);
  if (!clerkUserId) {
    requireAuth(req, res, next);
    return;
  }

  try {
    const user = await clerkClient.users.getUser(clerkUserId);
    const primary =
      user.emailAddresses.find((address) => address.id === user.primaryEmailAddressId) ??
      user.emailAddresses[0];
    const email =
      primary?.verification?.status === "verified"
        ? primary.emailAddress.trim().toLowerCase()
        : null;

    if (!email || !isAdminEmail(email)) {
      res.status(403).json({ error: "Admin access required." });
      return;
    }

    (req as any).verifiedEmail = email;
    (req as any).verifiedIsAdmin = true;
    (req as any).clerkUserId = clerkUserId;
    next();
  } catch {
    res.status(401).json({ error: "Unable to verify the signed-in account." });
  }
}