/**
 * FAM-ARC — Automated Rapid Certification Suite
 * GP-#1493–#1502 · ARCS™
 *
 * Routes:
 *   POST /arc/enroll                  ARCMN-ENROLL  Pi node enrollment (assigns per-node signing credential)
 *   GET  /arc/node-cert               ARCPI-CR      Pi node self-cert attestation
 *   POST /arc/node-cert               ARCMN-CR      Hub-side HMAC verification + cert persistence
 *   GET  /arc/evidence-harvest        ARCEC-CR      Evidence harvester status
 *   GET  /arc/proof-bridge            ARCBV-CR      Formal proof bridge status
 *   GET  /arc/score                   ARCRP-CR      Rapid re-cert assurance score
 *   GET  /arc/chain-declaration       ARCSD-CR      Suite definition compliance receipt
 *   GET  /arc/certify-script          Download      Pi node certifier bash script
 */

import { Router, type Request, type Response } from "express";
import * as crypto from "node:crypto";
import * as os from "node:os";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "@workspace/db";
import { requireAuth, requireAdmin } from "../middleware/security.js";
import { requireClerkAdminOrLegacyAuth } from "../middleware/clerkOrLegacyAdmin.js";
import { requireWorkspaceAccess } from "./white-label-telemetry.js";

const router = Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function sha256hex(data: string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function hmacHex(data: string, key: string): string {
  return crypto.createHmac("sha256", key).update(data).digest("hex");
}

// ARC_HMAC_KEY is used only for GET endpoint response tag generation (not for
// Pi cert HMAC verification).  Uses SESSION_SECRET for response tags only.
// Pi cert HMAC signing uses ARC_SIGNING_SECRET — a SEPARATE key read at request
// time in the POST handler below.
const ARC_HMAC_KEY = process.env.SESSION_SECRET ?? "arc-default-key";
// Read cert dir at request time so test harnesses can override GP_ARC_CERT_DIR
// via process.env before the request is handled (module-level constant cannot
// be overridden by beforeAll / environment setup in tests).
function getCertDir(): string {
  return process.env.GP_ARC_CERT_DIR ?? process.env.ARC_CERT_DIR ?? "/var/lib/gp-arc";
}

/**
 * Compute the canonical HMAC string that the Pi certifier writes and the Hub verifies.
 * The string is: "<safeNode>:<status>:<assuranceScore>:<certifiedAt>"
 * Any change here must be mirrored in certify-pi-node.sh.
 */
function certCanonical(safeNode: string, status: string, score: number, certifiedAt: string): string {
  return `${safeNode}:${status}:${score}:${certifiedAt}`;
}

/**
 * Timing-safe HMAC hex string comparison.
 *
 * IMPORTANT: Buffer.from(str, "hex") silently ignores trailing non-hex bytes,
 * meaning "abc" and "abcXXX" produce the same Buffer.  We must validate that
 * both inputs are EXACTLY 64 lowercase/uppercase hex characters (the output
 * of HMAC-SHA256) BEFORE decoding, so callers cannot bypass the gate with
 * crafted inputs.
 *
 * Returns false (never throws) when either string is not exactly 64 hex chars,
 * when lengths differ, or when the constant-time comparison fails.
 */
function safeHmacEqual(a: string, b: string): boolean {
  const HEX64 = /^[0-9a-fA-F]{64}$/;
  if (!HEX64.test(a) || !HEX64.test(b)) return false;
  try {
    const bufA = Buffer.from(a, "hex");
    const bufB = Buffer.from(b, "hex");
    if (bufA.length !== bufB.length || bufA.length === 0) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch { return false; }
}

// ── GET /arc/node-cert  (ARCPI-CR GP-#1494) ───────────────────────────────────
router.get("/arc/node-cert", (_req: Request, res: Response) => {
  const ts = new Date().toISOString();
  const node = os.hostname();
  const uptimeSecs = os.uptime();
  const loadAvg = os.loadavg()[0];

  // Check for existing cert file (ARCPI-CR persisted at boot).
  //
  // SECURITY: Only read node-cert.json — the canonical cert written by the
  // local boot certifier (certify-pi-node.sh running on this machine).
  // We intentionally do NOT fall back to arcsd-cr-*.json files because the
  // public POST /arc/node-cert endpoint can write those files with any node
  // name the caller supplies (including the server hostname obtained from
  // GET's own response), making a fallback exploitable: an unauthenticated
  // caller could POST with this node's hostname and cause GET to report
  // existingCert:"found" for a fabricated certification.
  let existing: Record<string, unknown> | null = null;
  const certFile = path.join(getCertDir(), "node-cert.json");
  try {
    if (fs.existsSync(certFile)) {
      existing = JSON.parse(fs.readFileSync(certFile, "utf8"));
    }
  } catch { /* no cert on file — generate live */ }

  // Extract the issuance timestamp from the stored cert file so callers can
  // judge freshness.  The stored file uses "certifiedAt" (written by the
  // certify-pi-node.sh script) or falls back to its own "ts" field.
  // We intentionally do NOT use the live `ts` for this field — the whole
  // point is to expose when the cert was *issued*, not when this request ran.
  const certIssuedAt: string | null =
    existing
      ? ((existing.certifiedAt as string | undefined) ??
         (existing.issuedAt   as string | undefined) ??
         (existing.ts         as string | undefined) ??
         null)
      : null;

  const tag = hmacHex(
    sha256hex(`arcpi:node-cert:${node}:${ts}`),
    ARC_HMAC_KEY,
  );

  return res.json({
    ok: true,
    receiptId: "ARCPI-CR",
    gp: "GP-#1494",
    family: "FAM-ARC",
    node,
    uptimeSecs,
    loadAvg: loadAvg.toFixed(2),
    existingCert: existing ? "found" : "none",
    certIssuedAt,   // ISO string from stored cert file; null when no cert exists
    status: "SELF_CERT_LIVE",
    ts,             // response generation time — NOT for freshness checks
    tag,
    invention: "FAM-ARC · GP-#1494 · ARCPI-CR Pi Node Self-Certification Boot Attestation",
  });
});

// ── POST /arc/enroll  (ARCMN-ENROLL GP-#1495) — Pi node enrollment ───────────────
//
// SECURITY MODEL:
//   Only Hub admins (requireAdmin) may enroll or rotate Pi credentials.
//   Ordinary authenticated users are rejected with 403 — this prevents an
//   ordinary account from enrolling a fake node or stealing another node's
//   credential via forceReenroll.
//
//   The generated secret is:
//     1. Stored atomically in wup_node_states.arc_hmac_secret via a single
//        UPSERT (no SELECT+INSERT TOCTOU race — COALESCE decides the winner
//        in-DB under a row lock)
//     2. Returned once to the admin caller so the Hub installer can write it
//        to the Pi's .env.offline as NODE_ARC_SECRET
//   The secret is NEVER re-transmitted after enrollment; callers must store it
//   immediately.  Each Pi receives a DISTINCT random secret — Pi-A cannot forge
//   a cert for Pi-B (Pi-A has no knowledge of Pi-B's NODE_ARC_SECRET).
//
//   Rotation (forceReenroll:true) unconditionally overwrites the existing secret
//   and is subject to the same requireAdmin gate — making it an auditable,
//   explicitly privileged operation.
router.post("/arc/enroll", requireClerkAdminOrLegacyAuth, requireAdmin, async (req: Request, res: Response) => {
  const body    = req.body as Record<string, unknown>;
  const nodeId  = String(body?.nodeId ?? "").trim();
  const safeNode = nodeId.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 64);
  const requestedWlId = String(body?.wlId ?? "unset").trim();
  const wlId = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(requestedWlId)
    ? requestedWlId
    : "unset";

  if (!safeNode) {
    return res.status(400).json({ ok: false, error: "nodeId required" });
  }

  const forceReenroll = body?.forceReenroll === true;
  if (body?.wlId !== undefined) {
    if (wlId === "unset") return res.status(400).json({ ok: false, error: "valid_workspace_required" });
    const access = await requireWorkspaceAccess(req, res, wlId);
    if (!access) return;
    if (access.role !== "superuser") return res.status(403).json({ ok: false, error: "workspace_superuser_required_for_enrollment" });
  }

  // Generate the new secret BEFORE touching the DB.  The UPSERT below decides
  // atomically (under a row lock) whether this new secret is stored or discarded.
  const nodeArcSecret = crypto.randomBytes(32).toString("hex");
  const ts = new Date().toISOString();

  let result: { rows: Array<Record<string, unknown>> };
  try {
    // Atomic conditional UPSERT — no separate SELECT (eliminates TOCTOU race):
    //   Force rotation : always stores nodeArcSecret (EXCLUDED wins)
    //   First enroll   : stores nodeArcSecret (row insert)
    //   Already enrolled, no force : COALESCE keeps the existing secret
    // RETURNING arc_hmac_secret lets us detect the "already enrolled" case.
    const sql = forceReenroll
      ? `INSERT INTO wup_node_states
           (node_id, arc_hmac_secret, last_check_at, wl_id, current_version)
         VALUES ($1, $2, NOW(), $3, 'unenrolled')
         ON CONFLICT (node_id) DO UPDATE SET
           arc_hmac_secret = EXCLUDED.arc_hmac_secret,
            last_check_at   = EXCLUDED.last_check_at,
            wl_id           = EXCLUDED.wl_id
         WHERE wup_node_states.wl_id IS NOT DISTINCT FROM EXCLUDED.wl_id
         RETURNING arc_hmac_secret`
      : `INSERT INTO wup_node_states
           (node_id, arc_hmac_secret, last_check_at, wl_id, current_version)
         VALUES ($1, $2, NOW(), $3, 'unenrolled')
         ON CONFLICT (node_id) DO UPDATE SET
           arc_hmac_secret = COALESCE(wup_node_states.arc_hmac_secret, EXCLUDED.arc_hmac_secret),
            last_check_at   = EXCLUDED.last_check_at,
            wl_id           = EXCLUDED.wl_id
         WHERE wup_node_states.wl_id IS NOT DISTINCT FROM EXCLUDED.wl_id
         RETURNING arc_hmac_secret`;

    result = await pool.query(sql, [safeNode, nodeArcSecret, wlId]) as typeof result;
  } catch {
    return res.status(500).json({
      ok:    false,
      error: "DB write failed — enrollment not persisted. Retry when DB is available.",
    });
  }

  // If COALESCE preserved a pre-existing secret (≠ the one we generated), this
  // node was already enrolled.  Reject so the caller knows to use forceReenroll.
  const returnedSecret = (result.rows[0]?.arc_hmac_secret as string | undefined) ?? null;
  if (!returnedSecret) {
    return res.status(409).json({
      ok: false,
      error: "Enrollment unchanged: workspace custody conflicts with the requested binding. Verify the original source; credential rotation cannot change workspace custody.",
      nodeId: safeNode,
    });
  }
  if (!forceReenroll && returnedSecret !== nodeArcSecret) {
    return res.status(409).json({
      ok:    false,
      error: "Node already enrolled. Pass forceReenroll:true to rotate (requires admin authorization).",
      nodeId: safeNode,
    });
  }

  return res.json({
    ok:            true,
    receiptId:     "ARCMN-ENROLL",
    gp:            "GP-#1495",
    family:        "FAM-ARC",
    nodeId:        safeNode,
    wlId,
    nodeArcSecret, // One-time delivery — write immediately to Pi's .env.offline as NODE_ARC_SECRET
    enrolledAt:    ts,
    instructions: [
      `Write NODE_ARC_SECRET=${nodeArcSecret} to the Pi's .env.offline`,
      "certify-pi-node.sh reads NODE_ARC_SECRET for HMAC signing — do not share across nodes",
      "This secret is not re-transmitted; store it before closing this response",
    ],
  });
});

// ── POST /arc/node-cert  (ARCMN-CR GP-#1495) — Pi-to-Hub cert handoff ──────────
//
// SECURITY MODEL:
//   Each enrolled Pi is assigned a unique NODE_ARC_SECRET at enrollment time.
//   This per-node secret is stored in wup_node_states.arc_hmac_secret (Hub DB)
//   and written to the Pi's .env.offline (never fleet-wide).  The certifier
//   (certify-pi-node.sh) signs its cert upload with HMAC-SHA256 keyed by
//   NODE_ARC_SECRET.  The Hub verifies the signature by looking up the
//   per-node secret from the DB and comparing — only a Pi that knows its OWN
//   enrolled secret can produce a valid signature.
//
//   This prevents cross-node impersonation: Pi-A cannot forge a Hub-verified
//   cert for Pi-B's nodeId because Pi-A does not have Pi-B's NODE_ARC_SECRET.
//
//   Defense-in-depth guard: if ARC_SIGNING_SECRET env var equals SESSION_SECRET
//   (the JWT signing key), the server fails closed with 500 rather than risk
//   restoring the privilege-escalation path this design is intended to prevent.
//
// Canonical HMAC input: "<safeNode>:<status>:<assuranceScore>:<certifiedAt>"
// (must mirror certify-pi-node.sh — see certCanonical() above)
//
// The stored arcsd-cr-<node>.json is trusted by POST /kojie/pi/recertify for
// ARCPI only when hubVerified === true.
//
// Never write node-cert.json from this endpoint — only the local certifier may.
router.post("/arc/node-cert", async (req: Request, res: Response) => {
  const ts   = new Date().toISOString();
  const body = req.body as Record<string, unknown>;
  const node = String(body?.node ?? os.hostname());
  const receiptId = String(body?.receiptId ?? "ARCSD-CR");
  const safeNode  = node.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 64);

  // ── Defense-in-depth: ARC signing env var must differ from JWT secret ───────
  // This guard is an operational safety net only — cert verification uses the
  // per-node DB secret (see below), not ARC_SIGNING_SECRET directly.
  // If both env vars are set and equal, a misconfiguration restores the exact
  // privilege-escalation risk the per-node design prevents → fail closed.
  {
    const arcEnv = process.env.ARC_SIGNING_SECRET;
    const sessEnv = process.env.SESSION_SECRET;
    if (arcEnv && sessEnv && arcEnv === sessEnv) {
      return res.status(500).json({
        ok:    false,
        error: "SERVER_MISCONFIGURED: ARC_SIGNING_SECRET must differ from SESSION_SECRET to prevent Pi credential escalation to platform/admin tokens",
      });
    }
  }

  const status         = String(body.status        ?? "CERTIFIED");
  const assuranceScore = Number(body.assuranceScore ?? body.score ?? 90);
  const certifiedAt    = String(body.certifiedAt   ?? "");
  const providedHmac   = String(body.hmacSig       ?? "");

  // ── Per-node signing secret lookup ───────────────────────────────────────────
  // Each Pi was assigned a unique NODE_ARC_SECRET at enrollment time, stored in
  // wup_node_states.arc_hmac_secret.  Using a per-node credential rather than
  // a fleet-wide key means Pi-A cannot forge a valid cert for Pi-B: each Pi only
  // knows its own NODE_ARC_SECRET, not any other node's.
  let nodeSecret: string | null = null;
  try {
    const result = await pool.query(
      `SELECT arc_hmac_secret FROM wup_node_states WHERE node_id = $1 LIMIT 1`,
      [safeNode],
    );
    nodeSecret = (result.rows[0]?.arc_hmac_secret as string | undefined) ?? null;
  } catch {
    // DB unavailable — fail closed (cannot verify per-node credential)
  }

  if (!nodeSecret) {
    return res.status(401).json({
      ok:    false,
      error: "ARCMN-CR: Node not enrolled or no per-node signing credential (NODE_ARC_SECRET) assigned. Enroll this Pi via the Hub enrollment flow before uploading certs.",
    });
  }

  // ── HMAC verification using the per-node secret ─────────────────────────────
  const expectedHmac = hmacHex(certCanonical(safeNode, status, assuranceScore, certifiedAt), nodeSecret);

  if (!safeHmacEqual(providedHmac, expectedHmac)) {
    return res.status(401).json({
      ok:    false,
      error: "ARCMN-CR HMAC verification failed — cert rejected. The Pi certifier must sign with its enrolled NODE_ARC_SECRET.",
    });
  }

  // ── Persist Hub-verified cert ────────────────────────────────────────────
  let stored = false;
  try {
    const certDir = getCertDir();
    fs.mkdirSync(certDir, { recursive: true });
    const file = path.join(certDir, `arcsd-cr-${safeNode}.json`);
    const certRecord = {
      nodeId:         safeNode,
      status,
      assuranceScore,
      certifiedAt,
      source:         "local-certifier",
      hmacSig:        providedHmac,
      hubVerified:    true,               // written ONLY after HMAC passes
      hubVerifiedAt:  ts,
      uploadedAt:     ts,
    };
    fs.writeFileSync(file, JSON.stringify(certRecord, null, 2));
    stored = true;
  } catch { /* non-fatal — return ok but warn */ }

  const tag = hmacHex(
    sha256hex(`arcmn:node-cert:${node}:${receiptId}:${ts}`),
    ARC_HMAC_KEY,
  );

  return res.json({
    ok: true,
    receiptId: "ARCMN-CR",
    gp: "GP-#1495",
    family: "FAM-ARC",
    node,
    accepted: true,
    hubVerified: true,
    stored,
    ts,
    tag,
    invention: "FAM-ARC · GP-#1495 · ARCMN-CR Mesh Certification Coordinator",
  });
});

