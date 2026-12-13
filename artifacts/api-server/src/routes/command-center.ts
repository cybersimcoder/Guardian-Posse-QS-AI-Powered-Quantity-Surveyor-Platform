/**
 * GET /api/command-center/activity — read-only plain-English activity feed for
 * the PCM RTOS command center. It reads existing records only and grants no
 * new authority.
 *
 * Identity: the Grid signs people in two ways, and both must reach this feed.
 *   1. Hosted Grid (Clerk): the browser exchanges its Clerk session at
 *      POST /auth/clerk-exchange and sends the resulting API session token.
 *      That token is checked by the same verifier `requireAuth` uses.
 *   2. Local Hub accounts (platform_users): the platform token is verified,
 *      held to the loopback rule for local-operator/owner tokens, and the
 *      account must still be active with the same email. A disabled or changed
 *      account is refused rather than served stale.
 * This router is mounted before the global `requireAuth` wall, so that wall is
 * not loosened for any other route. Only this read-only GET accepts both.
 */
import { Router, type NextFunction, type Request, type Response } from "express";
import { localOperatorTokenRequestAllowed, verifyPlatformToken, verifyToken } from "../middleware/security.js";
import { buildActivityFeed, type ActivityFeed } from "../services/commandCenterActivity.js";

export interface PlatformAccount { active: boolean; email: string }
export interface CommandCenterDeps {
  buildFeed: (email: string) => Promise<ActivityFeed>;
  lookupPlatformAccount: (userId: string) => Promise<PlatformAccount | null>;
}

async function lookupPlatformAccountFromDb(userId: string): Promise<PlatformAccount | null> {
  const { db, platformUsersTable } = await import("@workspace/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db.select({ active: platformUsersTable.active, email: platformUsersTable.email })
    .from(platformUsersTable).where(eq(platformUsersTable.id, userId)).limit(1);
  return rows[0] ?? null;
}

const normalize = (email: string) => email.trim().toLowerCase();

/** Resolves the account email for this request, or answers with 401/403/503. */
export function activityIdentity(lookup: CommandCenterDeps["lookupPlatformAccount"]) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    if (!token) { res.status(401).json({ error: "Authentication required. Please sign in." }); return; }
    if (!localOperatorTokenRequestAllowed(req, token)) { res.status(403).json({ error: "local_operator_loopback_required" }); return; }

    const platform = verifyPlatformToken(token);
    if (platform) {
      if (platform.localOperator || platform.macOwner) {
        (req as any).activityEmail = normalize(platform.email);
        next(); return;
      }
      let account: PlatformAccount | null;
      try { account = await lookup(platform.userId); } catch {
        res.status(503).json({ error: "Your local account could not be checked right now." }); return;
      }
      if (!account?.active || normalize(account.email) !== normalize(platform.email)) {
        res.status(403).json({ error: "platform_account_changed", message: "This local account was disabled or changed. Sign in again." });
        return;
      }
      (req as any).activityEmail = normalize(account.email);
      next(); return;
    }

    const session = verifyToken(token);
    if (!session?.email?.trim()) { res.status(401).json({ error: "Session expired. Please sign in again." }); return; }
    (req as any).activityEmail = normalize(session.email);
    next();
  };
}

export function createCommandCenterRouter(deps: CommandCenterDeps): Router {
  const router = Router();
  router.get("/command-center/activity", activityIdentity(deps.lookupPlatformAccount), async (req, res): Promise<void> => {
    const email = (req as any).activityEmail as string;
    res.set("Cache-Control", "private, no-store");
    try {
      res.json(await deps.buildFeed(email));
    } catch (error) {
      req.log?.error({ component: "command-center", err: error }, "Activity feed could not be built");
      res.status(503).json({ error: "The activity feed is unavailable right now. No activity is shown rather than a partial guess." });
    }
  });
  return router;
}

export default createCommandCenterRouter({ buildFeed: buildActivityFeed, lookupPlatformAccount: lookupPlatformAccountFromDb });
