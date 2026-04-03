/**
 * Guardian Posse Relay Client
 *
 * Connects kojie.works to gpcybersecurity.com as a Local Agent Relay.
 *
 * Protocol (per Guardian Posse meta-prompt):
 *   1. On startup   → POST /local-agent/api/relay/register
 *   2. Every 30 s   → POST /local-agent/api/relay/checkin  (pick up dispatched tasks)
 *   3. On task done → POST /local-agent/api/relay/result
 *
 * Handles its own error recovery — never crashes the main server.
 */

import { analyzeImageWithTriad } from "./visionAnalysis.js";
import { db } from "@workspace/db";
import { measurementsTable, analysisJobsTable, photosTable } from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";

const GP_BASE    = "https://gpcybersecurity.com";
const SSO_SECRET = process.env.CROSS_PLATFORM_SSO_SECRET ?? "";
const RELAY_NAME = "kojie.works QS Relay";
const CHECKIN_MS = 30_000;
const FETCH_TIMEOUT_MS = 12_000;

interface RelayState {
  relayId:     string | null;
  relayApiKey: string | null;
  registered:  boolean;
  online:      boolean;
  lastCheckin: Date | null;
  activeJobs:  number;
  errors:      number;
}

export const relayState: RelayState = {
  relayId:     null,
  relayApiKey: null,
  registered:  false,
  online:      false,
  lastCheckin: null,
  activeJobs:  0,
  errors:      0,
};