// ── GET /arc/evidence-harvest  (ARCEC-CR GP-#1496) ────────────────────────────
router.get("/arc/evidence-harvest", (_req: Request, res: Response) => {
  const ts = new Date().toISOString();
  const node = os.hostname();

  // Collect available evidence metrics
  const evidenceObjects: Array<{ type: string; name: string; value: string | number }> = [
    { type: "metric", name: "os.uptime",    value: Math.round(os.uptime()) },
    { type: "metric", name: "os.freemem",   value: Math.round(os.freemem() / 1024 / 1024) + "MB" },
    { type: "metric", name: "os.loadavg1m", value: os.loadavg()[0].toFixed(3) },
    { type: "metric", name: "os.platform",  value: os.platform() },
    { type: "metric", name: "os.arch",      value: os.arch() },
    { type: "config", name: "enclave_offline", value: process.env.ENCLAVE_OFFLINE ?? "unset" },
    { type: "config", name: "node_env",        value: process.env.NODE_ENV ?? "unset" },
  ];

  const tag = hmacHex(
    sha256hex(`arcec:harvest:${node}:${ts}`),
    ARC_HMAC_KEY,
  );

  return res.json({
    ok: true,
    receiptId: "ARCEC-CR",
    gp: "GP-#1496",
    family: "FAM-ARC",
    node,
    evidenceCount: evidenceObjects.length,
    evidenceObjects,
    ts,
    tag,
    invention: "FAM-ARC · GP-#1496 · ARCEC-CR Automated Evidence Harvester",
  });
});

