/**
 * POST /api/projects/:projectId/triad
 *
 * The Kojie Triad Intelligence Engine.
 *
 * Three intelligence sources watch each other's backs simultaneously:
 *   Source A — Document Intelligence: site briefs, parsed specs, NRC filings, P&ID data
 *   Source B — Photo Intelligence:   AI agent focus-group analysis of site photos
 *   Source C — Live Project Data:    All 9 pro-tool modules in real time
 *
 * The compound insight only emerges when all three talk. This endpoint finds:
 *   - Contradictions between what documents say vs. what photos show vs. what data reveals
 *   - Hidden risks that individually look fine but collectively spell trouble
 *   - Confirmations (when all three agree, that's evidence — not coincidence)
 *   - Data gaps that weaken the triad (modules the team hasn't populated yet)
 *   - A "Triad Score" — how well aligned the three sources are (100 = perfect harmony)
 *
 * Pro users only. Cached 15 minutes per project.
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
  projectsTable, siteBriefTable, photosTable,
  boqItemsTable, riskRegisterTable, loopDatasheetTable, tagRegisterTable,
  loopPerformanceTable, motorAssetTable, oeeRecordTable, evmSnapshotsTable,
  changeLogTable, cyberFindingTable, complianceCheckTable, knowledgeBankTable,
} from "@workspace/db/schema";
import { eq, desc, and, isNotNull, ne } from "drizzle-orm";

const router = Router();

// ── Response types ──────────────────────────────────────────────────────────
interface TriadSource {
  id:       "document" | "photo" | "module";
  label:    string;
}

interface TriadFinding {
  id:       string;
  title:    string;
  insight:  string;
  action:   string;
  severity: "critical" | "high" | "medium" | "info";
  sources:  TriadSource[];
  tags:     string[];
}

interface TriadReport {
  trilogyScore:    number;
  scoreSummary:    string;
  opening:         string;
  findings:        TriadFinding[];
  sourcesActive:   { documents: number; photos: number; modules: number };
  timestamp:       string;
}

// ── In-memory cache (15 min) ─────────────────────────────────────────────────
const cache = new Map<string, { data: TriadReport; expiresAt: number }>();

// ── Fallback ─────────────────────────────────────────────────────────────────
function fallback(docsN: number, photosN: number): TriadReport {
  return {
    trilogyScore:  0,
    scoreSummary: "Add an AI key to unlock live Triad synthesis.",
    opening:      "The Triad engine is ready — connect an AI integration to see your documents, photos, and project data talk to each other.",
    findings: [
      {
        id:       "TF-DEMO-1",
        title:    "Document ↔ Module cross-check: site brief isotope list vs. risk register",
        insight:  "Once your site brief isotopes are loaded and your risk register is populated, the Triad will flag any isotopes in your survey plan that have no corresponding risk treatment — a gap that NRC reviewers catch immediately.",
        action:   "Upload your site brief and populate the Risk Register to enable this analysis.",
        severity: "info",
        sources:  [{ id: "document", label: "Site Brief" }, { id: "module", label: "Risk Register" }],
        tags:     ["NRC", "Radiological Survey", "MARSSIM"],
      },
    ],
    sourcesActive: { documents: docsN, photos: photosN, modules: 9 },
    timestamp:     new Date().toISOString(),
  };
}

// ── Build the Triad synthesis prompt ─────────────────────────────────────────
function buildTriadPrompt(
  project:      any,
  siteBrief:    any | null,
  photos:       any[],
  boq:          any[],
  risks:        any[],
  tags:         any[],
  sheets:       any[],
  loops:        any[],
  motors:       any[],
  oee:          any[],
  evm:          any[],
  changes:      any[],
  cyber:        any[],
  compliance:   any[],
  kbEntries:    any[],
): string {
  const lines: string[] = [];

  lines.push("You are Kojie's Triad Intelligence Engine — the most powerful feature in the Guardian QS platform.");
  lines.push("");
  lines.push("You cross-correlate THREE living intelligence sources to find compound insights that no single module can see alone:");
  lines.push("  SOURCE A — Document Intelligence (what the specs, NRC filings, and site briefs say SHOULD be true)");
  lines.push("  SOURCE B — Photo Intelligence   (what the AI photo agents SEE IS actually true on site)");
  lines.push("  SOURCE C — Live Project Data    (what the 9 pro-tool modules REVEAL about the gap between the two)");
  lines.push("");
  lines.push("Your output is a JSON object with this EXACT schema:");
  lines.push('{');
  lines.push('  "trilogyScore": <integer 0-100>,');
  lines.push('  "scoreSummary": "<one sentence explaining what the score means for THIS project>",');
  lines.push('  "opening": "<2 sentences in first-person Kojie voice — what the triad found most significant>",');
  lines.push('  "findings": [');
  lines.push('    {');
  lines.push('      "id": "TF-001",');
  lines.push('      "title": "<specific, scannable heading — name the instruments/items/people involved>",');
  lines.push('      "insight": "<3-5 sentences of expert cross-correlation reasoning — cite the actual data points from each source>",');
  lines.push('      "action": "<concrete, specific action the PM or engineer should take TODAY>",');
  lines.push('      "severity": "critical|high|medium|info",');
  lines.push('      "sources": [{"id":"document","label":"<which doc>"},{"id":"photo","label":"<which photo set>"},{"id":"module","label":"<which module>"}],');
  lines.push('      "tags": ["<3-5 domain tags>"]');
  lines.push('    }');
  lines.push('  ]');
  lines.push('}');
  lines.push("");
  lines.push("TRIAD SCORE GUIDE:");
  lines.push("  90-100 = All three sources are aligned and complete. Document specs match what photos show and what module data confirms.");
  lines.push("  70-89  = Good alignment with minor gaps. One source has some missing data or a few contradictions.");
  lines.push("  50-69  = Mixed alignment. Meaningful contradictions or gaps between sources. Team should act.");
  lines.push("  30-49  = Poor alignment. Sources are telling different stories. Risk of NRC non-conformance.");
  lines.push("  0-29   = Critical misalignment. Data integrity is at risk. Immediate attention required.");
  lines.push("");
  lines.push("RULES:");
  lines.push("- Generate 3-5 findings");
  lines.push("- EVERY finding must cite specific data points from at least TWO different sources (document, photo, OR module)");
  lines.push("- Speak in first-person Kojie voice: expert, direct, warm — like a trusted senior engineer");
  lines.push("- If a source has sparse data, flag the gap as a finding (title it 'Data Gap: [Source]') and explain why it matters");
  lines.push("- Never be generic. Every insight must reference actual numbers, tag names, isotopes, or document sections from the data below");
  lines.push("");
  lines.push("═══ PROJECT ═══");
  lines.push(`Name: ${project.name}`);
  lines.push(`Address: ${project.address || "Not set"}`);
  lines.push(`Completion: ${project.overallCompletion}%`);
  lines.push(`Status: ${project.status}`);
  lines.push("");

  lines.push("═══ SOURCE A: DOCUMENT INTELLIGENCE ═══");
  if (siteBrief) {
    lines.push(`Facility: ${siteBrief.facilityName || "—"}`);
    lines.push(`License: ${siteBrief.licenseNumber || "—"}`);
    lines.push(`Isotopes in scope: ${(siteBrief.isotopes as string[] || []).join(", ") || "None recorded"}`);
    lines.push(`DCGL values: ${JSON.stringify(siteBrief.dcglValues || {})}`);
    lines.push(`Hot rooms: ${(siteBrief.hotRooms as string[] || []).join(", ") || "None recorded"}`);
    lines.push(`Facility: ${siteBrief.sqft ? siteBrief.sqft + " sqft" : "—"}, ${siteBrief.floors || "—"} floors`);
    lines.push(`Phase: ${siteBrief.phase || "—"}, DSAR status: ${siteBrief.dsarStatus || "—"}`);
    lines.push(`Document sources: ${(siteBrief.documentSources as string[] || []).join("; ") || "None"}`);
    if (siteBrief.answers && Object.keys(siteBrief.answers).length > 0) {
      lines.push("Parsed Q&A from documents:");
      const answers = siteBrief.answers as Record<string, { answer: string; source: string }>;
      Object.entries(answers).slice(0, 10).forEach(([q, v]) => {
        lines.push(`  [${v.source}] ${q}: ${v.answer}`);
      });
    }
  } else {
    lines.push("No site brief or parsed documents loaded. This is a significant data gap — document intelligence is blind.");
  }

  if (kbEntries.length > 0) {
    lines.push(`Knowledge Bank (${kbEntries.length} uploaded document${kbEntries.length > 1 ? "s" : ""} parsed and indexed):`);
    kbEntries.forEach((e: any) => {
      const snippet = (e.extractedText ?? "").slice(0, 600);
      const findings = Array.isArray(e.keyFindings) ? (e.keyFindings as string[]).slice(0, 3).join("; ") : "";
      lines.push(`  [${(e.category ?? "document").toUpperCase()}] "${e.title ?? "Unnamed"}": ${snippet}${findings ? ` | Key findings: ${findings}` : ""}`);
    });
  } else {
    lines.push("Knowledge Bank: No documents uploaded yet — upload MARSSIM surveys, DSAR filings, or P&ID specs to strengthen Source A.");
  }
  lines.push("");

  lines.push("═══ SOURCE B: PHOTO INTELLIGENCE ═══");
  const analyzedPhotos = photos.filter(p => p.analysisStatus === "complete" && p.analysisResults);
  if (analyzedPhotos.length > 0) {
    lines.push(`${analyzedPhotos.length} photos analyzed by AI agent focus group:`);
    analyzedPhotos.slice(0, 8).forEach((p: any, i: number) => {
      const result = p.analysisResults as any;
      lines.push(`  Photo ${i+1}: ${p.building || "Unknown area"} — ${p.photoCategory || "standard"}`);
      if (result?.consensus || result?.items) {
        lines.push(`    Agents found: ${JSON.stringify(result.consensus || result.items || result).slice(0, 200)}`);
      }
    });
  } else if (photos.length > 0) {
    lines.push(`${photos.length} photos uploaded but analysis is pending or not complete.`);
    lines.push("Photo intelligence is not yet available — this weakens the triad.");
  } else {
    lines.push("No photos uploaded. Photo intelligence source is empty.");
    lines.push("This is a significant triad gap — the AI cannot see what is actually on site.");
  }
  lines.push("");

  lines.push("═══ SOURCE C: LIVE PROJECT DATA (ALL 9 MODULES) ═══");

  lines.push(`BOQ (${boq.length} items):`);
  boq.forEach(b => lines.push(`  ${b.itemCode || "—"}: ${b.description} — ${b.completionPct?.toFixed(0)}% complete (${b.measuredQuantity}/${b.plannedQuantity} ${b.unit}) ${b.trade ? `[${b.trade}]` : ""}`));

  lines.push(`Risks (${risks.length} items):`);
  risks.forEach(r => lines.push(`  [${r.category.toUpperCase()}] P${r.probability}×I${r.impact} ${r.title} — ${r.status}, trend: ${r.trend}`));

  lines.push(`SCADA Tags (${tags.length}):`);
  tags.slice(0, 8).forEach(t => lines.push(`  ${t.tagName}: ${t.description} (${t.protocol}, ${t.unit})`));

  lines.push(`Loop Datasheets (${sheets.length}):`);
  sheets.slice(0, 6).forEach(s => lines.push(`  ${s.instrumentTag}: ${s.instrumentType} ${s.manufacturer} ${s.model} — ${s.location}, ${s.minRange}–${s.maxRange} ${s.units}, fail: ${s.failState}`));

  lines.push(`Loop Performance (${loops.length}):`);
  loops.forEach(l => lines.push(`  ${l.loopTag}: Kp=${l.kp} Ki=${l.ki} Kd=${l.kd}, overshoot=${l.overshootPct?.toFixed(1)}%, settle=${l.settleTimeSec}s, SP=${l.setpoint}→PV=${l.processVar}, status=${l.status}. ${l.notes}`));

  lines.push(`Motors (${motors.length}):`);
  motors.forEach(m => lines.push(`  ${m.assetTag}: ${m.description} ${m.motorHp}HP ${m.voltage} ${m.starterType} — ${m.status}. ${m.notes}`));

  lines.push(`OEE Records (${oee.length} shifts):`);
  oee.slice(-4).forEach(o => lines.push(`  ${o.recordDate} ${o.shift}: A=${o.availabilityPct.toFixed(1)}% P=${o.performancePct.toFixed(1)}% Q=${o.qualityPct.toFixed(1)}% → OEE=${o.oeePct.toFixed(1)}% ${o.notes ? "— NOTE: " + o.notes : ""}`));

  lines.push(`EVM Snapshots (${evm.length} periods):`);
  evm.forEach(e => lines.push(`  ${e.periodLabel}: PV=${e.plannedPct}% EV=${e.earnedPct}% AC=$${(e.actualCost/1000).toFixed(0)}K — ${e.notes}`));

  lines.push(`Change Log (${changes.length}):`);
  changes.forEach(c => lines.push(`  ${c.changeRef}: ${c.title} — ${c.status}, cost ${c.costImpact > 0 ? "+" : ""}$${((c.costImpact || 0)/1000).toFixed(0)}K, schedule ${c.scheduleImpactDays > 0 ? "+" : ""}${c.scheduleImpactDays || 0}d`));

  lines.push(`Cybersecurity Findings (${cyber.length}):`);
  cyber.forEach(c => lines.push(`  ${c.findingRef} [${c.severity.toUpperCase()}]: ${c.title} — ${c.status}`));

  lines.push(`Compliance (${compliance.length} checks):`);
  compliance.forEach(c => lines.push(`  ${c.framework} ${c.controlId}: ${c.status}`));

  return lines.join("\n");
}

// ── Route ────────────────────────────────────────────────────────────────────
router.post("/:projectId/triad", async (req, res) => {
  const { projectId } = req.params;

  // Serve cache
  const cacheKey = `triad:${projectId}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return res.json(cached.data);
  }

  // ── Pull all data sources in parallel ──────────────────────────────────────
  const [
    [project],
    [siteBrief],
    allPhotos,
    boq, risks, tags, sheets, loops, motors,
    oee, evm, changes, cyber, compliance,
    kbEntries,
  ] = await Promise.all([
    db.select().from(projectsTable).where(eq(projectsTable.id, parseInt(projectId))).limit(1),
    db.select().from(siteBriefTable).orderBy(desc(siteBriefTable.updatedAt)).limit(1),
    db.select().from(photosTable).where(eq(photosTable.projectId, parseInt(projectId))).limit(20),
    db.select().from(boqItemsTable).where(eq(boqItemsTable.projectId, parseInt(projectId))),
    db.select().from(riskRegisterTable).where(eq(riskRegisterTable.projectId, parseInt(projectId))),
    db.select().from(tagRegisterTable).where(eq(tagRegisterTable.projectId, parseInt(projectId))),
    db.select().from(loopDatasheetTable).where(eq(loopDatasheetTable.projectId, parseInt(projectId))),
    db.select().from(loopPerformanceTable).where(eq(loopPerformanceTable.projectId, parseInt(projectId))),
    db.select().from(motorAssetTable).where(eq(motorAssetTable.projectId, parseInt(projectId))),
    db.select().from(oeeRecordTable).where(eq(oeeRecordTable.projectId, parseInt(projectId))).orderBy(desc(oeeRecordTable.id)),
    db.select().from(evmSnapshotsTable).where(eq(evmSnapshotsTable.projectId, parseInt(projectId))).orderBy(evmSnapshotsTable.periodDate),
    db.select().from(changeLogTable).where(eq(changeLogTable.projectId, parseInt(projectId))),
    db.select().from(cyberFindingTable).where(eq(cyberFindingTable.projectId, parseInt(projectId))),
    db.select().from(complianceCheckTable).where(eq(complianceCheckTable.projectId, parseInt(projectId))),
    db.select({
      title:         knowledgeBankTable.filename,
      category:      knowledgeBankTable.documentCategory,
      extractedText: knowledgeBankTable.extractedText,
      keyFindings:   knowledgeBankTable.keyFindings,
    }).from(knowledgeBankTable).orderBy(desc(knowledgeBankTable.id)).limit(5),
  ]);

  if (!project) return res.status(404).json({ error: "project_not_found" });

  const docsN   = siteBrief ? 1 : 0;
  const photosN = allPhotos.length;

  // ── Fallback if no AI key ───────────────────────────────────────────────────
  const endpoint = resolveOpenAICompatEndpoint();
  if (!endpoint.apiKey && !endpoint.isLocal) {
    return res.json(fallback(docsN, photosN));
  }

  // ── Build prompt and call AI ───────────────────────────────────────────────
  const prompt = buildTriadPrompt(
    project, siteBrief ?? null, allPhotos,
    boq, risks, tags, sheets, loops, motors,
    oee, evm, changes, cyber, compliance,
    kbEntries,
  );

  try {
    const requestUrl = `${endpoint.baseUrl}/chat/completions`;
    const headers = { "Authorization": `Bearer ${endpoint.apiKey}`, "Content-Type": "application/json" };
    const timeoutMs = endpoint.isLocal ? resolveLocalTimeoutMs(120_000) : 35_000;
    const body = adaptChatBodyForEndpoint({
      model:           endpoint.model,
      response_format: { type: "json_object" },
      max_completion_tokens:      2000,
      messages: [
        { role: "system",  content: prompt },
        { role: "user",    content: "Run the triad synthesis now. Return JSON only." },
      ],
    }, endpoint);

    let aiRes = await fetchWithTimeout(requestUrl, { method: "POST", headers, body: JSON.stringify(body) }, timeoutMs);

    // Some local OpenAI-compat servers reject response_format: json_object.
    // Retry once without JSON mode and recover JSON from raw text.
    if (!aiRes.ok && endpoint.isLocal && body.response_format) {
      const firstErr = await aiRes.text();
      const looksLikeJsonModeRejection = aiRes.status < 500 && /response_format|json_object|json mode/i.test(firstErr);
      if (looksLikeJsonModeRejection) {
        console.warn("[Triad] Local endpoint rejected response_format, retrying without JSON mode:", firstErr);
        aiRes = await fetchWithTimeout(requestUrl, { method: "POST", headers, body: JSON.stringify(withoutJsonMode(body)) }, timeoutMs);
      } else {
        console.error("[Triad] OpenAI error:", firstErr);
        return res.json(fallback(docsN, photosN));
      }
    }

    if (!aiRes.ok) {
      const errText = await aiRes.text();
      console.error("[Triad] OpenAI error:", errText);
      return res.json(fallback(docsN, photosN));
    }

    const aiJson  = await aiRes.json() as any;
    const content = aiJson.choices?.[0]?.message?.content ?? "{}";
    const parsed  = extractJsonObject(content) as TriadReport;

    const report: TriadReport = {
      trilogyScore:  Math.min(100, Math.max(0, parsed.trilogyScore ?? 50)),
      scoreSummary:  parsed.scoreSummary ?? "",
      opening:       parsed.opening ?? "",
      findings:      (parsed.findings ?? []).slice(0, 6),
      sourcesActive: { documents: docsN, photos: photosN, modules: 9 },
      timestamp:     new Date().toISOString(),
    };

    cache.set(cacheKey, { data: report, expiresAt: Date.now() + 15 * 60 * 1000 });
    res.json(report);
  } catch (err: any) {
    console.error("[Triad] synthesis error:", err?.message);
    res.json(fallback(docsN, photosN));
  }
});

export default router;
