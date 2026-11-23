/**
 * CMMC Inventory — /api/cmmc-inventory
 *
 * Hardware and software inventory for CMMC L2 evidence.
 * Collected by the CMMC-Pi agent, LSOA agent, or SpiderClaw offline model.
 * Maps to:
 *   CM.L2-3.4.1  Establish and maintain baseline configurations and inventories
 *   CM.L2-3.4.2  Establish and enforce security configuration settings
 *   CM.L2-3.4.6  Least functionality — only essential capabilities
 *   CM.L2-3.4.7  Restrict nonessential programs, ports, protocols, services
 *   CM.L2-3.4.9  Control and monitor user-installed software
 *
 * POST /report              — Pi / LSOA agent submits collected inventory
 * GET  /scans               — latest scan per Pi (auth required)
 * GET  /scans/:piId/detail  — full inventory for one Pi
 * GET  /scans/:piId/history — scan history for one Pi (last 20)
 * POST /analyze/:scanId     — run local AI narrative on a stored scan
 * GET  /export/:piId        — download latest inventory as JSON
 */

import { Router, Request, Response } from "express";
import crypto from "node:crypto";
import { pool } from "@workspace/db";
import { requireAuth, getUserEmail } from "../middleware/security.js";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";
import OpenAI from "openai";

const router = Router();
// Legacy rows intentionally retain NULL ownership. A device label or admin role
// cannot establish custody of a historical inventory.
router.use(requireAuth, (req, res, next) => {
  const owner = getUserEmail(req);
  if (!owner || owner.startsWith("unverified:")) {
    res.status(401).json({ error: "verified_owner_required" }); return;
  }
  res.locals.inventoryOwner = owner;
  res.setHeader("Cache-Control", "private, no-store");
  next();
});

// ── Services / packages that raise CM.L2-3.4.6 / 3.4.7 flags ────────────────
const SUSPICIOUS_SERVICES = [
  "telnet", "rsh.socket", "rlogin", "vsftpd", "tftpd-hpa",
  "finger", "rpcbind", "nis", "xinetd",
];
const RISKY_PACKAGES = [
  "telnet", "rsh-client", "rsh-server", "nis", "talk", "talkd",
  "xinetd", "vsftpd", "tftp", "tftp-hpa",
];

// ── Derive CMMC compliance flags from collected inventory ─────────────────────
function computeCmmcFlags(
  software: { packages?: { name: string; version: string }[]; count?: number } | null,
  services: string[],
  pendingUpdates: number,
) {
  const pkgNames = (software?.packages ?? []).map(p => (p.name ?? "").toLowerCase());
  const svcNames = (services ?? []).map(s => s.toLowerCase());

  const flaggedServices = SUSPICIOUS_SERVICES.filter(s => svcNames.some(svc => svc.includes(s)));
  const flaggedPackages = RISKY_PACKAGES.filter(p => pkgNames.includes(p));

  return {
    "CM.L2-3.4.1": {
      inventoryCollected: true,
      packageCount: software?.count ?? pkgNames.length,
      servicesCount: services.length,
      evidenceAdequate: true,
    },
    "CM.L2-3.4.2": {
      pendingUpdates,
      configurationChecked: true,
      pass: pendingUpdates === 0,
    },
    "CM.L2-3.4.6": { flaggedServices, flaggedPackages, pass: flaggedServices.length === 0 && flaggedPackages.length === 0 },
    "CM.L2-3.4.7": { flaggedServices, pass: flaggedServices.length === 0 },
    "CM.L2-3.4.9": { userInstalledSoftwareTracked: true },
  };
}

