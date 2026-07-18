/**
 * ZeroClaw Compliance Chain Status + Training Hub
 *
 * GET  /zeroclaw/compliance        — 6 FAM-ZC chain status (existing)
 * POST /zeroclaw/train             — submit a compliance training document
 * GET  /zeroclaw/train/status      — per-vertical compliance scores toward 100%
 *
 * Training docs are stored in-memory (persists for server lifetime).
 * Each submission creates a PCM receipt bound into a chain head.
 */

import { Router } from "express";
import { createHmac, randomBytes } from "crypto";
import { relayState } from "../lib/guardianPosseRelay.js";

const router = Router();

// ── Epoch tag (existing) ──────────────────────────────────────────────────────

const EPOCH_KEY       = "zeroclaw-chain-epoch-v1";
const TRAIN_CHAIN_KEY = "zeroclaw-train-chain-v1";

function epochTag(acronym: string): string {
  const epoch = Math.floor(Date.now() / 60_000);
  const h = createHmac("sha384", EPOCH_KEY)
    .update(`${acronym}:${epoch}`)
    .digest("hex");
  return h.slice(0, 8) + "\u2026" + h.slice(-4);
}

// ── Compliance categories ─────────────────────────────────────────────────────

const CATEGORY_REGISTRY: Record<string, string> = {
  "cui-handling":      "CUI Handling Procedures",
  "platform-internal": "Platform Internal Governance",
  "cmmc-l2":           "CMMC Level 2 Controls",
  "dod-il5":           "DoD IL5 Requirements",
  "nerc-cip":          "NERC CIP Standards",
  "ot-ics":            "OT/ICS Compliance Docs",
  "ics-cert":          "ICS-CERT Advisories",
  "stix-taxii":        "STIX/TAXII Threat Intel Feeds",
  "faa-uas":           "FAA/DoD UAS Regulations",
  "itar-ear":          "ITAR/EAR Export Controls",
  "cnsa-20":           "CNSA 2.0 Cryptography Reqs",
  "aba-model-rules":   "ABA Model Rules (Legal AI)",
  "nist-ai-rmf":       "NIST AI Risk Mgmt Framework",
  "eu-ai-act":         "EU AI Act Requirements",
  "pii-gdpr":          "PII/GDPR Handling Procedures",
  "state-bar":         "State Bar Ethics Opinions",
  "attorney-client":   "Attorney-Client Privilege Reqs",
  "eeoc":              "EEOC Guidelines",
  "fcra":              "FCRA Requirements",
  "ccpa":              "CCPA/State Privacy Laws",
  "state-employment":  "State Employment Law",
  "ofccp":             "OFCCP/Affirmative Action Reqs",
  "iot-standards":     "IoT Security Standards",
};

// Required categories per vertical (must all be covered for 100%)
const VERTICAL_REQUIREMENTS: Record<string, string[]> = {
  nuclear:   ["cui-handling", "platform-internal", "cmmc-l2", "ot-ics", "nerc-cip"],
  defense:   ["cui-handling", "platform-internal", "cmmc-l2", "dod-il5", "stix-taxii"],
  drone:     ["cui-handling", "platform-internal", "cmmc-l2", "dod-il5", "faa-uas"],
  grid:      ["cui-handling", "platform-internal", "nerc-cip", "ics-cert", "ot-ics"],
  legal:     ["cui-handling", "platform-internal", "aba-model-rules", "nist-ai-rmf", "eu-ai-act", "pii-gdpr", "state-bar", "attorney-client"],
  logistics: ["cui-handling", "platform-internal", "eeoc", "fcra", "ccpa", "iot-standards", "ofccp", "state-employment"],
  space:     ["cui-handling", "platform-internal", "itar-ear", "dod-il5", "cnsa-20"],
};

const VERTICAL_LABELS: Record<string, string> = {
  nuclear:   "Nuclear",
  defense:   "Defense / Maritime",
  drone:     "Drone / UAS",
  grid:      "Grid Energy",
  legal:     "Legal",
  logistics: "Logistics IoT",
  space:     "Space",
};

// ── In-memory training store ──────────────────────────────────────────────────

interface TrainingDoc {
  id:         string;
  docTitle:   string;
  category:   string;
  verticals:  string[];
  isCui:      boolean;
  piiLevel:   string;
  charCount:  number;
  submittedAt: string;
  receiptId:  string;
  docHash:    string;
}

// Map<vertical, Set<category>>
const trainedVerticals = new Map<string, Set<string>>();
const trainingHistory:   TrainingDoc[] = [];
let   trainingChainHead = "0".repeat(16);

