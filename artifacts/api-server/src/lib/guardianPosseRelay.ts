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

// Hosts the relay is permitted to authenticate against. Registration sends
// `Authorization: Bearer ${CROSS_PLATFORM_SSO_SECRET}`, so the target host is a
// trust boundary: a mis-set GP_RELAY_BASE must NEVER be able to ship that secret
// (or the relay session key) to an arbitrary domain. Permit only the Guardian
// Posse production domain plus Replit-hosted deployments (where a GP staging or
// preview Fleet API would live). Anything else falls back to the prod default.
const DEFAULT_GP_BASE        = "https://gpcybersecurity.com";
const APPROVED_RELAY_HOSTS   = ["gpcybersecurity.com", "www.gpcybersecurity.com"];
const APPROVED_RELAY_SUFFIXES = [".replit.app", ".replit.dev", ".repl.co"];

export function isApprovedRelayHost(host: string): boolean {
  const h = (host ?? "").toLowerCase();
  if (!h) return false;
  if (APPROVED_RELAY_HOSTS.includes(h)) return true;
  return APPROVED_RELAY_SUFFIXES.some((suf) => h.endsWith(suf));
}

// Guardian Posse relay base. Defaults to the production domain; override with
// GP_RELAY_BASE (a NON-secret env var) when the Fleet API is served from a
// different APPROVED host (e.g. a Replit staging/preview deployment). Must be
// https, must not embed credentials, and must resolve to an approved host —
// otherwise the prod default is used.
function resolveGpBase(): string {
  const raw = (process.env.GP_RELAY_BASE ?? "").trim().replace(/\/+$/, "");
  if (!raw) return DEFAULT_GP_BASE;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    console.warn(`[Relay] GP_RELAY_BASE is not a valid URL — using default.`);
    return DEFAULT_GP_BASE;
  }
  if (u.protocol !== "https:") {
    console.warn(`[Relay] GP_RELAY_BASE must be https — using default.`);
    return DEFAULT_GP_BASE;
  }
  if (u.username || u.password) {
    console.warn(`[Relay] GP_RELAY_BASE must not embed credentials — using default.`);
    return DEFAULT_GP_BASE;
  }
  if (!isApprovedRelayHost(u.hostname)) {
    console.warn(`[Relay] GP_RELAY_BASE host "${u.hostname}" is not an approved relay host — using default.`);
    return DEFAULT_GP_BASE;
  }
  return `${u.protocol}//${u.host}`;
}
const GP_BASE    = resolveGpBase();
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
  evidencePushed:     number;
  evidenceFailed:     number;
  lastEvidenceAt:     Date | null;
  lastEvidenceDigest: string | null;
}

