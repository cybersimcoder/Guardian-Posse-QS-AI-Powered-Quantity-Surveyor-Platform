/**
 * verigate-core routes.
 *
 *   POST /api/verigate/deep-check   — run the deferred multi-agent consensus on
 *                                     an uplinked receipt (+ optional payload).
 *   GET  /api/verigate/runs         — list recent deep-check results.
 *   GET  /api/verigate/runs/:id     — fetch one deep-check result by receiptId.
 *
 * The edge tier (lib/verigate-edge) is the hot path and does NOT call this; the
 * core runs off the hot path on flagged/sampled traffic. Storage here is an
 * in-memory ring buffer for the demo — a prototype, not a durable ledger.
 */
import { Router, type IRouter } from "express";
import {
  UplinkMessageSchema,
  type DeepCheckResult,
} from "@workspace/verigate-contract";
import { deepCheck } from "../services/verigateCore.js";

const router: IRouter = Router();

const MAX_RUNS = 200;
const runs: DeepCheckResult[] = [];

function record(result: DeepCheckResult) {
  runs.unshift(result);
  if (runs.length > MAX_RUNS) runs.length = MAX_RUNS;
}

router.post("/verigate/deep-check", (req, res) => {
  const parsed = UplinkMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid uplink message", issues: parsed.error.issues });
  }
  const result = deepCheck(parsed.data);
  record(result);
  res.json(result);
});

router.get("/verigate/runs", (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, MAX_RUNS);
  res.json({ runs: runs.slice(0, limit), total: runs.length });
});

router.get("/verigate/runs/:id", (req, res) => {
  const found = runs.find((r) => r.receiptId === req.params.id);
  if (!found) return res.status(404).json({ error: "not found" });
  res.json(found);
});

export default router;