// ── Seed platform-internal + CUI baseline ─────────────────────────────────────
// The platform itself ships with internal governance docs that cover the two
// universal requirements (CUI handling + platform-internal) for every vertical.
function seedBaseline() {
  for (const v of Object.keys(VERTICAL_REQUIREMENTS)) {
    if (!trainedVerticals.has(v)) trainedVerticals.set(v, new Set());
    // Mark the two universal categories as pre-existing platform docs
    trainedVerticals.get(v)!.add("cui-handling");
    trainedVerticals.get(v)!.add("platform-internal");
  }
  // Seed history with the platform baseline entry
  const ts = new Date().toISOString();
  const docHash = createHmac("sha384", TRAIN_CHAIN_KEY)
    .update("platform-baseline:" + ts)
    .digest("hex")
    .slice(0, 32);
  trainingChainHead = createHmac("sha384", TRAIN_CHAIN_KEY)
    .update(trainingChainHead + docHash)
    .digest("hex")
    .slice(0, 16);
  trainingHistory.push({
    id:          "platform-baseline",
    docTitle:    "Guardian Posse Platform Baseline (auto-seeded)",
    category:    "platform-internal",
    verticals:   Object.keys(VERTICAL_REQUIREMENTS),
    isCui:       true,
    piiLevel:    "none",
    charCount:   0,
    submittedAt: ts,
    receiptId:   "baseline-0000",
    docHash,
  });
}
seedBaseline();

// ── Receipt generation ────────────────────────────────────────────────────────

function mintReceipt(
  docTitle: string,
  category: string,
  verticals: string[],
): { receiptId: string; docHash: string; chainHead: string } {
  const ts      = Date.now().toString();
  const rand    = randomBytes(4).toString("hex");
  const receiptId = `zctr-${ts.slice(-8)}-${rand}`;
  const docHash = createHmac("sha384", TRAIN_CHAIN_KEY)
    .update(`${docTitle}:${category}:${verticals.join(",")}:${ts}`)
    .digest("hex")
    .slice(0, 32);
  trainingChainHead = createHmac("sha384", TRAIN_CHAIN_KEY)
    .update(trainingChainHead + docHash)
    .digest("hex")
    .slice(0, 16);
  return { receiptId, docHash, chainHead: trainingChainHead };
}

// ── Score helpers ─────────────────────────────────────────────────────────────

function verticalScore(v: string): number {
  const required = VERTICAL_REQUIREMENTS[v] ?? [];
  if (required.length === 0) return 100;
  const covered = trainedVerticals.get(v)?.size ?? 0;
  const coveredReq = required.filter(c => trainedVerticals.get(v)?.has(c)).length;
  return Math.round((coveredReq / required.length) * 100);
}

// ── Existing chains ───────────────────────────────────────────────────────────

const CHAINS = [
  { acronym: "C2P-CR", name: "Command & Control Provenance",     gp: "#138", desc: "Seals every C2 command with sender identity, timestamp, and chain binding — no uninstrumented commands", color: "#00E5FF" },
  { acronym: "ZCR-SR", name: "ZeroClaw Receipt",                 gp: "#139", desc: "The core ZeroClaw receipt — every governance event sealed with an immutable, chained proof of record",   color: "#00E5FF" },
  { acronym: "TIA-CR", name: "Threat Intelligence Attestation",  gp: "#140", desc: "Attests threat intelligence ingestion — what was received, when, and how it affected posture",           color: "#F59E0B" },
  { acronym: "RoE-BR", name: "Rules of Engagement Binding",      gp: "#141", desc: "Binds approved rules of engagement to every action — proves the action was within authorized parameters", color: "#F59E0B" },
  { acronym: "ZTA-SR", name: "Zero Trust Architecture",          gp: "#142", desc: "Receipts every identity verification and access decision — continuous zero-trust evidence chain",          color: "#8B5CF6" },
  { acronym: "GPC-CR", name: "Guardian Posse Compliance",        gp: "#143", desc: "Bridges FAM-NW nuclear water + FAM-ZC + VeriGate — the compliance spine across all three chains",        color: "#8B5CF6" },
] as const;

// ── Routes ────────────────────────────────────────────────────────────────────

