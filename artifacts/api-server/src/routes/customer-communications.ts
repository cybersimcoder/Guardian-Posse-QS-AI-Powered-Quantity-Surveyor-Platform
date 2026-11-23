import type { Request, Response, Router } from "express";
import rateLimit from "express-rate-limit";
import { BindCustomerCommunicationsProjectBody, ActCustomerCommunicationsBody, GetCustomerCommunicationsResponse } from "@workspace/api-zod";
import type { Identity, Member } from "./white-label-customers.js";
import { bindCommsProject, commsDirectory, customerComms, startCustomerCommsRetention } from "../services/customerCommsStore.js";
import { actionSchema, CommsError } from "../services/customerCommsPolicy.js";

export function registerCustomerCommunications(router: Router, deps: {
  authenticatedMember(req: Request, res: Response, slug: string): Promise<{ identity: Identity; member: Member } | null>;
}) {
  startCustomerCommsRetention();
  const root = "/white-label-customers/:slug/communications";
  const limit = rateLimit({ windowMs: 60_000, limit: 90, standardHeaders: true, legacyHeaders: false });
  for (const detail of [false, true]) for (const method of ["get", "post"] as const) {
    router[method](detail ? `${root}/:projectId` : root, limit, async (req: Request, res: Response): Promise<void> => {
      res.set("Cache-Control", "no-store");
      try {
        const slug = String(req.params.slug);
        if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(slug)) { res.status(400).json({ error: "invalid_workspace" }); return; }
        const access = await deps.authenticatedMember(req, res, slug);
        if (!access) return;
        const actor = { email: access.identity.email, id: access.identity.clerkUserId, role: access.member.role };
        if (!detail) {
          if (method === "get") { res.json(await commsDirectory(slug, actor)); return; }
          const body = BindCustomerCommunicationsProjectBody.safeParse(req.body);
          if (!body.success || body.data.nonCuiConfirmed !== true) { res.status(400).json({ error: "non_cui_project_attestation_required" }); return; }
          res.json(await bindCommsProject(slug, body.data.projectId, actor)); return;
        }
        const projectId = Number(req.params.projectId);
        if (!Number.isSafeInteger(projectId) || projectId < 1) { res.status(400).json({ error: "invalid_project" }); return; }
        if (method === "get") { res.json(GetCustomerCommunicationsResponse.parse(await customerComms(slug, projectId, actor))); return; }
        const contract = ActCustomerCommunicationsBody.safeParse(req.body);
        const parsed = actionSchema.safeParse(req.body);
        if (!contract.success || !parsed.success) { res.status(400).json({ error: "invalid_or_restricted_communications_input" }); return; }
        res.json(GetCustomerCommunicationsResponse.parse(await customerComms(slug, projectId, actor, parsed.data)));
      } catch (error) {
        res.status(error instanceof CommsError ? error.status : 503).json({
          error: error instanceof CommsError ? error.message : "communications_unavailable",
        });
      }
    });
  }
}
