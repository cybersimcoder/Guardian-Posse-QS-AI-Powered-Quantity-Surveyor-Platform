import { Router } from "express";
import { ExportOfficeGovernanceEvidenceBody, RunOfficeGovernanceDemoResponse } from "@workspace/api-zod";
import { runNuclearGovernance } from "../services/officeGovernanceDemo.js";
import { observePublicOfficeOutcome } from "../services/landingTelemetry.js";
import { verifiedOfficeExport } from "../services/officeEvidenceExport.js";
import { rateLimit } from "express-rate-limit";

export function createOfficeDemoRouter(run = runNuclearGovernance) {
  const router = Router();
  router.post("/public/office-governance-demo/download",
    rateLimit({ windowMs: 60000, limit: 20, standardHeaders: true, legacyHeaders: false }),
    (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      const input = ExportOfficeGovernanceEvidenceBody.strict().safeParse(req.body);
      if (!input.success || Object.keys(req.query).length) {
        res.status(400).json({ error: "A bounded signed governance packet is required." }); return;
      }
      try {
        const packet = verifiedOfficeExport(input.data.bundleJson);
        const selected = input.data.receiptIndex;
        // Retain the complete verification context even for one selected receipt.
        const exported = selected === undefined ? packet : { ...packet,
          selectedReceiptIndex: Number(selected), selectedReceipt: packet.receipts[Number(selected)] };
        const suffix = selected === undefined ? "" : `-${Number(selected) + 1}-${packet.receipts[Number(selected)].caseId}`;
        res.attachment(`governance-evidence-${packet.runId}${suffix}.json`);
        res.type("application/json").send(JSON.stringify(exported, null, 2) + "\n");
      } catch { res.status(400).json({ error: "Evidence verification failed. No download was issued." }); }
    });
  let busy = false, nextRunAt = 0;
  // Exactly one public, fixed synthetic operation. Never mounts a global guard
  // or shares production project/agent/file access with the Governor routes.
  router.post("/public/office-governance-demo", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (Object.keys(req.query).length ||
        (req.body != null && (typeof req.body !== "object" || Array.isArray(req.body) || Object.keys(req.body).length)) ||
        (!req.body && Number(req.get("content-length") ?? 0) > 0)) {
      res.status(400).json({ error: "These fixed record-access checks accept no caller inputs." });
      return;
    }
    if (busy || Date.now() < nextRunAt) {
      res.setHeader("Retry-After", "5");
      res.status(429).json({ error: "A governance run is in progress or cooling down. Retry in five seconds." });
      return;
    }
    busy = true; nextRunAt = Date.now() + 5000;
    try {
      const result = RunOfficeGovernanceDemoResponse.parse(await run());
      for (const receipt of result.receipts) observePublicOfficeOutcome(receipt.decision);
      res.json(result);
    } catch {
      req.log?.warn("Governance record-access checks failed; no successful evidence returned");
      res.status(503).json({ error: "The governance run could not produce verified outcomes. No successful result was fabricated." });
    } finally { busy = false; }
  });
  return router;
}
export default createOfficeDemoRouter();
