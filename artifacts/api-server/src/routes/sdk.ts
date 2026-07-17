/**
 * Nucleus Codec SDK — Governance Pipeline
 *
 * POST /api/sdk/session/init   → create a governed audit session, return CHAIN_ROOT_CR
 * POST /api/sdk/document/process → AI-governed document audit with PCM receipt chain
 * POST /api/sdk/chain/validate   → verify a receipt chain
 * GET  /api/sdk/health           → liveness
 *
 * PCM chain per document run:
 *   CHAIN_ROOT_CR → DOC-COMP-CR → DOC-SEAL-CR → COMPLIANCE-CR
 *
 * All receipts are HMAC-SHA256 over a session key derived from the server
 * AUDIT_SIGNING_KEY (or a dev-time ephemeral key if absent).
 */

import { Router } from "express";
import crypto from "node:crypto";
import { sanitizeForPrompt } from "../lib/promptSanitizer.js";
import { chatWithFallback } from "../lib/aiClient.js";

const router = Router();

// ── Session key derivation ──────────────────────────────────────────────────
const SERVER_SECRET = process.env.AUDIT_SIGNING_KEY ?? process.env.SESSION_SECRET ?? "dev-sdk-ephemeral-key-not-for-prod";

function deriveSessionKey(sessionId: string): Buffer {
  return crypto.createHmac("sha256", SERVER_SECRET).update(`sdk-session:${sessionId}`).digest();
}

function hmac(key: Buffer, data: string): string {
  return crypto.createHmac("sha256", key).update(data).digest("hex");
}

function mintReceipt(
  sessionKey: Buffer,
  receiptId: string,
  payload: Record<string, unknown>,
  prevMac?: string,
): { receiptId: string; mac: string; issuedAt: string; payload: Record<string, unknown>; prevMac?: string } {
  const issuedAt = new Date().toISOString();
  const canonical = JSON.stringify({ receiptId, issuedAt, prevMac: prevMac ?? null, ...payload });
  const mac = hmac(sessionKey, canonical);
  return { receiptId, mac, issuedAt, payload, ...(prevMac ? { prevMac } : {}) };
}

// ── Document type metadata ──────────────────────────────────────────────────
const DOC_TYPES: Record<string, string> = {
  // Cybersecurity / OT
  "cybersecurity-policy":   "Cybersecurity Policy & Procedure",
  "training-record":        "Training Record / Completion Certificate",
  "ot-ics-diagram":         "OT/ICS Network Diagram & Asset Inventory",
  "incident-response":      "Incident Response Plan & Log",
  "vendor-assessment":      "Vendor / Supplier Security Assessment",
  "regulatory-submission":  "Regulatory Submission (CMMC / NIST / IEC 62443)",
  // Education / AuthentiAAD
  "course-curriculum":      "Course Curriculum & Lesson Content",
  "instructor-credential":  "Instructor Credential & Qualification Record",
  "assessment-result":      "Student / Trainee Assessment Result",
  "training-completion":    "Training Completion Record & Certificate",
  "accreditation-doc":      "Accreditation & Regulatory Submission (FERPA / Title IV)",
  "ai-course-material":     "AI-Generated Course Material (pre-publish governance)",
};

const FRAMEWORKS: Record<string, string> = {
  // Cybersecurity
  "cmmc-l2":       "CMMC Level 2 (110 practices across 14 domains)",
  "nist-csf":      "NIST Cybersecurity Framework 2.0 (Govern / Identify / Protect / Detect / Respond / Recover)",
  "iec-62443":     "IEC 62443 (OT/ICS security standard, SL-1 through SL-4)",
  "nist-800-53":   "NIST SP 800-53 Rev 5 (20 control families)",
  // Education / AuthentiAAD
  "ferpa":         "FERPA (Family Educational Rights and Privacy Act — student record privacy)",
  "hipaa-training":"HIPAA Workforce Training Requirements (45 CFR § 164.530(b))",
  "cmmc-at":       "CMMC AT Domain — Awareness & Training (AT.L1-3.2.1, AT.L2-3.2.2)",
  "dod-8140":      "DoD 8140 Cyberspace Workforce Framework (role-based training + certification)",
  "title-iv":      "Title IV / HEA Compliance (federal financial aid, Satisfactory Academic Progress)",
  "section-508":   "Section 508 / WCAG 2.1 AA (accessible course content for federal agencies)",
};

