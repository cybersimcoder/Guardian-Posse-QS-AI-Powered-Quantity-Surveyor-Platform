/**
 * Guardian Posse Relay — Inbound Callback Routes
 *
 * Endpoints that gpcybersecurity.com calls back on kojie.works:
 *   POST /api/qs/agent-result   — receive analysis results from platform agents
 *   POST /api/qs/reanalyze      — re-trigger analysis for a measurement
 *   GET  /api/qs/measurements   — pull measurements for Project Controls dashboard
 *   GET  /api/relay/status      — current relay health (used by Settings page)
 */

import { Router } from "express";
import { relayState } from "../lib/guardianPosseRelay.js";

const router = Router();

// Relay status — for the Settings / Kojie Core pane
router.get("/relay/status", (_req, res) => {
  res.json({
    online:      relayState.online,
    registered:  relayState.registered,
    relayId:     relayState.relayId ?? null,
    lastCheckin: relayState.lastCheckin?.toISOString() ?? null,
    activeJobs:  relayState.activeJobs,
    errors:      relayState.errors,
    platform:    "gpcybersecurity.com",
    capabilities: [
      "vision_analysis",
      "consensus_engine",
      "photo_processing",
      "measurement_reporting",
      "marssim_compliance",
      "nuclear_decommissioning",
    ],
  });
});

// Inbound: gpcybersecurity.com → POST /api/qs/agent-result
router.post("/qs/agent-result", async (req, res) => {
  try {
    const { task_id, agent_id, results, confidence } = req.body ?? {};
    if (!task_id) return res.status(400).json({ error: "task_id required" });
    console.log(`[Relay] Inbound agent result: task=${task_id} agent=${agent_id} confidence=${confidence}`);
    // Future: persist to qs_measurements table
    return res.json({ ok: true, received: task_id });
  } catch (err) {
    console.error("[Relay] agent-result error:", err);
    return res.status(500).json({ error: "Internal error" });
  }
});

// Inbound: gpcybersecurity.com → POST /api/qs/reanalyze
router.post("/qs/reanalyze", async (req, res) => {
  try {
    const { measurement_id, reason, requested_by } = req.body ?? {};
    if (!measurement_id) return res.status(400).json({ error: "measurement_id required" });
    console.log(`[Relay] Re-analysis requested: measurement=${measurement_id} by=${requested_by} reason=${reason}`);
    // Future: queue for re-analysis
    return res.json({ ok: true, queued: measurement_id });
  } catch (err) {
    console.error("[Relay] reanalyze error:", err);
    return res.status(500).json({ error: "Internal error" });
  }
});

// Pull measurements — for Project Controls dashboard on gpcybersecurity.com
router.get("/qs/measurements", async (req, res) => {
  try {
    const { project_id, since } = req.query as { project_id?: string; since?: string };
    // For now return stub — will be replaced with real DB query when qs_measurements table is created
    return res.json({
      project_id: project_id ?? null,
      since:      since ?? null,
      measurements: [],
      message: "QS measurements endpoint active — DB integration pending",
    });
  } catch (err) {
    console.error("[Relay] measurements error:", err);
    return res.status(500).json({ error: "Internal error" });
  }
});

export default router;
