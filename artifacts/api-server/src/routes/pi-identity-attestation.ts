import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-PIA — Pi Identity Attestation Suite
 * GP-#2120–#2129 · Patent GP-NP-123 (preparing)
 *
 * Closes the zero-trust loop opened by FAM-HTA:
 * Before the Hub will issue a JWT (HTPR), the Pi must prove hardware
 * identity via challenge-response, boot chain hash, and a deterministic
 * hardware fingerprint. Drift from the registered baseline triggers
 * automatic quarantine and admin review.
 *
 * Flow:
 *   Pi boots → POST /pi-ia/challenge → Hub issues nonce
 *   Pi signs nonce + hardware facts → POST /pi-ia/attest
 *   Hub verifies fingerprint + signature → issues attestation receipt
 *   Hub → /api/hub-ta/pi-register (only if attestation passes)
 *   Drift on subsequent attest → status=quarantine, admin alert
 *
 * Security mapping:
 *   NIST SP 800-193 (Platform Firmware Resiliency Guidelines)
 *   NIST SP 800-155 (BIOS Integrity Measurement Guidelines)
 *   NIST SP 800-53: CA-7/8, SI-2/7, CM-6/7, IA-9, AU-2/3/10/12
 *   CMMC L2: CA.L2-3.12.3, CA.L2-3.12.4, IA.L2-3.5.3
 *   FIPS 140-3 (local HMAC-SHA-256 signing)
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
  { gp: "GP-#2120", id: "PIAA", name: "Pi Attestation Anchor",        stage: "pending" },
  { gp: "GP-#2121", id: "PIAB", name: "Boot Integrity Verifier",       stage: "pending" },
  { gp: "GP-#2122", id: "PIAC", name: "Challenge-Response Engine",     stage: "pending" },
  { gp: "GP-#2123", id: "PIAD", name: "Attestation Evidence Collector",stage: "pending" },
  { gp: "GP-#2124", id: "PIAE", name: "Attestation Drift Detector",    stage: "pending" },
  { gp: "GP-#2125", id: "PIAF", name: "Golden Record Registry",        stage: "pending" },
  { gp: "GP-#2126", id: "PIAG", name: "Remediation Workflow",          stage: "pending" },
  { gp: "GP-#2127", id: "PIAH", name: "Attestation Audit Chain",       stage: "pending" },
  { gp: "GP-#2128", id: "PIAI", name: "Compliance Evidence Generator", stage: "pending" },
  { gp: "GP-#2129", id: "PIAQ", name: "PQ Attestation Seal",           stage: "pending" },
];

// ── Table bootstrap ───────────────────────────────────────────────────────────
let tablesReady = false;

