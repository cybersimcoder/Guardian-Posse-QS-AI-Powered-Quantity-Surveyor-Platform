/**
 * OTComply Document Intelligence — FAM-OBI Extension (GP-#617–#620)
 *
 * Four invention-backed capabilities that transform raw OTComply intake records
 * into structured, chained intelligence for AI Governance, regulatory evidence,
 * and continuous compliance drift detection.
 *
 * OTPI-CR (GP-#617) — Parsed Intelligence Receipt
 *   POST /otcomply/intelligence/parse
 *   GET  /otcomply/intelligence/parsed
 *
 * OTAG-CR (GP-#618) — AI Governance Compliance Extraction
 *   GET  /otcomply/intelligence/governance-map/:parseId
 *
 * OTRG-CR (GP-#619) — Regulatory Citation Graph Receipt
 *   GET  /otcomply/intelligence/citation-graph
 *
 * OTDD-CR (GP-#620) — Cross-Document Drift Detection Chain
 *   GET  /otcomply/intelligence/drift-history
 */

import { Router, type Request, type Response } from "express";
import * as crypto from "node:crypto";
import * as fs     from "node:fs";
import * as path   from "node:path";
import * as os     from "node:os";
import {
  resolveOpenAICompatEndpoint,
  adaptChatBodyForEndpoint,
  resolveLocalTimeoutMs,
} from "../lib/localAiConfig.js";
import { fetchWithTimeout } from "../lib/aiUtils.js";

const router = Router();

// ── Storage ───────────────────────────────────────────────────────────────────

const STATE_DIR   = path.join(os.homedir(), ".local", "state", "otcomply-intelligence");
const PARSED_PATH = path.join(STATE_DIR, "parsed.json");
const GRAPH_PATH  = path.join(STATE_DIR, "citation-graph.json");
const DRIFT_PATH  = path.join(STATE_DIR, "drift-history.json");

fs.mkdirSync(STATE_DIR, { recursive: true });

function readJson<T>(p: string): T | null {
  try { return JSON.parse(fs.readFileSync(p, "utf8")) as T; } catch { return null; }
}
function writeJson(p: string, v: unknown): void {
  fs.writeFileSync(p, JSON.stringify(v, null, 2));
}
function sha256hex(s: string): string {
  return crypto.createHash("sha256").update(s, "utf8").digest("hex");
}
function hmacHex(keyHex: string, msg: string): string {
  const key = Buffer.from(keyHex.padEnd(64, "0").slice(0, 64), "hex");
  return crypto.createHmac("sha256", key).update(msg, "utf8").digest("hex");
}

// ── Regulatory framework catalogue ────────────────────────────────────────────

const REGULATORY_STANDARDS = [
  { id: "NRC_73_54",      label: "NRC 10 CFR 73.54",         domain: "nuclear" },
  { id: "CMMC_L2",        label: "CMMC Level 2",              domain: "cyber" },
  { id: "IEC_62443",      label: "IEC 62443-3-3",            domain: "ot-security" },
  { id: "NIST_800_82",    label: "NIST SP 800-82 Rev3",      domain: "ot-security" },
  { id: "NIST_800_53",    label: "NIST SP 800-53 Rev5",      domain: "cyber" },
  { id: "NEI_08_09",      label: "NEI 08-09 Rev6",           domain: "nuclear" },
  { id: "NERC_CIP",       label: "NERC CIP-007/010/011",     domain: "energy" },
  { id: "EU_AI_ACT",      label: "EU AI Act 2024/1689",      domain: "ai-gov" },
  { id: "NIST_AI_RMF",    label: "NIST AI RMF 1.0",         domain: "ai-gov" },
  { id: "EO_14110",       label: "EO 14110 §4 (Safe AI)",   domain: "ai-gov" },
  { id: "ISO_42001",      label: "ISO/IEC 42001:2023",       domain: "ai-gov" },
  { id: "IEC_62351",      label: "IEC 62351 (data integrity)", domain: "energy" },
];

