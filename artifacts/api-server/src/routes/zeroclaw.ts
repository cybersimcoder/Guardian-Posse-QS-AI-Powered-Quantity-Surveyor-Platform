import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * ZeroClaw Compliance Chain Status + Training Hub + Platform Registry
 *
 * GET  /zeroclaw/compliance              — 6 FAM-ZC chain status
 * POST /zeroclaw/train                   — submit a compliance training document
 * GET  /zeroclaw/train/status            — per-vertical compliance scores
 *
 * GET  /zeroclaw/platforms               — list all enrolled platforms (DB-backed)
 * GET  /zeroclaw/platforms/:id/receipts  — recent receipts for a platform (DB-backed)
 * POST /zeroclaw/platforms/enroll        — register or re-enroll a platform (DB-backed)
 * POST /zeroclaw/platforms/heartbeat     — platform heartbeat → chained PCM receipt (DB-backed)
 *
 * Training docs are stored in-memory (persists for server lifetime).
 * Platform registry and receipts are persisted to PostgreSQL (zc_platforms / zc_receipts).
 */

import { Router, type NextFunction, type Request, type Response } from "express";
import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { isAdminEmail } from "@workspace/admin-emails";
import { relayState } from "../lib/guardianPosseRelay.js";
import { pool } from "@workspace/db";
import {
  localOperatorTokenRequestAllowed,
  verifyPlatformToken,
  verifyToken,
} from "../middleware/security.js";

export interface ZeroClawPlatformAccount {
  active: boolean;
  email: string;
  role: string;
}

export interface ZeroClawRouterDeps {
  query: typeof pool.query;
  connect: typeof pool.connect;
  lookupPlatformAccount: (userId: string) => Promise<ZeroClawPlatformAccount | null>;
}

async function lookupPlatformAccountFromDb(userId: string): Promise<ZeroClawPlatformAccount | null> {
  const { db, platformUsersTable } = await import("@workspace/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db
    .select({ active: platformUsersTable.active, email: platformUsersTable.email, role: platformUsersTable.role })
    .from(platformUsersTable)
    .where(eq(platformUsersTable.id, userId))
    .limit(1);
  return rows[0] ?? null;
}

const normalizeEmail = (email: string) => email.trim().toLowerCase();

function tokensEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

interface ZeroClawActor {
  email: string;
  isAdmin: boolean;
  source: "session" | "platform" | "platform-credential";
  platformId?: string;
}

async function resolveOperatorActor(
  req: Request,
  res: Response,
  lookup: ZeroClawRouterDeps["lookupPlatformAccount"],
): Promise<ZeroClawActor | null> {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token) {
    res.status(401).json({ ok: false, error: "auth_required", message: "Sign in to perform this action." });
    return null;
  }
  if (!localOperatorTokenRequestAllowed(req, token)) {
    res.status(403).json({ ok: false, error: "local_operator_loopback_required", message: "Local operator tokens are only accepted on loopback." });
    return null;
  }

  const platform = verifyPlatformToken(token);
  if (platform) {
    let account: ZeroClawPlatformAccount | null;
    try {
      account = await lookup(platform.userId);
    } catch {
      res.status(503).json({ ok: false, error: "account_check_unavailable", message: "Your local account could not be checked right now." });
      return null;
    }
    if (!account?.active || normalizeEmail(account.email) !== normalizeEmail(platform.email)) {
      res.status(403).json({
        ok: false,
        error: "platform_account_changed",
        message: "This local account was disabled or changed. Sign in again.",
      });
      return null;
    }
    if (!["operator", "admin", "superAdmin"].includes(account.role)) {
      res.status(403).json({ ok: false, error: "operator_required", message: "An operator account is required." });
      return null;
    }
    const email = normalizeEmail(account.email);
    return { email, isAdmin: ["admin", "superAdmin"].includes(account.role), source: "platform" };
  }

  const session = verifyToken(token);
  if (!session?.email?.trim()) {
    res.status(401).json({ ok: false, error: "invalid_session", message: "Session expired or invalid. Please sign in again." });
    return null;
  }
  const email = normalizeEmail(session.email);
  return { email, isAdmin: Boolean(session.isAdmin) || isAdminEmail(email), source: "session" };
}

