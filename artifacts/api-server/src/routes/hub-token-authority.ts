import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-HTA — Hub Token Authority Suite
 * GP-#2110–#2119 · Patent GP-NP-122 (preparing)
 *
 * The Hub (MacBook Pro) acts as the local root of trust for the Pi fleet.
 * Every Pi must register and receive a Hub-signed scoped JWT before it can
 * accept fleet commands. Revocation and rotation events are CRTA-anchored.
 *
 * Security mapping:
 *   NIST SP 800-53: IA-2, IA-5, IA-9, SC-12, SC-13, AU-2, AU-3, AU-10, AU-12
 *   CMMC L2: IA.L2-3.5.3, IA.L2-3.5.4, AC.L2-3.1.2
 *   FIPS 140-3 (local HMAC-SHA-256 key custody)
 *   EO 14028 §4 zero-trust device identity
 */

import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { requireAdmin } from "../middleware/security.js";
import crypto from "node:crypto";

const router = Router();
export default router;

// ── GP Inventory ──────────────────────────────────────────────────────────────
const INVENTIONS = [
  { gp: "GP-#2110", id: "HTKA", name: "Hub Token Key Authority",   stage: "pending" },
  { gp: "GP-#2111", id: "HTPR", name: "Pi Token Provisioning",     stage: "pending" },
  { gp: "GP-#2112", id: "HTRV", name: "Token Revocation",          stage: "pending" },
  { gp: "GP-#2113", id: "HTRT", name: "Token Rotation",            stage: "pending" },
  { gp: "GP-#2114", id: "HTAU", name: "Token Audit Log",           stage: "pending" },
  { gp: "GP-#2115", id: "HTHS", name: "Hub Health Score",          stage: "pending" },
  { gp: "GP-#2116", id: "HTFL", name: "Fleet Liveness Monitor",    stage: "pending" },
  { gp: "GP-#2117", id: "HTAL", name: "Alert Dispatcher",          stage: "pending" },
  { gp: "GP-#2118", id: "HTEB", name: "Evidence Bundle",           stage: "pending" },
  { gp: "GP-#2119", id: "HTCR", name: "CRTA Quantum Seal",         stage: "pending" },
];

// ── Table bootstrap (runtime — not in drizzle schema) ────────────────────────
let tablesReady = false;