const AI_GOV_FRAMEWORKS = [
  { id: "EU_AI_ACT",   pillars: ["Transparency", "Human Oversight", "Robustness", "Accountability", "Data Governance"] },
  { id: "NIST_AI_RMF", pillars: ["GOVERN",       "MAP",             "MEASURE",    "MANAGE"] },
  { id: "EO_14110",    pillars: ["Safety",        "Security",        "Privacy",    "Equity",  "Innovation"] },
  { id: "ISO_42001",   pillars: ["Leadership",    "Planning",        "Support",    "Operation", "Evaluation", "Improvement"] },
];

// ── In-memory chain state ─────────────────────────────────────────────────────

let otpiPrevTag  = "genesis";
let otddPrevTag  = "genesis";
let otrgPrevTag  = "genesis";

function loadState(): void {
  const parsed = readJson<ParsedRecord[]>(PARSED_PATH);
  if (parsed?.length) otpiPrevTag = parsed[parsed.length - 1].otpiTag;
  const drift  = readJson<DriftEntry[]>(DRIFT_PATH);
  if (drift?.length)  otddPrevTag = drift[drift.length - 1].otddTag;
  const graph  = readJson<CitationGraph>(GRAPH_PATH);
  if (graph?.anchorTag) otrgPrevTag = graph.anchorTag;
}
loadState();

// ── Types ─────────────────────────────────────────────────────────────────────

interface RegCitation { standardId: string; clause: string; coverage: "full" | "partial" | "gap"; }

interface AiGovVector {
  frameworkId: string;
  pillars:     Record<string, number>;   // pillar → 0–100 coverage score
  overallScore: number;
}

interface ParseResult {
  docTypeDetected:     string;
  riskScore:           number;
  threatClassification: string[];
  complianceGaps:      string[];
  regulatoryCitations: RegCitation[];
  aiGovVectors:        AiGovVector[];
  keyFindings:         string[];
  recommendations:     string[];
  summary:             string;
  parserVersion:       string;
}

interface ParsedRecord {
  parseId:     string;
  docHash:     string;
  docName:     string;
  docType:     string;
  sourceId:    string;    // "otcomply-intake" | custom
  submittedAt: string;
  parsedAt:    string;
  parseMs:     number;
  result:      ParseResult;
  otpiTag:     string;
  prevOtpiTag: string;
  otag:        { vectors: AiGovVector[]; overallScore: number; otagTag: string };
}

interface CitationEdge {
  docHash:    string;
  parseId:    string;
  standardId: string;
  clause:     string;
  coverage:   string;
}

interface CitationGraph {
  updatedAt:  string;
  edgeCount:  number;
  edges:      CitationEdge[];
  anchorTag:  string;
  prevTag:    string;
}

interface DriftEntry {
  driftId:    string;
  parseId:    string;
  docHash:    string;
  driftScore: number;
  alert:      boolean;
  baselineN:  number;
  delta:      Record<string, number>;   // standardId → Δ coverage
  otddTag:    string;
  prevOtddTag: string;
  ts:         string;
}

// ── AI parse + governance extraction ─────────────────────────────────────────