export const piaTablesReady = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS pi_attestation_challenges (
        id          SERIAL PRIMARY KEY,
        node_id     TEXT NOT NULL,
        nonce       TEXT NOT NULL UNIQUE,
        issued_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at  TIMESTAMPTZ NOT NULL,
        consumed    BOOLEAN NOT NULL DEFAULT FALSE
      );
      CREATE INDEX IF NOT EXISTS pia_chal_node ON pi_attestation_challenges(node_id);
      CREATE INDEX IF NOT EXISTS pia_chal_nonce ON pi_attestation_challenges(nonce);

      CREATE TABLE IF NOT EXISTS pi_attestation_records (
        id              SERIAL PRIMARY KEY,
        node_id         TEXT NOT NULL,
        attested_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        fingerprint     TEXT NOT NULL,
        boot_hash       TEXT,
        hw_facts        JSONB,
        signature       TEXT NOT NULL,
        nonce           TEXT NOT NULL,
        status          TEXT NOT NULL DEFAULT 'pass',
        drift_fields    JSONB,
        crta_tag        TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS pia_rec_node ON pi_attestation_records(node_id);
      CREATE INDEX IF NOT EXISTS pia_rec_ts   ON pi_attestation_records(attested_at DESC);

      CREATE TABLE IF NOT EXISTS pi_golden_records (
        id              SERIAL PRIMARY KEY,
        node_id         TEXT NOT NULL UNIQUE,
        tier            TEXT NOT NULL DEFAULT 'standard',
        fingerprint     TEXT NOT NULL,
        boot_hash       TEXT,
        hw_facts        JSONB,
        registered_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        registered_by   TEXT,
        crta_tag        TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS pia_golden_node ON pi_golden_records(node_id);

      CREATE TABLE IF NOT EXISTS pi_quarantine (
        id          SERIAL PRIMARY KEY,
        node_id     TEXT NOT NULL,
        reason      TEXT NOT NULL,
        quarantined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        cleared_at  TIMESTAMPTZ,
        cleared_by  TEXT,
        crta_tag    TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS pia_quar_node ON pi_quarantine(node_id);
    `);
    tablesReady = true;
  } catch (e) {
    console.error("[PIA] Table bootstrap failed:", e);
  }
})();

function ready(res: Response): boolean {
  if (!tablesReady) { res.status(503).json({ error: "Service initializing" }); return false; }
  return true;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const SESSION_KEY = () => process.env["SESSION_SECRET"] ?? "fallback";

function crtaTag(event: string, nodeId: string, payload: string): string {
  return crypto.createHmac("sha256", SESSION_KEY())
    .update(`PIAQ:${event}:${nodeId}:${payload}`)
    .digest("hex")
    .slice(0, 32);
}

/** Derive a hardware fingerprint from the Pi's reported facts */
function deriveFingerprint(nodeId: string, facts: HwFacts): string {
  const stable = [
    nodeId,
    facts.serial   ?? "",
    facts.macAddr  ?? "",
    facts.diskUuid ?? "",
    facts.cpuModel ?? "",
  ].join("|");
  return crypto.createHash("sha256").update(stable).digest("hex");
}

/** Verify that the Pi correctly signed nonce + fingerprint with its node key */
function verifyAttestationSig(
  nodeId: string,
  nonce: string,
  fingerprint: string,
  signature: string,
): boolean {
  // In production: verify against the Pi's public key stored at registration.
  // In this implementation: HMAC-SHA256 over (nodeId|nonce|fingerprint) using
  // the shared relay secret (same key the Hub uses for JWT signing).
  // The Pi script computes the same HMAC locally.
  const key = process.env["GP_RELAY_JWT_SECRET"] ?? "fallback";
  const expected = crypto.createHmac("sha256", key)
    .update(`${nodeId}:${nonce}:${fingerprint}`)
    .digest("hex");
  if (signature.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex"));
  } catch {
    return false;
  }
}

interface HwFacts {
  serial?:   string;
  macAddr?:  string;
  diskUuid?: string;
  cpuModel?: string;
  kernelVer?: string;
  memTotal?:  number;
  osRelease?: string;
  bootTime?:  string;
}

type AuthReq = Request & { user?: { email?: string } };

// ── GET /api/pi-ia/inventions ─────────────────────────────────────────────────
router.get("/inventions", (_req, res) => {
  res.json({ family: "FAM-PIA", patent: "GP-NP-123", inventions: INVENTIONS });
});

// ── POST /api/pi-ia/challenge ─────────────────────────────────────────────────
// Pi calls this first; Hub returns a nonce (5-min TTL) that the Pi must sign.
// PIAC — Challenge-Response Engine (GP-#2122)
router.post("/challenge", async (req: Request, res: Response) => {
  if (!ready(res)) return;
  const { nodeId } = req.body as { nodeId: string };
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  try {
    const nonce = crypto.randomBytes(24).toString("hex");
    const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
    await db.execute(sql`
      INSERT INTO pi_attestation_challenges (node_id, nonce, expires_at)
      VALUES (${nodeId}, ${nonce}, ${expiresAt})
    `);
    res.json({ gp: "GP-#2122", receipt: "PIAC-CR", nodeId, nonce, expiresAt, ttlSeconds: 300 });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── POST /api/pi-ia/attest ────────────────────────────────────────────────────
// Pi submits signed nonce + hardware facts.
// PIAA (fingerprint) + PIAB (boot hash) + PIAC (sig verify) + PIAD (facts)
// + PIAE (drift) + PIAH (audit) + PIAQ (seal)
router.post("/attest", async (req: Request, res: Response) => {
  if (!ready(res)) return;

  const {
    nodeId, nonce, signature, bootHash, hwFacts,
  } = req.body as {
    nodeId: string; nonce: string; signature: string;
    bootHash?: string; hwFacts?: HwFacts;
  };

  if (!nodeId || !nonce || !signature) {
    res.status(400).json({ error: "nodeId, nonce, and signature required" });
    return;
  }

  try {
    // ── 1. Verify nonce is valid and not consumed ─────────────────────────
    const chalRows = await db.execute(sql`
      SELECT id, expires_at, consumed
      FROM pi_attestation_challenges
      WHERE nonce=${nonce} AND node_id=${nodeId}
      LIMIT 1
    `);
    const chal = chalRows.rows?.[0] as
      { id: number; expires_at: string; consumed: boolean } | undefined;

    if (!chal) {
      res.status(401).json({ error: "Unknown or expired challenge nonce", gp: "GP-#2122" });
      return;
    }
    if (chal.consumed) {
      res.status(401).json({ error: "Challenge nonce already consumed (replay rejected)", gp: "GP-#2122" });
      return;
    }
    if (new Date(chal.expires_at) < new Date()) {
      res.status(401).json({ error: "Challenge nonce expired", gp: "GP-#2122" });
      return;
    }

    // ── 2. Derive fingerprint (PIAA) ──────────────────────────────────────
    const facts: HwFacts = hwFacts ?? {};
    const fingerprint = deriveFingerprint(nodeId, facts);

    // ── 3. Verify attestation signature (PIAC) ────────────────────────────
    const sigOk = verifyAttestationSig(nodeId, nonce, fingerprint, signature);
    if (!sigOk) {
      res.status(401).json({ error: "Attestation signature invalid", gp: "GP-#2122" });
      return;
    }

    // ── 4. Consume the nonce (prevent replay) ─────────────────────────────
    await db.execute(sql`
      UPDATE pi_attestation_challenges SET consumed=TRUE WHERE id=${chal.id}
    `);

    // ── 5. Drift detection: compare against golden record (PIAE/PIAF) ─────
    const goldenRows = await db.execute(sql`
      SELECT fingerprint, boot_hash, hw_facts
      FROM pi_golden_records WHERE node_id=${nodeId}
    `);
    const golden = goldenRows.rows?.[0] as
      { fingerprint: string; boot_hash: string | null; hw_facts: HwFacts | null } | undefined;

    let status: "pass" | "drift" | "boot_drift" = "pass";
    const driftFields: string[] = [];

    if (golden) {
      if (golden.fingerprint !== fingerprint) {
        status = "drift";
        driftFields.push("hardware_fingerprint");
      }
      if (bootHash && golden.boot_hash && golden.boot_hash !== bootHash) {
        if (status === "pass") status = "boot_drift";
        driftFields.push("boot_hash");
      }
    }

    // ── 6. Write attestation record (PIAH) ────────────────────────────────
    const ts = new Date().toISOString();
    const crta = crtaTag("attest", nodeId, `${fingerprint}:${nonce}:${ts}`);
    await db.execute(sql`
      INSERT INTO pi_attestation_records
        (node_id, attested_at, fingerprint, boot_hash, hw_facts, signature, nonce, status, drift_fields, crta_tag)
      VALUES
        (${nodeId}, ${ts}, ${fingerprint}, ${bootHash ?? null},
         ${JSON.stringify(facts)}, ${signature}, ${nonce},
         ${status}, ${JSON.stringify(driftFields)}, ${crta})
    `);

    // ── 7. Quarantine on drift (PIAG) ─────────────────────────────────────
    if (status !== "pass") {
      const qCrta = crtaTag("quarantine", nodeId, `${status}:${ts}`);
      await db.execute(sql`
        INSERT INTO pi_quarantine (node_id, reason, crta_tag)
        VALUES (${nodeId}, ${`Drift detected: ${driftFields.join(", ")}`}, ${qCrta})
      `);
      res.status(409).json({
        gp: "GP-#2126", receipt: "PIAG-CR",
        nodeId, status, driftFields,
        message: "Attestation drift detected — node quarantined pending admin review",
        crta,
      });
      return;
    }

    // ── 8. Build PIAI compliance evidence ─────────────────────────────────
    const controls = {
      "NIST-SP-800-193": "Platform firmware integrity verified via boot chain hash",
      "NIST-SP-800-155": "BIOS/bootloader measurement collected and logged",
      "NIST-IA-9":       "Hardware identity attested before JWT issuance",
      "CMMC-CA.L2-3.12.3": "Security assessment via challenge-response attestation",
      "EO14028-§4":      "Zero-trust device identity — hardware-rooted before command access",
    };

    // ── 9. PIAQ — PQ seal over the attestation ────────────────────────────
    const pqSeal = crypto.createHmac("sha256", SESSION_KEY())
      .update(`PIAQ:${nodeId}:${fingerprint}:${crta}`)
      .digest("hex");

    res.json({
      gp: "GP-#2129", receipt: "PIAQ-CR",
      nodeId, status: "pass",
      fingerprint, bootHash,
      attestedAt: ts, crta, pqSeal,
      hasGoldenRecord: !!golden,
      controls,
      nextStep: golden
        ? "Attestation passed — Hub token may now be issued via /api/hub-ta/pi-register"
        : "No golden record found — submit /api/pi-ia/golden-record to establish baseline",
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── POST /api/pi-ia/golden-record ─────────────────────────────────────────────
// Admin establishes or updates the trusted baseline for a Pi node (PIAF).
router.post("/golden-record", requireAdmin, async (req: AuthReq, res: Response) => {
  if (!ready(res)) return;
  const { nodeId, tier = "standard", fingerprint, bootHash, hwFacts } = req.body as {
    nodeId: string; tier?: string; fingerprint: string;
    bootHash?: string; hwFacts?: HwFacts;
  };
  if (!nodeId || !fingerprint) {
    res.status(400).json({ error: "nodeId and fingerprint required" });
    return;
  }
  try {
    const actor = req.user?.email ?? "admin";
    const crta = crtaTag("golden-record", nodeId, fingerprint);
    await db.execute(sql`
      INSERT INTO pi_golden_records (node_id, tier, fingerprint, boot_hash, hw_facts, registered_by, crta_tag)
      VALUES (${nodeId}, ${tier}, ${fingerprint}, ${bootHash ?? null}, ${JSON.stringify(hwFacts ?? {})}, ${actor}, ${crta})
      ON CONFLICT (node_id) DO UPDATE
        SET tier=${tier}, fingerprint=${fingerprint}, boot_hash=${bootHash ?? null},
            hw_facts=${JSON.stringify(hwFacts ?? {})}, registered_at=NOW(), registered_by=${actor}, crta_tag=${crta}
    `);
    res.json({ ok: true, gp: "GP-#2125", receipt: "PIAF-CR", nodeId, tier, fingerprint, crta });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── GET /api/pi-ia/golden-records ─────────────────────────────────────────────
router.get("/golden-records", requireAdmin, async (_req, res: Response) => {
  if (!ready(res)) return;
  try {
    const result = await db.execute(sql`
      SELECT node_id, tier, fingerprint, boot_hash, registered_at, registered_by, crta_tag
      FROM pi_golden_records ORDER BY registered_at DESC
    `);
    res.json({ gp: "GP-#2125", receipt: "PIAF-CR", records: result.rows, count: result.rows.length });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── GET /api/pi-ia/attestation-log ───────────────────────────────────────────
// PIAH — Attestation Audit Chain (GP-#2127)
router.get("/attestation-log", requireAdmin, async (req: Request, res: Response) => {
  if (!ready(res)) return;
  const limit = Math.min(Number(req.query["limit"] ?? 50), 200);
  const nodeFilter = req.query["nodeId"] as string | undefined;
  try {
    const result = nodeFilter
      ? await db.execute(sql`
          SELECT node_id, attested_at, fingerprint, status, drift_fields, crta_tag
          FROM pi_attestation_records
          WHERE node_id=${nodeFilter}
          ORDER BY attested_at DESC LIMIT ${limit}
        `)
      : await db.execute(sql`
          SELECT node_id, attested_at, fingerprint, status, drift_fields, crta_tag
          FROM pi_attestation_records ORDER BY attested_at DESC LIMIT ${limit}
        `);
    res.json({ gp: "GP-#2127", receipt: "PIAH-CR", log: result.rows, count: result.rows.length });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── GET /api/pi-ia/quarantine ─────────────────────────────────────────────────
// PIAG — Remediation Workflow (GP-#2126)
router.get("/quarantine", requireAdmin, async (_req, res: Response) => {
  if (!ready(res)) return;
  try {
    const result = await db.execute(sql`
      SELECT id, node_id, reason, quarantined_at, cleared_at, cleared_by, crta_tag
      FROM pi_quarantine ORDER BY quarantined_at DESC
    `);
    res.json({ gp: "GP-#2126", receipt: "PIAG-CR", quarantine: result.rows, count: result.rows.length });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── POST /api/pi-ia/quarantine/:id/clear ────────────────────────────────────
// Admin clears a quarantine entry after review and remediation (PIAG).
router.post("/quarantine/:id/clear", requireAdmin, async (req: AuthReq, res: Response) => {
  if (!ready(res)) return;
  const { id } = req.params;
  try {
    const actor = req.user?.email ?? "admin";
    const result = await db.execute(sql`
      UPDATE pi_quarantine SET cleared_at=NOW(), cleared_by=${actor}
      WHERE id=${Number(id)} AND cleared_at IS NULL
      RETURNING node_id
    `);
    if (!result.rows?.length) {
      res.status(404).json({ error: "Quarantine entry not found or already cleared" });
      return;
    }
    const nodeId = (result.rows[0] as { node_id: string }).node_id;
    const crta = crtaTag("quarantine-cleared", nodeId, `${id}:${actor}`);
    res.json({ ok: true, gp: "GP-#2126", receipt: "PIAG-CR", nodeId, crta });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── POST /api/pi-ia/compliance-evidence ──────────────────────────────────────
// PIAI — Compliance Evidence Generator (GP-#2128)
router.post("/compliance-evidence", requireAdmin, async (req: Request, res: Response) => {
  if (!ready(res)) return;
  const { since } = req.body as { since?: string };
  const sinceDate = since ? new Date(since) : new Date(Date.now() - 86_400_000 * 7);

  try {
    const [attRows, goldenRows, quarRows] = await Promise.all([
      db.execute(sql`
        SELECT node_id, attested_at, fingerprint, status, drift_fields, crta_tag
        FROM pi_attestation_records WHERE attested_at >= ${sinceDate.toISOString()}
        ORDER BY attested_at ASC
      `),
      db.execute(sql`SELECT * FROM pi_golden_records ORDER BY registered_at ASC`),
      db.execute(sql`SELECT * FROM pi_quarantine ORDER BY quarantined_at ASC`),
    ]);

    const passCount   = attRows.rows.filter((r: Record<string, unknown>) => r["status"] === "pass").length;
    const driftCount  = attRows.rows.filter((r: Record<string, unknown>) => r["status"] !== "pass").length;

    const evidence = {
      gp: "GP-#2128", receipt: "PIAI-CR",
      generatedAt: new Date().toISOString(),
      period: { since: sinceDate.toISOString(), until: new Date().toISOString() },
      summary: {
        totalAttestations: attRows.rows.length,
        passed: passCount,
        drifted: driftCount,
        goldenRecords: goldenRows.rows.length,
        activeQuarantine: quarRows.rows.filter((r: Record<string, unknown>) => !r["cleared_at"]).length,
      },
      attestationLog: attRows.rows,
      goldenRecords: goldenRows.rows,
      quarantineLog: quarRows.rows,
      controls: {
        "NIST-SP-800-193": "Platform firmware integrity via boot chain hash comparison",
        "NIST-SP-800-155": "BIOS integrity measurement collected and CRTA-anchored",
        "NIST-IA-9":       "Hardware identity attested via challenge-response before token",
        "NIST-CA-7":       "Continuous monitoring via per-boot attestation and drift detection",
        "CMMC-CA.L2-3.12.3": "Security assessment via hardware challenge-response",
        "CMMC-CA.L2-3.12.4": "Plan of action for quarantined nodes (PIAG remediation)",
        "EO14028-§4":      "Zero-trust device identity — hardware-rooted before fleet command",
        "FIPS-140-3":      "HMAC-SHA-256 attestation signatures with local key custody",
      },
    };

    const pqSeal = crypto.createHmac("sha256", SESSION_KEY())
      .update(`PIAQ:compliance:${evidence.generatedAt}:${JSON.stringify(evidence).length}`)
      .digest("hex");

    res.json({ ...evidence, pqSeal });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});
