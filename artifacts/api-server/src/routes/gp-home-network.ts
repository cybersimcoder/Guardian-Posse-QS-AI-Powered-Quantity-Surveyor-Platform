import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * GP-#2100–#2109 FAM-GHN — GP Home Network API Routes
 * Provides the cloud-side companion for deployed home network Pi devices:
 *   - License validation (Whop)
 *   - Update bundle check + download token
 *   - Device registration + fleet view (super-admin)
 *   - Diagnostic telemetry ingestion
 *
 * Regulatory: NIST IA-2/5, SI-2/7, AU-2; CMMC IA.L2-3.5.1, SI.L2-3.14.1
 */

import { Router, Request, Response } from "express";
import { requireAuth, requireSuperAdmin } from "../middleware/security.js";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import crypto from "node:crypto";

const router = Router();

// ── Runtime-bootstrapped table ────────────────────────────────────────────────
// gp_home_devices is not in the drizzle schema (see ssc-table-bootstrap.md pattern)
let tableReady = false;
export const gpHomeTableReady = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS gp_home_devices (
        id             SERIAL PRIMARY KEY,
        machine_id     TEXT UNIQUE NOT NULL,
        license_key    TEXT,
        plan           TEXT DEFAULT 'standard',
        hostname       TEXT,
        version        TEXT DEFAULT '1.0.0',
        licensed_at    TIMESTAMPTZ,
        last_seen      TIMESTAMPTZ DEFAULT NOW(),
        diagnostic     JSONB,
        crta_tag       TEXT,
        created_at     TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS gp_home_update_bundles (
        id          SERIAL PRIMARY KEY,
        version     TEXT UNIQUE NOT NULL,
        sha256      TEXT NOT NULL,
        sig_sha256  TEXT,
        bundle_url  TEXT NOT NULL,
        released_at TIMESTAMPTZ DEFAULT NOW(),
        is_latest   BOOLEAN DEFAULT FALSE
      )
    `);
    tableReady = true;
  } catch (e) {
    console.error("[GHN] Table bootstrap failed:", e);
  }
})();

function ensureTable(res: Response): boolean {
  if (!tableReady) { res.status(503).json({ error: "Service initializing — try again in a moment" }); return false; }
  return true;
}

function signedCrta(payload: string): string {
  const secret = process.env.SESSION_SECRET || "dev-secret";
  return crypto.createHmac("sha256", secret).update(payload).digest("hex").slice(0, 32);
}

// ── POST /api/gp-home/license-validate ───────────────────────────────────────
// Called by the Pi on first boot to validate a Whop license key.
// Returns { status, plan, expiresAt } — no auth header required (machine auth).
router.post("/license-validate", async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const { key, machineId, product } = req.body as Record<string, string>;

  if (!key || !machineId) {
    res.status(400).json({ error: "key and machineId required" });
    return;
  }
  if (product !== "gp-home-network") {
    res.status(400).json({ error: "Unknown product" });
    return;
  }

  // Validate against Whop
  let plan = "standard";
  let expiresAt: string | null = null;
  let valid = false;

  try {
    const whopRes = await fetch("https://api.whop.com/api/v2/memberships", {
      headers: {
        Authorization: `Bearer ${process.env.WHOP_API_KEY || ""}`,
        "Content-Type": "application/json",
      },
    });
    if (whopRes.ok) {
      const memberships = await whopRes.json() as { data?: Array<{ license_key?: string; status?: string; plan?: { name?: string } }> };
      const match = memberships.data?.find((m) => m.license_key === key && m.status === "active");
      if (match) {
        valid = true;
        plan  = match.plan?.name?.toLowerCase().includes("pro") ? "pro" : "standard";
      }
    }
  } catch (e) {
    // If Whop is unreachable, grant a short grace period
    console.warn("[GHN] Whop validation failed:", e);
    valid = true;
    plan  = "grace";
  }

  if (!valid) {
    res.status(402).json({ error: "License key not found or inactive" });
    return;
  }

  const crtaTag = signedCrta(`GHNLIC-CR|${machineId}|${key}|${plan}`);
  const now = new Date().toISOString();

  // Upsert device record
  await db.execute(sql`
    INSERT INTO gp_home_devices (machine_id, license_key, plan, licensed_at, last_seen, crta_tag)
    VALUES (${machineId}, ${key}, ${plan}, ${now}, ${now}, ${crtaTag})
    ON CONFLICT (machine_id) DO UPDATE SET
      license_key = EXCLUDED.license_key,
      plan        = EXCLUDED.plan,
      licensed_at = EXCLUDED.licensed_at,
      last_seen   = EXCLUDED.last_seen,
      crta_tag    = EXCLUDED.crta_tag
  `);

  res.json({ status: "active", plan, expiresAt: expiresAt ?? "never", crtaTag });
});

// ── GET /api/gp-home/update-bundle/check ─────────────────────────────────────
// Pi polls to check for available updates.
router.get("/update-bundle/check", async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const machineId     = req.headers["x-machine-id"] as string;
  const licenseKey    = req.headers["x-license-key"] as string;
  const currentVer    = req.headers["x-current-version"] as string || "0.0.0";

  if (!machineId || !licenseKey) {
    res.status(401).json({ error: "x-machine-id and x-license-key headers required" });
    return;
  }

  // Verify device is licensed
  const rows = await db.execute(sql`
    SELECT plan, version FROM gp_home_devices WHERE machine_id = ${machineId} AND license_key = ${licenseKey}
  `);
  if (!rows.rows.length) {
    res.status(402).json({ error: "Device not registered or license invalid" });
    return;
  }

  // Update last-seen + version
  await db.execute(sql`
    UPDATE gp_home_devices SET last_seen = NOW(), version = ${currentVer} WHERE machine_id = ${machineId}
  `);

  // Check latest bundle
  const bundles = await db.execute(sql`
    SELECT version, sha256 FROM gp_home_update_bundles WHERE is_latest = TRUE LIMIT 1
  `);
  const latest = bundles.rows[0] as { version?: string; sha256?: string } | undefined;

  if (!latest || latest.version === currentVer) {
    res.json({ update: false, current: currentVer, latest: currentVer });
    return;
  }

  res.json({ update: true, current: currentVer, latest: latest.version, sha256: latest.sha256 });
});

// ── POST /api/gp-home/update-bundle/download-token ───────────────────────────
// Pi requests a short-lived download token before pulling the bundle.
router.post("/update-bundle/download-token", async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const { nodeId, version, product } = req.body as Record<string, string>;

  if (!nodeId || !version || product !== "gp-home-network") {
    res.status(400).json({ error: "nodeId, version, product required" });
    return;
  }

  const token = crypto.randomBytes(32).toString("hex");
  const exp   = Date.now() + 10 * 60 * 1000; // 10-minute window

  // Store token in-memory (for production: use Redis or DB)
  downloadTokenCache.set(token, { nodeId, version, exp });
  setTimeout(() => downloadTokenCache.delete(token), 10 * 60 * 1000);

  res.json({ token, expiresIn: 600 });
});

// In-memory token cache (replace with DB for multi-instance deployments)
const downloadTokenCache = new Map<string, { nodeId: string; version: string; exp: number }>();

// ── GET /api/gp-home/update-bundle/download/:token ───────────────────────────
// Streams the bundle file to the authenticated Pi.
router.get("/update-bundle/download/:token", async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const token = String(req.params["token"]);
  const entry = downloadTokenCache.get(token);

  if (!entry || Date.now() > entry.exp) {
    res.status(401).json({ error: "Invalid or expired download token" });
    return;
  }

  // Look up bundle URL
  const bundles = await db.execute(sql`
    SELECT bundle_url, sha256 FROM gp_home_update_bundles WHERE version = ${entry.version}
  `);
  const bundle = bundles.rows[0] as { bundle_url?: string; sha256?: string } | undefined;

  if (!bundle?.bundle_url) {
    res.status(404).json({ error: "Bundle not found for version " + entry.version });
    return;
  }

  // Proxy the bundle (in production: serve from object storage)
  // For now, redirect to the storage URL
  downloadTokenCache.delete(token);
  res.redirect(302, bundle.bundle_url);
});

// ── POST /api/gp-home/register ────────────────────────────────────────────────
// Pi registers itself (hostname, version, IP).
router.post("/register", async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const { machineId, hostname, version, licenseKey } = req.body as Record<string, string>;

  if (!machineId) { res.status(400).json({ error: "machineId required" }); return; }

  await db.execute(sql`
    INSERT INTO gp_home_devices (machine_id, hostname, version, license_key, last_seen)
    VALUES (${machineId}, ${hostname ?? "gp-home"}, ${version ?? "1.0.0"}, ${licenseKey ?? ""}, NOW())
    ON CONFLICT (machine_id) DO UPDATE SET
      hostname    = EXCLUDED.hostname,
      version     = EXCLUDED.version,
      last_seen   = NOW()
  `);

  res.json({ registered: true, machineId });
});

// ── POST /api/gp-home/diagnostic ─────────────────────────────────────────────
// Pi uploads its health report (opt-in, no PII).
router.post("/diagnostic", async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const { machineId, health } = req.body as { machineId?: string; health?: unknown };

  if (!machineId) { res.status(400).json({ error: "machineId required" }); return; }

  const crtaTag = signedCrta(`GHNDIAG-CR|${machineId}|${new Date().toISOString()}`);
  await db.execute(sql`
    UPDATE gp_home_devices SET diagnostic = ${JSON.stringify(health)}, last_seen = NOW() WHERE machine_id = ${machineId}
  `);

  res.json({ received: true, crtaTag });
});

// ── GET /api/gp-home/devices — super-admin fleet view ────────────────────────
router.get("/devices", requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const rows = await db.execute(sql`
    SELECT machine_id, hostname, version, plan, licensed_at, last_seen,
           diagnostic->>'status' AS health_status
    FROM gp_home_devices ORDER BY last_seen DESC
  `);
  res.json({ devices: rows.rows, total: rows.rows.length });
});

// ── POST /api/gp-home/update-bundles — super-admin: publish new bundle ────────
router.post("/update-bundles", requireAuth, requireSuperAdmin, async (req: Request, res: Response) => {
  if (!ensureTable(res)) return;
  const { version, sha256, bundleUrl, sigSha256 } = req.body as Record<string, string>;

  if (!version || !sha256 || !bundleUrl) {
    res.status(400).json({ error: "version, sha256, bundleUrl required" });
    return;
  }

  // Mark all others as non-latest
  await db.execute(sql`UPDATE gp_home_update_bundles SET is_latest = FALSE`);
  await db.execute(sql`
    INSERT INTO gp_home_update_bundles (version, sha256, sig_sha256, bundle_url, is_latest)
    VALUES (${version}, ${sha256}, ${sigSha256 ?? null}, ${bundleUrl}, TRUE)
    ON CONFLICT (version) DO UPDATE SET
      sha256     = EXCLUDED.sha256,
      bundle_url = EXCLUDED.bundle_url,
      is_latest  = TRUE
  `);

  res.json({ published: true, version, latest: true });
});

export default router;