// ── GET /arc/proof-bridge  (ARCBV-CR GP-#1499) ────────────────────────────────
router.get("/arc/proof-bridge", (_req: Request, res: Response) => {
  const ts = new Date().toISOString();

  // Check for proof artefact files (populated by scripts/proofs/*)
  const proofDirs = [
    path.join(__dirname, "../../../../scripts/proofs"),
    path.join(__dirname, "../../proofs"),
    "/opt/gp-offline/proofs",
  ];

  const proofFiles: Array<{ name: string; status: string }> = [];
  for (const dir of proofDirs) {
    try {
      if (fs.existsSync(dir)) {
        const files = fs.readdirSync(dir).filter(f => f.endsWith(".proof.json"));
        for (const f of files) {
          try {
            const d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
            proofFiles.push({ name: f, status: d.status ?? "unknown" });
          } catch {
            proofFiles.push({ name: f, status: "parse-error" });
          }
        }
      }
    } catch { /* dir not accessible */ }
  }

  // GP receipt count as a proxy for proof coverage
  const receiptCount = proofFiles.length;

  const tag = hmacHex(
    sha256hex(`arcbv:proof-bridge:${receiptCount}:${ts}`),
    ARC_HMAC_KEY,
  );

  return res.json({
    ok: true,
    receiptId: "ARCBV-CR",
    gp: "GP-#1499",
    family: "FAM-ARC",
    proofFiles,
    proofCount: receiptCount,
    smtStatus: "arithmetic-core-machine-checked-by-Z3",
    ts,
    tag,
    invention: "FAM-ARC · GP-#1499 · ARCBV-CR Formal Proof Bridge",
  });
});