/** GET /zeroclaw/compliance — existing chain status (unchanged) */
router.get("/zeroclaw/compliance", (_req, res) => {
  const online = relayState.online;
  const chains = CHAINS.map(c => ({
    acronym:  c.acronym,
    name:     c.name,
    gp:       c.gp,
    desc:     c.desc,
    color:    c.color,
    status:   online ? "active" : "sealed",
    tag:      epochTag(c.acronym),
  }));
  const chainHead = createHmac("sha384", EPOCH_KEY)
    .update(chains.map(c => c.tag).join("|"))
    .digest("hex")
    .slice(0, 16);
  res.json({ ok: true, relay: { online, relayId: relayState.relayId ?? null, registered: relayState.registered }, chains, chainHead, ts: new Date().toISOString(), hubUrl: "/atombeam-grid/zeroclaw" });
});

/** POST /zeroclaw/train — submit a compliance training document */
router.post("/zeroclaw/train", (req, res) => {
  const { docTitle, category, verticals, isCui, piiLevel, docBody } = req.body as {
    docTitle:  string;
    category:  string;
    verticals: string[];
    isCui?:    boolean;
    piiLevel?: string;
    docBody?:  string;
  };

  if (!docTitle?.trim())            return res.status(400).json({ ok: false, error: "docTitle is required" });
  if (!CATEGORY_REGISTRY[category]) return res.status(400).json({ ok: false, error: `Unknown category: ${category}` });
  if (!Array.isArray(verticals) || verticals.length === 0) return res.status(400).json({ ok: false, error: "At least one vertical required" });

  const validVerticals = verticals.filter(v => VERTICAL_REQUIREMENTS[v]);
  if (validVerticals.length === 0) return res.status(400).json({ ok: false, error: "No valid verticals provided" });

  // Capture before scores
  const scoreBefore = Object.fromEntries(validVerticals.map(v => [v, verticalScore(v)]));

  // Mark category as covered for each applicable vertical
  const categoryCovered: { vertical: string; wasNew: boolean }[] = [];
  for (const v of validVerticals) {
    if (!trainedVerticals.has(v)) trainedVerticals.set(v, new Set());
    const wasNew = !trainedVerticals.get(v)!.has(category);
    trainedVerticals.get(v)!.add(category);
    categoryCovered.push({ vertical: v, wasNew });
  }

  // Mint PCM receipt
  const { receiptId, docHash, chainHead } = mintReceipt(docTitle.trim(), category, validVerticals);
  const ts = new Date().toISOString();

  // Record in history
  trainingHistory.push({
    id:          receiptId,
    docTitle:    docTitle.trim(),
    category,
    verticals:   validVerticals,
    isCui:       !!isCui,
    piiLevel:    piiLevel ?? "none",
    charCount:   (docBody ?? "").length,
    submittedAt: ts,
    receiptId,
    docHash,
  });

  // Score delta
  const scoreDelta = validVerticals.map(v => ({
    vertical:  v,
    label:     VERTICAL_LABELS[v] ?? v,
    before:    scoreBefore[v] ?? 0,
    after:     verticalScore(v),
  }));

  return res.json({
    ok: true,
    receiptId,
    docHash,
    chainHead,
    ts,
    categoryLabel: CATEGORY_REGISTRY[category],
    categoryCovered,
    scoreDelta,
  });
});

/** GET /zeroclaw/train/status — per-vertical compliance scores */
router.get("/zeroclaw/train/status", (_req, res) => {
  const verticals = Object.entries(VERTICAL_REQUIREMENTS).map(([id, required]) => {
    const covered = required.filter(c => trainedVerticals.get(id)?.has(c));
    const missing = required.filter(c => !trainedVerticals.get(id)?.has(c));
    return {
      id,
      label:    VERTICAL_LABELS[id] ?? id,
      score:    Math.round((covered.length / required.length) * 100),
      required: required.map(c => ({ key: c, label: CATEGORY_REGISTRY[c] ?? c })),
      covered:  covered.map(c => ({ key: c, label: CATEGORY_REGISTRY[c] ?? c })),
      missing:  missing.map(c => ({ key: c, label: CATEGORY_REGISTRY[c] ?? c })),
      docCount: trainingHistory.filter(d => d.verticals.includes(id)).length,
    };
  });

  const totalScore = Math.round(verticals.reduce((s, v) => s + v.score, 0) / verticals.length);

  res.json({
    ok: true,
    verticals,
    totalScore,
    chainHead: trainingChainHead,
    categories: Object.entries(CATEGORY_REGISTRY).map(([key, label]) => ({ key, label })),
    history: trainingHistory.slice(-20).reverse(),
    ts: new Date().toISOString(),
  });
});

export default router;
