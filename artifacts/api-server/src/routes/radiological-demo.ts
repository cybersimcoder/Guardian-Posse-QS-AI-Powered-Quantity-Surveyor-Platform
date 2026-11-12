import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { GetRadiologicalDemoTrustResponse, RunRadiologicalDemoResponse } from "@workspace/api-zod";
import { buildRadiologicalDemo, radiologicalTrust } from "../services/radiologicalDemo.js";

export function createRadiologicalDemoRouter(build = buildRadiologicalDemo) {
  const router = Router();
  let cached: Awaited<ReturnType<typeof build>> | undefined;
  let pending: Promise<Awaited<ReturnType<typeof build>>> | undefined;
  let retryAfter = 0;
  router.get("/public/radiological-demo/trust", (req, res) => {
    if (Object.keys(req.query).length) { res.status(400).json({ error: "This fixed reference accepts no query inputs." }); return; }
    res.setHeader("Cache-Control", "no-store");
    res.json(GetRadiologicalDemoTrustResponse.parse(radiologicalTrust));
  });
  router.post("/public/radiological-demo/run",
    rateLimit({ windowMs: 60_000, limit: 8, standardHeaders: "draft-7", legacyHeaders: false }),
    async (req, res): Promise<void> => {
      if (Object.keys(req.query).length || (req.body != null &&
        (typeof req.body !== "object" || Array.isArray(req.body) || Object.keys(req.body).length))) {
        res.status(400).json({ error: "This fixed public demonstration accepts no prompts, files, paths or caller inputs." }); return;
      }
      res.setHeader("Cache-Control", "no-store");
      if (cached) { res.json(cached); return; }
      if (Date.now() < retryAfter && !pending) {
        res.setHeader("Retry-After", "60");
        res.status(429).json({ error: "AI review failed or is cooling down. Retry in one minute." }); return;
      }
      // One fixed AI review per server process, with all concurrent visitors
      // sharing the same promise. Success stays cached until process restart.
      if (!pending) pending = build().then(value => RunRadiologicalDemoResponse.parse(value));
      try {
        cached = await pending;
        res.json(cached);
      } catch {
        retryAfter = Date.now() + 60_000;
        req.log?.warn("Radiological reference workflow failed; no successful evidence fabricated");
        res.status(503).json({ error: "The AI review or evidence verification could not complete. No successful result was fabricated." });
      } finally { pending = undefined; }
    });
  return router;
}
export default createRadiologicalDemoRouter();