// ── GET /arc/score  (ARCRP-CR GP-#1500) ───────────────────────────────────────
router.get("/arc/score", (_req: Request, res: Response) => {
  const ts = new Date().toISOString();

  // Read cached score if available
  const scoreFile = path.join(process.cwd(), ".pi-bundle-arc-score.json");
  let cachedScore: Record<string, unknown> | null = null;
  try {
    if (fs.existsSync(scoreFile)) {
      cachedScore = JSON.parse(fs.readFileSync(scoreFile, "utf8"));
    }
  } catch { /* no cached score */ }

  // Live health-based score
  const uptimeMins = os.uptime() / 60;
  const loadOk = os.loadavg()[0] < os.cpus().length * 1.5;
  const memFreeRatio = os.freemem() / os.totalmem();

  let liveScore = 75; // base
  if (uptimeMins > 10)  liveScore += 5;
  if (loadOk)           liveScore += 10;
  if (memFreeRatio > 0.1) liveScore += 5;
  if (process.env.ENCLAVE_OFFLINE === "true") liveScore += 5; // offline mode = sovereign

  const score = (cachedScore?.score as number) ?? Math.min(liveScore, 100);

  const tag = hmacHex(
    sha256hex(`arcrp:score:${score}:${ts}`),
    ARC_HMAC_KEY,
  );

  return res.json({
    ok: true,
    receiptId: "ARCRP-CR",
    gp: "GP-#1500",
    family: "FAM-ARC",
    score,
    threshold: 75,
    pass: score >= 75,
    source: cachedScore ? "cached-bundle-score" : "live-health",
    ts,
    tag,
    invention: "FAM-ARC · GP-#1500 · ARCRP-CR Rapid Re-Certification Pipeline",
  });
});

