/**
 * CyberDoc — Cybersecurity Document Audit Pipeline
 *
 * V3 → V2:  guardian-qs upload  →  local AI analysis  →  Nucleus chain seal
 *                                →  Nucleus codec compression  →  gpcybersecurity.com relay
 *
 * Routes:
 *   POST /cyberdoc/submit        — submit document text for cybersecurity analysis
 *   GET  /cyberdoc/list          — list all submitted documents (newest first)
 *   GET  /cyberdoc/:docId        — retrieve a specific document + analysis
 *   POST /cyberdoc/push-gpcyber  — seal pending queue and push to gpcybersecurity.com
 */

import { Router, type Request, type Response } from "express";
import * as crypto from "node:crypto";
import * as fs     from "node:fs";
import * as os     from "node:os";
import * as path   from "node:path";
import { fetchWithTimeout } from "../lib/aiUtils.js";
import { buildCyberPostureDocument, type CyberPostureDocument } from "./cyberdoc-control-map.js";
import { processOTComplyDocument, type OTComplyIntelligenceOutput } from "./otcomply-intelligence.js";
import {
  buildCyberDocPortfolioProof,
  projectCyberDocRelayMetadata,
  type CyberDocPortfolioProofPackage,
} from "./cyberdoc-portfolio-proof.js";

const router = Router();

// ── Storage ───────────────────────────────────────────────────────────────────

const STATE_DIR  = path.join(os.homedir(), ".local", "state", "cyberdoc");
const STORE_PATH = path.join(STATE_DIR, "store.json");
const QUEUE_PATH = path.join(STATE_DIR, "push-queue.json");
const LOG_PATH   = path.join(STATE_DIR, "push-log.json");

fs.mkdirSync(STATE_DIR, { recursive: true });

function readJson<T>(p: string): T | null {
  try { return JSON.parse(fs.readFileSync(p, "utf8")) as T; } catch { return null; }
}
function writeJson(p: string, v: unknown): void {
  fs.writeFileSync(p, JSON.stringify(v, null, 2));
}

interface CyberDocRecord {
  docId:        string;
  docName:      string;
  docType:      string;
  fingerprint:  string;
  submitterId:  string | null;
  submittedAt:  string;
  textLength:   number;
  analysis:     CyberAnalysis | null;
  postureDocument: CyberPostureDocument | null;
  analysisMs:   number | null;
  chainTag:     string;
  prevTag:      string | null;
  chainHmac:    string;
  compressedPayload: string;
  pushedAt:     string | null;
  pushStatus:   "pending" | "pushed" | "error";
  intelligence: OTComplyIntelligenceOutput | null;
  intelligenceStatus: "complete" | "unavailable";
  intelligenceError: string | null;
  proofPackage: CyberDocPortfolioProofPackage | null;
}

interface CyberAnalysis {
  docTypeDetected:   string;
  aiGeneratedFlag:   boolean;
  aiConfidence:      number;
  riskScore:         number;
  threatClassification: string[];
  complianceGaps:    string[];
  keyFindings:       string[];
  recommendations:   string[];
  summary:           string;
}

type DocStore = Record<string, CyberDocRecord>;

function readStore(): DocStore { return readJson<DocStore>(STORE_PATH) ?? {}; }
function saveStore(s: DocStore): void { writeJson(STORE_PATH, s); }

function sha256hex(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}
function hmacHex(key: string, msg: string): string {
  return crypto.createHmac("sha384", key).update(msg).digest("hex");
}

// Nucleus codec-style chain: compress key findings into a hash chain
function compressPayload(analysis: CyberAnalysis | null, fingerprint: string): string {
  if (!analysis) return sha256hex(`empty:${fingerprint}`);
  const spine = [
    `risk=${analysis.riskScore}`,
    ...analysis.keyFindings.slice(0, 5).map((f, i) => `f${i}=${sha256hex(f).slice(0, 8)}`),
    ...analysis.threatClassification.slice(0, 3).map(t => `th=${sha256hex(t).slice(0, 6)}`),
  ].join("|");
  return sha256hex(spine);
}