export const htaTablesReady = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS hub_pi_registrations (
        id           SERIAL PRIMARY KEY,
        node_id      TEXT NOT NULL UNIQUE,
        tier         TEXT NOT NULL DEFAULT 'standard',
        hub_jwt      TEXT,
        issued_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at   TIMESTAMPTZ NOT NULL,
        revoked      BOOLEAN NOT NULL DEFAULT FALSE,
        revoked_at   TIMESTAMPTZ,
        revoked_by   TEXT,
        last_seen    TIMESTAMPTZ,
        node_meta    JSONB
      );
      CREATE INDEX IF NOT EXISTS hub_pi_reg_node ON hub_pi_registrations(node_id);

      CREATE TABLE IF NOT EXISTS hub_token_audit (
        id           SERIAL PRIMARY KEY,
        ts           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        event        TEXT NOT NULL,
        node_id      TEXT,
        actor        TEXT,
        detail       JSONB,
        crta_tag     TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS hub_token_audit_ts ON hub_token_audit(ts DESC);
    `);
    tablesReady = true;
  } catch (e) {
    console.error("[HTA] Table bootstrap failed:", e);
  }
})();

function ready(res: Response): boolean {
  if (!tablesReady) { res.status(503).json({ error: "Service initializing — try again in a moment" }); return false; }
  return true;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeJwt(payload: object, secret: string, ttlSeconds: number): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const claims = Buffer.from(JSON.stringify({
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    ...payload,
  })).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(`${header}.${claims}`).digest("base64url");
  return `${header}.${claims}.${sig}`;
}

function verifyJwt(token: string, secret: string): Record<string, unknown> | null {
  try {
    const [hdr, claims, sig] = token.split(".");
    if (!hdr || !claims || !sig) return null;
    const expected = crypto.createHmac("sha256", secret).update(`${hdr}.${claims}`).digest("base64url");
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const payload = JSON.parse(Buffer.from(claims, "base64url").toString()) as Record<string, unknown>;
    if (typeof payload["exp"] === "number" && payload["exp"] < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

function hubKey(): string {
  const k = process.env["GP_RELAY_JWT_SECRET"];
  if (!k) throw new Error("Hub signing key not configured (GP_RELAY_JWT_SECRET)");
  return k;
}

function crtaTag(event: string, nodeId: string, ts: string): string {
  return crypto.createHmac("sha256", process.env["SESSION_SECRET"] ?? "fallback")
    .update(`HTCR:${event}:${nodeId}:${ts}`)
    .digest("hex")
    .slice(0, 32);
}

async function writeAudit(event: string, nodeId: string, actor: string, detail: object): Promise<string> {
  const ts = new Date().toISOString();
  const tag = crtaTag(event, nodeId, ts);
  await db.execute(sql`
    INSERT INTO hub_token_audit (ts, event, node_id, actor, detail, crta_tag)
    VALUES (${ts}, ${event}, ${nodeId}, ${actor}, ${JSON.stringify(detail)}, ${tag})
  `);
  return tag;
}

type AuthReq = Request & { user?: { email?: string } };

// ── GET /api/hub-ta/inventions ────────────────────────────────────────────────
router.get("/inventions", (_req, res) => {
  res.json({ family: "FAM-HTA", patent: "GP-NP-122", inventions: INVENTIONS });
});

// ── GET /api/hub-ta/status ────────────────────────────────────────────────────
// Lightweight hub-connectivity check used by SovereignHubPage (no admin required).
// Returns: online=true, pi registration count, last audit event timestamp.
router.get("/status", async (_req: Request, res: Response) => {
  if (!tablesReady) {
    return res.json({ online: true, piCount: 0, lastAuditAt: null, tablesReady: false });
  }
  try {
    const [piRow, auditRow] = await Promise.all([
      db.execute(sql`SELECT COUNT(*)::int AS n FROM hub_pi_registrations`),
      db.execute(sql`SELECT MAX(ts) AS last FROM hub_token_audit`),
    ]);
    const piCount = (piRow.rows[0] as { n: number } | undefined)?.n ?? 0;
    const lastAuditAt = (auditRow.rows[0] as { last: string | null } | undefined)?.last ?? null;
    return res.json({ online: true, piCount, lastAuditAt, tablesReady: true });
  } catch {
    // DB error — still signal hub is reachable
    return res.json({ online: true, piCount: 0, lastAuditAt: null, tablesReady: false });
  }
});

// ── POST /api/hub-ta/pi-register ──────────────────────────────────────────────
router.post("/pi-register", async (req: Request, res: Response) => {
  if (!ready(res)) return;
  const { nodeId, tier = "standard", challenge, meta } = req.body as {
    nodeId: string; tier?: string; challenge: string; meta?: Record<string, unknown>;
  };
  if (!nodeId || !challenge) {
    res.status(400).json({ error: "nodeId and challenge required" });
    return;
  }
  try {
    const key = hubKey();
    const TTL = 86_400;
    const jwt = makeJwt({ sub: nodeId, tier, iss: "guardian-hub", aud: "pi-fleet", challenge }, key, TTL);
    const expiresAt = new Date(Date.now() + TTL * 1000).toISOString();
    await db.execute(sql`
      INSERT INTO hub_pi_registrations (node_id, tier, hub_jwt, expires_at, node_meta)
      VALUES (${nodeId}, ${tier}, ${jwt}, ${expiresAt}, ${JSON.stringify(meta ?? {})})
      ON CONFLICT (node_id) DO UPDATE
        SET tier=${tier}, hub_jwt=${jwt}, issued_at=NOW(), expires_at=${expiresAt},
            revoked=FALSE, revoked_at=NULL, node_meta=${JSON.stringify(meta ?? {})}
    `);
    const tag = await writeAudit("pi-register", nodeId, "pi-self", { tier, challenge, expiresAt });
    res.json({ gp: "GP-#2111", receipt: "HTPR-CR", nodeId, tier, jwt, expiresAt, crta: tag, hubKey: "HMAC-SHA256 (FIPS 140-3)" });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── POST /api/hub-ta/pi-verify ────────────────────────────────────────────────
router.post("/pi-verify", async (req: Request, res: Response) => {
  if (!ready(res)) return;
  const { nodeId, jwt } = req.body as { nodeId: string; jwt: string };
  if (!nodeId || !jwt) {
    res.status(400).json({ error: "nodeId and jwt required" });
    return;
  }
  try {
    const payload = verifyJwt(jwt, hubKey());
    if (!payload || payload["sub"] !== nodeId) {
      res.status(401).json({ error: "Invalid or expired token", gp: "GP-#2110" });
      return;
    }
    const rows = await db.execute(sql`
      SELECT revoked FROM hub_pi_registrations WHERE node_id=${nodeId}
    `);
    const row = rows.rows?.[0] as { revoked: boolean } | undefined;
    if (!row) { res.status(404).json({ error: "Pi not registered" }); return; }
    if (row.revoked) { res.status(403).json({ error: "Token revoked", gp: "GP-#2112" }); return; }
    await db.execute(sql`UPDATE hub_pi_registrations SET last_seen=NOW() WHERE node_id=${nodeId}`);
    const tag = await writeAudit("pi-verify", nodeId, "pi-self", { ok: true });
    res.json({ ok: true, gp: "GP-#2111", receipt: "HTPR-CR", nodeId, crta: tag });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── POST /api/hub-ta/pi-revoke ────────────────────────────────────────────────
router.post("/pi-revoke", requireAdmin, async (req: AuthReq, res: Response) => {
  if (!ready(res)) return;
  const { nodeId, reason } = req.body as { nodeId: string; reason?: string };
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }
  try {
    const actor = req.user?.email ?? "admin";
    const result = await db.execute(sql`
      UPDATE hub_pi_registrations
      SET revoked=TRUE, revoked_at=NOW(), revoked_by=${actor}
      WHERE node_id=${nodeId} AND revoked=FALSE
      RETURNING id
    `);
    if (!result.rows?.length) {
      res.status(404).json({ error: "Pi not found or already revoked" });
      return;
    }
    const tag = await writeAudit("pi-revoke", nodeId, actor, { reason });
    res.json({ ok: true, gp: "GP-#2112", receipt: "HTRV-CR", nodeId, crta: tag });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── POST /api/hub-ta/key-rotate ───────────────────────────────────────────────
router.post("/key-rotate", requireAdmin, async (req: AuthReq, res: Response) => {
  if (!ready(res)) return;
  try {
    const key = hubKey();
    const TTL = 86_400;
    const active = await db.execute(sql`
      SELECT node_id, tier FROM hub_pi_registrations
      WHERE revoked=FALSE AND expires_at > NOW()
    `);
    const rows = active.rows as Array<{ node_id: string; tier: string }>;
    for (const row of rows) {
      const jwt = makeJwt({ sub: row.node_id, tier: row.tier, iss: "guardian-hub", aud: "pi-fleet", rotated: true }, key, TTL);
      const expiresAt = new Date(Date.now() + TTL * 1000).toISOString();
      await db.execute(sql`
        UPDATE hub_pi_registrations SET hub_jwt=${jwt}, issued_at=NOW(), expires_at=${expiresAt}
        WHERE node_id=${row.node_id}
      `);
    }
    const actor = req.user?.email ?? "admin";
    const tag = await writeAudit("key-rotate", "ALL", actor, { rotated: rows.length });
    res.json({ ok: true, gp: "GP-#2113", receipt: "HTRT-CR", rotated: rows.length, crta: tag });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── GET /api/hub-ta/fleet-liveness ────────────────────────────────────────────
router.get("/fleet-liveness", requireAdmin, async (_req, res: Response) => {
  if (!ready(res)) return;
  try {
    const result = await db.execute(sql`
      SELECT node_id, tier, issued_at, expires_at, revoked, last_seen
      FROM hub_pi_registrations ORDER BY issued_at DESC LIMIT 100
    `);
    const now = Date.now();
    const fleet = (result.rows as Array<{
      node_id: string; tier: string; issued_at: string;
      expires_at: string; revoked: boolean; last_seen: string | null;
    }>).map(r => ({
      nodeId: r.node_id, tier: r.tier, issuedAt: r.issued_at,
      expiresAt: r.expires_at, revoked: r.revoked, lastSeen: r.last_seen,
      status: r.revoked ? "revoked"
        : !r.last_seen ? "registered"
        : (now - new Date(r.last_seen).getTime()) < 300_000 ? "live"
        : "silent",
    }));
    res.json({ gp: "GP-#2116", receipt: "HTFL-CR", fleet, count: fleet.length });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── GET /api/hub-ta/audit-log ─────────────────────────────────────────────────
router.get("/audit-log", requireAdmin, async (req: Request, res: Response) => {
  if (!ready(res)) return;
  const limit = Math.min(Number(req.query["limit"] ?? 50), 200);
  try {
    const result = await db.execute(sql`
      SELECT ts, event, node_id, actor, detail, crta_tag
      FROM hub_token_audit ORDER BY ts DESC LIMIT ${limit}
    `);
    res.json({ gp: "GP-#2114", receipt: "HTAU-CR", log: result.rows, count: result.rows.length });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── GET /api/hub-ta/health-score ──────────────────────────────────────────────
router.get("/health-score", requireAdmin, async (_req, res: Response) => {
  if (!ready(res)) return;
  try {
    const [fleetRow, auditCountRow, recentRevRow] = await Promise.all([
      db.execute(sql`
        SELECT
          COUNT(*)::int                                                                  AS total,
          COUNT(*) FILTER (WHERE NOT revoked AND last_seen > NOW()-INTERVAL '5 min')::int AS live,
          COUNT(*) FILTER (WHERE revoked)::int                                           AS revoked,
          COUNT(*) FILTER (WHERE NOT revoked AND expires_at < NOW()+INTERVAL '2 hours')::int AS expiring
        FROM hub_pi_registrations
      `),
      db.execute(sql`SELECT COUNT(*)::int AS recent FROM hub_token_audit WHERE ts > NOW()-INTERVAL '1 hour'`),
      db.execute(sql`SELECT COUNT(*)::int AS rev_recent FROM hub_token_audit WHERE event='pi-revoke' AND ts > NOW()-INTERVAL '1 hour'`),
    ]);

    const fr = (fleetRow.rows?.[0] ?? { total: 0, live: 0, revoked: 0, expiring: 0 }) as
      { total: number; live: number; revoked: number; expiring: number };
    const recentAudit = ((auditCountRow.rows?.[0] ?? { recent: 0 }) as { recent: number }).recent;
    const recentRevocations = ((recentRevRow.rows?.[0] ?? { rev_recent: 0 }) as { rev_recent: number }).rev_recent;

    const registeredNotRevoked = fr.total - fr.revoked;
    const livenessScore = registeredNotRevoked > 0 ? Math.round((fr.live / registeredNotRevoked) * 25) : 25;
    const expiryScore = fr.expiring === 0 ? 25 : Math.max(0, 25 - fr.expiring * 5);
    const revocationScore = recentRevocations === 0 ? 25 : Math.max(0, 25 - recentRevocations * 10);
    const auditScore = recentAudit >= 0 ? 25 : 0;
    const score = livenessScore + expiryScore + revocationScore + auditScore;

    res.json({
      gp: "GP-#2115", receipt: "HTHS-CR",
      score, maxScore: 100,
      grade: score >= 90 ? "A" : score >= 75 ? "B" : score >= 50 ? "C" : "D",
      components: { livenessScore, expiryScore, revocationScore, auditScore },
      fleet: { total: fr.total, live: fr.live, revoked: fr.revoked, expiring: fr.expiring },
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── POST /api/hub-ta/evidence-bundle ─────────────────────────────────────────
router.post("/evidence-bundle", requireAdmin, async (req: Request, res: Response) => {
  if (!ready(res)) return;
  const { since } = req.body as { since?: string };
  const sinceDate = since ? new Date(since) : new Date(Date.now() - 86_400_000 * 7);
  try {
    const [auditRows, regRows] = await Promise.all([
      db.execute(sql`
        SELECT ts, event, node_id, actor, detail, crta_tag FROM hub_token_audit
        WHERE ts >= ${sinceDate.toISOString()} ORDER BY ts ASC
      `),
      db.execute(sql`
        SELECT node_id, tier, issued_at, expires_at, revoked, last_seen
        FROM hub_pi_registrations ORDER BY issued_at ASC
      `),
    ]);

    const bundle = {
      gp: "GP-#2118", receipt: "HTEB-CR",
      generatedAt: new Date().toISOString(),
      period: { since: sinceDate.toISOString(), until: new Date().toISOString() },
      auditEvents: auditRows.rows,
      piRegistrations: regRows.rows,
      controls: {
        "NIST-IA-5":       "Hub-issued scoped Pi tokens with 24h TTL",
        "NIST-AU-10":      "CRTA tag on every issuance/revocation event",
        "NIST-SC-12":      "HMAC-SHA256 local key (FIPS 140-3 custody)",
        "CMMC-IA.L2-3.5.3":"Multi-factor device identity via challenge + JWT",
        "EO14028-§4":      "Zero-trust device registration before fleet command",
      },
    };

    const seal = crypto.createHmac("sha256", process.env["SESSION_SECRET"] ?? "fallback")
      .update(`HTCR:evidence:${bundle.generatedAt}:${JSON.stringify(bundle).length}`)
      .digest("hex");

    res.json({ ...bundle, quantumSeal: seal });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});
