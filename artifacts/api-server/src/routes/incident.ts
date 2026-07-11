/**
 * Routes: PCM-XLVII Incident Closure Receipt (ICR)
 * POST /api/incident                    — record an incident phase transition
 * GET  /api/incident/:incidentId/chain  — fetch the chain for one incident
 * GET  /api/incident/open               — fetch all open (non-closed) incidents
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin, getUserEmail } from "../middleware/security.js";
import {
  recordIncidentPhase,
  getIncidentChain,
  getOpenIncidents,
} from "../services/incidentClosureReceipt.js";

const router: IRouter = Router();

const IncidentPhaseSchema = z.object({
  incidentId: z.string().min(1),
  phase: z.enum(["detected", "contained", "remediated", "closed"]),
  severity: z.enum(["low", "medium", "high", "critical"]),
  notes: z.string().optional(),
});

// POST /api/incident
router.post("/", requireAdmin, async (req, res) => {
  const parsed = IncidentPhaseSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", issues: parsed.error.issues });
  }

  const actorEmail = getUserEmail(req) ?? "unknown";

  const receipt = await recordIncidentPhase({
    ...parsed.data,
    actorEmail,
  });

  if (!receipt) {
    return res.status(500).json({ error: "Failed to record incident phase" });
  }

  return res.status(201).json({
    receipt,
    message: `Incident '${parsed.data.incidentId}' phase '${parsed.data.phase}' recorded by ${actorEmail} (ICR-${receipt.icrSerial})`,
  });
});

// GET /api/incident/open
router.get("/open", requireAdmin, async (_req, res) => {
  const open = await getOpenIncidents();
  return res.json({ open, count: open.length });
});

// GET /api/incident/:incidentId/chain
router.get("/:incidentId/chain", requireAdmin, async (req, res) => {
  const incidentId = String(req.params.incidentId);
  const chain = await getIncidentChain(incidentId);
  if (!chain.length) {
    return res.status(404).json({ error: "No records found for this incident ID" });
  }
  return res.json({ incidentId, chain, count: chain.length });
});

export default router;
