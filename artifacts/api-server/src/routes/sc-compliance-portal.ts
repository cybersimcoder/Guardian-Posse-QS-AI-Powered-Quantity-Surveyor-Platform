import { Router } from "express";
import { pool } from "@workspace/db";
import crypto from "crypto";

const router = Router();

// ── Simple token store (in-memory for session, DB-persisted for durability) ──
async function ensureTable(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sc_assessor_tokens (
      token       TEXT PRIMARY KEY,
      label       TEXT NOT NULL,
      created_by  TEXT NOT NULL DEFAULT 'operator',
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at  TIMESTAMPTZ NOT NULL,
      used_count  INT NOT NULL DEFAULT 0
    )
  `);
}

// ── GET /compliance-portal/report ────────────────────────────────────────────
// Full CMMC L1 compliance report — evidence + status for all 17 controls
router.get("/compliance-portal/report", async (_req, res) => {
  try {
    // Pull evidence records
    type EvidRow = { control_id: string; evidence_type: string; content: string; policy_generated: boolean; updated_at: string };
    const { rows: evidRows } = await pool.query<EvidRow>(
      `SELECT control_id, evidence_type, content, policy_generated, updated_at
       FROM sc_cmmc_l1_evidence`
    );
    const evidMap = new Map<string, EvidRow>(
      (evidRows as EvidRow[]).map((r: EvidRow) => [r.control_id, r])
    );

    // Pull auto-check results if table exists
    type CheckRow = { check_key: string; status: string; checked_at: string };
    let checks: CheckRow[] = [];
    try {
      const { rows } = await pool.query<CheckRow>(
        `SELECT check_key, status, checked_at FROM sc_auto_check_cache`
      );
      checks = rows as CheckRow[];
    } catch { /* table may not exist yet */ }
    const checkMap = new Map<string, CheckRow>(
      checks.map((c: CheckRow) => [c.check_key, c])
    );

    const CONTROLS = [
      { id: "AC.L1-3.1.1",  domain: "AC", title: "Authorized Access Control",       checkKey: "user_auth" },
      { id: "AC.L1-3.1.2",  domain: "AC", title: "Transaction & Function Control",  checkKey: "user_auth" },
      { id: "AC.L1-3.1.20", domain: "AC", title: "External Connections",            checkKey: "firewall" },
      { id: "AC.L1-3.1.22", domain: "AC", title: "Public Content Control",          checkKey: null },
      { id: "IA.L1-3.5.1",  domain: "IA", title: "User Identification",             checkKey: "user_auth" },
      { id: "IA.L1-3.5.2",  domain: "IA", title: "User Authentication",             checkKey: "user_auth" },
      { id: "MP.L1-3.8.3",  domain: "MP", title: "Media Disposal",                 checkKey: null },
      { id: "PE.L1-3.10.1", domain: "PE", title: "Physical Access Limits",          checkKey: null },
      { id: "PE.L1-3.10.3", domain: "PE", title: "Escort Visitors",                 checkKey: null },
      { id: "PE.L1-3.10.4", domain: "PE", title: "Physical Access Logs",            checkKey: null },
      { id: "PE.L1-3.10.5", domain: "PE", title: "Manage Physical Access Devices",  checkKey: null },
      { id: "SC.L1-3.13.1", domain: "SC", title: "Boundary Protection",             checkKey: "firewall" },
      { id: "SC.L1-3.13.5", domain: "SC", title: "Public/Non-Public Separation",    checkKey: "network_seg" },
      { id: "SI.L1-3.14.1", domain: "SI", title: "Malicious Code Protection",       checkKey: "av_active" },
      { id: "SI.L1-3.14.2", domain: "SI", title: "Security Alerts & Advisories",    checkKey: "monitoring" },
      { id: "SI.L1-3.14.4", domain: "SI", title: "Update Malicious Code Protection",checkKey: "av_active" },
      { id: "SI.L1-3.14.5", domain: "SI", title: "Security Scans",                  checkKey: "scheduled_jobs" },
    ];

    const controls = CONTROLS.map(c => {
      const evid = evidMap.get(c.id);
      const chk = c.checkKey ? checkMap.get(c.checkKey) : undefined;
      let status: "complete" | "evidence_submitted" | "auto_pass" | "needs_evidence" | "unknown";
      if (evid) status = "evidence_submitted";
      else if (chk?.status === "pass") status = "auto_pass";
      else status = "needs_evidence";

      return {
        id: c.id, domain: c.domain, title: c.title,
        status,
        evidence: evid ? { type: evid.evidence_type, updatedAt: evid.updated_at, policyGenerated: evid.policy_generated } : null,
        autoCheck: chk ? { status: chk.status, checkedAt: chk.checked_at } : null,
      };
    });

    const total = controls.length;
    const covered = controls.filter(c => c.status !== "needs_evidence").length;
    const domains = ["AC", "IA", "MP", "PE", "SC", "SI"];
    const domainSummary = domains.map(d => {
      const dc = controls.filter(c => c.domain === d);
      const dCovered = dc.filter(c => c.status !== "needs_evidence").length;
      return { domain: d, total: dc.length, covered: dCovered, pct: Math.round(dCovered / dc.length * 100) };
    });

    res.json({ total, covered, pct: Math.round(covered / total * 100), controls, domainSummary, generatedAt: new Date().toISOString() });
  } catch (err) {
    console.error("[compliance-portal] report error:", err);
    res.status(500).json({ error: "Failed to generate report" });
  }
});

// ── GET /compliance-portal/summary ───────────────────────────────────────────
router.get("/compliance-portal/summary", async (_req, res) => {
  try {
    type CountRow = { cnt: string };
    const { rows: evidRows } = await pool.query<CountRow>(`SELECT COUNT(*) AS cnt FROM sc_cmmc_l1_evidence`);
    const evidCount = parseInt((evidRows as CountRow[])[0]?.cnt ?? "0", 10);

    type TokenRow = { cnt: string };
    let tokenCount = 0;
    try {
      await ensureTable();
      const { rows } = await pool.query<TokenRow>(`SELECT COUNT(*) AS cnt FROM sc_assessor_tokens WHERE expires_at > NOW()`);
      tokenCount = parseInt((rows as TokenRow[])[0]?.cnt ?? "0", 10);
    } catch { /* ignore */ }

    res.json({
      evidenceSubmitted: evidCount,
      activeAssessorTokens: tokenCount,
      totalControls: 17,
      lastUpdated: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[compliance-portal] summary error:", err);
    res.status(500).json({ error: "Failed" });
  }
});

// ── POST /compliance-portal/assessor-token ───────────────────────────────────
router.post("/compliance-portal/assessor-token", async (req, res) => {
  const { label = "Assessor Link", expiryDays = 30 } = req.body as { label?: string; expiryDays?: number };
  try {
    await ensureTable();
    const token = crypto.randomBytes(24).toString("hex");
    const expiresAt = new Date(Date.now() + expiryDays * 86400_000);
    await pool.query(
      `INSERT INTO sc_assessor_tokens (token, label, expires_at) VALUES ($1, $2, $3)`,
      [token, label, expiresAt]
    );
    res.json({ ok: true, token, label, expiresAt: expiresAt.toISOString(), expiryDays });
  } catch (err) {
    console.error("[compliance-portal] token error:", err);
    res.status(500).json({ error: "Token creation failed" });
  }
});

// ── GET /compliance-portal/assessor-tokens ───────────────────────────────────
router.get("/compliance-portal/assessor-tokens", async (_req, res) => {
  try {
    await ensureTable();
    type TokenRow = { token: string; label: string; created_at: string; expires_at: string; used_count: number };
    const { rows } = await pool.query<TokenRow>(
      `SELECT token, label, created_at, expires_at, used_count FROM sc_assessor_tokens ORDER BY created_at DESC`
    );
    res.json({ tokens: rows as TokenRow[] });
  } catch (err) {
    console.error("[compliance-portal] list tokens error:", err);
    res.status(500).json({ error: "Failed" });
  }
});

// ── DELETE /compliance-portal/assessor-token/:token ──────────────────────────
router.delete("/compliance-portal/assessor-token/:token", async (req, res) => {
  try {
    await ensureTable();
    await pool.query(`DELETE FROM sc_assessor_tokens WHERE token = $1`, [req.params.token]);
    res.json({ ok: true });
  } catch (err) {
    console.error("[compliance-portal] delete token error:", err);
    res.status(500).json({ error: "Failed" });
  }
});

// ── GET /compliance-portal/export-html ───────────────────────────────────────
// Returns a standalone printable HTML string for the compliance report
router.get("/compliance-portal/export-html", async (_req, res) => {
  try {
    // Re-use the report endpoint logic inline for the export
    type EvidRow = { control_id: string; updated_at: string };
    const { rows: evidRows } = await pool.query<EvidRow>(
      `SELECT control_id, updated_at FROM sc_cmmc_l1_evidence`
    );
    const evidMap = new Map<string, EvidRow>(
      (evidRows as EvidRow[]).map((r: EvidRow) => [r.control_id, r])
    );
    const CONTROLS = [
      "AC.L1-3.1.1","AC.L1-3.1.2","AC.L1-3.1.20","AC.L1-3.1.22",
      "IA.L1-3.5.1","IA.L1-3.5.2","MP.L1-3.8.3","PE.L1-3.10.1",
      "PE.L1-3.10.3","PE.L1-3.10.4","PE.L1-3.10.5","SC.L1-3.13.1",
      "SC.L1-3.13.5","SI.L1-3.14.1","SI.L1-3.14.2","SI.L1-3.14.4","SI.L1-3.14.5",
    ];
    const covered = CONTROLS.filter(id => evidMap.has(id)).length;
    const rows = CONTROLS.map(id => {
      const ev = evidMap.get(id);
      return `<tr><td>${id}</td><td>${ev ? "✅ Evidence on file" : "⏳ Pending"}</td><td>${ev?.updated_at ? new Date(ev.updated_at).toLocaleDateString() : "—"}</td></tr>`;
    }).join("\n");

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>CMMC L1 Compliance Report</title>
<style>body{font-family:sans-serif;max-width:800px;margin:2rem auto;padding:1rem}
h1{font-size:1.5rem}table{width:100%;border-collapse:collapse}
th,td{border:1px solid #ddd;padding:8px;text-align:left}th{background:#f5f5f5}
.badge{background:#22c55e;color:#fff;padding:2px 8px;border-radius:9999px;font-size:.85rem}
</style></head><body>
<h1>CMMC Level 1 Compliance Report</h1>
<p>Generated: ${new Date().toLocaleString()} &nbsp;|&nbsp; Coverage: <span class="badge">${covered}/17</span></p>
<table><thead><tr><th>Control ID</th><th>Status</th><th>Evidence Date</th></tr></thead>
<tbody>${rows}</tbody></table>
<p style="margin-top:2rem;font-size:.8rem;color:#888">Generated by Guardian Posse™ SpiderClaw CMMC Coach · Confidential</p>
</body></html>`;

    res.setHeader("Content-Type", "text/html");
    res.send(html);
  } catch (err) {
    console.error("[compliance-portal] export error:", err);
    res.status(500).json({ error: "Export failed" });
  }
});

export default router;
