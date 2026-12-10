import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import { GetJacobReleaseQueryParams, GetJacobReleaseResponse } from "@workspace/api-zod";
import jacobRelease from "@workspace/verigate-contract/jacob-release.json";
import { jacobReleaseObservation } from "@workspace/verigate-contract/jacob-release";

const router: IRouter = Router();

// Public source metadata only: no installation status, ownership or credentials.
router.get("/jacob-release", (req, res) => {
  const query = GetJacobReleaseQueryParams.safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: "Invalid release query" }); return; }
  res.setHeader("Cache-Control", "no-store");
  res.json(GetJacobReleaseResponse.parse(jacobReleaseObservation(jacobRelease, query.data.desktopRelease)));
});

// Root health endpoint — answers GET /api (bare path) used by autoscale
// liveness probes after the bootstrap swap.  Must stay above auth middleware.
router.get("/", (_req, res) => {
  res.json({ status: "ok" });
});

router.get("/healthz", (_req, res) => {
  const data = HealthCheckResponse.parse({ status: "ok" });
  res.json(data);
});

export default router;