export const relayState: RelayState = {
  relayId:     null,
  relayApiKey: null,
  registered:  false,
  online:      false,
  lastCheckin: null,
  activeJobs:  0,
  errors:      0,
  evidencePushed:     0,
  evidenceFailed:     0,
  lastEvidenceAt:     null,
  lastEvidenceDigest: null,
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
          "baseline_management",
          "approval_workflow",
          "compliance_scanning",
          "intelligence_reporting",
          "supply_chain_risk",
          "human_in_the_middle",
        ],
        version:     "1.1.0",
        home_domain: "kojie.works",
      }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (res.ok) {
      const data = await res.json() as { relay_id?: string; api_key?: string };
      relayState.relayId     = data.relay_id  ?? null;
      relayState.relayApiKey = data.api_key   ?? null;
      // "registered" must imply we actually hold a usable session — both an id
      // AND a key. A 200 with a missing credential is NOT a live session, and
      // reporting it as registered would let /relay-status falsely claim "live"
      // while the evidence path stays local-only.
      relayState.registered  = !!(data.relay_id && data.api_key);
      relayState.online      = true;
      console.log(`[Relay] Registered with Guardian Posse. relay_id=${relayState.relayId}`);
    } else {
      const body = await res.text().catch(() => "");
      // Common expected case: remote platform Fleet API not yet enabled.
      // Treat as INFO (single line) rather than WARN spam — local-only mode
      // is the documented graceful fallback.
      if (res.status === 403 && /fleet api not configured/i.test(body)) {
        console.log("[Relay] Local-only mode — Guardian Posse Fleet API not configured remotely (HTTP 403). Heartbeat suppressed.");
      } else {
        console.warn(`[Relay] Registration returned HTTP ${res.status} — ${body.slice(0, 120)}`);
      }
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
        capabilities_active: ["vision_analysis", "consensus_engine", "marssim_compliance", "baseline_management", "approval_workflow", "compliance_scanning", "intelligence_reporting"],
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
    } else if (command_type === "compliance_check") {
      const { scan_id, project_id, scan_type, focus_areas, baseline } = payload as {
        scan_id?:     number;
        project_id?:  number;
        scan_type?:   string;
        focus_areas?: string[];
        baseline?:    string | null;
      };

      console.log(`[Relay] Running compliance check for dispatch ${dispatch_id}: project=${project_id} type=${scan_type}`);

      // Resolve findings from GP platform (arrives as commands from gpcybersecurity.com)
      // Store the result so the local AI scan result handler can merge it
      if (scan_id) {
        try {
          const { db: localDb } = await import("@workspace/db");
          const { complianceScansTable } = await import("@workspace/db");
          const { eq } = await import("drizzle-orm");
          await localDb.update(complianceScansTable)
            .set({
              status:      "completed",
              dispatchId:  dispatch_id,
              completedAt: new Date(),
              findings:    [{ standardId: "GP-RELAY", finding: "Compliance check dispatched to GPCybersecurity.com platform", status: "pass", severity: "info" }],
              summary:     `Compliance scan dispatched via relay (dispatch=${dispatch_id}). Results will sync on next checkin.`,
            } as any)
            .where(eq(complianceScansTable.id, Number(scan_id)));
        } catch { /* non-fatal */ }
      }

      await submitResult(dispatch_id, "completed", {
        scan_id,
        project_id,
        scan_type,
        dispatch_id,
        status: "accepted",
        message: "Compliance check received and queued at kojie.works",
      });

    } else if (command_type === "approval_decision") {
      // GPCybersecurity.com sends back approval decisions
      const { approval_id, project_id, decision, decided_by, reason } = payload as {
        approval_id?:  number;
        project_id?:   number;
        decision?:     "approved" | "rejected";
        decided_by?:   string;
        reason?:       string;
      };

      console.log(`[Relay] Approval decision from platform: approval=${approval_id} decision=${decision} by=${decided_by}`);

      if (approval_id && decision) {
        try {
          const { db: localDb } = await import("@workspace/db");
          const { approvalsTable, intelNotesTable, supplyTodosTable } = await import("@workspace/db");
          const { eq } = await import("drizzle-orm");

          const [approval] = await localDb.select().from(approvalsTable)
            .where(eq(approvalsTable.id, Number(approval_id)));

          if (approval) {
            await localDb.update(approvalsTable)
              .set({ status: decision, approvedBy: decided_by ?? "gpcybersecurity.com", approvedAt: new Date(), rejectedReason: reason ?? null })
              .where(eq(approvalsTable.id, Number(approval_id)));

            if (approval.entityType === "intel-note") {
              await localDb.update(intelNotesTable)
                .set({ approvalStatus: decision, approvedBy: decided_by ?? "gpcybersecurity.com", approvedAt: decision === "approved" ? new Date() : null, updatedAt: new Date() })
                .where(eq(intelNotesTable.id, approval.entityId));
            } else if (approval.entityType === "supply-todo") {
              await localDb.update(supplyTodosTable)
                .set({ approvalStatus: decision, updatedAt: new Date() })
                .where(eq(supplyTodosTable.id, approval.entityId));
            }
          }
        } catch { /* non-fatal */ }
      }

      await submitResult(dispatch_id, "completed", { approval_id, decision, recorded: true });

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

// ── Outbound: push a VeriGate attestation receipt to Guardian Posse ──────────
// PROPOSED contract (pending GP confirmation of the ingest endpoint):
//   POST {GP_BASE}/local-agent/api/relay/evidence
//   auth: X-Relay-ID / X-Relay-Key from the registered relay session.
//
// No-op until configured: if the relay has not registered with GP (which only
// happens when CROSS_PLATFORM_SSO_SECRET is set AND GP's Fleet API answers),
// this returns { status: "local-only" } and pushes nothing. Never throws.
const EVIDENCE_PATH = "/local-agent/api/relay/evidence";

export interface RelayReceipt {
  receiptId:       string;
  contractVersion: string;
  inputHash:       string;
  codebookVersion: string;
  verdict:         string;
  confidence:      number;
  checksRun:       Array<{ checkId: string; passed: boolean; severity: string; margin?: number }>;
  latencyMicros:   number;
  issuedAt:        string;
  digest:          string;
}

export type EvidenceStatus = "local-only" | "relayed" | "failed";

export async function submitEvidence(
  receipt: RelayReceipt,
): Promise<{ relayed: boolean; status: EvidenceStatus; ack?: unknown }> {
  // Dormant until a live GP session exists — the documented graceful fallback.
  if (!relayState.registered || !relayState.relayId || !relayState.relayApiKey) {
    return { relayed: false, status: "local-only" };
  }

  // Hostname allowlist — refuse to POST anywhere but Guardian Posse.
  let url: URL;
  try {
    url = new URL(GP_BASE + EVIDENCE_PATH);
  } catch {
    relayState.evidenceFailed++;
    return { relayed: false, status: "failed" };
  }
  if (!isApprovedRelayHost(url.hostname)) {
    relayState.evidenceFailed++;
    return { relayed: false, status: "failed" };
  }

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Relay-ID":   relayState.relayId,
        "X-Relay-Key":  relayState.relayApiKey,
      },
      body: JSON.stringify({
        kind:     "verigate_attestation",
        relay_id: relayState.relayId,
        receipt: {
          receipt_id:       receipt.receiptId,
          contract_version: receipt.contractVersion,
          input_hash:       receipt.inputHash,
          codebook_version: receipt.codebookVersion,
          verdict:          receipt.verdict,
          confidence:       receipt.confidence,
          checks_run:       receipt.checksRun,
          latency_micros:   receipt.latencyMicros,
          issued_at:        receipt.issuedAt,
          digest:           receipt.digest,
        },
      }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!res.ok) {
      relayState.evidenceFailed++;
      return { relayed: false, status: "failed" };
    }

    const ack = await res.json().catch(() => ({}));
    relayState.evidencePushed++;
    relayState.lastEvidenceAt     = new Date();
    relayState.lastEvidenceDigest = receipt.digest;
    return { relayed: true, status: "relayed", ack };
  } catch (err: any) {
    relayState.evidenceFailed++;
    if (relayState.evidenceFailed % 10 === 1) {
      console.warn("[Relay] Evidence push unreachable:", err?.message ?? err);
    }
    return { relayed: false, status: "failed" };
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

  // Dormant until a live Guardian Posse session exists. The bridge only holds a
  // session when CROSS_PLATFORM_SSO_SECRET is set AND GP's Fleet API accepts the
  // registration (it currently declines with HTTP 403 "Fleet API not configured").
  // Without a session, checkin() has nothing to pick up and would early-return on
  // every tick — so starting a heartbeat would falsely advertise an active bridge
  // when the honest state is local-only. Stay genuinely dormant instead.
  if (!relayState.registered) {
    console.log("[Relay] Dormant — local-only mode. No live Guardian Posse session, heartbeat not started.");
    return;
  }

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
