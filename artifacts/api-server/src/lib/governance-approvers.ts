import type { Request } from "express";
import jwt from "jsonwebtoken";
import { SUPER_ADMINS, isSuperAdminEmail } from "@workspace/admin-emails";
import { verifyToken } from "../middleware/security.js";

export function governanceApprovers() {
  return SUPER_ADMINS.map(email => ({ email: email.toLowerCase(), label: `${email} — Super admin` }));
}

/** A server-qualified human session, never an installation operator or a
 * self-declared local account email. Legacy mailbox-OTP sessions remain valid. */
export function governanceApproverEmail(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice(7);
  const session = verifyToken(token);
  if (!session || !isSuperAdminEmail(session.email)) return null;
  const claims = jwt.decode(token);
  if (!claims || typeof claims === "string" || claims.source === "platform" ||
      claims.localOperator !== undefined || claims.macOwner !== undefined) return null;
  return session.email.trim().toLowerCase();
}

export function canApproveAs(req: Request, selected?: string): boolean {
  const actor = governanceApproverEmail(req);
  return !!actor && (!selected || selected.trim().toLowerCase() === actor);
}

export { isSuperAdminEmail };