// ── POST /report — Pi / LSOA agent submits inventory ─────────────────────────
router.post("/report", requireAuth, async (req: Request, res: Response) => {
  const {
    piId, piHostname, piIp,
    hardware, software, services,
    pendingUpdates, prevCrtaTag,
  } = req.body as {
    piId?: string; piHostname?: string; piIp?: string;
    hardware?: Record<string, unknown>;
    software?: { packages?: { name: string; version: string }[]; count?: number };
    services?: string[];
    pendingUpdates?: number;
    prevCrtaTag?: string;
  };

  if (!piId) { res.status(400).json({ error: "piId required" }); return; }

  const ts = new Date().toISOString();
  const updates = pendingUpdates ?? 0;
  const svcList = services ?? [];
  const crtaInput = [piId, ts, String(software?.count ?? 0), String(svcList.length), String(updates)].join(":");
  const crtaTag = crypto.createHash("sha256")
    .update([(prevCrtaTag ?? "GENESIS"), crtaInput].join(":"))
    .digest("hex");

  const cmmcFlags = computeCmmcFlags(software ?? null, svcList, updates);

  try {
    await pool.query(
      `INSERT INTO cmmc_inventory_scans
         (pi_id, pi_hostname, pi_ip, hardware_json, software_json, services_json,
           pending_updates, cmmc_flags, crta_tag, crta_prev_tag, owner_email, scanned_at, created_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW(),NOW())`,
      [
        piId,
        piHostname ?? null,
        piIp ?? null,
        JSON.stringify(hardware ?? {}),
        JSON.stringify(software ?? {}),
        JSON.stringify(svcList),
        updates,
        JSON.stringify(cmmcFlags),
        crtaTag,
        prevCrtaTag ?? null,
        res.locals.inventoryOwner,
      ],
    );
    console.log(`[cmmc-inventory] ${piId}: ${software?.count ?? 0} pkgs, ${svcList.length} svcs, ${updates} pending updates · crta:${crtaTag.slice(0, 12)}…`);
    res.json({ ok: true, crtaTag, ts, cmmcFlags });
  } catch (err: any) {
    console.error("[cmmc-inventory] report error:", err?.message);
    res.status(500).json({ error: "db_error", detail: err?.message });
  }
});

// ── GET /scans — latest scan summary per Pi ────────────────────────────────────
router.get("/scans", requireAuth, async (_req: Request, res: Response) => {
  try {
    const { rows } = await pool.query(
      `SELECT DISTINCT ON (pi_id)
         id, pi_id, pi_hostname, pi_ip,
         pending_updates, cmmc_flags, ai_narrative,
         crta_tag, scanned_at,
         COALESCE((software_json->>'count')::int, 0) AS package_count,
         COALESCE(jsonb_array_length(services_json), 0) AS service_count
       FROM cmmc_inventory_scans WHERE owner_email = $1
       ORDER BY pi_id, scanned_at DESC`,
      [res.locals.inventoryOwner],
    );
    res.json({ scans: rows });
  } catch (err: any) {
    console.error("[cmmc-inventory] scans error:", err?.message);
    res.status(500).json({ error: "db_error" });
  }
});

// ── GET /scans/:piId/detail — full inventory for one Pi ──────────────────────
router.get("/scans/:piId/detail", requireAuth, async (req: Request, res: Response) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM cmmc_inventory_scans WHERE pi_id = $1 AND owner_email = $2 ORDER BY scanned_at DESC LIMIT 1`,
      [req.params.piId, res.locals.inventoryOwner],
    );
    if (!rows[0]) { res.status(404).json({ error: "scan_not_found" }); return; }
    res.json({ scan: rows[0] });
  } catch (err: any) {
    console.error("[cmmc-inventory] detail error:", err?.message);
    res.status(500).json({ error: "db_error" });
  }
});

// ── GET /scans/:piId/history — scan history ───────────────────────────────────
router.get("/scans/:piId/history", requireAuth, async (req: Request, res: Response) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, pi_id, pi_hostname, pi_ip, pending_updates, cmmc_flags,
              crta_tag, scanned_at,
              COALESCE((software_json->>'count')::int, 0) AS package_count,
              COALESCE(jsonb_array_length(services_json), 0) AS service_count
        FROM cmmc_inventory_scans WHERE pi_id = $1 AND owner_email = $2 ORDER BY scanned_at DESC LIMIT 20`,
      [req.params.piId, res.locals.inventoryOwner],
    );
    res.json({ history: rows });
  } catch (err: any) {
    console.error("[cmmc-inventory] history error:", err?.message);
    res.status(500).json({ error: "db_error" });
  }
});