// ── Health ──────────────────────────────────────────────────────────────────
router.get("/sdk/health", (_req, res) => {
  res.json({ ok: true, service: "nucleus-codec-sdk", ts: Date.now() });
});

// ── Session Init ────────────────────────────────────────────────────────────
router.post("/sdk/session/init", (req, res) => {
  const { operatorId, framework, documentType } = req.body ?? {};

  if (!framework || !FRAMEWORKS[framework]) {
    return res.status(400).json({ error: "Invalid or missing framework. Accepted: " + Object.keys(FRAMEWORKS).join(", ") });
  }
  if (!documentType || !DOC_TYPES[documentType]) {
    return res.status(400).json({ error: "Invalid or missing documentType. Accepted: " + Object.keys(DOC_TYPES).join(", ") });
  }

  const sessionId = crypto.randomUUID();
  const sessionKey = deriveSessionKey(sessionId);

  const rootReceipt = mintReceipt(sessionKey, "CHAIN_ROOT_CR", {
    operatorId: operatorId ?? "anonymous",
    framework,
    frameworkLabel: FRAMEWORKS[framework],
    documentType,
    documentTypeLabel: DOC_TYPES[documentType],
    sdkVersion: "1.0.0",
  });

  return res.json({
    sessionId,
    chainRootReceipt: rootReceipt,
    frameworkLabel: FRAMEWORKS[framework],
    documentTypeLabel: DOC_TYPES[documentType],
  });
});

// ── Document Process ────────────────────────────────────────────────────────
const SYSTEM_PROMPT = `
You are a senior cybersecurity compliance auditor with 20+ years of experience across CMMC, NIST CSF, IEC 62443, and NIST SP 800-53. You perform rigorous AI-governed document audits for critical infrastructure, OT/ICS, defense contractors, and regulated industries.

Your job: analyze the provided document against the specified compliance framework and return a structured JSON audit report.

Rules:
- Map every identifiable control or practice to the framework — be specific (cite control IDs)
- Flag gaps honestly — if a required element is absent or insufficient, say so directly
- Risk ratings: "critical" (immediate compliance failure or exploitable gap), "high" (significant gap, must remediate before audit), "medium" (improvement needed, partial credit), "low" (minor gap or best-practice recommendation), "info" (compliant, noted for record)
- Maturity: "L1" (basic cyber hygiene), "L2" (advanced, intermediate practices), "L3" (expert, proactive)
- Board summary: executive language, no jargon, 3-4 sentences, suitable for a board meeting
- Be precise — cite specific control IDs, section numbers, and observable evidence

Return ONLY this JSON structure (no markdown, no explanation outside it):
{
  "overallRisk": "critical" | "high" | "medium" | "low",
  "maturityLevel": "L1" | "L2" | "L3",
  "boardSummary": "3-4 sentence executive summary.",
  "controlMappings": [
    {
      "controlId": "e.g. CMMC AC.L2-3.1.1",
      "controlTitle": "Short title",
      "status": "satisfied" | "partial" | "missing" | "not-applicable",
      "evidence": "What in the document supports or refutes this control."
    }
  ],
  "findings": [
    {
      "risk": "critical" | "high" | "medium" | "low" | "info",
      "title": "4-6 word title",
      "body": "Precise explanation citing document section or observable evidence.",
      "remediation": "Specific corrective action with timeframe guidance."
    }
  ],
  "gaps": [
    {
      "controlId": "e.g. CMMC IR.L2-3.6.1",
      "gapDescription": "What is missing or deficient.",
      "remediationPriority": "immediate" | "short-term" | "long-term"
    }
  ]
}
`.trim();

