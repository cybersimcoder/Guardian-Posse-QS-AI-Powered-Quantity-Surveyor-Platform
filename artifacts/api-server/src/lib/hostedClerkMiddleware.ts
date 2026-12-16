import { clerkMiddleware } from "@clerk/express";
import { isOfflineIdentityMode } from "./offlineIdentityMode.js";

/**
 * Hosted decoration only. Keep this module behind the hosted app's lazy
 * dependency boundary; explicit local identity must never construct Clerk.
 * Origins are canonicalized by the caller, not inferred from request headers.
 */
export function createHostedClerkMiddleware(origins: readonly string[]) {
  if (isOfflineIdentityMode()) throw new Error("hosted_governor_offline_identity_mode");
  return clerkMiddleware({ authorizedParties: [...origins] });
}