// Chain tag for governance receipt
function mintChainTag(docId: string, fingerprint: string, compressedPayload: string, prevTag: string | null): { tag: string; hmac: string } {
  const ts  = new Date().toISOString();
  const key = sha256hex(`${os.hostname()}:cyberdoc:${ts}`);
  const payload = JSON.stringify({ docId, fingerprint, compressedPayload, prevTag, ts });
  const hmac = hmacHex(key, payload);
  const tag  = sha256hex(`${fingerprint}:${compressedPayload}:${prevTag ?? "genesis"}:${hmac.slice(0, 16)}`).slice(0, 32);
  return { tag, hmac };
}

function getLatestTag(): string | null {
  const store = readStore();
  const entries = Object.values(store).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  return entries[0]?.chainTag ?? null;
}

// ── AI Analysis ───────────────────────────────────────────────────────────────

const _isLocal  = (process.env.AI_PROVIDER_DEFAULT ?? "openai").trim().toLowerCase() === "local";
const AI_BASE  = _isLocal
  ? (process.env.LOCAL_AI_BASE_URL ?? process.env.AI_LOCAL_BASE_URL ?? "http://localhost:11434/v1").replace(/\/$/, "")
  : (process.env.AI_INTEGRATIONS_OPENAI_BASE_URL ?? "http://localhost:11434/v1").replace(/\/$/, "");
const AI_KEY   = _isLocal ? "none" : (process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? "none");
const AI_MODEL = process.env.AI_CYBERDOC_MODEL ?? (_isLocal ? "llama3.2:3b" : "gemini-2.5-flash");

const SYSTEM_PROMPT = `You are a cybersecurity document analyst specializing in ICS/OT, nuclear, and critical infrastructure cybersecurity compliance.

Analyze the submitted document and return ONLY valid JSON — no markdown fences, no commentary:
{
  "docTypeDetected": "<Policy|Assessment|Audit Report|Incident Report|Procedure|Risk Register|Other>",
  "aiGeneratedFlag": <true|false>,
  "aiConfidence": <0-100, certainty the document is AI-generated>,
  "riskScore": <0-100, overall cybersecurity risk score, 100=highest risk>,
  "threatClassification": ["<threat category 1>", "<threat category 2>"],
  "complianceGaps": ["<gap vs IEC 62443 / NIST 800-82 / 10 CFR 73.54 / NEI 08-09>"],
  "keyFindings": ["<finding 1>", "<finding 2>", "<finding 3>"],
  "recommendations": ["<action 1>", "<action 2>"],
  "summary": "<one paragraph executive summary>"
}

Be precise. Cite specific standard clauses where applicable. Flag AI-generated content with high confidence if you detect it.`;

