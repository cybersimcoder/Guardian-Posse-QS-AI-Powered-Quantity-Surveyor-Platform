import { getAuth as getClerkAuth } from "@clerk/express";
import { isOfflineIdentityMode } from "./offlineIdentityMode.js";

/**
 * Offline installations have no Clerk request decoration. Do not call Clerk to
 * discover that fact, or infer a cloud user from a local account/token/header.
 * Cloud-owned routes must deny or use their separately authorized local adapter.
 * Hosted requests retain the SDK's normal verification and error behavior.
 */
export function getCloudSession(req: Parameters<typeof getClerkAuth>[0]) {
  if (isOfflineIdentityMode()) return { userId: null, sessionClaims: null };
  return getClerkAuth(req);
}