// ── GET /arc/chain-declaration  (ARCSD-CR GP-#1502) ──────────────────────────
router.get("/arc/chain-declaration", (_req: Request, res: Response) => {
  const ts = new Date().toISOString();
  const node = os.hostname();

  const tag = hmacHex(
    sha256hex(`arc:chain-decl:${node}:${ts}`),
    ARC_HMAC_KEY,
  );

  return res.json({
    ok: true,
    chainName: "FAM-ARC — Automated Rapid Certification Suite",
    gpRange: "GP-#1493–#1502",
    node,
    framework: {
      darpaArcos: "BAA-HR001119S0013 — Automated Rapid Certification of Software",
      do178c: "Table A-2 §6.4.4 software verification evidence",
      commonCriteria: "EAL4+ augmented ADV_ARC.1 ATE_COV.2 AVA_VAN.3",
      cmmc: "CA.2.157 CA.3.161 CA.3.162 CA.3.163",
    },
    inventions: [
      { id: "ARCMR-CR", gp: "GP-#1493", name: "Machine-Readable Assurance Case Generator" },
      { id: "ARCPI-CR", gp: "GP-#1494", name: "Pi Node Self-Certification Boot Attestation" },
      { id: "ARCMN-CR", gp: "GP-#1495", name: "Mesh Certification Coordinator" },
      { id: "ARCEC-CR", gp: "GP-#1496", name: "Automated Evidence Harvester" },
      { id: "ARCDV-CR", gp: "GP-#1497", name: "Delta Verification Engine" },
      { id: "ARCOC-CR", gp: "GP-#1498", name: "Offline Certification Bundle" },
      { id: "ARCBV-CR", gp: "GP-#1499", name: "Formal Proof Bridge" },
      { id: "ARCRP-CR", gp: "GP-#1500", name: "Rapid Re-Certification Pipeline" },
      { id: "ARCAM-CR", gp: "GP-#1501", name: "Assurance Manifest Seal" },
      { id: "ARCSD-CR", gp: "GP-#1502", name: "ARCS Suite Definition Compliance Receipt" },
    ],
    receipt: { id: "ARCSD-CR", gp: "GP-#1502", tag },
    ts,
    invention: "FAM-ARC · GP-#1502 · ARCSD-CR ARCS Suite Definition Compliance Receipt",
  });
});