// ── Relay registration ────────────────────────────────────────────────────────
async function register(): Promise<void> {
  if (!SSO_SECRET) {
    console.log("[Relay] CROSS_PLATFORM_SSO_SECRET not set — relay operates in local-only mode");
    relayState.online = true; // still "online" for local tasks
    return;
  }

  try {
    const res = await fetch(`${GP_BASE}/local-agent/api/relay/register`, {
      method: "POST",
      headers: {
        "Content-Type":  "application/json",
        Authorization:   `Bearer ${SSO_SECRET}`,
      },
      body: JSON.stringify({
        relay_name:   RELAY_NAME,
        platform:     "quantity_surveyor",
        capabilities: [
          "vision_analysis",
          "consensus_engine",
          "photo_processing",
          "measurement_reporting",
          "marssim_compliance",
          "nuclear_decommissioning",
        ],
        version:     "1.0.0",
        home_domain: "kojie.works",
      }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (res.ok) {
      const data = await res.json() as { relay_id?: string; api_key?: string };
      relayState.relayId     = data.relay_id  ?? null;
      relayState.relayApiKey = data.api_key   ?? null;
      relayState.registered  = true;
      relayState.online      = true;
      console.log(`[Relay] Registered with Guardian Posse. relay_id=${relayState.relayId}`);
    } else {
      const body = await res.text().catch(() => "");
      console.warn(`[Relay] Registration returned HTTP ${res.status} — ${body.slice(0, 120)}`);
      relayState.online = true; // run locally even if platform registration failed
    }
  } catch (err: any) {
    console.warn("[Relay] Registration unreachable:", err?.message ?? err);
    relayState.online = true;
  }
}

// ── Relay heartbeat ───────────────────────────────────────────────────────────
async function checkin(): Promise<void> {
  relayState.lastCheckin = new Date();

  if (!relayState.relayId || !relayState.relayApiKey) {
    // Not registered with platform — no commands to pick up
    return;
  }

  try {
    const res = await fetch(`${GP_BASE}/local-agent/api/relay/checkin`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Relay-ID":   relayState.relayId,
        "X-Relay-Key":  relayState.relayApiKey,
      },
      body: JSON.stringify({
        status:              "online",
        current_load:        { active_analyses: relayState.activeJobs, queue_depth: 0 },
        capabilities_active: ["vision_analysis", "consensus_engine", "marssim_compliance"],
        system_metrics:      {
          cpu_usage:     process.cpuUsage ? Math.round(process.cpuUsage().user / 1000) : 0,
          memory_usage_mb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
          uptime_s:      Math.round(process.uptime()),
        },
      }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!res.ok) {
      console.warn(`[Relay] Checkin HTTP ${res.status}`);
      return;
    }

    const data = await res.json() as {
      commands?: Array<{
        dispatch_id:   string;
        command_type:  string;
        payload:       Record<string, any>;
      }>;
      platform_status?: string;
    };

    if (data.commands?.length) {
      console.log(`[Relay] Received ${data.commands.length} command(s) from Guardian Posse`);
      for (const cmd of data.commands) {
        handleCommand(cmd).catch(err =>
          console.error(`[Relay] Command ${cmd.dispatch_id} failed:`, err)
        );
      }
    }
  } catch (err: any) {
    // Non-fatal — relay continues even if heartbeat fails
    relayState.errors++;
    if (relayState.errors % 10 === 1) {
      console.warn("[Relay] Checkin unreachable:", err?.message ?? err);
    }
  }
}

// ── Handle dispatched tasks ───────────────────────────────────────────────────
async function handleCommand(cmd: {
  dispatch_id:  string;
  command_type: string;
  payload:      Record<string, any>;
}): Promise<void> {
  const { dispatch_id, command_type, payload } = cmd;
  relayState.activeJobs++;

  try {
    if (command_type === "vision_analysis") {
      const { photo_url, question, target_item, category, is_panorama } = payload as {
        photo_url?:   string;
        question?:    string;
        target_item?: string;
        category?:    "count" | "linear" | "area" | "volume" | "percentage";
        is_panorama?: boolean;
      };

      if (!photo_url || !target_item) {
        await submitResult(dispatch_id, "failed", { error: "Missing photo_url or target_item" });
        return;
      }

      console.log(`[Relay] Running vision analysis for dispatch ${dispatch_id}: ${target_item}`);
      const t0     = Date.now();
      const result = await analyzeImageWithTriad(
        photo_url,
        target_item,
        category ?? "count",
        is_panorama ?? false,
      );

      await submitResult(dispatch_id, "completed", {
        measurement_type:    category ?? "count",
        item_type:           target_item.toLowerCase().replace(/\s+/g, "_"),
        question,
        consensus_value:     result.value,
        consensus_confidence: result.confidence,
        agent_results:       result.agents.map(a => ({
          agent:      a.agentName,
          model:      a.model,
          value:      a.value,
          confidence: a.confidence,
          reasoning:  a.reasoning,
        })),
        agreement_level:     result.agreementLevel,
        sovereign_144_hash:  result.sovereign144Hash,
        flags:               result.flags,
        processing_time_ms:  Date.now() - t0,
      });
    } else {
      console.warn(`[Relay] Unknown command_type: ${command_type}`);
      await submitResult(dispatch_id, "failed", { error: `Unknown command_type: ${command_type}` });
    }
  } finally {
    relayState.activeJobs = Math.max(0, relayState.activeJobs - 1);
  }
}

// ── Submit result back to Guardian Posse ─────────────────────────────────────
async function submitResult(
  dispatchId: string,
  status:     "completed" | "failed",
  result:     Record<string, any>,
): Promise<void> {
  if (!relayState.relayId || !relayState.relayApiKey) return;

  try {
    const res = await fetch(`${GP_BASE}/local-agent/api/relay/result`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Relay-ID":   relayState.relayId,
        "X-Relay-Key":  relayState.relayApiKey,
      },
      body: JSON.stringify({ dispatch_id: dispatchId, status, result }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (res.ok) {
      console.log(`[Relay] Result submitted for dispatch ${dispatchId} (${status})`);
    } else {
      console.warn(`[Relay] Result submission HTTP ${res.status} for dispatch ${dispatchId}`);
    }
  } catch (err: any) {
    console.warn(`[Relay] Result submission failed for ${dispatchId}:`, err?.message ?? err);
  }
}

// ── Inbound webhook endpoints (gpcybersecurity.com → kojie.works) ─────────────
// Mounted on the express app by startRelay() — see routes/index.ts
export { handleInboundAgentResult, handleInboundReanalyze };

async function handleInboundAgentResult(req: any, res: any): Promise<void> {
  const { task_id, agent_id, results = {}, confidence } = req.body ?? {};
  if (!task_id) { res.status(400).json({ error: "task_id required" }); return; }
  console.log(`[Relay] Inbound agent result: task=${task_id} agent=${agent_id} confidence=${confidence}`);

  try {
    // Look up the analysis job to resolve photoId + projectId
    const [job] = await db.select().from(analysisJobsTable)
      .where(eq(analysisJobsTable.jobId, task_id)).limit(1);

    if (!job) {
      console.warn(`[Relay] No job found for task_id=${task_id}`);
      res.status(404).json({ error: "task_id not found" }); return;
    }

    let projectId: number | null = null;
    if (job.photoId) {
      const [photo] = await db.select({ projectId: photosTable.projectId })
        .from(photosTable).where(eq(photosTable.id, job.photoId)).limit(1);
      if (photo) projectId = photo.projectId;
    }

    if (!projectId) {
      res.status(422).json({ error: "Cannot resolve projectId for this task" }); return;
    }

    const measuredValue = Number(results.measuredValue ?? results.value ?? 0);
    const unit          = String(results.unit ?? "ea");
    const category      = String(results.category ?? job.category ?? "general");
    const itemType      = String(results.itemType ?? job.targetItem ?? "unknown");
    const consensusConf = confidence != null ? Number(confidence) : null;

    const [measurement] = await db.insert(measurementsTable).values({
      projectId,
      photoId:             job.photoId ?? null,
      category,
      itemType,
      measuredValue,
      unit,
      consensusConfidence: consensusConf,
      agentResults:        results.agentBreakdown ?? { agent_id, raw: results },
      consensusMethod:     results.consensusMethod ?? "agent_consensus",
      sovereign144Hash:    results.sovereign144Hash ?? null,
      verified:            false,
      flaggedForReview:    consensusConf != null && consensusConf < 0.7,
    }).returning();

    await db.update(analysisJobsTable)
      .set({
        status:          "completed",
        agentResults:    results.agentBreakdown ?? { agent_id, raw: results },
        consensusResult: { measuredValue, unit, confidence: consensusConf },
        completedAt:     new Date(),
      })
      .where(eq(analysisJobsTable.jobId, task_id));

    console.log(`[Relay] Measurement saved: id=${measurement.id} project=${projectId} value=${measuredValue} ${unit}`);
    res.json({ ok: true, received: task_id, measurementId: measurement.id });
  } catch (err: any) {
    console.error("[Relay] agent-result persist error:", err?.message ?? err);
    res.status(500).json({ error: "Internal error" });
  }
}

async function handleInboundReanalyze(req: any, res: any): Promise<void> {
  const { measurement_id, reason, requested_by } = req.body ?? {};
  if (!measurement_id) { res.status(400).json({ error: "measurement_id required" }); return; }
  console.log(`[Relay] Re-analysis requested: measurement=${measurement_id} by=${requested_by} reason=${reason}`);

  try {
    const [m] = await db.select({ id: measurementsTable.id, photoId: measurementsTable.photoId })
      .from(measurementsTable).where(eq(measurementsTable.id, Number(measurement_id))).limit(1);

    if (!m) { res.status(404).json({ error: "measurement not found" }); return; }

    if (m.photoId) {
      await db.update(analysisJobsTable)
        .set({ status: "queued", completedAt: null })
        .where(and(
          eq(analysisJobsTable.photoId, m.photoId),
          eq(analysisJobsTable.status, "completed"),
        ));
    }

    await db.update(measurementsTable)
      .set({ flaggedForReview: true })
      .where(eq(measurementsTable.id, Number(measurement_id)));

    res.json({ ok: true, queued: measurement_id });
  } catch (err: any) {
    console.error("[Relay] reanalyze error:", err?.message ?? err);
    res.status(500).json({ error: "Internal error" });
  }
}

// ── Start the relay ───────────────────────────────────────────────────────────
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

export async function startRelay(): Promise<void> {
  console.log("[Relay] Starting Guardian Posse relay client…");
  await register();

  heartbeatTimer = setInterval(() => {
    checkin().catch(err => console.error("[Relay] Heartbeat error:", err));
  }, CHECKIN_MS);

  // Unref so the timer doesn't block process exit
  if (heartbeatTimer.unref) heartbeatTimer.unref();

  console.log(`[Relay] Heartbeat active — checking in every ${CHECKIN_MS / 1000}s`);
}

export function stopRelay(): void {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  relayState.online = false;
  console.log("[Relay] Relay stopped");
}