function requireZeroClawOperator(lookup: ZeroClawRouterDeps["lookupPlatformAccount"]) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const actor = await resolveOperatorActor(req, res, lookup);
    if (!actor) return;
    (req as any).zeroClawActor = actor;
    next();
  };
}

function requireZeroClawTrainAuth(deps: ZeroClawRouterDeps) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const actor = await resolveOperatorActor(req, res, deps.lookupPlatformAccount);
    if (!actor) return;
    // This legacy store is deployment-wide, not platform-scoped. A heartbeat
    // credential must never grant authority to change it.
    if (!actor.isAdmin) {
      res.status(403).json({ ok: false, error: "admin_required", message: "An administrator is required to update deployment-wide document coverage." });
      return;
    }
    (req as any).zeroClawActor = actor;
    next();
  };
}

// ── Epoch tag ─────────────────────────────────────────────────────────────────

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

// ── In-memory training store (server lifetime) ────────────────────────────────

interface TrainingDoc {
  id:          string;
  docTitle:    string;
  category:    string;
  verticals:   string[];
  isCui:       boolean;
  piiLevel:    string;
  charCount:   number;
  submittedAt: string;
  receiptId:   string;
  docHash:     string;
}

const trainedVerticals = new Map<string, Set<string>>();
const trainingHistory:   TrainingDoc[] = [];
let   trainingChainHead = "0".repeat(16);

