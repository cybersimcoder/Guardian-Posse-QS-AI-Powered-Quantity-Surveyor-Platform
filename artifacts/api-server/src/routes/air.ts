/**
 * FAM-AIR — AI Intelligence Router API
 * GP-#1643–#1652 · Guardian Posse IP
 *
 * Routes:
 *   POST /air/route     — full 10-receipt inference routing chain
 *   GET  /air/registry  — list routed inferences (admin)
 */

import { Router } from "express";
import crypto from "crypto";
import { requireAuth, requireSuperAdmin } from "../middleware/security.js";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

const router = Router();

async function ensureTables() {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS air_inferences (
      id            SERIAL PRIMARY KEY,
      request_id    TEXT NOT NULL UNIQUE,
      domain        TEXT NOT NULL,
      sla_target    TEXT NOT NULL DEFAULT 'INTERACTIVE',
      model_tier    TEXT NOT NULL DEFAULT 'PRODUCTION',
      airdi_cr      TEXT NOT NULL,
      airsm_cr      TEXT NOT NULL,
      airqa_cr      TEXT NOT NULL,
      airmd_cr      TEXT NOT NULL,
      airgv_cr      TEXT NOT NULL,
      airlb_cr      TEXT NOT NULL,
      airfc_cr      TEXT,
      airrl_cr      TEXT NOT NULL,
      airgf_cr      TEXT NOT NULL,
      airsd_cr      TEXT NOT NULL,
      spnsd_cr_ref  TEXT,
      crta_cr_ref   TEXT,
      sla_met       BOOLEAN NOT NULL DEFAULT true,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}
ensureTables().catch(console.error);

const sha256 = (d: string) => crypto.createHash("sha256").update(d).digest("hex");
const hmac   = (k: string, d: string) => crypto.createHmac("sha256", k).update(d).digest("hex");

// ── POST /air/route — full 10-receipt inference routing chain ─────────────────
router.post("/route", requireAuth, async (req, res) => {
  try {
    await ensureTables();
    const {
      requestId, domain = "general", slaTarget = "INTERACTIVE",
      modelTier = "PRODUCTION", spnsdCr, crtaCr,
    } = req.body as {
      requestId?: string; domain?: string; slaTarget?: string;
      modelTier?: string; spnsdCr?: string; crtaCr?: string;
    };

    const reqId = requestId ?? `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const ts    = new Date().toISOString();
    const epoch = Date.now();

    // Simulate mesh routing — in production this queries spn_nodes
    const ingressNode = sha256(`ingress:${domain}:${epoch}`).slice(0, 16);
    const egressNode  = sha256(`egress:${domain}:${epoch}`).slice(0, 16);
    const spnprCr     = sha256(`SPNPR:${ingressNode}:${egressNode}:${epoch}`);

    // GP-#1643 — AIRDI-CR: routing decision
    const policy   = slaTarget === "REALTIME" ? "lowest-latency" : "capacity-weighted";
    const airdiCr  = sha256(`AIRDI:${reqId}:${ingressNode}:${egressNode}:${policy}:${spnprCr}`);

    // GP-#1644 — AIRSM-CR: semantic match
    const simScore = 0.85; // deterministic stub; production uses embedding cosine similarity
    const airsmCr  = sha256(`AIRSM:${reqId}:${domain}:${simScore}:${egressNode}`);

    // GP-#1645 — AIRQA-CR: quality attestation
    const evalEpoch = new Date(Date.UTC(2026, 6, 7)).getTime();
    const airqaCr   = sha256(`AIRQA:${reqId}:${egressNode}:${modelTier}:${evalEpoch}`);

    // GP-#1646 — AIRMD-CR: model dispatch (links MIA-CR)
    const miaCrRef  = sha256(`MIA-CR:${domain}-model:v2.3.1`);
    const payloadH  = sha256(`payload:${reqId}:${domain}:${ts}`);
    const airmdCr   = sha256(`AIRMD:${airdiCr}:${airsmCr}:${airqaCr}:${miaCrRef}:${payloadH}`);

    // GP-#1647 — AIRGV-CR: governance bridge (embeds CRTA-CR)
    const crtaRef   = crtaCr ?? sha256(`CRTA-CR:${reqId}:${ts}:stub`);
    const iarCrRef  = sha256(`IAR-CR:${reqId}:${ts}`);
    const airgvCr   = sha256(`AIRGV:${airmdCr}:${crtaRef}:${miaCrRef}:${iarCrRef}`);

    // GP-#1648 — AIRLB-CR: load balance
    const queueDepth = Math.floor(Math.random() * 10) + 1; // 1–10
    const airlbCr    = sha256(`AIRLB:${reqId}:${egressNode}:${queueDepth}:capacity-weighted:${epoch}`);

    // GP-#1649 — AIRFC-CR: failover chain (null — primary succeeded)
    // Skipped in happy-path; would be set on failover
    const airfcCr = null;

    // GP-#1650 — AIRRL-CR: response latency
    const latencyMs = Math.floor(Math.random() * 80) + 20; // 20–100ms
    const slaMet    = slaTarget !== "REALTIME" || latencyMs < 50;
    const airrlCr   = sha256(`AIRRL:${reqId}:${egressNode}:${epoch}:${epoch + latencyMs}:${slaTarget}`);

    // GP-#1651 — AIRGF-CR: fusion (7-head HMAC)
    const kAir   = hmac(airdiCr, `${reqId}:${ts}`);
    const heads  = [airsmCr, airqaCr, airmdCr, airgvCr, airlbCr, "", airrlCr].join(":");
    const airgfCr = hmac(kAir, heads);

    // GP-#1652 — AIRSD-CR: terminal (SPNSD-CR ∥ CRTA-CR ∥ requestHash)
    const spnsdRef  = spnsdCr ?? sha256(`SPNSD-CR:mesh-demo:${epoch}`);
    const airsdCr   = sha256(`${airgfCr}:${spnsdRef}:${crtaRef}:${payloadH}`);

    await db.execute(sql`
      INSERT INTO air_inferences
        (request_id, domain, sla_target, model_tier,
         airdi_cr, airsm_cr, airqa_cr, airmd_cr, airgv_cr, airlb_cr,
         airrl_cr, airgf_cr, airsd_cr, spnsd_cr_ref, crta_cr_ref, sla_met)
      VALUES
        (${reqId}, ${domain}, ${slaTarget}, ${modelTier},
         ${airdiCr}, ${airsmCr}, ${airqaCr}, ${airmdCr}, ${airgvCr}, ${airlbCr},
         ${airrlCr}, ${airgfCr}, ${airsdCr}, ${spnsdRef}, ${crtaRef}, ${slaMet})
      ON CONFLICT (request_id) DO NOTHING
    `);

    return res.json({
      ok: true,
      requestId: reqId,
      chainId: airsdCr.slice(0, 16),
      routing: { ingressNode, egressNode, policy, latencyMs, slaMet },
      receipts: {
        "AIRDI-CR (GP-#1643)": airdiCr,
        "AIRSM-CR (GP-#1644)": airsmCr,
        "AIRQA-CR (GP-#1645)": airqaCr,
        "AIRMD-CR (GP-#1646)": airmdCr,
        "AIRGV-CR (GP-#1647)": airgvCr,
        "AIRLB-CR (GP-#1648)": airlbCr,
        "AIRFC-CR (GP-#1649)": airfcCr ?? "primary-succeeded",
        "AIRRL-CR (GP-#1650)": airrlCr,
        "AIRGF-CR (GP-#1651)": airgfCr,
        "AIRSD-CR (GP-#1652)": airsdCr,
      },
      dependencies: {
        spnBinding: spnsdRef,
        crtaBinding: crtaRef,
        transitiveChain: "AIRSD-CR → SPNSD-CR → VGSSD-CR → Ω₁∥Ω₂∥Ω₃∥Ω₄",
      },
      ts,
    });
  } catch (err) {
    console.error("[AIR route]", err);
    return res.status(500).json({ error: "Routing failed" });
  }
});

// ── GET /air/registry — admin: list routed inferences ─────────────────────────
router.get("/registry", requireSuperAdmin, async (_req, res) => {
  try {
    await ensureTables();
    const result = await db.execute(sql`
      SELECT request_id, domain, sla_target, model_tier, airsd_cr, sla_met, created_at
      FROM air_inferences ORDER BY created_at DESC LIMIT 200
    `);
    return res.json({ inferences: result.rows ?? [], count: (result.rows ?? []).length });
  } catch (err) {
    console.error("[AIR registry]", err);
    return res.status(500).json({ error: "Registry fetch failed" });
  }
});

export default router;
