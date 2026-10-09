import { Router, type Request } from "express";
import { z } from "zod";
import { requireAuth, getUserEmail, isVerifiedLocalOperatorRequest } from "../middleware/security.js";
import { isLocalOperatorRequest, localOperatorRuntimeEnabled } from "../lib/localOperatorAccess.js";
import { createRecruitingJob, listRecruitingJobs, claimRecruitingJob,
  finishRecruitingJob, reviewRecruitingJob, cancelRecruitingJob, recruitingInput } from "../services/offlineRecruiting.js";

export const offlineRecruitingRouter = Router();
// This is an installation-scoped local workflow, not a way to adopt cloud
// Talent Scout records or enable anonymous LAN access.
offlineRecruitingRouter.use(requireAuth);
offlineRecruitingRouter.use((req, res, next) => {
  if (!localOperatorRuntimeEnabled() || !isLocalOperatorRequest(req) || !isVerifiedLocalOperatorRequest(req))
    return res.status(403).json({ error: "Offline recruiting requires the Mac Hub's loopback installation-operator session." });
  res.setHeader("Cache-Control", "private, no-store");
  next();
});
const owner = (req: Request) => {
  const email = getUserEmail(req);
  if (!email) throw new Error("Verified installation identity missing.");
  return email;
};
const id = z.string().uuid();
const finish = z.union([
  z.object({ lease: id, result: z.unknown(), model: z.string().trim().min(1).max(200) }).strict(),
  z.object({ lease: id, error: z.string().trim().min(1).max(500) }).strict(),
]);
function endpoint(run: (req: Request) => Promise<unknown>) {
  return async (req: Request, res: any) => {
    try {
      const result = await run(req);
      if (result === null) return res.status(409).json({ error: "Task no longer allows this action; refresh its current state." });
      res.json(result);
    } catch (error) {
      if (error instanceof z.ZodError) return res.status(400).json({ error: "Invalid recruiting task or result.", issues: error.issues.map(x => ({ path: x.path, message: x.message })) });
      res.status(500).json({ error: "Local CRM storage unavailable. No successful save is confirmed." });
    }
  };
}
offlineRecruitingRouter.get("/", endpoint(req => listRecruitingJobs(owner(req))));
offlineRecruitingRouter.post("/", endpoint(req => createRecruitingJob(owner(req), recruitingInput.parse(req.body))));
offlineRecruitingRouter.post("/:id/claim", endpoint(req => claimRecruitingJob(owner(req), id.parse(req.params.id))));
offlineRecruitingRouter.post("/:id/finish", endpoint(req => {
  const payload = finish.parse(req.body);
  return finishRecruitingJob(owner(req), id.parse(req.params.id), payload.lease, payload);
}));
offlineRecruitingRouter.post("/:id/review", endpoint(req => {
  const payload = z.object({ reviewed: z.literal(true), result: z.unknown() }).strict().parse(req.body);
  return reviewRecruitingJob(owner(req), id.parse(req.params.id), { reviewed: true, result: payload.result });
}));
offlineRecruitingRouter.post("/:id/cancel", endpoint(req => cancelRecruitingJob(owner(req), id.parse(req.params.id))));
