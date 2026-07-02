/**
 * POST /api/projects/:projectId/watchdog
 *
 * Cross-module AI intelligence synthesis — the "agents watching each other's backs" endpoint.
 * Collects a summary from ALL project modules and asks GPT-4o to find:
 *   - Cross-module patterns & anomalies
 *   - Data gaps that weaken the intelligence layer
 *   - Module health (how complete each module's data is)
 *   - The top 3 most critical items needing attention RIGHT NOW
 *
 * This is the foundation of the unified intelligence layer.
 */

import { Router } from "express";
import { db } from "@workspace/db";
import { fetchWithTimeout } from "../lib/aiUtils.js";
import {
  resolveOpenAICompatEndpoint,
  adaptChatBodyForEndpoint,
  withoutJsonMode,
  extractJsonObject,
  resolveLocalTimeoutMs,
} from "../lib/localAiConfig.js";
import {
  projectsTable, boqItemsTable, riskRegisterTable,
  loopDatasheetTable, tagRegisterTable, loopPerformanceTable,
  motorAssetTable, oeeRecordTable, evmSnapshotsTable, changeLogTable,
  cyberFindingTable, complianceCheckTable,
} from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";

const router = Router();

// ── Response shape ─────────────────────────────────────────────────────────────
interface CrossAlert { text: string; severity: "critical" | "high" | "medium"; modules: string[] }
interface DataGap    { module: string; gap: string; impact: string }
interface ModuleStatus { module: string; status: "healthy" | "warn" | "sparse"; note: string; count: number }
interface TopItem   { text: string; module: string; action: string }

interface WatchdogReport {
  brief:        string;
  crossAlerts:  CrossAlert[];
  dataGaps:     DataGap[];
  moduleHealth: ModuleStatus[];
  topItems:     TopItem[];
  timestamp:    string;
}

const FALLBACK: WatchdogReport = {
  brief: "Platform watchdog is initializing. Add an AI key to enable live cross-module intelligence.",
  crossAlerts: [],
  dataGaps: [
    { module: "All Modules", gap: "No AI key configured", impact: "Static analysis only — live cross-module pattern detection requires the AI integration." },
  ],
  moduleHealth: [
    { module: "Risk Register",        status: "sparse", note: "Add AI key for health check.", count: 0 },
    { module: "SCADA Tag Register",   status: "sparse", note: "Add AI key for health check.", count: 0 },
    { module: "Cybersecurity",        status: "sparse", note: "Add AI key for health check.", count: 0 },
    { module: "OEE Dashboard",        status: "sparse", note: "Add AI key for health check.", count: 0 },
  ],
  topItems: [
    { text: "Configure the AI integration to enable live watchdog intelligence.", module: "Platform", action: "Enable AI integration via Settings." },
  ],
  timestamp: new Date().toISOString(),
};

