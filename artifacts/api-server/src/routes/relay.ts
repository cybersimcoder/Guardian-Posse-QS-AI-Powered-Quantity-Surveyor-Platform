/**
 * Guardian Posse Relay — Inbound Callback Routes
 *
 * Endpoints that gpcybersecurity.com / guardianposse.com call back on kojie.works:
 *   POST /api/qs/agent-result         — receive analysis results from platform agents → persists to qs_measurements
 *   POST /api/qs/reanalyze            — re-trigger analysis for a measurement → updates job status
 *   GET  /api/qs/measurements         — pull measurements for Project Controls dashboard → real DB query
 *   GET  /relay/status                — current relay health (used by Settings page)
 *   GET  /relay/api/status            — ZeroClaw fleet-health probe format
 *   GET  /relay/identity              — IDENTITY.json compatible (ZeroClaw Step 1 assertion)
 *   POST /relay/admin/provision       — admin-authenticated: force fleet-provision + persist credentials
 *   POST /relay/zapier/activate       — HMAC-signed: gpcybersecurity.com Zapier pushes relay credentials
 */

import { createHmac } from "node:crypto";
import { Router } from "express";
import { db } from "@workspace/db";
import {
  measurementsTable,
  analysisJobsTable,
  photosTable,
  intelNotesTable,
} from "@workspace/db/schema";
import { eq, and, gte, desc } from "drizzle-orm";
import { relayState, forceProvision, activateWithCredentials } from "../lib/guardianPosseRelay.js";
import { requireAuth, requireAdmin } from "../middleware/security.js";

const router = Router();

const RELAY_CAPABILITIES = [
  "vision_analysis", "consensus_engine", "photo_processing",
  "measurement_reporting", "marssim_compliance", "nuclear_decommissioning",
  "baseline_management", "approval_workflow", "compliance_scanning",
  "intelligence_reporting", "verigate_attestation",
] as const;

// ── Relay status — for the Settings / Kojie Core pane ────────────────────────
router.get("/relay/status", (_req, res) => {
  res.json({
    online:          relayState.online,
    registered:      relayState.registered,
    relayId:         relayState.relayId ?? null,
    lastCheckin:     relayState.lastCheckin?.toISOString() ?? null,
    activeJobs:      relayState.activeJobs,
    errors:          relayState.errors,
    evidencePushed:  relayState.evidencePushed,
    evidenceFailed:  relayState.evidenceFailed,
    lastEvidenceAt:  relayState.lastEvidenceAt?.toISOString() ?? null,
    platform:        "guardianposse.com",
    capabilities:    RELAY_CAPABILITIES,
  });
});

// ── ZeroClaw fleet-health probe: GET /relay/api/status ───────────────────────
// ZeroClaw's fleet oversight reads this path to confirm the local relay is live.
// Returns the shape ZeroClaw Step 6 ("relay oversight dashboard") expects.
router.get("/relay/api/status", (_req, res) => {
  const lastSeenMs = relayState.lastCheckin
    ? Date.now() - relayState.lastCheckin.getTime()
    : null;
  res.json({
    relay_id:             relayState.relayId ?? null,
    status:               relayState.online ? "active" : "offline",
    is_connected:         relayState.online && relayState.registered,
    registered:           relayState.registered,
    last_seen_seconds_ago: lastSeenMs !== null ? Math.round(lastSeenMs / 1000) : null,
    active_jobs:          relayState.activeJobs,
    errors:               relayState.errors,
    evidence_pushed:      relayState.evidencePushed,
    evidence_failed:      relayState.evidenceFailed,
    last_evidence_at:     relayState.lastEvidenceAt?.toISOString() ?? null,
    platform:             "kojie.works",
    home_domain:          "kojie.works",
    capabilities_active:  RELAY_CAPABILITIES,
    uptime_s:             Math.round(process.uptime()),
    timestamp:            new Date().toISOString(),
  });
});

// ── ZeroClaw identity assertion: GET /relay/identity ─────────────────────────
// ZeroClaw Step 1: assert identity.version == "2.0.0" and
//   identity.relay_id matches env GP_RELAY_ID.
// The platform also reads this to populate its own static/zeroclaw/IDENTITY.json.
// Served at /relay/identity (mounted at /api, accessible as /api/relay/identity).
router.get("/relay/identity", (_req, res) => {
  res.json({
    identity: {
      version:     "2.0.0",
      relay_id:    relayState.relayId ?? process.env.GP_RELAY_ID ?? null,
      relay_name:  "kojie.works QS Relay",
      platform:    "quantity_surveyor",
      home_domain: "kojie.works",
      capabilities: RELAY_CAPABILITIES,
      protocol:    "zeroclaw-v2",
    },
    relay_status: relayState.online ? "active" : "offline",
    registered:   relayState.registered,
    verified_at:  new Date().toISOString(),
  });
});

