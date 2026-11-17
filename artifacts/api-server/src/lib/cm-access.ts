import type { Request } from "express";
import { platformUsersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { isAdminEmail } from "@workspace/admin-emails";
import { verifyPlatformToken, localOperatorTokenRequestAllowed } from "../middleware/security.js";
import type { AuditTransaction } from "./audit-chain.js";

const normalized = (email: string | null | undefined) => email?.trim().toLowerCase() || null;

/** Re-evaluate live authority at admission AND within the mutation transaction.
 * A token's historical administrator bit alone never bypasses project ownership.
 */
export async function hasCmProjectAccess(
  req: Request, ownerEmail: string | null, database: Pick<AuditTransaction, "select">,
): Promise<boolean> {
  const verified = req as Request & { verifiedEmail?: string; verifiedIsAdmin?: boolean };
  const actor = normalized(verified.verifiedEmail);
  if (!actor || actor.startsWith("unverified:")) return false;
  if (actor === normalized(ownerEmail)) return true;
  if (verified.verifiedIsAdmin !== true) return false;
  if (isAdminEmail(actor)) return true;

  // The separately pinned native owner is not a cloud allowlist administrator.
  // Preserve that explicit installation boundary, including current account state.
  const token = req.headers?.authorization?.match(/^Bearer (.+)$/)?.[1];
  const native = token ? verifyPlatformToken(token) : null;
  if (!token || !native?.macOwner || normalized(native.email) !== actor ||
      !localOperatorTokenRequestAllowed(req, token)) return false;
  const [account] = await database.select().from(platformUsersTable)
    .where(eq(platformUsersTable.id, native.userId)).limit(1);
  return !!account?.active && account.role === native.role &&
    account.email === native.email && account.name === native.name;
}