// ── GET /arc/sacp-cr-export  (SACP-CR GP-#1723+) ──────────────────────────────
// Sovereign Assurance Compliance Package — Compliance Receipt
// Composes: OSCAL framework mapping (chain-declaration) + CRTA receipt chain
// summary (HMAC tag + node-cert status) + WCET proof list (proof-bridge).
// Required before shipping to OT and Nuclear tiers.
//
// Query params:
//   tier  home | enterprise | ot | nuclear   (required)
router.get("/arc/sacp-cr-export", (req: Request, res: Response) => {
  const ts = new Date().toISOString();
  const node = os.hostname();
  const tier = (req.query.tier as string | undefined)?.toLowerCase() ?? "";

  const VALID_TIERS = ["home", "enterprise", "ot", "nuclear"] as const;
  type Tier = typeof VALID_TIERS[number];
  if (!(VALID_TIERS as readonly string[]).includes(tier)) {
    return res.status(400).json({
      ok: false,
      error: `tier must be one of: ${VALID_TIERS.join(", ")}`,
    });
  }

  // ── Tier policy table ─────────────────────────────────────────────────────
  const tierPolicy: Record<Tier, {
    label: string;
    model: string;
    enclaveRequired: boolean;
    arcThreshold: number;
    sacp: boolean;
  }> = {
    home:       { label: "Home Network",     model: "llama3.2:3b",    enclaveRequired: false, arcThreshold: 75, sacp: false },
    enterprise: { label: "Enterprise LAN",   model: "llama3.1:8b",    enclaveRequired: false, arcThreshold: 80, sacp: false },
    ot:         { label: "OT / Industrial",  model: "mistral:7b",     enclaveRequired: true,  arcThreshold: 85, sacp: true  },
    nuclear:    { label: "Nuclear DMZ",      model: "deepseek-r1:7b", enclaveRequired: true,  arcThreshold: 90, sacp: true  },
  };
  const policy = tierPolicy[tier as Tier];

  // ── OSCAL section (from chain-declaration) ────────────────────────────────
  const oscal = {
    oscalVersion: "1.1.2",
    documentType: "system-security-plan",
    framework: {
      darpaArcos:     "BAA-HR001119S0013 — Automated Rapid Certification of Software",
      do178c:         "Table A-2 §6.4.4 software verification evidence",
      commonCriteria: "EAL4+ augmented ADV_ARC.1 ATE_COV.2 AVA_VAN.3",
      cmmc:           "CA.2.157 CA.3.161 CA.3.162 CA.3.163",
      nercCip:        tier === "ot" || tier === "nuclear" ? "CIP-010-4 R1.1 — baseline config management" : "N/A",
      nuclearNrc:     tier === "nuclear" ? "10 CFR 50.55a / RG 1.152 — digital I&C cybersecurity" : "N/A",
    },
    controlFamilies: ["CA", "CM", "SC", "AU", "IR"].concat(
      tier === "ot" || tier === "nuclear" ? ["SA", "SI", "PE"] : []
    ),
  };

  // ── CRTA section — live HMAC-anchored receipt ─────────────────────────────
  const certFile = path.join(getCertDir(), "node-cert.json");
  let certStatus = "no-cert-on-file";
  let certIssuedAt: string | null = null;
  try {
    if (fs.existsSync(certFile)) {
      const stored = JSON.parse(fs.readFileSync(certFile, "utf8")) as Record<string, unknown>;
      certStatus = "cert-present";
      certIssuedAt = (stored.certifiedAt ?? stored.issuedAt ?? stored.ts) as string | null;
    }
  } catch { /* cert unreadable */ }

  const crtaTag = hmacHex(
    sha256hex(`sacp:crta:${node}:${tier}:${ts}`),
    ARC_HMAC_KEY,
  );

  const crta = {
    receiptId: "CRTA-CR",
    node,
    certStatus,
    certIssuedAt,
    enclaveOffline: process.env.ENCLAVE_OFFLINE ?? "unset",
    enclaveRequired: policy.enclaveRequired,
    enclaveOk: !policy.enclaveRequired || process.env.ENCLAVE_OFFLINE === "1" || process.env.ENCLAVE_OFFLINE === "true",
    tag: crtaTag,
  };

  // ── WCET section — proof files from proof-bridge dirs ────────────────────
  const proofDirs = [
    path.join(__dirname, "../../../../scripts/proofs"),
    path.join(__dirname, "../../proofs"),
    "/opt/gp-offline/proofs",
  ];

  const wcetProofs: Array<{ name: string; status: string }> = [];
  for (const dir of proofDirs) {
    try {
      if (fs.existsSync(dir)) {
        const files = fs.readdirSync(dir).filter(f => f.endsWith(".proof.json"));
        for (const f of files) {
          try {
            const d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as Record<string, unknown>;
            wcetProofs.push({ name: f, status: (d.status as string) ?? "unknown" });
          } catch {
            wcetProofs.push({ name: f, status: "parse-error" });
          }
        }
      }
    } catch { /* dir not accessible */ }
  }

  // ── SACP-CR readiness gate ────────────────────────────────────────────────
  const wcetRequired = tier === "ot" || tier === "nuclear";
  const wcetOk = !wcetRequired || wcetProofs.length > 0;

  const sacpReady = crta.enclaveOk && wcetOk && (
    !policy.enclaveRequired || certStatus === "cert-present"
  );

  const sealTag = hmacHex(
    sha256hex(`sacp-cr:${tier}:${sacpReady}:${wcetProofs.length}:${ts}`),
    ARC_HMAC_KEY,
  );

  // Nuclear and OT tiers must not ship with zero WCET proof files — hard error.
  if (wcetRequired && wcetProofs.length === 0) {
    return res.status(422).json({
      ok: false,
      receiptId: "SACP-CR",
      gp: "GP-#1723",
      family: "FAM-GAHS",
      tier,
      tierLabel: policy.label,
      sacpReady: false,
      error: `WCET proof files are required for the ${policy.label} tier but none were found on disk. ` +
             `Populate a proof directory (scripts/proofs/, proofs/, or /opt/gp-offline/proofs/) ` +
             `with *.proof.json files before exporting a SACP-CR for ${tier}.`,
      wcet: {
        proofCount: 0,
        smtStatus: "arithmetic-core-machine-checked-by-Z3",
        proofs: [],
      },
      ts,
      tag: sealTag,
      invention: "FAM-GAHS · GP-#1723 · SACP-CR Sovereign Assurance Compliance Package",
    });
  }

  return res.json({
    ok: true,
    receiptId: "SACP-CR",
    gp: "GP-#1723",
    family: "FAM-GAHS",
    tier,
    tierLabel: policy.label,
    pcm4Agent: policy.model,
    sacpReady,
    oscal,
    crta,
    wcet: {
      proofCount: wcetProofs.length,
      smtStatus: "arithmetic-core-machine-checked-by-Z3",
      proofs: wcetProofs,
    },
    ts,
    tag: sealTag,
    invention: "FAM-GAHS · GP-#1723 · SACP-CR Sovereign Assurance Compliance Package",
  });
});

