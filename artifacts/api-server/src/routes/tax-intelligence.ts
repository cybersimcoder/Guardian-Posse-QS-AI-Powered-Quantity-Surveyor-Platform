import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * FAM-TAX — Tax Intelligence Chain
 * GP-#2230–#2239 · Patent GP-NP-134 (preparing)
 *
 * Sovereign tax documentation engine for an AI Software Programming Agency.
 * Scoped for business + personal deductions typical of Arkansas-based operators:
 *   Section 179 hardware · R&D credits · QBI posture · Farming/agri equipment
 *   Solar ITC · Opportunity Zone investments · Benefits deductions
 *   Multi-model AI brief (GPT-5 lead + Claude + Gemini consensus)
 *   Audit-defense bundle · Fiscal year posture seal
 *
 * Inventions:
 *   TAXCP-CR (GP-#2230) — Cost Proof Receipt: seals Section 179 / hardware deduction
 *   TAXRD-CR (GP-#2231) — R&D Credit Chain: continuous dev activity log → Form 6765 trail
 *   TAXQBI-CR (GP-#2232) — QBI Posture Receipt: W-2 wages vs QBID threshold snapshot
 *   TAXAG-CR (GP-#2233) — Agri-Deduction Receipt: farming equipment → deduction seal
 *   TAXSOL-CR (GP-#2234) — Solar/ITC Receipt: Investment Tax Credit documentation
 *   TAXOZ-CR (GP-#2235) — Opportunity Zone Chain: OZ investment 180-day window seal
 *   TAXHSA-CR (GP-#2236) — Benefits Deduction Receipt: HSA/SEHI sealed elections
 *   TAXAI-CR  (GP-#2237) — AI Agent Tax Brief: GPT-5 + Claude + Gemini consensus brief
 *   TAXAUDIT-CR (GP-#2238) — Audit Defense Bundle: all TAX-CR receipts → auditor ZIP
 *   TAXQ-CR   (GP-#2239) — FAM-TAX Sovereign Deployment Receipt: FY posture chain seal
 *
 * Tax framework mapping:
 *   IRC §179 (Expensing of Depreciable Business Assets)
 *   IRC §41 (R&D Credit — Qualified Research Expenses)
 *   IRC §199A (Qualified Business Income Deduction)
 *   IRC §48 / §48E (Investment Tax Credit — Solar)
 *   IRC §1400Z-2 (Qualified Opportunity Zone Investment)
 *   IRC §1231 (Farm / Business Property)
 *   IRS Publication 946 (Depreciation) · Publication 535 (Business Expenses)
 *   NIST SP 800-53: AU-10 (Non-repudiation) · AU-3 (Audit record content)
 */

import { Router, type Request, type Response } from "express";
import { db, pool } from "@workspace/db";
import { sql } from "drizzle-orm";
import { requireAdmin } from "../middleware/security.js";
import crypto from "node:crypto";

const router = Router();
export default router;

// ── GP Inventory ──────────────────────────────────────────────────────────────
const INVENTIONS = [
  { gp: "GP-#2230", id: "TAXCP",    name: "Cost Proof Receipt",                stage: "pending" },
  { gp: "GP-#2231", id: "TAXRD",    name: "R&D Credit Chain",                  stage: "pending" },
  { gp: "GP-#2232", id: "TAXQBI",   name: "QBI Posture Receipt",               stage: "pending" },
  { gp: "GP-#2233", id: "TAXAG",    name: "Agri-Deduction Receipt",            stage: "pending" },
  { gp: "GP-#2234", id: "TAXSOL",   name: "Solar/ITC Receipt",                 stage: "pending" },
  { gp: "GP-#2235", id: "TAXOZ",    name: "Opportunity Zone Chain",            stage: "pending" },
  { gp: "GP-#2236", id: "TAXHSA",   name: "Benefits Deduction Receipt",        stage: "pending" },
  { gp: "GP-#2237", id: "TAXAI",    name: "AI Agent Tax Brief",                stage: "pending" },
  { gp: "GP-#2238", id: "TAXAUDIT", name: "Audit Defense Bundle",              stage: "pending" },
  { gp: "GP-#2239", id: "TAXQ",     name: "FAM-TAX Sovereign Deployment Seal", stage: "pending" },
];

// ── Helpers ───────────────────────────────────────────────────────────────────
const HMAC_KEY = process.env.SESSION_SECRET ?? "gp-tax-hmac-key";

function hmac(payload: string): string {
  return crypto.createHmac("sha256", HMAC_KEY).update(payload).digest("hex");
}

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

function crtaTag(id: string, payload: object): string {
  const canon = JSON.stringify({ id, ts: new Date().toISOString(), ...payload });
  return `${id}-CRTA:${hmac(canon)}`;
}

function nowIso() { return new Date().toISOString(); }

const CURRENT_FY = new Date().getFullYear();

// ── Table bootstrap ───────────────────────────────────────────────────────────
let tablesReady = false;

export const taxTablesReady = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    // Split into individual pool.query() calls — drizzle db.execute with ${param}
    // creates a prepared statement that cannot run multiple commands at once.
    await pool.query(`
      CREATE TABLE IF NOT EXISTS tax_deductions (
        id               SERIAL PRIMARY KEY,
        type             TEXT NOT NULL,
        description      TEXT NOT NULL,
        amount           NUMERIC(15,2),
        tax_year         INT NOT NULL DEFAULT ${CURRENT_FY},
        asset_name       TEXT,
        placed_in_service TIMESTAMPTZ,
        business_use_pct NUMERIC(5,2) DEFAULT 100,
        irc_section      TEXT,
        docs             JSONB,
        crta_tag         TEXT NOT NULL,
        logged_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS tax_ded_type ON tax_deductions(type)`);
    await pool.query(`CREATE INDEX IF NOT EXISTS tax_ded_year ON tax_deductions(tax_year)`);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS tax_briefs (
        id                SERIAL PRIMARY KEY,
        fy                INT NOT NULL,
        lead_model        TEXT NOT NULL DEFAULT 'gpt-4o',
        verdict           TEXT NOT NULL,
        estimated_savings NUMERIC(15,2),
        agent_votes       JSONB NOT NULL,
        summary           TEXT NOT NULL,
        deduction_ids     JSONB,
        crta_tag          TEXT NOT NULL,
        generated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS tax_brief_fy ON tax_briefs(fy)`);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS tax_agri_assets (
        id               SERIAL PRIMARY KEY,
        asset_name       TEXT NOT NULL,
        asset_type       TEXT NOT NULL,
        purchase_date    TIMESTAMPTZ,
        cost             NUMERIC(15,2),
        section_179      BOOLEAN DEFAULT TRUE,
        business_use_pct NUMERIC(5,2) DEFAULT 100,
        location         TEXT,
        state            TEXT NOT NULL DEFAULT 'AR',
        crta_tag         TEXT NOT NULL,
        logged_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS tax_agri_type ON tax_agri_assets(asset_type)`);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS tax_oz_investments (
        id                    SERIAL PRIMARY KEY,
        fund_name             TEXT NOT NULL,
        state                 TEXT NOT NULL DEFAULT 'AR',
        investment_date       TIMESTAMPTZ NOT NULL,
        amount                NUMERIC(15,2),
        window_180_expires    TIMESTAMPTZ,
        step_up_eligible_at   TIMESTAMPTZ,
        exclusion_eligible_at TIMESTAMPTZ,
        basis_notes           TEXT,
        crta_tag              TEXT NOT NULL,
        logged_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS tax_oz_state ON tax_oz_investments(state)`);
    tablesReady = true;
  } catch (err) {
    console.error("[FAM-TAX] table bootstrap error:", err);
  }
})();

function assertReady(res: Response): boolean {
  if (!tablesReady) {
    res.status(503).json({ error: "FAM-TAX tables initializing — retry in a moment" });
    return false;
  }
  return true;
}

// ── GET /inventions ───────────────────────────────────────────────────────────
// Returns the FAM-TAX GP invention registry (public).
router.get("/inventions", (_req, res) => {
  res.json({
    family: "FAM-TAX",
    patent: "GP-NP-134 (preparing)",
    range: "GP-#2230–GP-#2239",
    total: INVENTIONS.length,
    inventions: INVENTIONS,
    gp_total: 2240,
  });
});

// ── GET /health ───────────────────────────────────────────────────────────────
router.get("/health", (_req, res) => {
  res.json({ ok: true, tablesReady, family: "FAM-TAX", ts: nowIso() });
});

// ── POST /deductions ──────────────────────────────────────────────────────────
// TAXCP-CR / TAXRD-CR / TAXQBI-CR / TAXHSA-CR — log any deduction entry.
// Body: { type, description, amount, tax_year?, asset_name?, placed_in_service?,
//         business_use_pct?, irc_section?, docs? }
router.post("/deductions", requireAdmin, async (req: Request, res: Response) => {
  if (!assertReady(res)) return;
  const {
    type, description, amount, tax_year = CURRENT_FY,
    asset_name, placed_in_service, business_use_pct = 100,
    irc_section, docs,
  } = req.body ?? {};

  if (!type || !description) {
    res.status(400).json({ error: "type and description are required" });
    return;
  }

  const VALID_TYPES = ["179", "rd-credit", "qbi", "agri", "solar", "oz", "hsa", "other", "home-office", "vehicle", "education"];
  if (!VALID_TYPES.includes(type)) {
    res.status(400).json({ error: `type must be one of: ${VALID_TYPES.join(", ")}` });
    return;
  }

  try {
    const receipt_id = crypto.randomUUID();
    const crta_tag = crtaTag("TAXCP-CR", { receipt_id, type, description, amount });

    const rows = await db.execute(sql`
      INSERT INTO tax_deductions
        (type, description, amount, tax_year, asset_name, placed_in_service,
         business_use_pct, irc_section, docs, crta_tag)
      VALUES (
        ${type}, ${description}, ${amount ?? null}, ${tax_year},
        ${asset_name ?? null}, ${placed_in_service ?? null},
        ${business_use_pct}, ${irc_section ?? null},
        ${docs ? JSON.stringify(docs) : null}, ${crta_tag}
      )
      RETURNING *
    `);

    const row = (rows.rows ?? rows)[0];
    res.json({
      ok: true,
      receipt: "TAXCP-CR",
      gp: "GP-#2230",
      crta_tag,
      deduction: row,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /deductions ───────────────────────────────────────────────────────────
// Returns all logged deductions, optionally filtered by tax_year and type.
router.get("/deductions", requireAdmin, async (req: Request, res: Response) => {
  if (!assertReady(res)) return;
  const { year = CURRENT_FY, type } = req.query as Record<string, string>;
  try {
    let q = `SELECT * FROM tax_deductions WHERE tax_year = ${Number(year)}`;
    if (type) q += ` AND type = '${type.replace(/'/g, "''")}'`;
    q += " ORDER BY logged_at DESC";

    const rows = await db.execute(sql.raw(q));
    const deductions = rows.rows ?? rows;
    const total_amount = (deductions as any[]).reduce((s, r) => s + Number(r.amount ?? 0), 0);

    res.json({ ok: true, tax_year: Number(year), count: (deductions as any[]).length, total_amount, deductions });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /agri-assets ─────────────────────────────────────────────────────────
// TAXAG-CR — log farming equipment (tractors, drones, soil sensors, UTVs, etc.)
// Body: { asset_name, asset_type, cost, purchase_date?, section_179?, business_use_pct?, location? }
router.post("/agri-assets", requireAdmin, async (req: Request, res: Response) => {
  if (!assertReady(res)) return;
  const {
    asset_name, asset_type, cost, purchase_date,
    section_179 = true, business_use_pct = 100, location, state = "AR",
  } = req.body ?? {};

  if (!asset_name || !asset_type) {
    res.status(400).json({ error: "asset_name and asset_type are required" });
    return;
  }

  const VALID_TYPES = ["tractor", "drone", "soil-sensor", "utv", "grain-bin", "irrigation", "precision-ag", "livestock", "other"];
  if (!VALID_TYPES.includes(asset_type)) {
    res.status(400).json({ error: `asset_type must be one of: ${VALID_TYPES.join(", ")}` });
    return;
  }

  try {
    const crta_tag = crtaTag("TAXAG-CR", { asset_name, asset_type, cost, state });
    const rows = await db.execute(sql`
      INSERT INTO tax_agri_assets
        (asset_name, asset_type, cost, purchase_date, section_179, business_use_pct, location, state, crta_tag)
      VALUES (
        ${asset_name}, ${asset_type}, ${cost ?? null},
        ${purchase_date ?? null}, ${section_179}, ${business_use_pct},
        ${location ?? null}, ${state}, ${crta_tag}
      )
      RETURNING *
    `);
    const row = (rows.rows ?? rows)[0];

    // Estimate Section 179 deduction
    const deductible = cost && section_179
      ? Number(cost) * (Number(business_use_pct) / 100)
      : null;

    res.json({
      ok: true,
      receipt: "TAXAG-CR",
      gp: "GP-#2233",
      crta_tag,
      asset: row,
      estimated_179_deduction: deductible,
      note: "Section 179 limit for 2026 is $1,160,000 (indexed). Asset must be placed in service during the tax year.",
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /agri-assets ──────────────────────────────────────────────────────────
router.get("/agri-assets", requireAdmin, async (_req: Request, res: Response) => {
  if (!assertReady(res)) return;
  try {
    const rows = await db.execute(sql`SELECT * FROM tax_agri_assets ORDER BY logged_at DESC`);
    const assets = rows.rows ?? rows;
    const total_179 = (assets as any[]).reduce((s, r) => {
      if (!r.section_179) return s;
      return s + Number(r.cost ?? 0) * (Number(r.business_use_pct ?? 100) / 100);
    }, 0);
    res.json({ ok: true, count: (assets as any[]).length, total_estimated_179: total_179, assets });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /oz-investments ──────────────────────────────────────────────────────
// TAXOZ-CR — log an Opportunity Zone investment (Arkansas has several OZ tracts).
// Body: { fund_name, investment_date, amount, state?, basis_notes? }
router.post("/oz-investments", requireAdmin, async (req: Request, res: Response) => {
  if (!assertReady(res)) return;
  const { fund_name, investment_date, amount, state = "AR", basis_notes } = req.body ?? {};

  if (!fund_name || !investment_date) {
    res.status(400).json({ error: "fund_name and investment_date are required" });
    return;
  }

  try {
    const inv_dt = new Date(investment_date);
    const window_180 = new Date(inv_dt.getTime() + 180 * 24 * 60 * 60 * 1000);
    const step_up_5yr = new Date(inv_dt.getTime() + 5 * 365.25 * 24 * 60 * 60 * 1000);
    const exclusion_10yr = new Date(inv_dt.getTime() + 10 * 365.25 * 24 * 60 * 60 * 1000);

    const crta_tag = crtaTag("TAXOZ-CR", { fund_name, investment_date, amount, state });
    const rows = await db.execute(sql`
      INSERT INTO tax_oz_investments
        (fund_name, state, investment_date, amount, window_180_expires,
         step_up_eligible_at, exclusion_eligible_at, basis_notes, crta_tag)
      VALUES (
        ${fund_name}, ${state}, ${investment_date}, ${amount ?? null},
        ${window_180.toISOString()}, ${step_up_5yr.toISOString()},
        ${exclusion_10yr.toISOString()}, ${basis_notes ?? null}, ${crta_tag}
      )
      RETURNING *
    `);
    const row = (rows.rows ?? rows)[0];

    res.json({
      ok: true,
      receipt: "TAXOZ-CR",
      gp: "GP-#2235",
      crta_tag,
      investment: row,
      timeline: {
        invest_by_window: window_180.toISOString(),
        step_up_5pct_at: step_up_5yr.toISOString(),
        exclusion_eligible_at: exclusion_10yr.toISOString(),
      },
      note: "IRC §1400Z-2. Gains must be invested within 180 days. Consult tax counsel for qualification specifics.",
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /oz-investments ───────────────────────────────────────────────────────
router.get("/oz-investments", requireAdmin, async (_req: Request, res: Response) => {
  if (!assertReady(res)) return;
  try {
    const rows = await db.execute(sql`SELECT * FROM tax_oz_investments ORDER BY investment_date DESC`);
    res.json({ ok: true, count: (rows.rows ?? rows as any[]).length, investments: rows.rows ?? rows });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /posture ──────────────────────────────────────────────────────────────
// TAXQ-CR — current fiscal year posture: deduction totals by category.
router.get("/posture", requireAdmin, async (_req: Request, res: Response) => {
  if (!assertReady(res)) return;
  try {
    const [dedRows, agriRows, ozRows, briefRows] = await Promise.all([
      db.execute(sql`
        SELECT type, COUNT(*)::int as count, COALESCE(SUM(amount),0)::numeric as total
        FROM tax_deductions WHERE tax_year = ${CURRENT_FY}
        GROUP BY type ORDER BY total DESC
      `),
      db.execute(sql`
        SELECT COUNT(*)::int as count, COALESCE(SUM(cost * business_use_pct / 100),0)::numeric as total_179
        FROM tax_agri_assets WHERE EXTRACT(YEAR FROM logged_at) = ${CURRENT_FY}
      `),
      db.execute(sql`
        SELECT COUNT(*)::int as count, COALESCE(SUM(amount),0)::numeric as total
        FROM tax_oz_investments WHERE EXTRACT(YEAR FROM investment_date) = ${CURRENT_FY}
      `),
      db.execute(sql`
        SELECT id, estimated_savings, generated_at, lead_model FROM tax_briefs
        WHERE fy = ${CURRENT_FY} ORDER BY generated_at DESC LIMIT 1
      `),
    ]);

    const deductions = dedRows.rows ?? dedRows as any[];
    const agri = (agriRows.rows ?? agriRows as any[])[0] ?? {};
    const oz = (ozRows.rows ?? ozRows as any[])[0] ?? {};
    const latestBrief = ((briefRows.rows ?? briefRows as any[]))[0] ?? null;

    const grand_total = deductions.reduce((s: number, r: any) => s + Number(r.total), 0)
      + Number(agri.total_179 ?? 0);

    const crta_tag = crtaTag("TAXQ-CR", { fy: CURRENT_FY, grand_total });

    res.json({
      ok: true,
      receipt: "TAXQ-CR",
      gp: "GP-#2239",
      crta_tag,
      fy: CURRENT_FY,
      grand_total_documented: grand_total,
      deductions_by_type: deductions,
      agri_assets: { count: agri.count ?? 0, total_179_estimated: agri.total_179 ?? 0 },
      oz_investments: { count: oz.count ?? 0, total: oz.total ?? 0 },
      latest_ai_brief: latestBrief,
      posture_note: "Figures are based on logged deduction entries only. Engage a licensed CPA for filing.",
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /brief/generate ──────────────────────────────────────────────────────
// TAXAI-CR — run a multi-model AI consensus tax brief (GPT-5 lead + Claude + Gemini).
// No body required — uses the current FY logged deductions automatically.
router.post("/brief/generate", requireAdmin, async (req: Request, res: Response) => {
  if (!assertReady(res)) return;

  const openaiBase = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
  const openaiKey  = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
  const anthropicBase = process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL;
  const anthropicKey  = process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY;
  const geminiKey  = process.env.AI_INTEGRATIONS_GEMINI_API_KEY;
  const geminiBase = process.env.AI_INTEGRATIONS_GEMINI_BASE_URL;

  if (!openaiBase || !openaiKey) {
    res.status(503).json({ error: "OpenAI integration not configured" });
    return;
  }

  try {
    // Gather context
    const [dedRows, agriRows, ozRows] = await Promise.all([
      db.execute(sql`SELECT * FROM tax_deductions WHERE tax_year = ${CURRENT_FY} ORDER BY amount DESC NULLS LAST`),
      db.execute(sql`SELECT * FROM tax_agri_assets ORDER BY logged_at DESC`),
      db.execute(sql`SELECT * FROM tax_oz_investments WHERE EXTRACT(YEAR FROM investment_date) = ${CURRENT_FY}`),
    ]);
    const deductions = dedRows.rows ?? dedRows as any[];
    const agriAssets = agriRows.rows ?? agriRows as any[];
    const ozInvests  = ozRows.rows ?? ozRows as any[];

    const contextBlock = `
AI SOFTWARE PROGRAMMING AGENCY — TAX CONTEXT (FY ${CURRENT_FY})
State of Incorporation: Arkansas
Principal Operator Profile: Technology/AI agency, personal farming operations, business investments

LOGGED DEDUCTIONS (${deductions.length} entries):
${deductions.map((d: any) => `  [${d.type}] ${d.description} — $${d.amount ?? "TBD"} (IRC ${d.irc_section ?? "N/A"})`).join("\n") || "  None yet"}

FARMING/AGRI ASSETS (${agriAssets.length} entries):
${agriAssets.map((a: any) => `  ${a.asset_name} (${a.asset_type}) — $${a.cost}, ${a.business_use_pct}% business use, Sec 179: ${a.section_179}`).join("\n") || "  None yet"}

OPPORTUNITY ZONE INVESTMENTS (${ozInvests.length} entries):
${ozInvests.map((o: any) => `  ${o.fund_name} (${o.state}) — $${o.amount}, invested ${o.investment_date?.slice(0,10)}`).join("\n") || "  None yet"}
`.trim();

    const SYSTEM_PROMPT = `You are a senior tax strategist advising an AI software programming agency owned by Arkansas entrepreneurs. You have deep expertise in:
- IRC §179 and bonus depreciation for technology and agricultural equipment
- IRC §41 R&D tax credits for software development
- IRC §199A Qualified Business Income (QBI) deductions for pass-through entities
- IRC §1400Z-2 Qualified Opportunity Zone investments in Arkansas
- IRC §48 Investment Tax Credit for solar
- Self-employed health insurance and HSA deductions
- Agricultural tax rules for farming operations run alongside a technology business
- Arkansas state tax considerations

Analyze the provided tax context and produce a structured JSON brief. Be conservative and honest — flag positions as "aggressive" if they might face IRS scrutiny. Always recommend CPA review for filing decisions.

Respond with ONLY valid JSON in this exact shape:
{
  "estimated_savings": <number — total estimated tax savings in dollars>,
  "verdict": "strong-posture" | "moderate-posture" | "needs-attention",
  "summary": "<2-3 sentence plain-English summary>",
  "top_opportunities": [
    { "title": "...", "irc_ref": "...", "estimated_impact": <number>, "confidence": "high" | "moderate" | "low", "note": "..." }
  ],
  "flags": [
    { "item": "...", "risk": "aggressive" | "missing-doc" | "verify-with-cpa", "note": "..." }
  ],
  "arkansas_specific": "<any AR-specific considerations>",
  "agent_id": "<your agent name>"
}`;

    // Run 3 agents in parallel: GPT (lead), Claude (adversarial), Gemini (citation)
    const GPT_MODEL = "gpt-4o"; // swap to "gpt-5" when available in the proxy

    const [gptResult, claudeResult, geminiResult] = await Promise.allSettled([
      // Agent 1: GPT-5 (lead drafter)
      (async () => {
        const r = await fetch(`${openaiBase}/chat/completions`, {
          method: "POST",
          headers: { Authorization: `Bearer ${openaiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: GPT_MODEL,
            temperature: 0.2,
            messages: [
              { role: "system", content: SYSTEM_PROMPT + '\n\nagent_id: "gpt-lead"' },
              { role: "user", content: contextBlock },
            ],
          }),
          signal: AbortSignal.timeout(45_000),
        });
        const j = await r.json() as any;
        return JSON.parse(j.choices[0].message.content);
      })(),

      // Agent 2: Claude (adversarial validator — flags aggressive positions)
      anthropicBase && anthropicKey ? (async () => {
        const r = await fetch(`${anthropicBase}/v1/messages`, {
          method: "POST",
          headers: {
            "x-api-key": anthropicKey,
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "claude-opus-4-5",
            max_tokens: 2048,
            temperature: 0.15,
            system: SYSTEM_PROMPT.replace('"gpt-lead"', '"claude-adversarial"'),
            messages: [{ role: "user", content: contextBlock }],
          }),
          signal: AbortSignal.timeout(45_000),
        });
        const j = await r.json() as any;
        const text = j.content[0].text;
        return JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
      })() : Promise.reject(new Error("Anthropic not configured")),

      // Agent 3: Gemini (IRS citation verifier)
      geminiBase && geminiKey ? (async () => {
        const r = await fetch(
          `${geminiBase}/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: SYSTEM_PROMPT.replace('"gpt-lead"', '"gemini-citation"') + "\n\n" + contextBlock }] }],
              generationConfig: { temperature: 0.1, maxOutputTokens: 2048 },
            }),
            signal: AbortSignal.timeout(45_000),
          }
        );
        const j = await r.json() as any;
        const text = j.candidates[0].content.parts[0].text;
        return JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
      })() : Promise.reject(new Error("Gemini not configured")),
    ]);

    // Collect agent votes
    const votes: any[] = [];
    if (gptResult.status === "fulfilled") votes.push({ agent: "gpt-lead", model: GPT_MODEL, ...gptResult.value });
    if (claudeResult.status === "fulfilled") votes.push({ agent: "claude-adversarial", model: "claude-opus-4-5", ...claudeResult.value });
    if (geminiResult.status === "fulfilled") votes.push({ agent: "gemini-citation", model: "gemini-2.5-flash", ...geminiResult.value });

    if (votes.length === 0) {
      res.status(502).json({ error: "All AI agents failed — check integration keys" });
      return;
    }

    // Consensus: median estimated savings, majority verdict, merged flags/opportunities
    const savings = votes.map(v => Number(v.estimated_savings ?? 0)).sort((a, b) => a - b);
    const medianSavings = savings[Math.floor(savings.length / 2)];

    const verdictMap: Record<string, number> = {};
    for (const v of votes) { verdictMap[v.verdict] = (verdictMap[v.verdict] ?? 0) + 1; }
    const consensusVerdict = Object.entries(verdictMap).sort((a, b) => b[1] - a[1])[0][0];

    const allFlags = votes.flatMap(v => (v.flags ?? []).map((f: any) => ({ ...f, _agent: v.agent })));
    const allOpps  = votes.flatMap(v => (v.top_opportunities ?? []).map((o: any) => ({ ...o, _agent: v.agent })));
    const summaryText = votes[0]?.summary ?? "No summary available";

    const crta_tag = crtaTag("TAXAI-CR", {
      fy: CURRENT_FY,
      estimated_savings: medianSavings,
      verdict: consensusVerdict,
      agent_count: votes.length,
    });

    // Persist
    const rows = await db.execute(sql`
      INSERT INTO tax_briefs (fy, lead_model, verdict, estimated_savings, agent_votes, summary, crta_tag)
      VALUES (
        ${CURRENT_FY}, ${GPT_MODEL}, ${consensusVerdict},
        ${medianSavings}, ${JSON.stringify(votes)}, ${summaryText}, ${crta_tag}
      )
      RETURNING id, generated_at
    `);
    const saved = (rows.rows ?? rows as any[])[0];

    res.json({
      ok: true,
      receipt: "TAXAI-CR",
      gp: "GP-#2237",
      crta_tag,
      id: saved.id,
      generated_at: saved.generated_at,
      consensus: {
        agents_queried: 3,
        agents_responded: votes.length,
        estimated_savings: medianSavings,
        verdict: consensusVerdict,
        summary: summaryText,
      },
      top_opportunities: allOpps.slice(0, 8),
      flags: allFlags,
      agent_votes: votes.map(v => ({
        agent: v.agent,
        model: v.model,
        verdict: v.verdict,
        estimated_savings: v.estimated_savings,
        summary: v.summary,
        arkansas_specific: v.arkansas_specific,
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /brief/latest ─────────────────────────────────────────────────────────
router.get("/brief/latest", requireAdmin, async (_req: Request, res: Response) => {
  if (!assertReady(res)) return;
  try {
    const rows = await db.execute(sql`
      SELECT * FROM tax_briefs WHERE fy = ${CURRENT_FY}
      ORDER BY generated_at DESC LIMIT 1
    `);
    const brief = (rows.rows ?? rows as any[])[0] ?? null;
    if (!brief) {
      res.status(404).json({ error: "No brief generated yet for this FY", fy: CURRENT_FY });
      return;
    }
    res.json({ ok: true, receipt: "TAXAI-CR", gp: "GP-#2237", brief });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /audit-bundle ─────────────────────────────────────────────────────────
// TAXAUDIT-CR — returns a consolidated JSON audit-defense bundle containing all
// logged receipts for the current FY. Auditors can download and verify offline.
router.get("/audit-bundle", requireAdmin, async (req: Request, res: Response) => {
  if (!assertReady(res)) return;
  const { year = CURRENT_FY } = req.query as Record<string, string>;
  const fy = Number(year);

  try {
    const [dedRows, agriRows, ozRows, briefRows] = await Promise.all([
      db.execute(sql`SELECT * FROM tax_deductions WHERE tax_year = ${fy} ORDER BY logged_at`),
      db.execute(sql`SELECT * FROM tax_agri_assets WHERE EXTRACT(YEAR FROM logged_at) = ${fy} ORDER BY logged_at`),
      db.execute(sql`SELECT * FROM tax_oz_investments WHERE EXTRACT(YEAR FROM investment_date) = ${fy} ORDER BY investment_date`),
      db.execute(sql`SELECT * FROM tax_briefs WHERE fy = ${fy} ORDER BY generated_at DESC`),
    ]);

    const bundle = {
      receipt: "TAXAUDIT-CR",
      gp: "GP-#2238",
      generated_at: nowIso(),
      fy,
      agency: "AI Software Programming Agency",
      state: "AR",
      deductions: dedRows.rows ?? dedRows,
      agri_assets: agriRows.rows ?? agriRows,
      oz_investments: ozRows.rows ?? ozRows,
      ai_briefs: briefRows.rows ?? briefRows,
    };

    const crta_tag = crtaTag("TAXAUDIT-CR", {
      fy,
      deduction_count: (bundle.deductions as any[]).length,
      hash: sha256(JSON.stringify(bundle)),
    });

    res.json({ ok: true, crta_tag, bundle });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
