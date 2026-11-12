import { Router } from "express";
import { webcrypto } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import { RunRtosTelemetryResponse, ExportRtosTelemetryBody } from "@workspace/api-zod";
import { runRtosTelemetryExecution } from "../services/rtosTelemetryExecution.js";
import { verifyRtosRun } from "../../../guardian-qs/public/rtos-telemetry-verifier.mjs";

export function createRtosTelemetryRouter(run = runRtosTelemetryExecution) {
  const router = Router();
  let busy = false, nextRunAt = 0;
  router.post("/public/rtos-telemetry/run", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (Object.keys(req.query).length || (req.body != null &&
      (typeof req.body !== "object" || Array.isArray(req.body) || Object.keys(req.body).length)) ||
      (!req.body && Number(req.get("content-length") ?? 0) > 0)) {
      res.status(400).json({ error: "Fixed hosted execution accepts no caller inputs or device commands." }); return;
    }
    if (busy || Date.now() < nextRunAt) {
      res.setHeader("Retry-After", "5");
      res.status(429).json({ error: "Execution in progress or cooling down. Retry in five seconds." }); return;
    }
    busy = true; nextRunAt = Date.now() + 5000;
    try {
      const packet = RunRtosTelemetryResponse.parse(await run());
      const result = await verifyRtosRun(packet, packet.keyFingerprint, webcrypto.subtle);
      if (!result.ok) throw Error("execution_evidence_invalid");
      res.json(packet);
    } catch {
      res.status(503).json({ error: "Execution evidence could not be verified; no successful result was fabricated." });
    } finally { busy = false; }
  });
  router.post("/public/rtos-telemetry/download",
    rateLimit({ windowMs: 60000, limit: 20, standardHeaders: true, legacyHeaders: false }),
    async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      const input = ExportRtosTelemetryBody.strict().safeParse(req.body);
      if (!input.success || Object.keys(req.query).length) {
        res.status(400).json({ error: "A bounded signed RTOS packet is required." }); return;
      }
      try {
        const packet = RunRtosTelemetryResponse.parse(JSON.parse(input.data.bundleJson));
        const result = await verifyRtosRun(packet, packet.keyFingerprint, webcrypto.subtle);
        if (!result.ok) throw Error("invalid_evidence");
        res.attachment(`rtos-evidence-${packet.runId}.json`).type("application/json")
          .send(JSON.stringify(packet, null, 2) + "\n");
      } catch { res.status(400).json({ error: "Evidence verification failed; no download issued." }); }
    });
  return router;
}
export default createRtosTelemetryRouter();