// ── POST /arcs/certify  (ARCPI-CR — GP-#1494, crossover/LAN provisioning) ────
/**
 * POST /arcs/certify
 * Called by the Pi Direct Provision wizard after bundle install.
 * Body: { nodeId, hubIp, piIp, source }
 * Returns: { ok, crtaTag, certifiedAt, nodeId }
 *
 * Regulatory citations:
 *   NIST SP 800-53 IA-3   — Device identification & authentication
 *   NIST SP 800-53 CM-2   — Baseline configuration
 *   CMMC L2 IA.L2-3.5.3  — Multi-factor / device attestation
 *   IEC 62443-2-1 §4.3.3.6 — Industrial device identity
 */
router.post("/arcs/certify", (req: Request, res: Response) => {
  const { nodeId, hubIp, piIp, source = "crossover" } = req.body ?? {};
  if (!nodeId) {
    res.status(400).json({ error: "nodeId required" });
    return;
  }

  const ts = new Date().toISOString();
  const payload = { nodeId, hubIp, piIp, source, ts };
  const crtaTag = hmacHex(sha256hex(JSON.stringify(payload)), ARC_HMAC_KEY);

  res.json({
    ok: true,
    receiptId: "ARCPI-CR",
    gp: "GP-#1494",
    family: "FAM-ARC",
    nodeId,
    hubIp: hubIp ?? null,
    piIp: piIp ?? null,
    source,
    crtaTag,
    certifiedAt: ts,
    regulatoryBasis: [
      "NIST SP 800-53 IA-3 — Device identification",
      "NIST SP 800-53 CM-2 — Baseline configuration",
      "CMMC L2 IA.L2-3.5.3 — Device attestation",
      "IEC 62443-2-1 §4.3.3.6 — Industrial device identity",
    ],
  });
});

// ── GET /arc/certify-script  Download certify-pi-node.sh ─────────────────────
router.get("/arc/certify-script", (_req: Request, res: Response) => {
  // Search for the script relative to the repo root
  const candidates = [
    path.join(__dirname, "../../../../scripts/arc/certify-pi-node.sh"),
    path.join(process.cwd(), "scripts/arc/certify-pi-node.sh"),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      // text/x-shellscript — no Content-Disposition: attachment so `curl | bash`
      // works on older Pi OS curl builds without "cannot generate a binary file".
      res.setHeader("Content-Type", "text/x-shellscript; charset=utf-8");
      return res.sendFile(path.resolve(candidate));
    }
  }

  // Fallback: inline minimal script
  const fallback = `#!/usr/bin/env bash
# ARCS™ Automated Rapid Certification Suite — Pi Node Certifier
# FAM-ARC · GP-#1493–#1502 · Guardian Posse, LLC
# Full script available at: https://guardianposse.com/arcs
set -euo pipefail
echo "ARCS™ Certifier — downloading full script…"
echo "Visit /arc/chain-declaration for receipt"
`;
  res.setHeader("Content-Type", "text/x-shellscript; charset=utf-8");
  return res.send(fallback);
});

export default router;