function seedBaseline() {
  for (const v of Object.keys(VERTICAL_REQUIREMENTS)) {
    if (!trainedVerticals.has(v)) trainedVerticals.set(v, new Set());
    trainedVerticals.get(v)!.add("cui-handling");
    trainedVerticals.get(v)!.add("platform-internal");
  }
  const ts = new Date().toISOString();
  const docHash = createHmac("sha384", TRAIN_CHAIN_KEY)
    .update("platform-baseline:" + ts).digest("hex").slice(0, 32);
  trainingChainHead = createHmac("sha384", TRAIN_CHAIN_KEY)
    .update(trainingChainHead + docHash).digest("hex").slice(0, 16);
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
if (!CLOUD_PILOT_BUILD) seedBaseline();

// ── DB sync on startup: load coverage + chain head into in-memory Maps ────────
if (!CLOUD_PILOT_BUILD) (async () => {
  try {
    const covRes = await pool.query<{ vertical: string; category: string }>(
      `SELECT vertical, category FROM zc_training_coverage`,
    );
    for (const row of covRes.rows) {
      if (!trainedVerticals.has(row.vertical)) trainedVerticals.set(row.vertical, new Set());
      trainedVerticals.get(row.vertical)!.add(row.category);
    }
    const chainRes = await pool.query<{ chain_head: string }>(
      `SELECT chain_head FROM zc_training_chain WHERE singleton = 1`,
    );
    if (chainRes.rows.length > 0 && chainRes.rows[0].chain_head !== "0".repeat(16)) {
      trainingChainHead = chainRes.rows[0].chain_head;
    }
    const histRes = await pool.query<{
      id: string; doc_title: string; category: string; verticals: string[];
      is_cui: boolean; pii_level: string; char_count: number;
      submitted_at: string; receipt_id: string; doc_hash: string;
    }>(`SELECT id, doc_title, category, verticals, is_cui, pii_level, char_count, submitted_at, receipt_id, doc_hash
        FROM zc_training_docs ORDER BY submitted_at DESC LIMIT 100`);
    for (const row of histRes.rows.reverse()) {
      trainingHistory.push({
        id: row.id, docTitle: row.doc_title, category: row.category,
        verticals: row.verticals, isCui: row.is_cui, piiLevel: row.pii_level,
        charCount: row.char_count, submittedAt: row.submitted_at,
        receiptId: row.receipt_id, docHash: row.doc_hash,
      });
    }
    console.log(`[zeroclaw] loaded ${covRes.rows.length} coverage rows from DB`);
  } catch (err) {
    console.error("[zeroclaw] DB coverage load failed (in-memory fallback active):", err);
  }
})();

function mintReceipt(
  docTitle: string, category: string, verticals: string[],
): { receiptId: string; docHash: string; chainHead: string } {
  const ts      = Date.now().toString();
  const rand    = randomBytes(4).toString("hex");
  const receiptId = `zctr-${ts.slice(-8)}-${rand}`;
  const docHash = createHmac("sha384", TRAIN_CHAIN_KEY)
    .update(`${docTitle}:${category}:${verticals.join(",")}:${ts}`).digest("hex").slice(0, 32);
  trainingChainHead = createHmac("sha384", TRAIN_CHAIN_KEY)
    .update(trainingChainHead + docHash).digest("hex").slice(0, 16);
  return { receiptId, docHash, chainHead: trainingChainHead };
}

function verticalScore(v: string): number {
  const required = VERTICAL_REQUIREMENTS[v] ?? [];
  if (required.length === 0) return 100;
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

// ── Platform coverage scores ───────────────────────────────────────────────────

const PLATFORM_VERTICALS: Record<string, { label: string; verticals: string[]; href: string }> = {
  "guardian-qs":       { label: "Guardian QS",      verticals: ["nuclear", "defense", "grid"],          href: "/dashboard" },
  "kojie-tools":       { label: "Kojie Tools",       verticals: ["nuclear", "defense", "drone"],         href: "/kojie-tools/" },
  "verified-legal-ai": { label: "Verified Legal AI", verticals: ["legal", "logistics"],                  href: "/verified-legal-ai/" },
  "verigate":          { label: "VeriGate",          verticals: ["defense", "nuclear", "drone", "grid"], href: "/guardianposse-grid/" },
};

// ── Platform Registry types & helpers ─────────────────────────────────────────

const PLATFORM_TOKEN_KEY   = "zeroclaw-platform-token-v1";
const PLATFORM_RECEIPT_KEY = "zeroclaw-platform-receipt-v1";

interface PlatformRow {
  id:           string;
  name:         string;
  slug:         string;
  token:        string;
  enrolled_at:  string;
  last_seen:    string | null;
  event_count:  number;
  chain_head:   string;
  status:       string;
  owner_email?: string | null;
}

interface ReceiptRow {
  platform_id:  string;
  receipt_id:   string;
  event_type:   string;
  payload_hash: string;
  chain_head:   string;
  created_at:   string;
}

function mintPlatformToken(platformId: string, enrolledAt: string): string {
  return randomBytes(32).toString("hex");
}

function mintPlatformReceipt(
  platformId: string, eventType: string, payloadHash: string, prevHead: string,
): { receiptId: string; chainHead: string } {
  const ts   = Date.now().toString();
  const rand = randomBytes(4).toString("hex");
  const receiptId = `zcp-${platformId.slice(0, 6)}-${ts.slice(-8)}-${rand}`;
  const chainHead = createHmac("sha384", PLATFORM_RECEIPT_KEY)
    .update(`${prevHead}:${platformId}:${eventType}:${payloadHash}:${ts}`).digest("hex").slice(0, 16);
  return { receiptId, chainHead };
}

// ── Routes ────────────────────────────────────────────────────────────────────

export function createZeroClawRouter(deps: ZeroClawRouterDeps = {
  query: pool.query.bind(pool),
  connect: pool.connect.bind(pool),
  lookupPlatformAccount: lookupPlatformAccountFromDb,
}): Router {
  const router = Router();

  // Read only the existing public SpiderClaw metadata. Unlike the legacy
  // governance aggregate, missing storage must not masquerade as an empty list.
  router.get("/zeroclaw/records", async (_req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      const [platforms, receipts] = await Promise.all([
        deps.query(`SELECT id, name, slug, status, event_count AS "eventCount",
          chain_head AS "chainHead", last_seen AS "lastSeen" FROM zc_platforms ORDER BY enrolled_at ASC LIMIT 200`),
        deps.query(`SELECT platform_id AS "platformId", receipt_id AS "receiptId",
          event_type AS "eventType", payload_hash AS "payloadHash", chain_head AS "chainHead",
          created_at AS ts FROM zc_receipts ORDER BY created_at DESC, id DESC LIMIT 20`),
      ]);
      res.json({ ok: true, platforms: platforms.rows, receipts: receipts.rows, ts: new Date().toISOString() });
    } catch (error) {
      const missing = (error as { code?: string })?.code === "42P01";
      res.status(missing ? 424 : 503).json({ ok: false, error: missing ? "not_connected" : "unavailable" });
    }
  });

  /** GET /zeroclaw/compliance */
  router.get("/zeroclaw/compliance", (_req, res) => {
    const online = relayState.online;
    const chains = CHAINS.map(c => ({
      acronym: c.acronym, name: c.name, gp: c.gp, desc: c.desc, color: c.color,
      status:  online ? "active" : "sealed",
      tag:     epochTag(c.acronym),
    }));
    const chainHead = createHmac("sha384", EPOCH_KEY)
      .update(chains.map(c => c.tag).join("|")).digest("hex").slice(0, 16);
    res.json({ ok: true, relay: { online, relayId: relayState.relayId ?? null, registered: relayState.registered }, chains, chainHead, ts: new Date().toISOString(), hubUrl: "/guardianposse-grid/zeroclaw" });
  });

  /** POST /zeroclaw/train — deployment-wide coverage requires an administrator */
  router.post("/zeroclaw/train", requireZeroClawTrainAuth(deps), async (req, res) => {
    const { docTitle, category, verticals, isCui, piiLevel, docBody } = req.body as {
      docTitle: string; category: string; verticals: string[];
      isCui?: boolean; piiLevel?: string; docBody?: string;
    };
    if (!docTitle?.trim())            return res.status(400).json({ ok: false, error: "docTitle is required" });
    if (!CATEGORY_REGISTRY[category]) return res.status(400).json({ ok: false, error: `Unknown category: ${category}` });
    if (!Array.isArray(verticals) || verticals.length === 0) return res.status(400).json({ ok: false, error: "At least one vertical required" });
    const validVerticals = verticals.filter(v => VERTICAL_REQUIREMENTS[v]);
    if (validVerticals.length === 0) return res.status(400).json({ ok: false, error: "No valid verticals provided" });

    const scoreBefore = Object.fromEntries(validVerticals.map(v => [v, verticalScore(v)]));
    const categoryCovered: { vertical: string; wasNew: boolean }[] = [];
    for (const v of validVerticals) {
      if (!trainedVerticals.has(v)) trainedVerticals.set(v, new Set());
      const wasNew = !trainedVerticals.get(v)!.has(category);
      trainedVerticals.get(v)!.add(category);
      categoryCovered.push({ vertical: v, wasNew });
    }
    const { receiptId, docHash, chainHead } = mintReceipt(docTitle.trim(), category, validVerticals);
    const ts = new Date().toISOString();
    trainingHistory.push({ id: receiptId, docTitle: docTitle.trim(), category, verticals: validVerticals, isCui: !!isCui, piiLevel: piiLevel ?? "none", charCount: (docBody ?? "").length, submittedAt: ts, receiptId, docHash });

    // Persist to DB (best-effort — in-memory Maps already updated)
    try {
      await deps.query(
        `INSERT INTO zc_training_coverage (vertical, category)
         SELECT unnest($1::text[]), $2 ON CONFLICT (vertical, category) DO NOTHING`,
        [validVerticals, category],
      );
      await deps.query(
        `INSERT INTO zc_training_docs (id, doc_title, category, verticals, is_cui, pii_level, char_count, submitted_at, receipt_id, doc_hash)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (id) DO NOTHING`,
        [receiptId, docTitle.trim(), category, validVerticals, !!isCui, piiLevel ?? "none", (docBody ?? "").length, ts, receiptId, docHash],
      );
      await deps.query(
        `UPDATE zc_training_chain SET chain_head = $1 WHERE singleton = 1`,
        [chainHead],
      );
    } catch (err) {
      console.error("[zeroclaw] train DB write failed:", err);
    }

    const scoreDelta = validVerticals.map(v => ({ vertical: v, label: VERTICAL_LABELS[v] ?? v, before: scoreBefore[v] ?? 0, after: verticalScore(v) }));
    return res.json({ ok: true, receiptId, docHash, chainHead, ts, categoryLabel: CATEGORY_REGISTRY[category], categoryCovered, scoreDelta });
  });

  /** GET /zeroclaw/train/status */
  router.get("/zeroclaw/train/status", (_req, res) => {
    const verticals = Object.entries(VERTICAL_REQUIREMENTS).map(([id, required]) => {
      const covered = required.filter(c => trainedVerticals.get(id)?.has(c));
      const missing  = required.filter(c => !trainedVerticals.get(id)?.has(c));
      return { id, label: VERTICAL_LABELS[id] ?? id, score: Math.round((covered.length / required.length) * 100), required: required.map(c => ({ key: c, label: CATEGORY_REGISTRY[c] ?? c })), covered: covered.map(c => ({ key: c, label: CATEGORY_REGISTRY[c] ?? c })), missing: missing.map(c => ({ key: c, label: CATEGORY_REGISTRY[c] ?? c })), docCount: trainingHistory.filter(d => d.verticals.includes(id)).length };
    });
    const totalScore = Math.round(verticals.reduce((s, v) => s + v.score, 0) / verticals.length);
    res.json({ ok: true, verticals, totalScore, chainHead: trainingChainHead, categories: Object.entries(CATEGORY_REGISTRY).map(([key, label]) => ({ key, label })), history: trainingHistory.slice(-20).reverse(), ts: new Date().toISOString() });
  });

  /** GET /zeroclaw/train/platform-scores */
  router.get("/zeroclaw/train/platform-scores", (_req, res) => {
    const platforms = Object.entries(PLATFORM_VERTICALS).map(([id, p]) => {
      const verticalDetails = p.verticals.map(vid => {
        const required = VERTICAL_REQUIREMENTS[vid] ?? [];
        const covered  = required.filter(c => trainedVerticals.get(vid)?.has(c));
        const missing  = required.filter(c => !trainedVerticals.get(vid)?.has(c));
        return {
          id:    vid,
          label: VERTICAL_LABELS[vid] ?? vid,
          score: required.length > 0 ? Math.round((covered.length / required.length) * 100) : 100,
          missing: missing.map(c => ({ key: c, label: CATEGORY_REGISTRY[c] ?? c })),
        };
      });
      const score = Math.round(verticalDetails.reduce((s, v) => s + v.score, 0) / verticalDetails.length);
      const allMissing = verticalDetails.flatMap(v =>
        v.missing.map(m => ({ ...m, vertical: v.label }))
      );
      return { id, label: p.label, href: p.href, score, verticals: verticalDetails, missing: allMissing };
    });
    res.json({ ok: true, platforms, chainHead: trainingChainHead, ts: new Date().toISOString() });
  });

  /** GET /zeroclaw/platforms — list all enrolled platforms */
  router.get("/zeroclaw/platforms", async (_req, res) => {
    try {
      const { rows } = await deps.query<PlatformRow>(
        `SELECT id, name, slug, status, enrolled_at, last_seen, event_count, chain_head
           FROM zc_platforms ORDER BY enrolled_at ASC`,
      );
      const platforms = rows.map((p: PlatformRow) => ({
        id:         p.id,
        name:       p.name,
        slug:       p.slug,
        status:     p.status,
        enrolledAt: p.enrolled_at,
        lastSeen:   p.last_seen,
        eventCount: p.event_count,
        chainHead:  p.chain_head,
      }));
      res.json({ ok: true, platforms, ts: new Date().toISOString() });
    } catch (err) {
      console.error("[zeroclaw/platforms]", err);
      res.status(500).json({ ok: false, error: "DB error" });
    }
  });

  /** GET /zeroclaw/platforms/:id/receipts */
  router.get("/zeroclaw/platforms/:id/receipts", async (req, res) => {
    try {
      const { rows: pRows } = await deps.query<PlatformRow>(
        `SELECT id, chain_head FROM zc_platforms WHERE id = $1`, [req.params.id],
      );
      if (!pRows.length) return res.status(404).json({ ok: false, error: "Platform not found" });
      const { rows } = await deps.query<ReceiptRow>(
        `SELECT platform_id, receipt_id, event_type, payload_hash, chain_head, created_at
           FROM zc_receipts WHERE platform_id = $1
           ORDER BY created_at DESC LIMIT 20`,
        [req.params.id],
      );
      const receipts = rows.map((r: ReceiptRow) => ({
        platformId:  r.platform_id,
        receiptId:   r.receipt_id,
        eventType:   r.event_type,
        payloadHash: r.payload_hash,
        chainHead:   r.chain_head,
        ts:          r.created_at,
      }));
      res.json({ ok: true, platformId: req.params.id, receipts, chainHead: pRows[0].chain_head, ts: new Date().toISOString() });
    } catch (err) {
      console.error("[zeroclaw/platforms/receipts]", err);
      res.status(500).json({ ok: false, error: "DB error" });
    }
  });

  /** POST /zeroclaw/platforms/enroll — requires authorized operator session; enforces owner on re-enroll */
  router.post("/zeroclaw/platforms/enroll", requireZeroClawOperator(deps.lookupPlatformAccount), async (req, res) => {
    const actor = (req as any).zeroClawActor as ZeroClawActor;
    const { platformId, platformName } = req.body as { platformId: string; platformName?: string };
    if (typeof platformId !== "string" || !/^[a-zA-Z0-9-]{1,100}$/.test(platformId.trim()) ||
        (platformName !== undefined && (typeof platformName !== "string" || platformName.length > 200))) {
      return res.status(400).json({ ok: false, error: "Valid platformId and display name required" });
    }

    const id = platformId.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-");

    const client = await deps.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`zeroclaw-enroll:${id}`]);
      const { rows: existing } = await client.query<PlatformRow>(
        `SELECT * FROM zc_platforms WHERE id = $1`, [id],
      );

      const existingOwner = existing[0]?.owner_email?.trim().toLowerCase() ?? null;
      if (existing.length && existingOwner !== actor.email && !actor.isAdmin) {
        await client.query("ROLLBACK");
        return res.status(403).json({
          ok: false,
          error: "platform_owner_mismatch",
          message: "This platform is owned by another operator.",
        });
      }

      const enrolledAt = existing[0]?.enrolled_at ?? new Date().toISOString();
      const token      = existing[0]?.token ?? mintPlatformToken(id, enrolledAt);
      const name       = platformName?.trim() || existing[0]?.name || id;
      const chainHead  = existing[0]?.chain_head
        ?? createHmac("sha384", PLATFORM_RECEIPT_KEY).update(`${id}:init`).digest("hex").slice(0, 16);
      const ownerEmail = existingOwner ?? actor.email;

        await client.query(
          `INSERT INTO zc_platforms (id, name, slug, token, enrolled_at, last_seen, event_count, chain_head, status, owner_email)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
           ON CONFLICT (id) DO UPDATE
             SET name = EXCLUDED.name, token = EXCLUDED.token, owner_email = COALESCE(zc_platforms.owner_email, EXCLUDED.owner_email)`,
          [id, name, id, token, enrolledAt,
           existing[0]?.last_seen ?? null,
           existing[0]?.event_count ?? 0,
           chainHead,
           existing[0]?.status ?? "enrolled",
           ownerEmail],
        );
      await client.query("COMMIT");
      res.set("Cache-Control", "private, no-store");

      return res.json({
        ok: true, platformId: id, name, token, enrolledAt, chainHead, ownerEmail,
        sdkExample: {
          curl:  `curl -X POST https://api.kojie.works/zeroclaw/platforms/heartbeat \\\n  -H "Content-Type: application/json" \\\n  -d '{"platformId":"${id}","token":"${token}","eventType":"api_call","payload":{"action":"example"}}'`,
          fetch: `await fetch('https://api.kojie.works/zeroclaw/platforms/heartbeat', {\n  method: 'POST',\n  headers: { 'Content-Type': 'application/json' },\n  body: JSON.stringify({ platformId: '${id}', token: '${token}', eventType: 'api_call', payload: { action: 'example' } })\n})`,
        },
        ts: new Date().toISOString(),
      });
    } catch (err) {
      await client.query("ROLLBACK");
      console.error("[zeroclaw/platforms/enroll]", err);
      res.status(503).json({ ok: false, error: "Enrollment storage unavailable; no ownership fallback is allowed." });
    } finally {
      client.release();
    }
  });

  /** POST /zeroclaw/platforms/heartbeat — authenticated by enrolled platform token */
  router.post("/zeroclaw/platforms/heartbeat", async (req, res) => {
    const { platformId, token, eventType, payload } = req.body as {
      platformId: string; token: string; eventType?: string; payload?: Record<string, unknown>;
    };
    if (!platformId || !token) return res.status(400).json({ ok: false, error: "platformId and token required" });

    const id = platformId.toLowerCase();
    const client = await deps.connect();
    try {
      await client.query("BEGIN");

      // Lock the platform row
      const { rows } = await client.query<PlatformRow>(
        `SELECT * FROM zc_platforms WHERE id = $1 FOR UPDATE`, [id],
      );
      if (!rows.length) {
        await client.query("ROLLBACK");
        return res.status(404).json({ ok: false, error: "Platform not enrolled — POST /zeroclaw/platforms/enroll first" });
      }
      const record = rows[0];
      if (!tokensEqual(record.token, token)) {
        await client.query("ROLLBACK");
        return res.status(401).json({ ok: false, error: "Invalid platform token" });
      }

      const evType      = (eventType ?? "heartbeat").slice(0, 64);
      const payloadStr  = payload ? JSON.stringify(payload) : "{}";
      const payloadHash = createHmac("sha384", PLATFORM_RECEIPT_KEY).update(payloadStr).digest("hex").slice(0, 32);
      const { receiptId, chainHead } = mintPlatformReceipt(id, evType, payloadHash, record.chain_head);
      const ts = new Date().toISOString();

      // Insert receipt
      await client.query(
        `INSERT INTO zc_receipts (platform_id, receipt_id, event_type, payload_hash, chain_head, created_at)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [id, receiptId, evType, payloadHash, chainHead, ts],
      );

      // Update platform
      await client.query(
        `UPDATE zc_platforms
            SET chain_head   = $1,
                last_seen    = $2,
                event_count  = event_count + 1,
                status       = 'active'
          WHERE id = $3`,
        [chainHead, ts, id],
      );

      // Prune old receipts beyond 200 per platform
      await client.query(
        `DELETE FROM zc_receipts WHERE id IN (
           SELECT id FROM zc_receipts WHERE platform_id = $1
           ORDER BY created_at DESC OFFSET 200
         )`,
        [id],
      );

      await client.query("COMMIT");

      return res.json({
        ok: true, receiptId, chainHead, eventType: evType,
        payloadHash, platformId: id, ts,
        zeroClawTag: epochTag("GPC-CR"),
      });
    } catch (err) {
      await client.query("ROLLBACK");
      console.error("[zeroclaw/heartbeat]", err);
      return res.status(500).json({ ok: false, error: "DB error" });
    } finally {
      client.release();
    }
  });

  return router;
}

export default createZeroClawRouter();
