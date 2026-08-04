/**
 * Baseline Management — per-project schedule/scope versions
 *
 * GET    /projects/:id/baselines              — list baselines
 * POST   /projects/:id/baselines              — create baseline
 * PATCH  /projects/:id/baselines/:bid         — update (name, description, status)
 * POST   /projects/:id/baselines/:bid/lock    — lock baseline (immutable after this)
 * DELETE /projects/:id/baselines/:bid         — delete (only if draft)
 *
 * Approval Workflow:
 * POST   /projects/:id/approvals              — request approval (creates calendar event)
 * GET    /projects/:id/approvals              — list all approvals
 * POST   /projects/:id/approvals/:aid/decide  — approve or reject
 *
 * Compliance Scanning (relay-powered):
 * POST   /projects/:id/compliance-scan        — request GP cybersecurity compliance scan
 * GET    /projects/:id/compliance-scans       — list scan history
 */

import { Router } from "express";
import { db } from "@workspace/db";
import {
  baselinesTable,
  approvalsTable,
  complianceScansTable,
  calendarEventsTable,
  intelNotesTable,
  supplyTodosTable,
  projectsTable,
  boqItemsTable,
} from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { relayState } from "../lib/guardianPosseRelay.js";
import { fetchWithTimeout } from "../lib/aiUtils.js";
import {
  resolveOpenAICompatEndpoint,
  adaptChatBodyForEndpoint,
  withoutJsonMode,
  extractJsonObject,
  resolveLocalTimeoutMs,
} from "../lib/localAiConfig.js";
import { normalizeOpenAIChatBody } from "../lib/openaiCompat.js";

const router = Router();

const GP_BASE  = "https://gpcybersecurity.com";

// ── BASELINES ─────────────────────────────────────────────────────────────────

