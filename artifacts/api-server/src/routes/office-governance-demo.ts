import { Router } from "express";
import { RunOfficeGovernanceDemoResponse } from "@workspace/api-zod";
import { runOfficeDemo } from "../services/officeGovernanceDemo.js";

export function createOfficeDemoRouter(run = runOfficeDemo) {
  const router = Router();
  let busy = false, nextRunAt = 0;
  // Exactly one public, fixed synthetic operation. Never mounts a global guard
  // or shares production project/agent/file access with the Governor routes.
  router.post("/public/office-governance-demo", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (Object.keys(req.query).length ||
        (req.body != null && (typeof req.body !== "object" || Array.isArray(req.body) || Object.keys(req.body).length)) ||
        (!req.body && Number(req.get("content-length") ?? 0) > 0)) {
      res.status(400).json({ error: "This fixed synthetic demonstration accepts no inputs." });
      return;
    }
    if (busy || Date.now() < nextRunAt) {
      res.setHeader("Retry-After", "5");
      res.status(429).json({ error: "A demonstration is running or cooling down. Retry in five seconds." });
      return;
    }
    busy = true; nextRunAt = Date.now() + 5000;
    try {
      res.json(RunOfficeGovernanceDemoResponse.parse(await run()));
    } catch {
      req.log?.warn("Synthetic office demonstration failed; no successful evidence returned");
      res.status(503).json({ error: "The demonstration could not produce verified outcomes. No successful result was fabricated." });
    } finally { busy = false; }
  });
  return router;
}
export default createOfficeDemoRouter();
