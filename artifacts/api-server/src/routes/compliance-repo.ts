/**
 * Compliance Posture Repository — VeriGate CRTA Document Integrity
 *
 * Every compliance document (SpiderClaw-gathered or OTComply-parsed) is
 * hash-anchored via a CRTA (Chain Receipt Token Attestation) receipt when
 * approved. No document may change unless a Change Order is created and
 * approved first — preserving a tamper-evident compliance posture repository
 * that can be verified independently at any time.
 *
 * CRTA receipt shape (compatible with VeriGate / OTComply / LECR chains):
 *   { serial, root, tag, prevTag, docId, contentHash, docSource, docLabel,
 *     framework, anchoredAt, anchoredBy, changeOrderId, algorithm }
 *
 * GP sync: POST receipts to gpcybersecurity.com via MARKETING_API_KEY so the
 * external platform can validate cross-system compliance posture.
 *
 * Change Order states: pending → approved → (anchor executes) → executed
 *                      pending → rejected
 */

import { Router, type Request, type Response } from "express";
import { pool } from "@workspace/db";
import crypto from "node:crypto";
import { requireAuth } from "../middleware/security.js";

const router = Router();

// ── CRTA signing key (same derivation as otcomply-intelligence.ts) ────────────
const CRTA_KEY =
  process.env.ADMIN_KEY ??
  process.env.SESSION_SECRET ??
  "gp-compliance-repo-crta-v1";

// ── Helpers ───────────────────────────────────────────────────────────────────
function sha256(s: string): string {
  return crypto.createHash("sha256").update(s, "utf8").digest("hex");
}
function hmac256(key: string, msg: string): string {
  return crypto.createHmac("sha256", key).update(msg, "utf8").digest("hex");
}
function nowIso(): string { return new Date().toISOString(); }
function nanoid(): string { return crypto.randomBytes(8).toString("hex"); }

/** Admin: x-admin-key header OR Clerk superAdmin/admin metadata. */
function isAdmin(req: Request): boolean {
  const hdr = req.headers["x-admin-key"];
  if (hdr && hdr === process.env.ADMIN_KEY) return true;
  const meta = (req as any).auth?.sessionClaims?.publicMetadata as
    Record<string, unknown> | undefined;
  if (!meta) return false;
  return meta.role === "admin" || meta.role === "superAdmin";
}