// ── Inbound: gpcybersecurity.com → POST /api/qs/agent-result ─────────────────
// Expected body:
//   task_id       — matches qs_analysis_jobs.job_id
//   agent_id      — which remote agent sent this (informational)
//   confidence    — overall consensus confidence 0–1
//   results       — { measuredValue, unit, category, itemType,
//                     consensusMethod, sovereign144Hash, agentBreakdown }
router.post("/qs/agent-result", async (req, res) => {
  try {
    const { task_id, agent_id, results = {}, confidence } = req.body ?? {};
    if (!task_id) return res.status(400).json({ error: "task_id required" });

    console.log(`[Relay] Inbound agent result: task=${task_id} agent=${agent_id} confidence=${confidence}`);

    // 1. Look up the analysis job to get photoId + projectId
    const [job] = await db.select().from(analysisJobsTable)
      .where(eq(analysisJobsTable.jobId, task_id))
      .limit(1);

    if (!job) {
      console.warn(`[Relay] No analysis job found for task_id=${task_id}`);
      return res.status(404).json({ error: "task_id not found", task_id });
    }

    // 2. Resolve projectId via the photo FK
    let projectId: number | null = null;
    if (job.photoId) {
      const [photo] = await db.select({ projectId: photosTable.projectId })
        .from(photosTable).where(eq(photosTable.id, job.photoId)).limit(1);
      if (photo) projectId = photo.projectId;
    }

    if (!projectId) {
      return res.status(422).json({ error: "Cannot resolve projectId for this task" });
    }

    // 3. Extract measurement fields — use sensible defaults so partial results still land
    const measuredValue = Number(results.measuredValue ?? results.value ?? 0);
    const unit          = String(results.unit ?? "ea");
    const category      = String(results.category ?? job.category ?? "general");
    const itemType      = String(results.itemType ?? job.targetItem ?? "unknown");
    const consensusConf = confidence != null ? Number(confidence) : null;
    const sovereign     = results.sovereign144Hash ?? null;
    const method        = results.consensusMethod  ?? "agent_consensus";

    // 4. Persist measurement
    const [measurement] = await db.insert(measurementsTable).values({
      projectId,
      photoId:             job.photoId ?? null,
      category,
      itemType,
      measuredValue,
      unit,
      consensusConfidence: consensusConf,
      agentResults:        results.agentBreakdown ?? { agent_id, raw: results },
      consensusMethod:     method,
      sovereign144Hash:    sovereign,
      verified:            false,
      flaggedForReview:    consensusConf != null && consensusConf < 0.7,
    }).returning();

    // 5. Update job status → completed
    await db.update(analysisJobsTable)
      .set({
        status:          "completed",
        agentResults:    results.agentBreakdown ?? { agent_id, raw: results },
        consensusResult: { measuredValue, unit, confidence: consensusConf, method },
        completedAt:     new Date(),
      })
      .where(eq(analysisJobsTable.jobId, task_id));

    console.log(`[Relay] Measurement saved: id=${measurement.id} project=${projectId} value=${measuredValue} ${unit}`);

    // 6. Auto-post Intel Note — keep everything internal in the notebook
    const flagged = consensusConf != null && consensusConf < 0.7;
    const confPct = consensusConf != null ? `${(consensusConf * 100).toFixed(0)}%` : "unknown";
    const noteTitle = flagged
      ? `OpenClaw Alert — Low Confidence Result: ${itemType} (${category})`
      : `OpenClaw — Analysis Complete: ${itemType} (${category})`;
    const noteBody = [
      `Agent: ${agent_id ?? "external-agent"} | Task: ${task_id}`,
      `Category: ${category} | Item: ${itemType}`,
      `Measured: ${measuredValue} ${unit} | Confidence: ${confPct} | Method: ${method}`,
      "",
      flagged
        ? "LOW CONFIDENCE — This result was flagged for human review because consensus confidence fell below 70%. Do not accept this measurement without independent verification."
        : "Analysis completed successfully. Result has been logged to the project measurement record.",
      "",
      flagged
        ? "What to do: Review the source photo or measurement, cross-check against manual readings, and either confirm the value or request re-analysis via the Project Controls dashboard."
        : "What to do: No immediate action required. Monitor the measurement trend in the Project Controls EVM dashboard.",
    ].join("\n");

    try {
      await db.insert(intelNotesTable).values({
        projectId,
        title: noteTitle.slice(0, 200),
        body: noteBody.slice(0, 20_000),
        noteType: flagged ? "risk" : "observation",
        industry: "nuclear-dd",
        tags: flagged
          ? ["openclaw", "agent", "auto-generated", "flagged", "low-confidence"]
          : ["openclaw", "agent", "auto-generated"],
        linkedVendors: [],
        linkedDocs: [],
        isPrivate: false,
        rationale: flagged
          ? "OpenClaw consensus confidence was below 70%, indicating agents disagreed on the result. Human review is required before this measurement is accepted."
          : `OpenClaw completed analysis for task ${task_id} with ${confPct} consensus confidence.`,
        confidence: flagged ? "low" : consensusConf != null && consensusConf >= 0.9 ? "high" : "medium",
        predictedImpact: flagged
          ? "Accepting an unverified low-confidence measurement could produce inaccurate project data, skewing EVM outputs and compliance calculations."
          : null,
        dataSource: `OpenClaw agent relay — task ${task_id}`,
      });
      console.log(`[Relay] Intel note created for project=${projectId} flagged=${flagged}`);
    } catch (noteErr: any) {
      console.warn(`[Relay] Intel note creation failed (non-blocking): ${noteErr?.message}`);
    }

    return res.json({ ok: true, received: task_id, measurementId: measurement.id });

  } catch (err: any) {
    console.error("[Relay] agent-result error:", err?.message ?? err);
    return res.status(500).json({ error: "Internal error" });
  }
});