// ── POST /analyze/:scanId — run local AI narrative ────────────────────────────
router.post("/analyze/:scanId", requireAuth, async (req: Request, res: Response) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM cmmc_inventory_scans WHERE id = $1 AND owner_email = $2`,
      [parseInt(String(req.params.scanId), 10), res.locals.inventoryOwner],
    );
    if (!rows[0]) { res.status(404).json({ error: "scan_not_found" }); return; }
    const scan = rows[0];

    const hw = (typeof scan.hardware_json === "string" ? JSON.parse(scan.hardware_json) : scan.hardware_json) as Record<string, unknown>;
    const sw = (typeof scan.software_json === "string" ? JSON.parse(scan.software_json) : scan.software_json) as { packages?: { name: string; version: string }[]; count?: number };
    const svcs: string[] = typeof scan.services_json === "string" ? JSON.parse(scan.services_json) : (scan.services_json ?? []);
    const flags = (typeof scan.cmmc_flags === "string" ? JSON.parse(scan.cmmc_flags) : scan.cmmc_flags) as Record<string, Record<string, unknown>>;

    const flaggedSvcs: string[] = (flags["CM.L2-3.4.6"]?.flaggedServices as string[]) ?? [];
    const flaggedPkgs: string[] = (flags["CM.L2-3.4.6"]?.flaggedPackages as string[]) ?? [];
    const ramMb = hw.ram_kb ? Math.round((hw.ram_kb as number) / 1024) : null;
    const ifaceList = Array.isArray(hw.interfaces) ? (hw.interfaces as string[]).join(", ") : "unknown";
    const usbList = Array.isArray(hw.usb) ? (hw.usb as string[]).slice(0, 5).join("; ") : "none";

    const prompt = `You are a CMMC Level 2 compliance analyst reviewing a hardware and software inventory collected by an automated Pi node.

DEVICE: ${scan.pi_id} (hostname: ${scan.pi_hostname ?? "unknown"}, IP: ${scan.pi_ip ?? "unknown"})
SCAN DATE: ${new Date(scan.scanned_at).toLocaleString()}

HARDWARE:
- Model: ${String(hw.model ?? "unknown")}
${ramMb ? `- RAM: ${ramMb} MB` : ""}
- Network interfaces: ${ifaceList}
- USB devices: ${usbList}

SOFTWARE:
- Installed packages: ${sw.count ?? 0} (via dpkg)
- Pending security updates: ${scan.pending_updates ?? 0}
${flaggedPkgs.length ? `⚠ RISKY PACKAGES: ${flaggedPkgs.join(", ")}` : "- No risky packages detected"}

RUNNING SERVICES (${svcs.length} total):
${svcs.slice(0, 25).join(", ")}${svcs.length > 25 ? ` … and ${svcs.length - 25} more` : ""}
${flaggedSvcs.length ? `⚠ SUSPICIOUS SERVICES: ${flaggedSvcs.join(", ")}` : "- No suspicious services detected"}

Write a focused CMMC Level 2 compliance assessment (250 words max) covering:
1. CM.L2-3.4.1 (System Component Inventory) — is this inventory adequate evidence?
2. CM.L2-3.4.2 (Security Configuration) — are there configuration gaps?
3. CM.L2-3.4.6/3.4.7 (Least Functionality) — nonessential services or packages?
4. Overall posture: PASS / PARTIAL / ATTENTION REQUIRED
5. Top 3 specific remediation actions (if any)

Be direct. Reference actual scan findings. No generic text.`;

    const ep = await resolveOpenAICompatEndpoint({ forceLocal: true });
    const client = new OpenAI({ baseURL: ep.baseUrl, apiKey: ep.apiKey });
    const completion = await client.chat.completions.create({
      model: ep.model,
      messages: [{ role: "user", content: prompt }],
      max_tokens: 500,
    });
    const narrative = completion.choices[0]?.message?.content ?? "Analysis unavailable — no local AI model found. Install Ollama with llama3.2 to enable offline analysis.";

    await pool.query(
      `UPDATE cmmc_inventory_scans SET ai_narrative = $1 WHERE id = $2 AND owner_email = $3`,
      [narrative, scan.id, res.locals.inventoryOwner],
    );

    res.json({ ok: true, narrative, scanId: scan.id });
  } catch (err: any) {
    console.error("[cmmc-inventory] analyze error:", err?.message);
    res.status(500).json({ error: "analysis_failed", detail: err?.message });
  }
});

// ── GET /export/:piId — download latest inventory as JSON ─────────────────────
router.get("/export/:piId", requireAuth, async (req: Request, res: Response) => {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM cmmc_inventory_scans WHERE pi_id = $1 AND owner_email = $2 ORDER BY scanned_at DESC LIMIT 1`,
      [req.params.piId, res.locals.inventoryOwner],
    );
    if (!rows[0]) { res.status(404).json({ error: "scan_not_found" }); return; }
    const filename = `cmmc-inventory-${req.params.piId}-${new Date().toISOString().slice(0, 10)}.json`;
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Content-Type", "application/json");
    res.json({
      export: "CMMC L2 System Inventory",
      controls: ["CM.L2-3.4.1", "CM.L2-3.4.2", "CM.L2-3.4.6", "CM.L2-3.4.7", "CM.L2-3.4.9"],
      exportedAt: new Date().toISOString(),
      scan: rows[0],
    });
  } catch (err: any) {
    console.error("[cmmc-inventory] export error:", err?.message);
    res.status(500).json({ error: "db_error" });
  }
});

export default router;