router.get("/projects/:id/baselines", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project ID" });

    const baselines = await db.select().from(baselinesTable)
      .where(eq(baselinesTable.projectId, projectId))
      .orderBy(baselinesTable.code);

    res.json(baselines);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post("/projects/:id/baselines", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const { name, code, description, status } = req.body;
    if (!name) return res.status(400).json({ error: "name is required" });

    // Auto-generate code if not supplied (B0, B1, B2…)
    let baselineCode = code;
    if (!baselineCode) {
      const existing = await db.select({ code: baselinesTable.code })
        .from(baselinesTable).where(eq(baselinesTable.projectId, projectId));
      baselineCode = `B${existing.length}`;
    }

    // Snapshot the current BOQ BAC (Budget at Completion) at baseline creation
    const boqItems = await db.select({ plannedQuantity: boqItemsTable.plannedQuantity, unitRate: boqItemsTable.unitRate })
      .from(boqItemsTable).where(eq(boqItemsTable.projectId, projectId));
    const snapshotBac = boqItems.reduce((sum, item) => sum + item.plannedQuantity * (Number(item.unitRate) || 0), 0) || null;

    const [baseline] = await db.insert(baselinesTable).values({
      projectId,
      code:        baselineCode,
      name,
      description: description ?? null,
      status:      status ?? "active",
      snapshotBac,
    }).returning();

    res.json(baseline);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.patch("/projects/:id/baselines/:bid", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const bid       = Number(req.params.bid);
    const { name, description, status } = req.body;

    const [current] = await db.select().from(baselinesTable)
      .where(and(eq(baselinesTable.id, bid), eq(baselinesTable.projectId, projectId)));

    if (!current) return res.status(404).json({ error: "Baseline not found" });
    if (current.status === "locked") return res.status(403).json({ error: "Locked baselines cannot be modified" });

    const [updated] = await db.update(baselinesTable)
      .set({ name: name ?? current.name, description: description ?? current.description, status: status ?? current.status, updatedAt: new Date() })
      .where(eq(baselinesTable.id, bid)).returning();

    res.json(updated);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post("/projects/:id/baselines/:bid/lock", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const bid       = Number(req.params.bid);
    const { lockedBy } = req.body;

    const [updated] = await db.update(baselinesTable)
      .set({ status: "locked", lockedAt: new Date(), lockedBy: lockedBy ?? "system", updatedAt: new Date() })
      .where(and(eq(baselinesTable.id, bid), eq(baselinesTable.projectId, projectId)))
      .returning();

    if (!updated) return res.status(404).json({ error: "Baseline not found" });
    res.json(updated);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.delete("/projects/:id/baselines/:bid", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const bid       = Number(req.params.bid);

    const [current] = await db.select({ status: baselinesTable.status }).from(baselinesTable)
      .where(and(eq(baselinesTable.id, bid), eq(baselinesTable.projectId, projectId)));

    if (!current) return res.status(404).json({ error: "Baseline not found" });
    if (current.status === "locked") return res.status(403).json({ error: "Cannot delete a locked baseline" });

    await db.delete(baselinesTable).where(eq(baselinesTable.id, bid));
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── APPROVALS ─────────────────────────────────────────────────────────────────

router.get("/projects/:id/approvals", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project ID" });

    const approvals = await db.select().from(approvalsTable)
      .where(eq(approvalsTable.projectId, projectId))
      .orderBy(desc(approvalsTable.requestedAt));

    res.json(approvals);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post("/projects/:id/approvals", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const {
      entityType, entityId, baselineId,
      title, summary, rationale, riskIfNotApproved,
      requestedBy, dueDate,
    } = req.body;

    if (!entityType || !entityId || !title)
      return res.status(400).json({ error: "entityType, entityId, and title are required" });

    // Create a calendar event for the approval
    const calEventDate = dueDate ?? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
    const [calEv] = await db.insert(calendarEventsTable).values({
      projectId,
      title:  `[APPROVAL NEEDED] ${title}`,
      date:   calEventDate,
      type:   "approval-needed",
      notes:  `Entity: ${entityType} #${entityId}\nRequested by: ${requestedBy ?? "system"}\n\nWhy approval required:\n${rationale ?? summary ?? ""}\n\nRisk if not approved:\n${riskIfNotApproved ?? "Not specified"}`,
    }).returning();

    // Create the approval record
    const [approval] = await db.insert(approvalsTable).values({
      projectId,
      entityType,
      entityId:          Number(entityId),
      baselineId:        baselineId ? Number(baselineId) : null,
      title,
      summary:           summary ?? null,
      rationale:         rationale ?? null,
      riskIfNotApproved: riskIfNotApproved ?? null,
      requestedBy:       requestedBy ?? null,
      dueDate:           dueDate ?? null,
      calendarEventId:   calEv.id,
    }).returning();

    // Update the entity's approvalStatus to "pending"
    if (entityType === "intel-note") {
      await db.update(intelNotesTable)
        .set({ approvalStatus: "pending", approvalCalendarEventId: calEv.id, updatedAt: new Date() })
        .where(and(eq(intelNotesTable.id, Number(entityId)), eq(intelNotesTable.projectId, projectId)));
    } else if (entityType === "supply-todo") {
      await db.update(supplyTodosTable)
        .set({ approvalStatus: "pending", approvalCalendarEventId: Number(calEv.id), updatedAt: new Date() })
        .where(and(eq(supplyTodosTable.id, Number(entityId)), eq(supplyTodosTable.projectId, projectId)));
    }

    res.json({ approval, calendarEvent: calEv });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post("/projects/:id/approvals/:aid/decide", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    const aid       = Number(req.params.aid);
    const { decision, approvedBy, rejectedReason } = req.body;

    if (!decision || !["approved", "rejected"].includes(decision))
      return res.status(400).json({ error: "decision must be 'approved' or 'rejected'" });
    if (!approvedBy) return res.status(400).json({ error: "approvedBy is required" });

    const [approval] = await db.select().from(approvalsTable)
      .where(and(eq(approvalsTable.id, aid), eq(approvalsTable.projectId, projectId)));

    if (!approval) return res.status(404).json({ error: "Approval not found" });

    const [updated] = await db.update(approvalsTable)
      .set({
        status:          decision,
        approvedBy,
        approvedAt:      new Date(),
        rejectedReason:  rejectedReason ?? null,
      })
      .where(eq(approvalsTable.id, aid))
      .returning();

    // Update the originating entity
    if (approval.entityType === "intel-note") {
      await db.update(intelNotesTable)
        .set({
          approvalStatus: decision,
          approvedBy:     decision === "approved" ? approvedBy : null,
          approvedAt:     decision === "approved" ? new Date() : null,
          rejectedReason: decision === "rejected" ? rejectedReason : null,
          updatedAt:      new Date(),
        })
        .where(eq(intelNotesTable.id, approval.entityId));
    } else if (approval.entityType === "supply-todo") {
      await db.update(supplyTodosTable)
        .set({ approvalStatus: decision, updatedAt: new Date() })
        .where(eq(supplyTodosTable.id, approval.entityId));
    }

    res.json(updated);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── COMPLIANCE SCANS (relay-powered) ─────────────────────────────────────────

router.get("/projects/:id/compliance-scans", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project ID" });

    const scans = await db.select().from(complianceScansTable)
      .where(eq(complianceScansTable.projectId, projectId))
      .orderBy(desc(complianceScansTable.createdAt));

    res.json(scans);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post("/projects/:id/compliance-scan", async (req, res) => {
  try {
    const projectId = Number(req.params.id);
    if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project ID" });

    const { scanType, baselineId, requestedBy, focusAreas } = req.body;
    const type = scanType ?? "gp-cyber";

    // Create a pending scan record
    const [scan] = await db.insert(complianceScansTable).values({
      projectId,
      scanType:    type,
      baselineId:  baselineId ? Number(baselineId) : null,
      requestedBy: requestedBy ?? null,
      status:      "running",
    }).returning();

    // Fetch project context
    const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, projectId));

    // Attempt to dispatch via relay to GPCybersecurity.com
    let relayDispatched = false;
    let dispatchId: string | null = null;

    if (relayState.registered && relayState.relayId && relayState.relayApiKey) {
      try {
        const dispatchRes = await fetchWithTimeout(
          `${GP_BASE}/local-agent/api/relay/dispatch`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Relay-ID":   relayState.relayId,
              "X-Relay-Key":  relayState.relayApiKey,
            },
            body: JSON.stringify({
              command_type: "compliance_check",
              payload: {
                project_id:   projectId,
                project_name: project?.name ?? "Unknown",
                scan_type:    type,
                scan_id:      scan.id,
                focus_areas:  focusAreas ?? ["data-protection", "access-control", "audit-logging", "encryption", "nrc-regulatory"],
                baseline:     baselineId ?? null,
              },
            }),
          },
          15_000,
        );

        if (dispatchRes.ok) {
          const data = await dispatchRes.json() as { dispatch_id?: string };
          dispatchId     = data.dispatch_id ?? null;
          relayDispatched = true;
          console.log(`[Relay] Compliance scan dispatched: dispatch_id=${dispatchId}`);
        }
      } catch (relayErr: any) {
        console.warn("[Relay] Compliance dispatch failed:", relayErr?.message);
      }
    }

    // If relay didn't pick it up, run AI-powered local compliance scan
    let findings: any[] = [];
    let summary = "";
    let riskScore = 0;

    if (!relayDispatched) {
      // Local AI compliance assessment
      const prompt = `You are a cybersecurity and nuclear decommissioning compliance expert from GPCybersecurity.com.
Perform a compliance assessment for this nuclear D&D project management platform.

PROJECT: ${project?.name ?? "Guardian QS Platform"}
SCAN TYPE: ${type}
FOCUS AREAS: ${(focusAreas ?? ["data-protection", "access-control", "audit-logging", "encryption", "nrc-regulatory"]).join(", ")}

Evaluate compliance against these standards:
- GP-CYBER-001: Relay Authentication & SSO (CROSS_PLATFORM_SSO_SECRET encryption)
- GP-CYBER-002: Data Encryption at Rest and In Transit (TLS, DB encryption)
- GP-CYBER-003: Nuclear D&D Document Classification (sensitive doc handling)
- GP-CYBER-004: Multi-Agent Consensus Integrity (sovereign hash chain validation)
- GP-CYBER-005: Audit Trail Requirements (immutable audit log coverage)
- GP-CYBER-006: Access Control for Radioactive Material Data (role-based access)
- GP-CYBER-007: API Rate Limiting & DDoS Protection (per-endpoint limits)
- GP-CYBER-008: Baseline Version Integrity (locked baseline tamper detection)
- GP-CYBER-009: Approval Chain Documentation (human-in-the-middle records)
- GP-CYBER-010: Cross-Platform Data Integrity (relay result verification)

Return ONLY valid JSON:
{
  "findings": [
    {
      "standardId": "GP-CYBER-001",
      "standardName": "Standard name",
      "status": "pass|warn|fail",
      "severity": "critical|high|medium|low|info",
      "finding": "What was found",
      "recommendation": "What to do",
      "evidence": "What evidence supports this",
      "whyItMatters": "Specific risk or consequence"
    }
  ],
  "riskScore": 0-100,
  "passCount": 0,
  "failCount": 0,
  "warnCount": 0,
  "summary": "2-3 sentence executive summary of compliance posture"
}`;

      try {
        const endpoint = resolveOpenAICompatEndpoint();
        const requestUrl = `${endpoint.baseUrl}/chat/completions`;
        const headers = { "Content-Type": "application/json", "Authorization": `Bearer ${endpoint.apiKey}` };
        const timeoutMs = endpoint.isLocal ? resolveLocalTimeoutMs(150_000) : 45_000;
        const body = normalizeOpenAIChatBody(adaptChatBodyForEndpoint({
          model: endpoint.isLocal ? endpoint.model : "gpt-5.4-mini",
          temperature: 0.2,
          max_tokens: 3000,
          messages: [{ role: "user", content: prompt }],
          response_format: { type: "json_object" },
        }, endpoint));

        let aiRes = await fetchWithTimeout(requestUrl, { method: "POST", headers, body: JSON.stringify(body) }, timeoutMs);

        // Some local OpenAI-compat servers reject response_format: json_object.
        // Retry once without JSON mode and recover JSON from raw text.
        if (!aiRes.ok && endpoint.isLocal && body.response_format) {
          const firstErr = await aiRes.text();
          const looksLikeJsonModeRejection = aiRes.status < 500 && /response_format|json_object|json mode/i.test(firstErr);
          if (looksLikeJsonModeRejection) {
            console.warn("[Baselines] Local endpoint rejected response_format, retrying without JSON mode:", firstErr);
            aiRes = await fetchWithTimeout(requestUrl, { method: "POST", headers, body: JSON.stringify(withoutJsonMode(body)) }, timeoutMs);
          }
        }

        if (aiRes.ok) {
          const aiJson = await aiRes.json() as { choices: Array<{ message: { content: string } }> };
          const parsed = extractJsonObject(aiJson.choices?.[0]?.message?.content ?? "{}") as any;
          findings  = parsed.findings ?? [];
          riskScore = parsed.riskScore ?? 50;
          summary   = parsed.summary ?? "";

          // Tally
          const passCount = findings.filter((f: any) => f.status === "pass").length;
          const failCount = findings.filter((f: any) => f.status === "fail").length;
          const warnCount = findings.filter((f: any) => f.status === "warn").length;

          await db.update(complianceScansTable)
            .set({ status: "completed", findings, riskScore, passCount, failCount, warnCount, summary, dispatchId, completedAt: new Date() })
            .where(eq(complianceScansTable.id, scan.id));
        }
      } catch (aiErr: any) {
        await db.update(complianceScansTable)
          .set({ status: "failed", summary: aiErr.message })
          .where(eq(complianceScansTable.id, scan.id));
      }
    } else {
      // Update with dispatch_id; result will come back via relay inbound webhook
      await db.update(complianceScansTable)
        .set({ dispatchId })
        .where(eq(complianceScansTable.id, scan.id));
    }

    // Reload the scan
    const [finalScan] = await db.select().from(complianceScansTable)
      .where(eq(complianceScansTable.id, scan.id));

    res.json({ scan: finalScan, relayDispatched, dispatchId });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
