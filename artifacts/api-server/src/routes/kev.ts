import { Router } from "express";
import { pool } from "@workspace/db";
import { ingestCisaKev, getKevStats, draftPoam, getNuclearThreatFeed } from "../services/kevService.js";

const router = Router();

// GET /api/kev/stats — dashboard badge counts (public)
router.get("/stats", async (_req, res) => {
  try {
    const stats = await getKevStats();
    res.json(stats);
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
  const client = await pool.connect();
  try {
    const rows = await client.query(
      `SELECT framework, control_id, control_name, severity
       FROM kev_control_map WHERE cve_id = $1 ORDER BY severity, framework`,
      [req.params.cveId]
    );
    res.json({ controls: rows.rows });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// POST /api/kev/ingest — re-ingest CISA KEV (admin webhook / cron)
router.post("/ingest", async (_req, res) => {
  try {
    const result = await ingestCisaKev();
    res.json({ ok: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/kev/poam/draft — auto-draft a POA&M entry for a project
router.post("/poam/draft", async (req, res) => {
  const { projectId, cveId } = req.body ?? {};
  if (!projectId || !cveId) return res.status(400).json({ error: "projectId and cveId required" });
  try {
    const draft = await draftPoam(parseInt(String(projectId)), String(cveId));
    res.json({ ok: true, ...draft });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/kev/poam/:projectId — list POA&M drafts for a project
router.get("/poam/:projectId", async (req, res) => {
  const client = await pool.connect();
  try {
    const rows = await client.query(
      `SELECT * FROM kev_poam_drafts WHERE project_id = $1 ORDER BY created_at DESC`,
      [req.params.projectId]
    );
    res.json({ items: rows.rows });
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
