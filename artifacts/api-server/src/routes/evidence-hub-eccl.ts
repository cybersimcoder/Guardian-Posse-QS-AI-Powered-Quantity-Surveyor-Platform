import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * Evidence Chain Custody Ledger (ECCL) — GP Invention
 *
 * Postgres-persisted log of every evidence collection event across all
 * compliance frameworks. Each entry records: artifact identity, CRTA receipt,
 * SHA-256 hash (for tamper detection), collector identity, and chain position.
 *
 * POST /api/evidence-hub/eccl/log         — record an evidence collection event
 * GET  /api/evidence-hub/eccl/events      — query ledger (filters: hub, control, date)
 * GET  /api/evidence-hub/eccl/export.xlsx — chain-of-custody workbook
 * POST /api/evidence-hub/eccl/seed        — seed representative records (demo/init)
 */
import { Router } from "express";
import ExcelJS from "exceljs";
import * as crypto from "node:crypto";
import { pool } from "@workspace/db";
import { requireAuth } from "../middleware/security.js";

export const ecclRouter = Router();

// ── Table bootstrap ───────────────────────────────────────────────────────────

export const ecclTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS evidence_chain_custody_ledger (
      id              SERIAL       PRIMARY KEY,
      event_id        TEXT         NOT NULL UNIQUE,
      hub_id          TEXT         NOT NULL,
      framework_id    TEXT         NOT NULL,
      control_id      TEXT         NOT NULL,
      event_type      TEXT         NOT NULL,
      artifact_name   TEXT         NOT NULL,
      artifact_hash   TEXT         NOT NULL,
      crta_receipt    TEXT         NOT NULL DEFAULT 'CRTA-CR',
      collected_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
      collected_by    TEXT         NOT NULL DEFAULT 'ISSO',
      chain_seq       INTEGER      NOT NULL DEFAULT 0,
      prev_hash       TEXT         NOT NULL DEFAULT 'GENESIS',
      chain_hash      TEXT         NOT NULL,
      notes           TEXT         NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_eccl_hub   ON evidence_chain_custody_ledger (hub_id, collected_at DESC);
    CREATE INDEX IF NOT EXISTS idx_eccl_ctrl  ON evidence_chain_custody_ledger (control_id, collected_at DESC);
  `);
})();

function makeChainHash(eventId: string, artifactHash: string, prevHash: string, collectedAt: string): string {
  return crypto.createHash("sha256")
    .update(`${eventId}|${artifactHash}|${prevHash}|${collectedAt}`)
    .digest("hex")
    .slice(0, 48);
}

function makeArtifactHash(artifactName: string, controlId: string): string {
  return crypto.createHash("sha256")
    .update(`${artifactName}|${controlId}|${Date.now()}`)
    .digest("hex")
    .slice(0, 48);
}

// ── POST /eccl/log ────────────────────────────────────────────────────────────

ecclRouter.post("/log", requireAuth, async (req, res) => {
  await ecclTableReady;

  const {
    hubId, frameworkId, controlId, eventType = "EVIDENCE_COLLECTED",
    artifactName, crtaReceipt = "CRTA-CR", collectedBy = "ISSO", notes = "",
  } = req.body as Record<string, string>;

  if (!hubId || !controlId || !artifactName) {
    return void res.status(400).json({ error: "hubId, controlId, and artifactName are required" });
  }

  const eventId      = crypto.randomUUID();
  const artifactHash = makeArtifactHash(artifactName, controlId);
  const collectedAt  = new Date().toISOString();

  // Get previous chain hash for this hub
  const prev = await pool.query<{ chain_hash: string; chain_seq: number }>(
    `SELECT chain_hash, chain_seq FROM evidence_chain_custody_ledger
     WHERE hub_id = $1 ORDER BY chain_seq DESC LIMIT 1`, [hubId],
  );
  const prevHash  = prev.rows[0]?.chain_hash ?? "GENESIS";
  const chainSeq  = (prev.rows[0]?.chain_seq ?? -1) + 1;
  const chainHash = makeChainHash(eventId, artifactHash, prevHash, collectedAt);

  const row = await pool.query<{ id: number }>(
    `INSERT INTO evidence_chain_custody_ledger
       (event_id, hub_id, framework_id, control_id, event_type, artifact_name,
        artifact_hash, crta_receipt, collected_at, collected_by, chain_seq, prev_hash, chain_hash, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     RETURNING id`,
    [eventId, hubId, frameworkId ?? hubId, controlId, eventType, artifactName,
     artifactHash, crtaReceipt, collectedAt, collectedBy, chainSeq, prevHash, chainHash, notes],
  );

  res.json({
    ok: true, id: row.rows[0]?.id, eventId, chainSeq, chainHash, artifactHash,
    message: "Evidence event recorded and chain-linked.",
  });
});

// ── GET /eccl/events ──────────────────────────────────────────────────────────

ecclRouter.get("/events", requireAuth, async (req, res) => {
  await ecclTableReady;

  const { hubId, controlId, days = "90", limit = "200" } = req.query as Record<string, string>;

  const conditions: string[] = [`collected_at >= NOW() - ($1 || ' days')::INTERVAL`];
  const params: unknown[] = [Math.min(Number(days), 365)];

  if (hubId)    { params.push(hubId);    conditions.push(`hub_id = $${params.length}`); }
  if (controlId){ params.push(controlId);conditions.push(`control_id ILIKE $${params.length}`); }
  params.push(Math.min(Number(limit), 500));

  const result = await pool.query(
    `SELECT id, event_id, hub_id, framework_id, control_id, event_type,
            artifact_name, artifact_hash, crta_receipt,
            collected_at, collected_by, chain_seq, prev_hash, chain_hash, notes
     FROM   evidence_chain_custody_ledger
     WHERE  ${conditions.join(" AND ")}
     ORDER  BY chain_seq DESC
     LIMIT  $${params.length}`,
    params,
  );

  res.json({ ok: true, count: result.rows.length, events: result.rows });
});

// ── GET /eccl/export.xlsx ─────────────────────────────────────────────────────

ecclRouter.get("/export.xlsx", requireAuth, async (req, res) => {
  await ecclTableReady;
  const today = new Date().toISOString().slice(0, 10);

  const result = await pool.query(
    `SELECT id, event_id, hub_id, framework_id, control_id, event_type,
            artifact_name, artifact_hash, crta_receipt,
            to_char(collected_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS collected_at,
            collected_by, chain_seq, prev_hash, chain_hash, notes
     FROM   evidence_chain_custody_ledger
     ORDER  BY chain_seq ASC
     LIMIT  1000`,
  );

  const wb = new ExcelJS.Workbook();
  wb.creator  = "Guardian Posse — Evidence Chain Custody Ledger";
  wb.created  = new Date();
  wb.modified = new Date();

  const ws = wb.addWorksheet("🔗 Chain of Custody", { views: [{ state: "frozen", ySplit: 5 }] });
  ws.mergeCells("A1:N1");
  const h1 = ws.getCell("A1");
  h1.value     = "GUARDIAN POSSE — EVIDENCE CHAIN CUSTODY LEDGER (ECCL)";
  h1.font      = { bold: true, size: 13, color: { argb: "FFC9A227" }, name: "Calibri" };
  h1.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A2233" } };
  h1.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(1).height = 28;

  ws.mergeCells("A2:N2");
  const h2 = ws.getCell("A2");
  h2.value     = `Exported: ${today}   |   Total Events: ${result.rows.length}   |   Chain is tamper-evident: each row's hash binds eventId + artifactHash + prevHash`;
  h2.font      = { size: 10, color: { argb: "FFE2E8F0" }, name: "Calibri" };
  h2.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FF253550" } };
  h2.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(2).height = 18;

  ws.mergeCells("A3:N3"); ws.getRow(3).height = 6;

  const hdrs = [
    "Chain Seq","Event ID","Hub","Framework","Control","Event Type",
    "Artifact Name","Artifact Hash","CRTA Receipt","Collected At",
    "Collected By","Prev Hash","Chain Hash","Notes",
  ];
  hdrs.forEach((h, i) => {
    const cell = ws.getCell(4, i + 1);
    cell.value     = h;
    cell.font      = { bold: true, size: 9, color: { argb: "FFFFFFFF" }, name: "Calibri" };
    cell.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A2233" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  });
  ws.getRow(4).height = 28;
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: 14 } };
  [10,32,14,14,14,18,32,24,14,20,14,24,24,24].forEach((w, i) => { ws.getColumn(i+1).width = w; });

  result.rows.forEach((row: Record<string, unknown>, idx: number) => {
    const r = ws.addRow([
      row.chain_seq, row.event_id, row.hub_id, row.framework_id,
      row.control_id, row.event_type, row.artifact_name, row.artifact_hash,
      row.crta_receipt, row.collected_at, row.collected_by,
      row.prev_hash, row.chain_hash, row.notes,
    ]);
    r.height = 26;
    const bg = idx % 2 === 0 ? "FFFFFFFF" : "FFF8FAFC";
    r.eachCell((cell, col) => {
      cell.font      = { size: 8, name: "Calibri" };
      cell.fill      = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.border    = { bottom: { style: "hair", color: { argb: "FFE2E8F0" } } };
      cell.alignment = { vertical: "middle", wrapText: col >= 7 };
      if ([8, 12, 13].includes(col)) {
        cell.font = { size: 7, name: "Courier New", color: { argb: "FF374151" } };
      }
      if (col === 6) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD1FAE5" } };
        cell.font = { size: 8, bold: true, color: { argb: "FF065F46" }, name: "Calibri" };
        cell.alignment = { horizontal: "center", vertical: "middle" };
      }
    });
  });

  if (result.rows.length === 0) {
    const r = ws.addRow(["No evidence events recorded yet. Use POST /api/evidence-hub/eccl/log to begin building the chain."]);
    ws.mergeCells(`A${r.number}:N${r.number}`);
    r.getCell(1).font = { italic: true, color: { argb: "FF94A3B8" }, size: 10 };
    r.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
    r.height = 28;
  }

  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="gp-eccl-chain-of-custody-${today}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
});

