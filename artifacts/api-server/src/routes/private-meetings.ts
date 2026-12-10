import type { Request, Response, Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { CommandPrivateMeetingBody } from "@workspace/api-zod";
import { MeetingAccessError, privateMeetings, type MeetingActor } from "../meet/privateMeeting.js";

const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("members") }).strict(),
  z.object({ action: z.literal("create"), peerMemberId: z.number().int().positive(), nonCuiConfirmed: z.literal(true) }).strict(),
  z.object({ action: z.literal("inspect"), roomId: z.string().regex(/^private-[0-9a-f-]{36}$/) }).strict(),
  z.object({ action: z.literal("admit"), roomId: z.string().regex(/^private-[0-9a-f-]{36}$/) }).strict(),
  z.object({ action: z.literal("revoke"), roomId: z.string().regex(/^private-[0-9a-f-]{36}$/) }).strict(),
]);
export function registerPrivateMeetings(router: Router, deps: {
  identityFor(req: Request): Promise<MeetingActor | null>;
}) {
  router.post("/white-label-customers/:slug/private-meetings",
    rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false }),
    async (req: Request, res: Response): Promise<void> => {
      res.set("Cache-Control", "no-store");
      try {
        const workspace = String(req.params.slug), parsed = input.safeParse(req.body);
        if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(workspace) || !parsed.success || !CommandPrivateMeetingBody.safeParse(req.body).success) {
          res.status(400).json({ error: "invalid_private_meeting_request" }); return;
        }
        const actor = await deps.identityFor(req);
        if (!actor) { res.status(401).json({ error: "cloud_workspace_identity_required" }); return; }
        const body = parsed.data;
        if (body.action === "members") {
          const members = await privateMeetings.members(workspace, actor);
          res.json({ members: members.filter(m => m.clerkUserId !== actor.clerkUserId)
            .map(m => ({ memberId: m.memberId, email: m.email })) });
        } else if (body.action === "create") {
          res.json(await privateMeetings.create(workspace, actor, body.peerMemberId));
        } else if (body.action === "inspect") {
          res.json(await privateMeetings.inspect(workspace, body.roomId, actor));
        } else if (body.action === "admit") {
          res.json(await privateMeetings.issue(workspace, body.roomId, actor));
        } else res.json(await privateMeetings.revoke(workspace, body.roomId, actor));
      } catch (error) {
        res.status(error instanceof MeetingAccessError ? error.status : 503)
          .json({ error: error instanceof MeetingAccessError ? error.message : "private_meetings_unavailable" });
      }
    });
}
