import { Router } from "express";
import { pool } from "@workspace/db";
import { ingestCisaKev, getKevStats, draftPoam, getNuclearThreatFeed, getKevControls } from "../services/kevService.js";
import { requireAuth, requireAdmin, getUserEmail } from "../middleware/security.js";

const router = Router();

async function projectAccess(req: any, res: any, next: any) {
  const id = Number(req.body?.projectId ?? req.params.projectId);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: "invalid_project_id" });
  try {
    const r = await pool.query("SELECT owner_email FROM projects WHERE id=$1", [id]);
    if (!r.rows[0] || (req.verifiedIsAdmin !== true && r.rows[0].owner_email !== getUserEmail(req)))
      return res.status(403).json({ error: "project_access_denied" });
    next();
  } catch { res.status(503).json({ error: "project_authority_unavailable" }); }
}

// GET /api/kev/stats — dashboard badge counts (public)
router.get("/stats", async (_req, res) => {
  try {
    const stats = await getKevStats();
    res.json({ ...stats, scope: "global-catalogue-not-affected-assets", applicability: "unknown" });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/kev/catalog — paginated KEV list (public)
router.get("/catalog", async (req, res) => {
  const page  = Math.max(1, parseInt(String(req.query.page  || "1")));
  const limit = Math.min(100, parseInt(String(req.query.limit || "50")));
  const offset = (page - 1) * limit;
  const q     = String(req.query.q || "");

  const client = await pool.connect();
  try {
    const params: (string | number)[] = q ? [limit, offset, `%${q}%`] : [limit, offset];
    const where = q ? `WHERE (cve_id ILIKE $3 OR vuln_name ILIKE $3 OR vendor_project ILIKE $3)` : "";
    const rows  = await client.query(
      `SELECT cve_id, vendor_project, product, vuln_name, date_added,
              short_description, required_action, due_date, known_ransomware, fetched_at
       FROM kev_catalog ${where}
       ORDER BY date_added DESC NULLS LAST
       LIMIT $1 OFFSET $2`,
      params
    );
    const countParams: (string)[] = q ? [`%${q}%`] : [];
    const countWhere = q ? `WHERE (cve_id ILIKE $1 OR vuln_name ILIKE $1 OR vendor_project ILIKE $1)` : "";
    const total = await client.query(`SELECT COUNT(*) FROM kev_catalog ${countWhere}`, countParams);
    res.json({ items: rows.rows, total: parseInt(total.rows[0].count), page, limit });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// GET /api/kev/catalog/:cveId/controls — control mappings for one CVE (public)
router.get("/catalog/:cveId/controls", async (req, res) => {
  try {
    const controls = await getKevControls(req.params.cveId);
    res.json({ controls, assessment: "candidate-crosswalk-not-compliance", version: "reviewed-cmmc-l2-2026-11", source: "current-catalogue-description" });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/kev/ingest — re-ingest CISA KEV (admin webhook / cron)
router.post("/ingest", requireAuth, requireAdmin, async (_req, res) => {
  try {
    const result = await ingestCisaKev();
    res.json({ ok: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/kev/poam/draft — auto-draft a POA&M entry for a project
router.post("/poam/draft", requireAuth, projectAccess, async (req, res) => {
  const { projectId, cveId } = req.body ?? {};
  if (!projectId || typeof cveId !== "string" || !/^CVE-\d{4}-\d{4,}$/i.test(cveId))
    return res.status(400).json({ error: "valid projectId and cveId required" });
  try {
    const draft = await draftPoam(Number(projectId), cveId.toUpperCase());
    res.json({ ok: true, ...draft, receipt_kind: "unsigned-content-checksum", notificationDeliveryVerified: false, mitigationVerified: false });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/kev/poam/:projectId — list POA&M drafts for a project
router.get("/poam/:projectId", requireAuth, projectAccess, async (req, res) => {
  const client = await pool.connect();
  try {
    const rows = await client.query(
      `SELECT * FROM kev_poam_drafts WHERE project_id = $1 ORDER BY created_at DESC`,
      [req.params.projectId]
    );
    res.json({ items: rows.rows, receipt_kind: "unsigned-content-checksum", deadline_basis: "source-guidance-not-adopted-policy", mitigationVerified: false, notificationDeliveryVerified: false });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// GET /api/kev/threats/feed — nuclear sector ICS/OT threat feed (public)
router.get("/threats/feed", async (_req, res) => {
  try {
    const feed = await getNuclearThreatFeed();
    res.json(feed);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