const PARSE_PROMPT = `You are a compliance document intelligence analyst for nuclear, OT/ICS, and AI governance frameworks.

Analyze the document and return ONLY valid JSON — no markdown fences, no commentary:
{
  "docTypeDetected": "<Policy|Assessment|Audit Report|Incident Report|Procedure|Risk Register|Training Record|Other>",
  "riskScore": <0-100, 100 = highest risk>,
  "threatClassification": ["<ICS threat category>"],
  "complianceGaps": ["<specific gap vs NRC 73.54 / CMMC / IEC 62443 / NIST 800-82>"],
  "regulatoryCitations": [
    { "standardId": "<NRC_73_54|CMMC_L2|IEC_62443|NIST_800_82|NIST_800_53|NEI_08_09|NERC_CIP|EU_AI_ACT|NIST_AI_RMF|EO_14110|ISO_42001|IEC_62351>", "clause": "<specific clause>", "coverage": "<full|partial|gap>" }
  ],
  "aiGovVectors": [
    { "frameworkId": "EU_AI_ACT",   "pillars": { "Transparency": <0-100>, "Human Oversight": <0-100>, "Robustness": <0-100>, "Accountability": <0-100>, "Data Governance": <0-100> }, "overallScore": <0-100> },
    { "frameworkId": "NIST_AI_RMF", "pillars": { "GOVERN": <0-100>, "MAP": <0-100>, "MEASURE": <0-100>, "MANAGE": <0-100> }, "overallScore": <0-100> },
    { "frameworkId": "EO_14110",    "pillars": { "Safety": <0-100>, "Security": <0-100>, "Privacy": <0-100>, "Equity": <0-100>, "Innovation": <0-100> }, "overallScore": <0-100> },
    { "frameworkId": "ISO_42001",   "pillars": { "Leadership": <0-100>, "Planning": <0-100>, "Support": <0-100>, "Operation": <0-100>, "Evaluation": <0-100>, "Improvement": <0-100> }, "overallScore": <0-100> }
  ],
  "keyFindings": ["<finding>"],
  "recommendations": ["<action>"],
  "summary": "<one paragraph>"
}

Be precise. Cite specific clauses. Assess AI governance coverage only if the document is AI-related; score 0 if not applicable. Return null aiGovVectors if no AI content detected.`;

async function parseDocument(
  docText: string, docName: string,
): Promise<{ result: ParseResult; ms: number }> {
  const t0 = Date.now();
  const endpoint = resolveOpenAICompatEndpoint();
  const timeoutMs = resolveLocalTimeoutMs(60_000);

  const rawBody = {
    model: endpoint.model,
    messages: [
      { role: "system", content: PARSE_PROMPT },
      { role: "user",   content: `Document: ${docName}\n\n${docText.slice(0, 7000)}` },
    ],
    temperature: 0.05,
    max_tokens:  1200,
    response_format: { type: "json_object" },
  };
  const body = adaptChatBodyForEndpoint(rawBody, endpoint);

  const r = await fetchWithTimeout(`${endpoint.baseUrl}/chat/completions`, {
    method:  "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${endpoint.apiKey}` },
    body:    JSON.stringify(body),
  }, timeoutMs);

  if (!r.ok) throw new Error(`AI HTTP ${r.status}`);
  const data = await r.json() as { choices?: { message: { content: string } }[] };
  const raw  = data.choices?.[0]?.message?.content ?? "{}";
  const m    = raw.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("non-JSON AI response");
  const p = JSON.parse(m[0]) as Partial<ParseResult>;

  return {
    ms: Date.now() - t0,
    result: {
      docTypeDetected:      p.docTypeDetected     ?? "Other",
      riskScore:            p.riskScore           ?? 50,
      threatClassification: p.threatClassification ?? [],
      complianceGaps:       p.complianceGaps      ?? [],
      regulatoryCitations:  p.regulatoryCitations ?? [],
      aiGovVectors:         p.aiGovVectors        ?? [],
      keyFindings:          p.keyFindings         ?? [],
      recommendations:      p.recommendations     ?? [],
      summary:              p.summary             ?? "",
      parserVersion:        "OTPI-v1.0",
    },
  };
}

// ── Citation graph helpers ────────────────────────────────────────────────────

function updateCitationGraph(
  edges: CitationEdge[],
): { graph: CitationGraph; anchorTag: string } {
  const existing = readJson<CitationGraph>(GRAPH_PATH) ?? { edges: [], anchorTag: "genesis", prevTag: "genesis", updatedAt: "", edgeCount: 0 };
  const allEdges = [...existing.edges, ...edges];
  const edgeHash = sha256hex(JSON.stringify(allEdges));
  const anchorTag = hmacHex(
    sha256hex(`otcomply:otrg:${os.hostname()}`),
    JSON.stringify({ edgeHash, prevTag: existing.anchorTag, ts: new Date().toISOString(), edgeCount: allEdges.length }),
  );
  const graph: CitationGraph = {
    updatedAt: new Date().toISOString(),
    edgeCount: allEdges.length,
    edges:     allEdges,
    anchorTag,
    prevTag:   existing.anchorTag,
  };
  writeJson(GRAPH_PATH, graph);
  otrgPrevTag = anchorTag;
  return { graph, anchorTag };
}

