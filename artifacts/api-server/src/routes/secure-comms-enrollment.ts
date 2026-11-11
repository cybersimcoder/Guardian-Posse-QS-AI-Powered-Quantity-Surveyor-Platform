import type { Request, Response, Router } from "express";
import rateLimit from "express-rate-limit";
import { isAdminEmail } from "@workspace/admin-emails";
import { GetPlatformSecureCommsEnrollmentsResponse } from "@workspace/api-zod";
import { secureCommsEnrollments } from "../services/secureCommsEnrollment.js";
import type { Identity, Member } from "./white-label-customers.js";

type Dependencies = {
  ready: Promise<unknown>;
  identityFor: (req: Request) => Promise<Identity | null>;
  authenticatedMember: (req: Request, res: Response, slug: string) => Promise<{ identity: Identity; member: Member } | null>;
  requireSuperuser: (res: Response, member: Member) => boolean;
};
export function registerSecureCommsEnrollmentRoutes(router: Router, deps: Dependencies) {
  const limiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false });
  for (const scope of ["platform", "workspace"] as const) {
    const path = scope === "platform" ? "/secure-comms/platform/enrollments"
      : "/white-label-customers/:slug/secure-comms/enrollments";
    for (const method of ["get", "post"] as const) {
      router[method](path, (_req, res, next) => { res.set("Cache-Control", "no-store"); next(); }, limiter, async (req: Request, res: Response): Promise<void> => {
        res.set("Cache-Control", "no-store");
        if (method === "post" && Object.keys(req.body ?? {}).length) {
          res.status(400).json({ error: "enrollment_uses_server_admin_directory_only" }); return;
        }
        try {
          let identity: Identity;
          const rawSlug = req.params.slug;
          const slug = typeof rawSlug === "string" ? rawSlug : "";
          if (scope === "platform") {
            const verified = await deps.identityFor(req);
            if (!verified) { res.status(401).json({ error: "verified_identity_required" }); return; }
            if (!isAdminEmail(verified.email)) { res.status(403).json({ error: "platform_admin_required" }); return; }
            identity = verified;
          } else {
            if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(slug)) {
              res.status(400).json({ error: "invalid_workspace" }); return;
            }
            const access = await deps.authenticatedMember(req, res, slug);
            if (!access || !deps.requireSuperuser(res, access.member)) return;
            identity = access.identity;
          }
          await deps.ready;
          const result = await secureCommsEnrollments(scope === "platform" ? { kind: scope } : { kind: scope, slug }, identity, method === "post");
          res.set("Cache-Control", "no-store");
          res.json(GetPlatformSecureCommsEnrollmentsResponse.parse(result));
        } catch (error) {
          const status = (error as { status?: number }).status === 403 ? 403 : 503;
          res.status(status).json({ error: status === 403 ? "current_admin_authority_required" : "secure_comms_enrollment_unavailable" });
        }
      });
    }
  }
}