// ── Table bootstrap ───────────────────────────────────────────────────────────
async function ensureTables(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS compliance_doc_anchors (
      id              TEXT PRIMARY KEY,
      doc_id          TEXT NOT NULL UNIQUE,
      doc_source      TEXT NOT NULL DEFAULT 'manual',
      doc_label       TEXT NOT NULL,
      framework       TEXT NOT NULL DEFAULT 'General',
      content_hash    TEXT NOT NULL,
      crta_tag        TEXT NOT NULL,
      crta_prev_tag   TEXT NOT NULL DEFAULT 'GENESIS',
      crta_serial     INT  NOT NULL DEFAULT 1,
      crta_root       TEXT NOT NULL,
      crta_receipt    JSONB NOT NULL,
      anchored_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      anchored_by     TEXT NOT NULL DEFAULT 'system',
      change_order_id TEXT,
      gp_synced       BOOLEAN NOT NULL DEFAULT FALSE,
      status          TEXT NOT NULL DEFAULT 'anchored'
    );

    CREATE TABLE IF NOT EXISTS compliance_change_orders (
      id           TEXT PRIMARY KEY,
      doc_id       TEXT NOT NULL,
      doc_label    TEXT NOT NULL,
      reason       TEXT NOT NULL,
      new_hash     TEXT,
      new_content  TEXT,
      requested_by TEXT NOT NULL,
      approved_by  TEXT,
      status       TEXT NOT NULL DEFAULT 'pending',
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      resolved_at  TIMESTAMPTZ
    );
  `);
}

// ── CRTA receipt builder ──────────────────────────────────────────────────────
function buildReceipt(opts: {
  serial: number; prevTag: string; docId: string; contentHash: string;
  docSource: string; docLabel: string; framework: string;
  anchoredAt: string; anchoredBy: string; changeOrderId: string | null;
}) {
  const root = sha256(`${opts.docId}|${opts.contentHash}|${opts.anchoredAt}`);
  const tag  = hmac256(CRTA_KEY, `${root}|${opts.anchoredAt}|${opts.prevTag}`);
  return { ...opts, root, tag, algorithm: "HMAC-SHA256" as const };
}

// ─────────────────────────────────────────────────────────────────────────────
// GET  /compliance-repo/docs
// ─────────────────────────────────────────────────────────────────────────────
router.get("/compliance-repo/docs", requireAuth, async (_req, res) => {
  try {
    await ensureTables();
    const { rows } = await pool.query(
      `SELECT id, doc_id, doc_source, doc_label, framework, content_hash,
              crta_tag, crta_prev_tag, crta_serial, crta_root, crta_receipt,
              anchored_at, anchored_by, change_order_id, gp_synced, status
       FROM compliance_doc_anchors ORDER BY anchored_at DESC`
    );
    res.json({ docs: rows });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /compliance-repo/anchor
// Anchor a new doc (first time: admin only).
// Re-anchor existing doc: admin + approved change order required.
// ─────────────────────────────────────────────────────────────────────────────
router.post("/compliance-repo/anchor", requireAuth, async (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: "Admin required." });
  try {
    await ensureTables();
    const {
      docId, docLabel, docSource = "manual", framework = "General",
      content, changeOrderId,
    } = req.body as {
      docId?: string; docLabel?: string; docSource?: string;
      framework?: string; content?: string; changeOrderId?: string;
    };
    if (!docId || !docLabel || !content)
      return res.status(400).json({ error: "docId, docLabel and content required." });

    const anchoredBy  = (req as any).auth?.userId ?? "system";
    const contentHash = sha256(content);
    const anchoredAt  = nowIso();

    // Check if doc already anchored
    const { rows: existing } = await pool.query<{ crta_tag: string; crta_serial: number }>(
      `SELECT crta_tag, crta_serial FROM compliance_doc_anchors WHERE doc_id=$1`, [docId]
    );
    let prevTag = "GENESIS";
    let serial  = 1;

    if (existing.length > 0) {
      if (!changeOrderId)
        return res.status(409).json({
          error: "Document already anchored. Create an approved Change Order to re-anchor.",
          docId,
        });
      // Require the change order to be approved
      const { rows: coRows } = await pool.query<{ status: string }>(
        `SELECT status FROM compliance_change_orders WHERE id=$1 AND doc_id=$2`,
        [changeOrderId, docId]
      );
      if (!coRows[0] || coRows[0].status !== "approved")
        return res.status(400).json({ error: "Change Order must be approved before re-anchoring." });
      prevTag = existing[0]!.crta_tag;
      serial  = existing[0]!.crta_serial + 1;
    }

    const receipt = buildReceipt({
      serial, prevTag, docId, contentHash, docSource, docLabel, framework,
      anchoredAt, anchoredBy, changeOrderId: changeOrderId ?? null,
    });
    const id = nanoid();

    if (existing.length === 0) {
      await pool.query(
        `INSERT INTO compliance_doc_anchors
           (id, doc_id, doc_source, doc_label, framework, content_hash,
            crta_tag, crta_prev_tag, crta_serial, crta_root, crta_receipt,
            anchored_at, anchored_by, change_order_id, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'anchored')`,
        [id, docId, docSource, docLabel, framework, contentHash, receipt.tag,
         receipt.prevTag, serial, receipt.root, JSON.stringify(receipt),
         anchoredAt, anchoredBy, changeOrderId ?? null]
      );
    } else {
      await pool.query(
        `UPDATE compliance_doc_anchors SET
           content_hash=$1, crta_tag=$2, crta_prev_tag=$3, crta_serial=$4,
           crta_root=$5, crta_receipt=$6, anchored_at=$7, anchored_by=$8,
           change_order_id=$9, gp_synced=FALSE, status='anchored'
         WHERE doc_id=$10`,
        [contentHash, receipt.tag, receipt.prevTag, serial, receipt.root,
         JSON.stringify(receipt), anchoredAt, anchoredBy, changeOrderId ?? null, docId]
      );
      if (changeOrderId) {
        await pool.query(
          `UPDATE compliance_change_orders SET status='executed', resolved_at=NOW()
           WHERE id=$1`, [changeOrderId]
        );
      }
    }
    res.json({ ok: true, receipt, docId, contentHash });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET  /compliance-repo/verify/:docId?content=<raw>
// Re-derives the CRTA root and tag from stored fields.
// Pass ?content= to also check content hash drift.
// ─────────────────────────────────────────────────────────────────────────────
router.get("/compliance-repo/verify/:docId", requireAuth, async (req, res) => {
  try {
    await ensureTables();
    const { docId } = req.params;
    const currentContent = req.query.content as string | undefined;

    const { rows } = await pool.query(
      `SELECT content_hash, crta_tag, crta_root, crta_serial,
              crta_prev_tag, crta_receipt, anchored_at, status
       FROM compliance_doc_anchors WHERE doc_id=$1`, [docId]
    );
    if (!rows[0]) return res.status(404).json({ error: "Document not anchored." });
    const doc = rows[0] as {
      content_hash: string; crta_tag: string; crta_root: string;
      crta_serial: number; crta_prev_tag: string; crta_receipt: object;
      anchored_at: string; status: string;
    };

    // Re-derive root + tag independently
    const reRoot      = sha256(`${docId}|${doc.content_hash}|${doc.anchored_at}`);
    const reTag       = hmac256(CRTA_KEY, `${reRoot}|${doc.anchored_at}|${doc.crta_prev_tag}`);
    const chainIntact = reRoot === doc.crta_root && reTag === doc.crta_tag;

    const contentDrift = currentContent ? sha256(currentContent) !== doc.content_hash : null;
    const drift = !chainIntact || contentDrift === true;

    if (drift && doc.status === "anchored") {
      await pool.query(
        `UPDATE compliance_doc_anchors SET status='drift' WHERE doc_id=$1`, [docId]
      );
    }

    res.json({
      docId,
      anchored: { hash: doc.content_hash, at: doc.anchored_at, serial: doc.crta_serial },
      chainIntact,
      contentDrift,
      drift,
      verdict: drift ? "DRIFT_DETECTED" : "ANCHORED_INTACT",
      receipt: doc.crta_receipt,
    });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /compliance-repo/drift-scan
// Re-verify every anchored doc's chain; mark broken ones as status='drift'.
// ─────────────────────────────────────────────────────────────────────────────
router.post("/compliance-repo/drift-scan", requireAuth, async (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: "Admin required." });
  try {
    await ensureTables();
    const { rows } = await pool.query(
      `SELECT doc_id, content_hash, crta_root, crta_tag, crta_prev_tag, anchored_at
       FROM compliance_doc_anchors`
    );
    const results: { docId: string; chainIntact: boolean; tagIntact: boolean; ok: boolean }[] = [];
    for (const r of rows as { doc_id: string; content_hash: string; crta_root: string; crta_tag: string; crta_prev_tag: string; anchored_at: string }[]) {
      const reRoot      = sha256(`${r.doc_id}|${r.content_hash}|${r.anchored_at}`);
      const reTag       = hmac256(CRTA_KEY, `${reRoot}|${r.anchored_at}|${r.crta_prev_tag}`);
      const chainIntact = reRoot === r.crta_root;
      const tagIntact   = reTag  === r.crta_tag;
      const ok          = chainIntact && tagIntact;
      if (!ok) await pool.query(
        `UPDATE compliance_doc_anchors SET status='drift' WHERE doc_id=$1`, [r.doc_id]
      );
      results.push({ docId: r.doc_id, chainIntact, tagIntact, ok });
    }
    res.json({ scanned: rows.length, driftCount: results.filter(r => !r.ok).length, results });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /compliance-repo/change-order
// ─────────────────────────────────────────────────────────────────────────────
router.post("/compliance-repo/change-order", requireAuth, async (req, res) => {
  try {
    await ensureTables();
    const { docId, reason, newContent } = req.body as {
      docId?: string; reason?: string; newContent?: string;
    };
    if (!docId || !reason)
      return res.status(400).json({ error: "docId and reason required." });

    const { rows } = await pool.query(
      `SELECT doc_label FROM compliance_doc_anchors WHERE doc_id=$1`, [docId]
    );
    if (!rows[0]) return res.status(404).json({ error: "Document not in repository." });
    const docLabel   = (rows[0] as { doc_label: string }).doc_label;
    const requestedBy = (req as any).auth?.userId ?? "system";

    const id      = nanoid();
    const newHash = newContent ? sha256(newContent) : null;
    await pool.query(
      `INSERT INTO compliance_change_orders
         (id, doc_id, doc_label, reason, new_hash, new_content, requested_by, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'pending')`,
      [id, docId, docLabel, reason, newHash, newContent ?? null, requestedBy]
    );
    res.json({ ok: true, changeOrderId: id, docId, docLabel, status: "pending" });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET  /compliance-repo/change-orders
// ─────────────────────────────────────────────────────────────────────────────
router.get("/compliance-repo/change-orders", requireAuth, async (_req, res) => {
  try {
    await ensureTables();
    const { rows } = await pool.query(
      `SELECT id, doc_id, doc_label, reason, new_hash, requested_by,
              approved_by, status, created_at, resolved_at
       FROM compliance_change_orders ORDER BY created_at DESC`
    );
    res.json({ changeOrders: rows });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT  /compliance-repo/change-order/:id/approve
// ─────────────────────────────────────────────────────────────────────────────
router.put("/compliance-repo/change-order/:id/approve", requireAuth, async (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: "Admin required." });
  try {
    await ensureTables();
    const approvedBy = (req as any).auth?.userId ?? "admin";
    const { rowCount } = await pool.query(
      `UPDATE compliance_change_orders
       SET status='approved', approved_by=$1, resolved_at=NOW()
       WHERE id=$2 AND status='pending'`,
      [approvedBy, req.params.id]
    );
    if ((rowCount ?? 0) === 0)
      return res.status(404).json({ error: "Change order not found or not pending." });
    res.json({ ok: true, changeOrderId: req.params.id, status: "approved" });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT  /compliance-repo/change-order/:id/reject
// ─────────────────────────────────────────────────────────────────────────────
router.put("/compliance-repo/change-order/:id/reject", requireAuth, async (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: "Admin required." });
  try {
    await ensureTables();
    const { rowCount } = await pool.query(
      `UPDATE compliance_change_orders SET status='rejected', resolved_at=NOW()
       WHERE id=$1 AND status='pending'`,
      [req.params.id]
    );
    if ((rowCount ?? 0) === 0)
      return res.status(404).json({ error: "Change order not found or not pending." });
    res.json({ ok: true, changeOrderId: req.params.id, status: "rejected" });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /compliance-repo/sync-gp
// Push un-synced CRTA receipts to gpcybersecurity.com via MARKETING_API_KEY.
// ─────────────────────────────────────────────────────────────────────────────
router.post("/compliance-repo/sync-gp", requireAuth, async (req, res) => {
  if (!isAdmin(req)) return res.status(403).json({ error: "Admin required." });
  const MK = process.env.MARKETING_API_KEY;
  if (!MK) return res.status(503).json({ error: "MARKETING_API_KEY not configured." });

  try {
    await ensureTables();
    const { rows } = await pool.query(
      `SELECT doc_id, doc_label, framework, doc_source, crta_receipt
       FROM compliance_doc_anchors WHERE gp_synced=FALSE`
    );
    if (rows.length === 0)
      return res.json({ ok: true, synced: 0, message: "All receipts already synced." });

    const payload = {
      source:     "guardian-posse-compliance-repo",
      syncedAt:   nowIso(),
      receipts:   rows.map((r: any) => ({
        docId:     r.doc_id,
        docLabel:  r.doc_label,
        framework: r.framework,
        docSource: r.doc_source,
        receipt:   r.crta_receipt,
      })),
    };

    const gpRes = await fetch("https://gpcybersecurity.com/api/compliance-repo/ingest", {
      method:  "POST",
      headers: {
        "Content-Type":  "application/json",
        "Authorization": `Bearer ${MK}`,
        "X-GP-Source":   "compliance-repo-crta",
      },
      body:   JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    }).catch(() => null);

    const gpOk = gpRes?.ok ?? false;
    if (gpOk) {
      const ids = rows.map((r: any) => r.doc_id);
      await pool.query(
        `UPDATE compliance_doc_anchors SET gp_synced=TRUE WHERE doc_id=ANY($1)`, [ids]
      );
    }

    res.json({
      ok:       gpOk,
      synced:   gpOk ? rows.length : 0,
      gpStatus: gpRes?.status ?? "unreachable",
      note:     gpOk ? undefined : "gpcybersecurity.com unreachable — receipts queued locally.",
    });
  } catch (err) { res.status(500).json({ error: String(err) }); }
});

export default router;