// ── Inbound: gpcybersecurity.com → POST /api/qs/reanalyze ────────────────────
router.post("/qs/reanalyze", async (req, res) => {
  try {
    const { measurement_id, reason, requested_by } = req.body ?? {};
    if (!measurement_id) return res.status(400).json({ error: "measurement_id required" });

    // Look up the measurement to confirm it exists
    const [m] = await db.select({ id: measurementsTable.id, photoId: measurementsTable.photoId })
      .from(measurementsTable).where(eq(measurementsTable.id, Number(measurement_id))).limit(1);

    if (!m) return res.status(404).json({ error: "measurement not found" });

    // If there is a linked analysis job for this photo, reset it to queued
    if (m.photoId) {
      await db.update(analysisJobsTable)
        .set({ status: "queued", completedAt: null })
        .where(and(
          eq(analysisJobsTable.photoId, m.photoId),
          eq(analysisJobsTable.status, "completed"),
        ));
    }

    // Flag the measurement for human review
    await db.update(measurementsTable)
      .set({ flaggedForReview: true })
      .where(eq(measurementsTable.id, Number(measurement_id)));

    console.log(`[Relay] Re-analysis queued: measurement=${measurement_id} by=${requested_by} reason=${reason}`);
    return res.json({ ok: true, queued: measurement_id });

  } catch (err: any) {
    console.error("[Relay] reanalyze error:", err?.message ?? err);
    return res.status(500).json({ error: "Internal error" });
  }
});

// ── Pull measurements — for Project Controls dashboard on gpcybersecurity.com ─
// Query params: project_id (required), since (ISO date string, optional)
router.get("/qs/measurements", async (req, res) => {
  try {
    const { project_id, since } = req.query as { project_id?: string; since?: string };

    if (!project_id) {
      return res.status(400).json({ error: "project_id query param required" });
    }

    const projectId = Number(project_id);
    if (isNaN(projectId)) return res.status(400).json({ error: "project_id must be numeric" });

    const conditions: Parameters<typeof and>[0][] = [
      eq(measurementsTable.projectId, projectId),
    ];
    if (since) {
      const sinceDate = new Date(since);
      if (!isNaN(sinceDate.getTime())) {
        conditions.push(gte(measurementsTable.measuredAt, sinceDate));
      }
    }

    const rows = await db.select().from(measurementsTable)
      .where(and(...conditions))
      .orderBy(desc(measurementsTable.measuredAt))
      .limit(500);

    return res.json({
      project_id: projectId,
      since:      since ?? null,
      count:      rows.length,
      measurements: rows,
    });

  } catch (err: any) {
    console.error("[Relay] measurements error:", err?.message ?? err);
    return res.status(500).json({ error: "Internal error" });
  }
});