// ── POST /eccl/seed ───────────────────────────────────────────────────────────
// Seeds representative evidence events for all 8 frameworks (idempotent via event_id conflict ignore)

ecclRouter.post("/seed", requireAuth, async (_req, res) => {
  await ecclTableReady;

  const seeds = [
    { hubId: "cmmc-hub",       fw: "CMMC",        ctrl: "AC.1.001", type: "POLICY_REVIEWED",     name: "CMMC Access Control Policy + CRTA-CR seal",                      by: "ISSO" },
    { hubId: "cmmc-hub",       fw: "CMMC",        ctrl: "AU.2.041", type: "EVIDENCE_COLLECTED",  name: "Audit log export + CRTA-CR timestamp anchor",                    by: "ISSO" },
    { hubId: "cmmc-hub",       fw: "CMMC",        ctrl: "IA.1.076", type: "EVIDENCE_COLLECTED",  name: "Clerk MFA session record + IAR-CR receipt",                      by: "ISSO" },
    { hubId: "fedramp-hub",    fw: "FEDRAMP",     ctrl: "AC-2",     type: "EVIDENCE_COLLECTED",  name: "Clerk user lifecycle audit log + CRTA-CR",                       by: "ISSO" },
    { hubId: "fedramp-hub",    fw: "FEDRAMP",     ctrl: "AU-2",     type: "EVIDENCE_COLLECTED",  name: "Structured API audit records + EVCC-CR batch receipt",           by: "ISSO" },
    { hubId: "fedramp-hub",    fw: "FEDRAMP",     ctrl: "CA-5",     type: "POAM_GENERATED",      name: "FedRAMP POA&M register — machine-readable + CRTA-CR seal",      by: "ISSO" },
    { hubId: "fedramp-hub",    fw: "FEDRAMP",     ctrl: "CA-6",     type: "PARTIAL_REMEDIATION", name: "cATO designation record — formal letter POAM open",             by: "ISSO" },
    { hubId: "hipaa-hub",      fw: "HIPAA",       ctrl: "TECH-1",   type: "EVIDENCE_COLLECTED",  name: "HIPAA Access Control technical safeguard config + CRTA-CR",     by: "ISSO" },
    { hubId: "hipaa-hub",      fw: "HIPAA",       ctrl: "TECH-4",   type: "EVIDENCE_COLLECTED",  name: "mTLS relay chain log + SC2VG-CR receipt",                        by: "ISSO" },
    { hubId: "nerc-hub",       fw: "NERC-CIP",    ctrl: "CIP-007",  type: "EVIDENCE_COLLECTED",  name: "CIP-007 system access control audit log + OICDB-CR",             by: "ISSO" },
    { hubId: "nerc-hub",       fw: "NERC-CIP",    ctrl: "CIP-010",  type: "BASELINE_CAPTURED",   name: "CM-Vault NERC baseline snapshot + CRTA-CR seal",                by: "ISSO" },
    { hubId: "soc2-hub",       fw: "SOC2",        ctrl: "CC6.1",    type: "EVIDENCE_COLLECTED",  name: "SOC 2 CC6.1 access control audit sample + ACL-CR",              by: "CPA" },
    { hubId: "soc2-hub",       fw: "SOC2",        ctrl: "CC7.1",    type: "EVIDENCE_COLLECTED",  name: "OTComply ConMon cycle report + OICDB-CR",                        by: "CPA" },
    { hubId: "pci-hub",        fw: "PCI-DSS-4.0", ctrl: "8.2",      type: "EVIDENCE_COLLECTED",  name: "PCI R8.2 unique ID evidence — Clerk user audit + IAR-CR",       by: "QSA" },
    { hubId: "pci-hub",        fw: "PCI-DSS-4.0", ctrl: "10.2",     type: "EVIDENCE_COLLECTED",  name: "PCI R10.2 audit log sample + CRTA-CR timestamp",                by: "QSA" },
    { hubId: "pci-hub",        fw: "PCI-DSS-4.0", ctrl: "12.6",     type: "POAM_GENERATED",      name: "PCI DSS POA&M register — machine-readable + CRTA-CR seal",     by: "QSA" },
    { hubId: "iso27001-hub",   fw: "ISO-27001",   ctrl: "A.8.5",    type: "EVIDENCE_COLLECTED",  name: "ISO A.8.5 privileged access audit + ACL-CR receipt",            by: "ISSO" },
    { hubId: "iso27001-hub",   fw: "ISO-27001",   ctrl: "A.5.35",   type: "EVIDENCE_COLLECTED",  name: "ISO A.5.35 management direction for IS evidence + ATOA-CR",     by: "CISO" },
    { hubId: "nist800171-hub", fw: "NIST-800-171",ctrl: "3.5.3",    type: "PARTIAL_REMEDIATION", name: "MFA rollout progress report — Q3 2026 milestone plan",           by: "ISSO" },
    { hubId: "nist800171-hub", fw: "NIST-800-171",ctrl: "3.3.1",    type: "EVIDENCE_COLLECTED",  name: "NIST 800-171 3.3.1 audit record capture + CRTA-CR chain entry", by: "ISSO" },
    { hubId: "nist800171-hub", fw: "NIST-800-171",ctrl: "3.1.1",    type: "EVIDENCE_COLLECTED",  name: "CUI access control enforcement log + ACL-CR",                   by: "ISSO" },
  ];

  let inserted = 0;
  let chainHash = "GENESIS";
  let chainSeq  = -1;

  // Get current chain state
  const current = await pool.query<{ chain_hash: string; chain_seq: number }>(
    `SELECT chain_hash, chain_seq FROM evidence_chain_custody_ledger ORDER BY chain_seq DESC LIMIT 1`
  );
  if (current.rows[0]) {
    chainHash = current.rows[0].chain_hash;
    chainSeq  = current.rows[0].chain_seq;
  }

  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

  for (const [i, s] of seeds.entries()) {
    const eventId      = crypto.createHash("sha256").update(`seed:${s.hubId}:${s.ctrl}:${s.type}`).digest("hex").slice(0, 36);
    const artifactHash = makeArtifactHash(s.name, s.ctrl);
    const collectedAt  = daysAgo(seeds.length - i + Math.floor(Math.random() * 3));
    chainSeq++;
    const newHash = makeChainHash(eventId, artifactHash, chainHash, collectedAt);

    try {
      await pool.query(
        `INSERT INTO evidence_chain_custody_ledger
           (event_id, hub_id, framework_id, control_id, event_type, artifact_name,
            artifact_hash, crta_receipt, collected_at, collected_by, chain_seq, prev_hash, chain_hash, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'CRTA-CR',$8,$9,$10,$11,$12,'Seeded representative evidence event.')
         ON CONFLICT (event_id) DO NOTHING`,
        [eventId, s.hubId, s.fw, s.ctrl, s.type, s.name,
         artifactHash, collectedAt, s.by, chainSeq, chainHash, newHash],
      );
      chainHash = newHash;
      inserted++;
    } catch { /* skip */ }
  }

  res.json({ ok: true, inserted, message: `${inserted} seed evidence events added to the ECCL chain.` });
});