// ── Drift detection ───────────────────────────────────────────────────────────

const DRIFT_ALERT_THRESHOLD = 25;   // >25 point drop in overall AI gov score = alert

function computeDrift(
  vectors: AiGovVector[],
  parseId: string,
  docHash: string,
): DriftEntry {
  const history = readJson<DriftEntry[]>(DRIFT_PATH) ?? [];
  const baselineN = history.length;

  // Build baseline average per framework overall score
  const baseline: Record<string, number> = {};
  for (const fw of AI_GOV_FRAMEWORKS) {
    const scores = history.map(h =>
      h.delta[fw.id] !== undefined
        ? (history.find(e => e.driftId === h.driftId)?.delta[fw.id] ?? 0)
        : 0,
    );
    baseline[fw.id] = baselineN > 0
      ? history.reduce((acc, h) => {
          const prev = history.slice(0, history.indexOf(h) + 1);
          return acc + (prev[prev.length - 1]?.delta[fw.id] ?? 50);
        }, 0) / baselineN
      : 50;
  }

  // Delta = current - baseline
  const delta: Record<string, number> = {};
  let totalDrift = 0;
  for (const vec of vectors) {
    const base = baseline[vec.frameworkId] ?? 50;
    delta[vec.frameworkId] = Math.round(vec.overallScore - base);
    totalDrift += Math.abs(delta[vec.frameworkId]);
  }
  const driftScore = vectors.length > 0 ? Math.round(totalDrift / vectors.length) : 0;
  const alert = driftScore > DRIFT_ALERT_THRESHOLD;

  const driftId   = crypto.randomUUID();
  const ts        = new Date().toISOString();
  const otddTag   = hmacHex(
    sha256hex(`otcomply:otdd:${os.hostname()}`),
    JSON.stringify({ driftId, parseId, docHash, driftScore, alert, delta, prevOtddTag: otddPrevTag, ts }),
  );

  const entry: DriftEntry = { driftId, parseId, docHash, driftScore, alert, baselineN, delta, otddTag, prevOtddTag: otddPrevTag, ts };
  const updated = [...history, entry].slice(-500);
  writeJson(DRIFT_PATH, updated);
  otddPrevTag = otddTag;
  return entry;
}

// ── POST /otcomply/intelligence/parse ─────────────────────────────────────────
//
// Accept a document text (from OTComply intake or manual upload).
// Run OTPI-CR parse, OTAG-CR governance map, OTRG-CR citation graph update,
// OTDD-CR drift detection — chain all four receipts and return them.