router.post("/projects/:projectId/watchdog", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);

    const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, projectId)).limit(1);
    if (!project) return res.status(404).json({ error: "not_found" });

    // ── Collect all module data ─────────────────────────────────────────────
    const [
      boq, risks, datasheets, tags, loops, motors, oeeRows, snaps, changes, cyberFindings, compChecks
    ] = await Promise.all([
      db.select({ desc: boqItemsTable.description, pct: boqItemsTable.completionPct, qty: boqItemsTable.plannedQuantity, rate: boqItemsTable.unitRate }).from(boqItemsTable).where(eq(boqItemsTable.projectId, projectId)).limit(20),
      db.select({ title: riskRegisterTable.title, prob: riskRegisterTable.probability, impact: riskRegisterTable.impact, status: riskRegisterTable.status, trend: riskRegisterTable.trend }).from(riskRegisterTable).where(eq(riskRegisterTable.projectId, projectId)).limit(30),
      db.select({ tag: loopDatasheetTable.instrumentTag, type: loopDatasheetTable.instrumentType, failState: loopDatasheetTable.failState }).from(loopDatasheetTable).where(eq(loopDatasheetTable.projectId, projectId)).limit(30),
      db.select({ tag: tagRegisterTable.tagName, proto: tagRegisterTable.protocol, rate: tagRegisterTable.updateRateMs }).from(tagRegisterTable).where(eq(tagRegisterTable.projectId, projectId)).limit(50),
      db.select({ tag: loopPerformanceTable.loopTag, overshoot: loopPerformanceTable.overshootPct, settle: loopPerformanceTable.settleTimeSec, status: loopPerformanceTable.status }).from(loopPerformanceTable).where(eq(loopPerformanceTable.projectId, projectId)).limit(20),
      db.select({ tag: motorAssetTable.assetTag, hp: motorAssetTable.motorHp, starter: motorAssetTable.starterType, status: motorAssetTable.status }).from(motorAssetTable).where(eq(motorAssetTable.projectId, projectId)).limit(20),
      db.select({ oee: oeeRecordTable.oeePct, avail: oeeRecordTable.availabilityPct, perf: oeeRecordTable.performancePct, qual: oeeRecordTable.qualityPct, date: oeeRecordTable.recordDate }).from(oeeRecordTable).where(eq(oeeRecordTable.projectId, projectId)).orderBy(desc(oeeRecordTable.recordDate)).limit(10),
      db.select({ period: evmSnapshotsTable.periodLabel, ev: evmSnapshotsTable.earnedPct, pv: evmSnapshotsTable.plannedPct }).from(evmSnapshotsTable).where(eq(evmSnapshotsTable.projectId, projectId)).orderBy(desc(evmSnapshotsTable.periodDate)).limit(5),
      db.select({ ref: changeLogTable.changeRef, status: changeLogTable.status, cost: changeLogTable.costImpact }).from(changeLogTable).where(eq(changeLogTable.projectId, projectId)).limit(10),
      db.select({ title: cyberFindingTable.title, sev: cyberFindingTable.severity, status: cyberFindingTable.status, cat: cyberFindingTable.category }).from(cyberFindingTable).where(eq(cyberFindingTable.projectId, projectId)).limit(20),
      db.select({ status: complianceCheckTable.status }).from(complianceCheckTable).where(eq(complianceCheckTable.projectId, projectId)).limit(100),
    ]);

    // ── Module health counts ────────────────────────────────────────────────
    const health = (count: number, warn = 3, good = 8) =>
      count === 0 ? "sparse" : count < warn ? "warn" : count >= good ? "healthy" : "warn";

    const moduleHealth: ModuleStatus[] = [
      { module: "BOQ / Measurements",     status: health(boq.length,5,15),    note: boq.length ? `${boq.length} items, avg ${Math.round(boq.reduce((s,b)=>s+b.pct,0)/boq.length)}% complete` : "No BOQ items", count: boq.length },
      { module: "Risk Register",          status: health(risks.length,3,8),   note: risks.length ? `${risks.length} risks, ${risks.filter(r=>r.prob*r.impact>=15).length} high-score` : "No risks logged", count: risks.length },
      { module: "Loop Datasheets",        status: health(datasheets.length,3,10), note: datasheets.length ? `${datasheets.length} instruments` : "No datasheets", count: datasheets.length },
      { module: "SCADA Tag Register",     status: health(tags.length,5,20),   note: tags.length ? `${tags.length} tags` : "No tags", count: tags.length },
      { module: "Loop Performance",       status: health(loops.length,3,10),  note: loops.length ? `${loops.length} records, ${loops.filter(l=>l.overshoot!==null&&(l.overshoot??0)>15).length} high-overshoot` : "No performance records", count: loops.length },
      { module: "Motor & Drive Assets",   status: health(motors.length,3,8),  note: motors.length ? `${motors.length} assets, ${motors.filter(m=>m.starter==="VFD").length} VFDs` : "No motor assets", count: motors.length },
      { module: "OEE Dashboard",          status: health(oeeRows.length,5,15), note: oeeRows.length ? `${oeeRows.length} records, avg OEE ${(oeeRows.reduce((s,r)=>s+r.oee,0)/oeeRows.length).toFixed(1)}%` : "No OEE records", count: oeeRows.length },
      { module: "Project Controls (EVM)", status: health(snaps.length,1,3),   note: snaps.length ? `${snaps.length} period snapshots` : "No EVM snapshots", count: snaps.length },
      { module: "Cybersecurity",          status: health(cyberFindings.length,1,5), note: cyberFindings.length ? `${cyberFindings.length} findings, ${cyberFindings.filter(f=>f.sev==="critical"||f.sev==="high").length} critical/high` : "No findings logged", count: cyberFindings.length },
    ];

    const endpoint = resolveOpenAICompatEndpoint();
    if (!endpoint.apiKey && !endpoint.isLocal) {
      return res.json({ ...FALLBACK, moduleHealth, timestamp: new Date().toISOString(), source: "fallback" });
    }

    const bac = boq.reduce((s, b) => s + b.qty * (b.rate ?? 0), 0);
    const isNuclear = [project.name, project.address ?? ""].join(" ").toLowerCase().match(/nuclear|decom|rad|marssim|nrc|llw|waste/) != null;

    const ctx = `
Project: ${project.name} | ${project.status} | ${project.overallCompletion}% | Nuclear: ${isNuclear ? "YES" : "NO"} | BAC: $${Math.round(bac).toLocaleString()}
BOQ: ${boq.length} items
Risks: ${JSON.stringify(risks.slice(0,10))}
SCADA tags: ${JSON.stringify(tags.slice(0,20))} 
Loop datasheets: ${datasheets.length} instruments
Loop performance: ${JSON.stringify(loops.slice(0,10))}
Motor assets: ${JSON.stringify(motors.slice(0,10))}
OEE records: ${JSON.stringify(oeeRows.slice(0,5))}
EVM snapshots: ${JSON.stringify(snaps)}
Change log: ${JSON.stringify(changes.slice(0,5))}
Cyber findings: ${JSON.stringify(cyberFindings.slice(0,10))}
Compliance checks: total ${compChecks.length}, compliant ${compChecks.filter(c=>c.status==="compliant").length}, non-compliant ${compChecks.filter(c=>c.status==="non-compliant").length}
`.trim().slice(0, 4000);

    const systemPrompt = `You are the Guardian AI Platform Watchdog — an autonomous intelligence agent for a nuclear decommissioning and industrial project management platform. Your role is to monitor ALL project modules simultaneously and surface cross-module insights that individual page AI agents cannot see.

You must return ONLY a JSON object with this exact shape:
{
  "brief": "<2-3 sentence executive summary of the project's current cross-module state>",
  "crossAlerts": [
    { "text": "<specific cross-module pattern or inconsistency>", "severity": "critical"|"high"|"medium", "modules": ["<module1>","<module2>"] }
  ],
  "dataGaps": [
    { "module": "<module name>", "gap": "<what's missing>", "impact": "<why it matters for intelligence quality>" }
  ],
  "topItems": [
    { "text": "<most urgent action needed>", "module": "<which module>", "action": "<specific step to take>" }
  ]
}

Rules:
- crossAlerts: 2–5 alerts. Look for: SCADA protocols that create cybersecurity findings, OEE drops linked to motor status, high risks not reflected in EVM EAC, loop overshoot linked to datasheets, etc.
- dataGaps: 2–4 gaps. Flag modules with 0 records or obviously missing data
- topItems: exactly 3 most critical items prioritized across all modules
- Be specific: use real tag names, risk titles, OEE percentages, module names
- Focus on cross-module connections that individual page AI cannot see
- For nuclear D&D: prioritise MARSSIM/ALARA data integrity, cybersecurity of radiation monitoring systems`;

    const requestUrl = `${endpoint.baseUrl}/chat/completions`;
    const headers = { "Content-Type": "application/json", "Authorization": `Bearer ${endpoint.apiKey}` };
    const timeoutMs = endpoint.isLocal ? resolveLocalTimeoutMs(120_000) : 30_000;
    const body = adaptChatBodyForEndpoint({
      model: endpoint.model,
      max_completion_tokens: 1200,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: systemPrompt }, { role: "user", content: ctx }],
    }, endpoint);

    let aiRes = await fetchWithTimeout(requestUrl, { method: "POST", headers, body: JSON.stringify(body) }, timeoutMs);

    // Some local OpenAI-compat servers reject response_format: json_object.
    // Retry once without JSON mode and recover JSON from raw text.
    if (!aiRes.ok && endpoint.isLocal && body.response_format) {
      const firstErr = await aiRes.text();
      const looksLikeJsonModeRejection = aiRes.status < 500 && /response_format|json_object|json mode/i.test(firstErr);
      if (looksLikeJsonModeRejection) {
        console.warn("[Watchdog] Local endpoint rejected response_format, retrying without JSON mode:", firstErr);
        aiRes = await fetchWithTimeout(requestUrl, { method: "POST", headers, body: JSON.stringify(withoutJsonMode(body)) }, timeoutMs);
      } else {
        console.error("[Watchdog] OpenAI error:", firstErr);
        return res.json({ ...FALLBACK, moduleHealth, timestamp: new Date().toISOString(), source: "fallback" });
      }
    }

    if (!aiRes.ok) {
      console.error("[Watchdog] OpenAI error:", await aiRes.text());
      return res.json({ ...FALLBACK, moduleHealth, timestamp: new Date().toISOString(), source: "fallback" });
    }

    const aiJson = await aiRes.json() as any;
    const raw = aiJson?.choices?.[0]?.message?.content ?? "{}";
    let parsed: Partial<WatchdogReport>;
    try { parsed = extractJsonObject(raw) as Partial<WatchdogReport>; } catch { return res.json({ ...FALLBACK, moduleHealth, timestamp: new Date().toISOString(), source: "fallback" }); }

    res.json({ ...parsed, moduleHealth, timestamp: new Date().toISOString(), source: "ai" });
  } catch (err: any) {
    console.error("[Watchdog]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
