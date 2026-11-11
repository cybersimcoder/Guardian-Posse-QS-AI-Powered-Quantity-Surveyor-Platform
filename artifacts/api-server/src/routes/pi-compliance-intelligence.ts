import crypto from "node:crypto";
import { Router, type Request, type Response } from "express";
import { clerkClient } from "@clerk/express";
import { getCloudSession as getAuth } from "../lib/cloudSession.js";
import { requirePiTelemetryOwner } from "./pi-telemetry.js";
import { verifyPlatformToken } from "../middleware/security.js";
import { projectPiComplianceIntelligence } from "../services/piComplianceIntelligenceProjection.js";
import type { PiComplianceIntelligenceResponse } from "../services/piComplianceIntelligenceTypes.js";

export type { PiComplianceIntelligenceResponse } from "../services/piComplianceIntelligenceTypes.js";

const router = Router();
const DEFAULT_LIMIT = 100;

function bearer(req: Request): string | null {
  return req.header("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? null;
}

function stableOwnerId(req: Request): string | null {
  return (req as Request & { piTelemetryOwnerId?: string }).piTelemetryOwnerId ?? null;
}

/**
 * qs_projects currently binds Pi1 nodes to a verified owner email. Do not use
 * request headers, project filters, or an email inferred from an owner label.
 */
async function verifiedOwnerEmail(req: Request): Promise<string | null> {
  const ownerId = stableOwnerId(req);
  if (!ownerId) return null;
  const token = bearer(req);
  if (ownerId.startsWith("platform:")) {
    const platform = token ? verifyPlatformToken(token) : null;
    return platform?.userId === ownerId.slice("platform:".length) && platform.email.trim()
      ? platform.email.trim().toLowerCase()
      : null;
  }

  let clerkUserId: string | undefined;
  try {
    clerkUserId = (req as Request & { clerkUserId?: string }).clerkUserId ?? getAuth(req).userId ?? undefined;
  } catch {
    clerkUserId = (req as Request & { clerkUserId?: string }).clerkUserId;
  }
  if (!clerkUserId || `clerk:${clerkUserId}` !== ownerId) return null;

  try {
    const user = await clerkClient.users.getUser(clerkUserId);
    const primary = user.emailAddresses.find(address => address.id === user.primaryEmailAddressId);
    if (!primary || primary.verification?.status !== "verified" || !primary.emailAddress.trim()) return null;
    return primary.emailAddress.trim().toLowerCase();
  } catch {
    return null;
  }
}


function ownerReference(ownerId: string): string {
  return `owner:${crypto.createHash("sha256").update(ownerId).digest("hex").slice(0, 24)}`;
}

function parseLimit(req: Request): number | null {
  const raw = req.query.limit;
  if (raw === undefined) return DEFAULT_LIMIT;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value >= 1 && value <= DEFAULT_LIMIT ? value : null;
}


router.get(
  "/compliance-intelligence/pi-lifecycle/mine",
  requirePiTelemetryOwner,
  async (req: Request, res: Response): Promise<void> => {
    res.setHeader("Cache-Control", "private, no-store");
    const ownerId = stableOwnerId(req);
    if (!ownerId || (!ownerId.startsWith("clerk:") && !ownerId.startsWith("platform:"))) {
      res.status(403).json({
        ok: false,
        error: "individual_owner_identity_required",
        detail: "This projection requires a stable signed-in owner subject; deployment-wide and email-only aggregate identities are not accepted.",
      });
      return;
    }

    const limit = parseLimit(req);
    if (limit === null) {
      res.status(400).json({ ok: false, error: "limit_must_be_between_1_and_100" });
      return;
    }

    const capturedAt = new Date().toISOString();
    const ownerEmail = await verifiedOwnerEmail(req);
    const response: PiComplianceIntelligenceResponse = await projectPiComplianceIntelligence({
      ownerId, ownerEmail, limit, capturedAt, ownerReference: ownerReference(ownerId),
    });
    res.json(response);
  },
);

export default router;
