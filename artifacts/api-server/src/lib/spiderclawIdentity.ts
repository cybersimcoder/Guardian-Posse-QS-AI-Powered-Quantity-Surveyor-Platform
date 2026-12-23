import jwt from "jsonwebtoken";
import type { Request } from "express";
import { verifyPlatformToken, verifyToken } from "../middleware/security.js";

/** An API-session principal, never a browser email/header claim.
 * Equal contact emails across Clerk, platform and legacy accounts do not join
 * their retained inference records or local briefing history.
 */
export function spiderclawInferenceActor(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  const raw = header.slice(7);
  // Real human platform JWTs carry `sub` + `role` and are verified by verifyPlatformToken
  // (verifyToken intentionally rejects tokens with `sub` unless localOperator/macOwner).
  const platform = typeof verifyPlatformToken === "function" ? verifyPlatformToken(raw) : null;
  if (platform) {
    const claims = jwt.decode(raw);
    if (platform.macOwner === true && claims && typeof claims === "object" && typeof claims.installationId === "string")
      return `hub-owner:${claims.installationId}:${platform.userId}`;
    if (platform.localOperator === true)
      return `hub-operator:${platform.userId}`;
    return `platform:${platform.userId}`;
  }
  const verified = verifyToken(raw);
  if (!verified) return null;
  // Decode only the SAME bytes that verifyToken has just authenticated.
  const claims = jwt.decode(raw);
  if (!claims || typeof claims !== "object") return null;
  if (claims.source === "clerk")
    return verified.verifiedClerkUserId ? `clerk:${verified.verifiedClerkUserId}` : null;
  if (claims.source === "platform") {
    if (claims.macOwner === true && typeof claims.installationId === "string")
      return `hub-owner:${claims.installationId}:${String(claims.sub)}`;
    if (claims.localOperator === true && typeof claims.sub === "string")
      return `hub-operator:${claims.sub}`;
    const platformSubject = claims.userId ?? claims.sub;
    if ((typeof platformSubject === "string" && platformSubject.trim()) ||
        (typeof platformSubject === "number" && Number.isSafeInteger(platformSubject)))
      return `platform:${typeof platformSubject === "string" ? platformSubject.trim() : platformSubject}`;
    return null;
  }
  return claims.source === undefined ? `legacy:${verified.email.trim().toLowerCase()}` : null;
}