async function analyzeDocument(docText: string, docName: string): Promise<{ analysis: CyberAnalysis; ms: number }> {
  const t0 = Date.now();
  try {
    const r = await fetchWithTimeout(`${AI_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type":  "application/json",
        "Authorization": `Bearer ${AI_KEY}`,
      },
      body: JSON.stringify({
        model: AI_MODEL,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user",   content: `Document name: ${docName}\n\n${docText.slice(0, 6000)}` },
        ],
        temperature: 0.1,
        max_tokens: 900,
      }),
    }, 55_000);

    if (!r.ok) throw new Error(`AI HTTP ${r.status}`);
    const data = await r.json() as { choices?: { message: { content: string } }[] };
    const raw  = data.choices?.[0]?.message?.content ?? "{}";
    const m    = raw.match(/\{[\s\S]*\}/);
    if (!m) throw new Error("non-JSON AI response");
    const p = JSON.parse(m[0]) as Partial<CyberAnalysis>;

    return {
      ms: Date.now() - t0,
      analysis: {
        docTypeDetected:      p.docTypeDetected ?? "Unknown",
        aiGeneratedFlag:      Boolean(p.aiGeneratedFlag),
        aiConfidence:         Math.min(100, Math.max(0, Number(p.aiConfidence ?? 50))),
        riskScore:            Math.min(100, Math.max(0, Number(p.riskScore ?? 50))),
        threatClassification: Array.isArray(p.threatClassification) ? p.threatClassification.slice(0, 5) : [],
        complianceGaps:       Array.isArray(p.complianceGaps) ? p.complianceGaps.slice(0, 6) : [],
        keyFindings:          Array.isArray(p.keyFindings) ? p.keyFindings.slice(0, 5) : [],
        recommendations:      Array.isArray(p.recommendations) ? p.recommendations.slice(0, 4) : [],
        summary:              p.summary ?? "Analysis complete.",
      },
    };
  } catch {
    // Structural fallback when AI is unavailable
    const hasPolicy   = /policy|procedure|standard/i.test(docText);
    const hasAudit    = /audit|finding|non-?conforman/i.test(docText);
    const hasIncident = /incident|breach|compromise|attack/i.test(docText);
    const aiSigns     = /as an ai|language model|i cannot|openai|gpt|claude|gemini/i.test(docText);
    return {
      ms: Date.now() - t0,
      analysis: {
        docTypeDetected:      hasAudit ? "Audit Report" : hasIncident ? "Incident Report" : hasPolicy ? "Policy" : "Other",
        aiGeneratedFlag:      aiSigns,
        aiConfidence:         aiSigns ? 72 : 15,
        riskScore:            hasIncident ? 75 : hasAudit ? 55 : 40,
        threatClassification: ["ICS/OT Exposure", "Supply Chain Risk"],
        complianceGaps:       ["AI analysis unavailable — manual review required"],
        keyFindings:          ["Structural heuristic used (AI model offline)"],
        recommendations:      ["Submit when AI model is available for full analysis"],
        summary:              "Heuristic fallback analysis — AI model was unavailable during submission.",
      },
    };
  }
}

// ── POST /cyberdoc/submit ─────────────────────────────────────────────────────

router.post("/cyberdoc/submit", async (req: Request, res: Response) => {
  const { text, docName, docType, submitterId } =
    req.body as { text?: string; docName?: string; docType?: string; submitterId?: string };

  if (!text || text.trim().length < 30) {
    res.status(400).json({ ok: false, error: "document_too_short", message: "At least 30 characters required" });
    return;
  }

  const docId       = `cdoc-${crypto.randomBytes(6).toString("hex")}`;
  const name        = (docName ?? "untitled").slice(0, 120);
  const type        = (docType ?? "Unknown").slice(0, 60);
  const fingerprint = sha256hex(text.trim());
  const submittedAt = new Date().toISOString();
  const store = readStore();
  const existing = Object.values(store).find(record =>
    record.fingerprint === fingerprint &&
    record.docName === name &&
    record.submitterId === (submitterId ?? null)
  );
  if (existing?.intelligence && existing.proofPackage) {
    res.json(toSubmitResponse(existing, true));
    return;
  }
  if (existing?.postureDocument) {
    try {
      const intelligence = await processOTComplyDocument({
        docText: text.trim(),
        docName: existing.docName,
        sourceId: existing.docId,
      });
      existing.intelligence = intelligence;
      existing.intelligenceStatus = "complete";
      existing.intelligenceError = null;
      existing.proofPackage = buildCyberDocPortfolioProof({
        docId: existing.docId,
        docName: existing.docName,
        fingerprint: existing.fingerprint,
        submittedAt: existing.submittedAt,
        chainTag: existing.chainTag,
        postureDocument: existing.postureDocument,
        intelligence,
      });
      store[existing.docId] = existing;
      saveStore(store);
      res.json(toSubmitResponse(existing, true));
      return;
    } catch (error) {
      existing.intelligenceStatus = "unavailable";
      existing.intelligenceError = error instanceof Error ? error.message : String(error);
      existing.proofPackage = buildCyberDocPortfolioProof({
        docId: existing.docId,
        docName: existing.docName,
        fingerprint: existing.fingerprint,
        submittedAt: existing.submittedAt,
        chainTag: existing.chainTag,
        postureDocument: existing.postureDocument,
        intelligence: null,
        intelligenceError: existing.intelligenceError,
      });
      store[existing.docId] = existing;
      saveStore(store);
      res.json(toSubmitResponse(existing, true));
      return;
    }
  }

  const { analysis, ms } = await analyzeDocument(text.trim(), name);
  const compressed       = compressPayload(analysis, fingerprint);
  const prevTag          = getLatestTag();
  const { tag, hmac }    = mintChainTag(docId, fingerprint, compressed, prevTag);

  const postureDocument = buildCyberPostureDocument({
    docId, docName: name, fingerprint, submittedAt, text: text.trim(),
  });
  let intelligence: OTComplyIntelligenceOutput | null = null;
  let intelligenceError: string | null = null;
  try {
    intelligence = await processOTComplyDocument({
      docText: text.trim(),
      docName: name,
      sourceId: docId,
    });
  } catch (error) {
    intelligenceError = error instanceof Error ? error.message : String(error);
  }
  const proofPackage = buildCyberDocPortfolioProof({
    docId,
    docName: name,
    fingerprint,
    submittedAt,
    chainTag: tag,
    postureDocument,
    intelligence,
    intelligenceError,
  });
  const record: CyberDocRecord = {
    docId, docName: name, docType: type, fingerprint,
    submitterId: submitterId ?? null, submittedAt,
    textLength: text.trim().length,
    analysis, postureDocument, analysisMs: ms,
    chainTag: tag, prevTag, chainHmac: hmac,
    compressedPayload: compressed,
    pushedAt: null, pushStatus: "pending",
    intelligence,
    intelligenceStatus: intelligence ? "complete" : "unavailable",
    intelligenceError,
    proofPackage,
  };

  store[docId] = record;
  saveStore(store);

  res.json(toSubmitResponse(record, false));
});

function toSubmitResponse(record: CyberDocRecord, reused: boolean) {
  return {
    ok: true,
    reused,
    docId: record.docId,
    fingerprint: record.fingerprint,
    chainTag: record.chainTag,
    prevTag: record.prevTag,
    chainHmac: record.chainHmac,
    submittedAt: record.submittedAt,
    analysisMs: record.analysisMs,
    analysis: record.analysis,
    postureDocument: record.postureDocument,
    intelligence: record.intelligence ?? null,
    intelligenceStatus: record.intelligenceStatus ?? "unavailable",
    intelligenceError: record.intelligenceError ?? null,
    proofPackage: record.proofPackage ?? null,
    receipt: {
      type: "CDOC-CR",
      docId: record.docId,
      fingerprint: record.fingerprint,
      compressedPayload: record.compressedPayload,
      chainTag: record.chainTag,
      prevTag: record.prevTag,
      chainHmac: record.chainHmac,
      submittedAt: record.submittedAt,
      node: os.hostname(),
    },
  };
}

// ── GET /cyberdoc/list ────────────────────────────────────────────────────────

router.get("/cyberdoc/list", (_req: Request, res: Response) => {
  const store = readStore();
  const docs  = Object.values(store)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
    .map(d => ({
      docId:        d.docId,
      docName:      d.docName,
      docType:      d.docType,
      fingerprint:  d.fingerprint,
      submittedAt:  d.submittedAt,
      riskScore:    d.analysis?.riskScore ?? null,
      aiFlag:       d.analysis?.aiGeneratedFlag ?? null,
      mappedControls: d.postureDocument?.coverage.mappedControls ?? 0,
      gapSignals:     d.postureDocument?.coverage.gapsIndicated ?? 0,
      pushStatus:   d.pushStatus,
      chainTag:     d.chainTag,
      intelligenceStatus: d.intelligenceStatus ?? "unavailable",
      packageId: d.proofPackage?.packageId ?? null,
      packageStatus: d.proofPackage?.status ?? null,
    }));
  res.json({ ok: true, count: docs.length, docs });
});

// ── GET /cyberdoc/push-log ────────────────────────────────────────────────────
// NOTE: must be declared BEFORE GET /cyberdoc/:docId so "push-log" is not
// captured by the parameterized route.

router.get("/cyberdoc/push-log", (_req: Request, res: Response) => {
  const log = readJson<unknown[]>(LOG_PATH) ?? [];
  res.json({ ok: true, count: (log as unknown[]).length, receipts: log });
});

router.get("/cyberdoc/:docId/proof-package", (req: Request, res: Response) => {
  const record = readStore()[req.params.docId as string];
  if (!record) { res.status(404).json({ ok: false, error: "not_found" }); return; }
  if (!record.proofPackage) { res.status(409).json({ ok: false, error: "package_unavailable" }); return; }
  if (req.query.download === "1") {
    res.setHeader("Content-Disposition", `attachment; filename="${record.proofPackage.packageId}.json"`);
  }
  res.json(record.proofPackage);
});

// ── GET /cyberdoc/:docId ──────────────────────────────────────────────────────

router.get("/cyberdoc/:docId", (req: Request, res: Response) => {
  const store = readStore();
  const rec   = store[req.params.docId as string];
  if (!rec) { res.status(404).json({ ok: false, error: "not_found" }); return; }
  res.json({ ok: true, ...rec });
});

// ── POST /cyberdoc/push-gpcyber ───────────────────────────────────────────────

router.post("/cyberdoc/push-gpcyber", async (req: Request, res: Response) => {
  const relayId  = process.env.GP_RELAY_ID      ?? null;
  const relayKey = process.env.GP_RELAY_API_KEY  ?? null;
  const GP_BASE  = (process.env.GP_RELAY_BASE_URL ?? "https://gpcybersecurity.com").replace(/\/$/, "");

  // Accept optional selective docIds — if omitted, push all pending
  const { docIds } = req.body as { docIds?: string[] };

  const store   = readStore();
  const pending = Object.values(store).filter(d => {
    if (docIds && docIds.length > 0) {
      return docIds.includes(d.docId) && d.pushStatus === "pending";
    }
    return d.pushStatus === "pending";
  });

  if (pending.length === 0) {
    res.json({ ok: true, message: "Nothing pending", pushed: 0 }); return;
  }

  const pushId = `push-${crypto.randomUUID()}`;
  const ts     = new Date().toISOString();

  // Build sealed bundle — Nucleus codec compressed payloads, chain tags, no raw text
  const bundlePayload = pending.map(d => projectCyberDocRelayMetadata({
    ...d,
    intelligence: d.intelligence ?? null,
    proofPackage: d.proofPackage ?? null,
  }));

  const sealInput = JSON.stringify({ pushId, ts, node: os.hostname(), count: pending.length, docs: bundlePayload });
  const sealKey   = sha256hex(`${os.hostname()}:cyberdoc-push:${ts}`);
  const sealHmac  = hmacHex(sealKey, sealInput);

  const bundle = {
    type: "cyberdoc-bundle-v1", pushId, ts,
    node: os.hostname(), relay_id: relayId,
    sealHmac, count: pending.length, docs: bundlePayload,
  };

  try {
    const headers: Record<string, string> = {
      "Content-Type":       "application/json",
      "X-SpiderClaw-Node":  os.hostname(),
      "X-Seal-HMAC":        sealHmac,
      "X-Bundle-Type":      "cyberdoc-v1",
    };
    if (relayId)  headers["X-Relay-ID"]  = relayId;
    if (relayKey) headers["X-Relay-Key"] = relayKey;

    const r = await fetchWithTimeout(
      `${GP_BASE}/local-agent/api/relay/cyberdoc`,
      { method: "POST", headers, body: JSON.stringify(bundle) },
      15_000,
    );

    const now = new Date().toISOString();
    const updated = readStore();
    for (const d of pending) {
      if (updated[d.docId]) {
        updated[d.docId].pushedAt    = now;
        updated[d.docId].pushStatus  = r.ok ? "pushed" : "error";
      }
    }
    saveStore(updated);

    // Build CRTA-style receipt hash for the delivery
    const receiptPayload = JSON.stringify({
      pushId, ts, node: os.hostname(), dest: GP_BASE,
      count: pending.length, sealHmac,
      docIds: pending.map(d => d.docId),
    });
    const receiptHash = sha256hex(receiptPayload);

    // Append to push log
    const log = readJson<unknown[]>(LOG_PATH) ?? [];
    (log as unknown[]).unshift({
      pushId,
      ts,
      count: pending.length,
      sealHmac,
      receiptHash,
      dest: "gpcybersecurity.com",
      relayId: relayId ?? null,
      docIds: pending.map(d => d.docId),
      docNames: pending.map(d => d.docName),
      status: r.ok ? "ok" : "error",
      httpStatus: r.status,
    });
    writeJson(LOG_PATH, (log as unknown[]).slice(0, 100));

    res.status(r.ok ? 200 : 502).json({
      ok: r.ok, pushId, ts, pushed: pending.length, sealHmac,
      dest: "gpcybersecurity.com",
      message: r.ok
        ? `${pending.length} sealed document(s) delivered to gpcybersecurity.com`
        : `gpcybersecurity.com returned HTTP ${r.status}`,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    res.status(503).json({ ok: false, pushId, ts, pushed: 0, error: msg, dest: "gpcybersecurity.com" });
  }
});

export default router;