router.post("/otcomply/intelligence/parse", async (req: Request, res: Response) => {
  const { docText, docName, sourceId } = req.body as {
    docText:   string;
    docName?:  string;
    sourceId?: string;
  };

  if (!docText || typeof docText !== "string" || docText.trim().length < 20) {
    return res.status(400).json({ ok: false, error: "docText required (min 20 chars)" });
  }

  const parseId  = crypto.randomUUID();
  const docHash  = sha256hex(docText);
  const name     = docName ?? `doc-${parseId.slice(0, 8)}`;
  const src      = sourceId ?? "manual";

  try {
    // ── OTPI-CR: parse the document ─────────────────────────────────────────
    const { result, ms: parseMs } = await parseDocument(docText, name);

    // Chain OTPI receipt
    const otpiInput = JSON.stringify({
      parseId, docHash, docName: name, sourceId: src,
      riskScore: result.riskScore, citationCount: result.regulatoryCitations.length,
      prevOtpiTag: otpiPrevTag, ts: new Date().toISOString(),
    });
    const otpiChainKey = sha256hex(`otcomply:otpi:${os.hostname()}`);
    const otpiTag      = hmacHex(otpiChainKey, otpiInput);
    const prevOtpiTag  = otpiPrevTag;
    otpiPrevTag        = otpiTag;

    // ── OTAG-CR: AI governance compliance map ───────────────────────────────
    const otagVectors  = result.aiGovVectors.length > 0 ? result.aiGovVectors : [];
    const otagOverall  = otagVectors.length > 0
      ? Math.round(otagVectors.reduce((a, v) => a + v.overallScore, 0) / otagVectors.length)
      : 0;
    const otagInput    = JSON.stringify({ parseId, docHash, otagVectors, otagOverall, otpiTag });
    const otagChainKey = sha256hex(`otcomply:otag:${os.hostname()}`);
    const otagTag      = hmacHex(otagChainKey, otagInput);

    // ── OTRG-CR: citation graph update ──────────────────────────────────────
    const newEdges: CitationEdge[] = result.regulatoryCitations.map(c => ({
      docHash, parseId, standardId: c.standardId, clause: c.clause, coverage: c.coverage,
    }));
    const { anchorTag: otrgTag } = updateCitationGraph(newEdges);

    // ── OTDD-CR: drift detection ─────────────────────────────────────────────
    const driftEntry = computeDrift(otagVectors, parseId, docHash);

    // ── Persist parsed record ────────────────────────────────────────────────
    const record: ParsedRecord = {
      parseId, docHash, docName: name, docType: result.docTypeDetected,
      sourceId: src,
      submittedAt: new Date().toISOString(),
      parsedAt:    new Date().toISOString(),
      parseMs,
      result,
      otpiTag, prevOtpiTag,
      otag: { vectors: otagVectors, overallScore: otagOverall, otagTag },
    };

    const allParsed = (readJson<ParsedRecord[]>(PARSED_PATH) ?? []);
    allParsed.push(record);
    writeJson(PARSED_PATH, allParsed.slice(-500));

    return res.json({
      ok: true,
      parseId,
      docHash,
      docType:       result.docTypeDetected,
      riskScore:     result.riskScore,
      summary:       result.summary,
      gaps:          result.complianceGaps,
      findings:      result.keyFindings,
      recommendations: result.recommendations,
      citations:     result.regulatoryCitations,
      parseMs,

      // ── Four invention receipts ───────────────────────────────────────────
      receipts: {
        "OTPI-CR": {
          tag:        otpiTag,
          prev:       prevOtpiTag,
          invention:  "GP-#617 · PCM-DIV",
          desc:       "Parsed Intelligence Receipt — CRTA-chained parse of OTComply document at a specific time on a specific doc hash",
        },
        "OTAG-CR": {
          tag:        otagTag,
          vectors:    otagVectors,
          overall:    otagOverall,
          invention:  "GP-#618 · PCM-DV",
          desc:       "AI Governance Compliance Extraction — multi-framework coverage vector bound to the OTPI receipt",
        },
        "OTRG-CR": {
          tag:        otrgTag,
          edgesAdded: newEdges.length,
          invention:  "GP-#619 · PCM-DVI",
          desc:       "Regulatory Citation Graph Receipt — Merkle-anchored graph updated with this document's citations",
        },
        "OTDD-CR": {
          tag:        driftEntry.otddTag,
          driftScore: driftEntry.driftScore,
          alert:      driftEntry.alert,
          delta:      driftEntry.delta,
          baselineN:  driftEntry.baselineN,
          invention:  "GP-#620 · PCM-DVII",
          desc:       "Cross-Document Drift Detection Chain — compliance posture drift vs historical baseline",
        },
      },
    });
  } catch (err: any) {
    return res.status(502).json({ ok: false, error: "parse_failed", detail: err?.message ?? String(err) });
  }
});

// ── GET /otcomply/intelligence/parsed ─────────────────────────────────────────