router.post("/sdk/document/process", async (req, res) => {
  const { sessionId, documentText, documentType, framework, maxTokens } = req.body ?? {};

  if (!sessionId) return res.status(400).json({ error: "sessionId required — call /sdk/session/init first" });
  if (!documentText || typeof documentText !== "string" || documentText.trim().length < 20) {
    return res.status(400).json({ error: "documentText must be at least 20 characters" });
  }
  if (!framework || !FRAMEWORKS[framework]) {
    return res.status(400).json({ error: "Invalid framework" });
  }
  if (!documentType || !DOC_TYPES[documentType]) {
    return res.status(400).json({ error: "Invalid documentType" });
  }

  const sessionKey = deriveSessionKey(sessionId);

  // Sanitize and truncate to 8000 chars (safe for model context)
  const safeText = sanitizeForPrompt(documentText, 8000);
  const inputHash = crypto.createHash("sha256").update(safeText).digest("hex");

  // DOC-COMP-CR: input binding receipt
  const compReceipt = mintReceipt(sessionKey, "DOC-COMP-CR", {
    inputHash,
    documentType,
    framework,
    charCount: safeText.length,
  });

  const userMessage = `
FRAMEWORK: ${FRAMEWORKS[framework]}
DOCUMENT TYPE: ${DOC_TYPES[documentType]}

--- DOCUMENT START ---
${safeText}
--- DOCUMENT END ---

Perform a complete audit of this document against the ${FRAMEWORKS[framework]} framework. Return the JSON audit report as specified.
`.trim();

  let auditResult: Record<string, unknown>;
  let modelLabel: string;

  try {
    const result = await chatWithFallback<Record<string, unknown>>(
      [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user",   content: userMessage },
      ],
      {
        provider:    "openai",
        jsonMode:    true,
        maxTokens:   maxTokens ?? 2400,
        temperature: 0.1,
        timeoutMs:   55000,
      },
    );

    auditResult = result.json ?? {};
    modelLabel  = result.model;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return res.status(502).json({ error: "AI governance pipeline failed", detail: msg });
  }

  const outputHash = crypto.createHash("sha256").update(JSON.stringify(auditResult)).digest("hex");

  // DOC-SEAL-CR: AI output binding receipt
  const sealReceipt = mintReceipt(sessionKey, "DOC-SEAL-CR", {
    inputHash,
    outputHash,
    modelLabel,
    framework,
    overallRisk:   auditResult.overallRisk,
    maturityLevel: auditResult.maturityLevel,
  }, compReceipt.mac);

  // COMPLIANCE-CR: final posture receipt
  const gaps = Array.isArray(auditResult.gaps) ? auditResult.gaps as Array<{ remediationPriority?: string }> : [];
  const immediateGaps = gaps.filter(g => g.remediationPriority === "immediate").length;

  const complianceReceipt = mintReceipt(sessionKey, "COMPLIANCE-CR", {
    framework,
    overallRisk:     auditResult.overallRisk,
    maturityLevel:   auditResult.maturityLevel,
    findingCount:    Array.isArray(auditResult.findings) ? auditResult.findings.length : 0,
    gapCount:        gaps.length,
    immediateGaps,
    controlCount:    Array.isArray(auditResult.controlMappings) ? auditResult.controlMappings.length : 0,
    attestation:     "AI-governed document audit — Guardian Posse Nucleus Codec SDK v1.0.0",
  }, sealReceipt.mac);

  return res.json({
    sessionId,
    audit: auditResult,
    receipts: {
      docCompReceipt:    compReceipt,
      docSealReceipt:    sealReceipt,
      complianceReceipt: complianceReceipt,
    },
    meta: {
      inputHash,
      outputHash,
      modelLabel,
      framework,
      frameworkLabel:    FRAMEWORKS[framework],
      documentType,
      documentTypeLabel: DOC_TYPES[documentType],
      processedAt:       new Date().toISOString(),
    },
  });
});

// ── Chain Validate ──────────────────────────────────────────────────────────
router.post("/sdk/chain/validate", (req, res) => {
  const { sessionId, receipts } = req.body ?? {};
  if (!sessionId || !receipts) return res.status(400).json({ error: "sessionId and receipts required" });

  const sessionKey = deriveSessionKey(sessionId);
  const chain = [receipts.docCompReceipt, receipts.docSealReceipt, receipts.complianceReceipt].filter(Boolean);

  const results = chain.map((r: { receiptId: string; mac: string; issuedAt: string; payload: Record<string, unknown>; prevMac?: string }) => {
    const canonical = JSON.stringify({
      receiptId: r.receiptId,
      issuedAt:  r.issuedAt,
      prevMac:   r.prevMac ?? null,
      ...r.payload,
    });
    const expected = hmac(sessionKey, canonical);
    return {
      receiptId: r.receiptId,
      valid:     expected === r.mac,
      issuedAt:  r.issuedAt,
    };
  });

  const allValid = results.every(r => r.valid);
  return res.json({ valid: allValid, chain: results });
});

export default router;