// ── Admin: force relay fleet-provision ───────────────────────────────────────
// POST /api/relay/admin/provision
// Admin-authenticated. Calls fleet-provision on gpcybersecurity.com, persists
// the returned relay_id + jwt_secret to .env.offline, and starts the heartbeat.
// Use this from the Guardian QS Settings → Kojie Core "Auto-Connect" button
// the first time you set up the relay, or any time the relay_id goes stale.
router.post("/relay/admin/provision", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const result = await forceProvision();
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ ok: false, relayId: null, message: err?.message ?? "Unknown error" });
  }
});

// ── Zapier credential push from gpcybersecurity.com ──────────────────────────
// POST /api/relay/zapier/activate
// Called by a Zapier zap on gpcybersecurity.com when an admin activates this
// relay from the platform side. Zapier sends:
//   Header: Authorization: Bearer <CROSS_PLATFORM_SSO_SECRET>
//   Body:   { relay_id, jwt_secret, source?: "gpcybersecurity" }
// The relay_id + jwt_secret are loaded immediately and persisted to .env.offline.
// Configure in Zapier: Action = Webhooks by Zapier → POST, with the Bearer header.
const ZAPIER_BEARER = process.env.CROSS_PLATFORM_SSO_SECRET ?? "";

router.post("/relay/zapier/activate", (req, res) => {
  if (!ZAPIER_BEARER) {
    return res.status(503).json({ error: "CROSS_PLATFORM_SSO_SECRET not configured on this server" });
  }
  const authHeader = (req.headers["authorization"] as string | undefined) ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token || token !== ZAPIER_BEARER) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const { relay_id, jwt_secret } = req.body ?? {};
  if (!relay_id || typeof relay_id !== "string") {
    return res.status(400).json({ error: "relay_id (string) required" });
  }
  if (!jwt_secret || typeof jwt_secret !== "string") {
    return res.status(400).json({ error: "jwt_secret (string) required" });
  }
  // Verify HMAC: optional extra check if gpcybersecurity.com sends X-GP-Sig header
  const gpSig = req.headers["x-gp-sig"] as string | undefined;
  if (gpSig) {
    const ts = Math.floor(Date.now() / 1000);
    const expected = createHmac("sha256", ZAPIER_BEARER)
      .update(`POST\n/api/relay/zapier/activate\n${ts}`)
      .digest("hex");
    if (gpSig !== expected) {
      return res.status(401).json({ error: "X-GP-Sig mismatch" });
    }
  }
  const result = activateWithCredentials(relay_id, jwt_secret);
  console.log(`[Relay] Zapier-activated relay. relay_id=${relay_id}`);
  res.json({ ...result, relay_id });
});

// ── GP Live relay proxy — outbound reads from gpcybersecurity.com ────────────
// Five read-only endpoints gpcybersecurity.com exposed for PCM^RTOS telemetry
// and VeriGate² governance. Proxied here so the frontend never holds the key.
// Auth: HMAC-SHA256 signed with KOJIE_API_KEY (ZeroClaw cross-platform brief).

const GP_CYBER_BASE = "https://gpcybersecurity.com";
const KOJIE_KEY     = process.env.KOJIE_API_KEY ?? "";

function gpHmac(method: string, path: string): { ts: string; sig: string } {
  const ts  = Math.floor(Date.now() / 1000).toString();
  const sig = createHmac("sha256", KOJIE_KEY)
    .update(`${method}\n${path}\n${ts}`)
    .digest("hex");
  return { ts, sig };
}

async function proxyGp(
  endpoint: string,
  res: import("express").Response,
): Promise<void> {
  const path = `/api/relay/${endpoint}`;
  try {
    const { ts, sig } = gpHmac("GET", path);
    const r = await fetch(`${GP_CYBER_BASE}${path}`, {
      headers: {
        "X-GP-Timestamp": ts,
        "X-GP-Signature": sig,
        "X-Relay-ID":     process.env.GP_RELAY_ID ?? "",
        "Content-Type":   "application/json",
      },
      signal: AbortSignal.timeout(10_000),
    });
    const data = await r.json() as unknown;
    res.status(r.ok ? 200 : r.status).json(data);
  } catch (err: any) {
    res.status(502).json({
      error:  "gp_relay_unreachable",
      detail: err?.message ?? "timeout",
    });
  }
}

router.get("/relay/gp/manifest",        (_req, res) => proxyGp("manifest",        res));
router.get("/relay/gp/ot-intelligence", (_req, res) => proxyGp("ot-intelligence", res));
router.get("/relay/gp/governance",      (_req, res) => proxyGp("governance",      res));
router.get("/relay/gp/pcm-telemetry",   (_req, res) => proxyGp("pcm-telemetry",   res));
router.get("/relay/gp/portfolio",       (_req, res) => proxyGp("portfolio",       res));

export default router;