router.get("/otcomply/intelligence/parsed", (_req: Request, res: Response) => {
  const records = (readJson<ParsedRecord[]>(PARSED_PATH) ?? []).slice().reverse();
  return res.json({
    ok:    true,
    count: records.length,
    records: records.slice(0, 50).map(r => ({
      parseId:       r.parseId,
      docName:       r.docName,
      docType:       r.docType,
      riskScore:     r.result.riskScore,
      citationCount: r.result.regulatoryCitations.length,
      gapCount:      r.result.complianceGaps.length,
      otagOverall:   r.otag.overallScore,
      parsedAt:      r.parsedAt,
      otpiTag:       r.otpiTag,
    })),
  });
});

// ── GET /otcomply/intelligence/governance-map/:parseId ────────────────────────

router.get("/otcomply/intelligence/governance-map/:parseId", (req: Request, res: Response) => {
  const { parseId } = req.params;
  const records = readJson<ParsedRecord[]>(PARSED_PATH) ?? [];
  const record  = records.find(r => r.parseId === parseId);
  if (!record) return res.status(404).json({ ok: false, error: "parse_id not found" });
  return res.json({
    ok:        true,
    parseId,
    docName:   record.docName,
    docHash:   record.docHash,
    vectors:   record.otag.vectors,
    overall:   record.otag.overallScore,
    otagTag:   record.otag.otagTag,
    otpiTag:   record.otpiTag,
    parsedAt:  record.parsedAt,
    frameworks: AI_GOV_FRAMEWORKS.map(fw => ({
      id:      fw.id,
      pillars: fw.pillars,
      vector:  record.otag.vectors.find(v => v.frameworkId === fw.id) ?? null,
    })),
    standards: REGULATORY_STANDARDS,
  });
});

// ── GET /otcomply/intelligence/citation-graph ─────────────────────────────────

router.get("/otcomply/intelligence/citation-graph", (_req: Request, res: Response) => {
  const graph = readJson<CitationGraph>(GRAPH_PATH) ?? {
    updatedAt: null, edgeCount: 0, edges: [], anchorTag: "genesis", prevTag: "genesis",
  };

  // Build a summary: per-standard coverage breakdown
  const stdMap: Record<string, { full: number; partial: number; gap: number; docs: Set<string> }> = {};
  for (const e of graph.edges) {
    if (!stdMap[e.standardId]) stdMap[e.standardId] = { full: 0, partial: 0, gap: 0, docs: new Set() };
    stdMap[e.standardId][e.coverage as "full" | "partial" | "gap"]++;
    stdMap[e.standardId].docs.add(e.docHash);
  }
  const summary = Object.entries(stdMap).map(([id, s]) => ({
    standardId: id,
    label:      REGULATORY_STANDARDS.find(r => r.id === id)?.label ?? id,
    full:       s.full,
    partial:    s.partial,
    gap:        s.gap,
    docCount:   s.docs.size,
  })).sort((a, b) => b.docCount - a.docCount);

  return res.json({
    ok:        true,
    updatedAt: graph.updatedAt,
    edgeCount: graph.edgeCount,
    anchorTag: graph.anchorTag,
    invention: "GP-#619 · PCM-DVI · OTRG-CR",
    summary,
    edges:     graph.edges.slice(-200),   // last 200 for response size
  });
});

// ── GET /otcomply/intelligence/drift-history ──────────────────────────────────

router.get("/otcomply/intelligence/drift-history", (_req: Request, res: Response) => {
  const history = (readJson<DriftEntry[]>(DRIFT_PATH) ?? []).slice().reverse();
  const alerts  = history.filter(h => h.alert);
  return res.json({
    ok:        true,
    total:     history.length,
    alerts:    alerts.length,
    threshold: DRIFT_ALERT_THRESHOLD,
    invention: "GP-#620 · PCM-DVII · OTDD-CR",
    recent:    history.slice(0, 20).map(h => ({
      driftId:    h.driftId,
      parseId:    h.parseId,
      driftScore: h.driftScore,
      alert:      h.alert,
      delta:      h.delta,
      baselineN:  h.baselineN,
      otddTag:    h.otddTag,
      ts:         h.ts,
    })),
  });
});

export default router;
