import type { RequestHandler } from "express";
import { clerkClient } from "@clerk/express";
import { getCloudSession as getAuth } from "../lib/cloudSession.js";
import { generateClerkExchangeToken } from "../middleware/security.js";
import { resolveClerkEmailIdentity } from "../services/clerkEmailIdentity.js";

// Shared with the legacy router. Never import auth.ts here: it includes OTP
// cleanup, billing and mail dependencies that do not belong to this profile.
export const clerkExchange: RequestHandler = async (req, res) => {
  const clerkUserId = getAuth(req).userId;
  if (!clerkUserId) { res.status(401).json({ error: "clerk_session_required" }); return; }
  try {
    const user = await clerkClient.users.getUser(clerkUserId);
    const { email, isAdmin } = resolveClerkEmailIdentity(user);
    if (!email) { res.status(403).json({ error: "verified_email_required" }); return; }
    const token = generateClerkExchangeToken(email, isAdmin, clerkUserId);
    res.json({ token, email, isAdmin });
  } catch (err: any) {
    const status = err?.status;
    if (status === 404) { res.status(401).json({ error: "clerk_verification_failed" }); return; }
    if (status === 429) {
      res.setHeader("Retry-After", "60");
      res.status(429).json({ error: "clerk_identity_rate_limited", retryAfterMs: 60_000 });
      return;
    }
    req.log?.warn?.({ providerStatus: typeof status === "number" ? status : null }, "Clerk identity lookup unavailable");
    res.status(503).json({ error: "clerk_identity_unavailable" });
  }
};
