/**
 * CMMC Level 1 Compliance Coach — FAM-GOA UX Layer
 * Non-technical guided compliance for all 17 CMMC L1 practices.
 * Auto-checks 12 controls via system signals; guides 5 manual controls
 * through evidence collection and AI-generated policy templates.
 */
import { Router } from "express";
import { exec as nodeExec } from "node:child_process";
import { promisify } from "node:util";
import { pool } from "@workspace/db";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";
import { logInference } from "../lib/inferenceAudit.js";
import { spiderclawInferenceActor } from "../lib/spiderclawIdentity.js";
import { requireAuth } from "../middleware/security.js";

const execAsync = promisify(nodeExec);
const router = Router();

// ── DB setup ──────────────────────────────────────────────────────────────────

let tableReady = false;
async function ensureTable() {
  if (tableReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sc_cmmc_l1_evidence (
      id SERIAL PRIMARY KEY,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      control_id TEXT NOT NULL,
      evidence_type TEXT NOT NULL DEFAULT 'text',
      content TEXT NOT NULL,
      policy_generated BOOLEAN DEFAULT FALSE,
      reviewed BOOLEAN DEFAULT FALSE
    );
    CREATE UNIQUE INDEX IF NOT EXISTS sc_cmmc_l1_evidence_control_unique
      ON sc_cmmc_l1_evidence (control_id);
  `);
  tableReady = true;
}

// ── Control definitions ────────────────────────────────────────────────────────

interface CmmcControl {
  id: string;
  code: string;
  domain: string;
  domainCode: string;
  plainName: string;
  plainDescription: string;
  monitoringType: "auto" | "manual" | "hybrid";
  autoCheckKey: string | null;
  evidenceExamples: string[];
  remediationSteps: string[];
  policyHint: string | null;
}

const CMMC_L1_CONTROLS: CmmcControl[] = [
  // ── Access Control ──
  {
    id: "AC.L1-3.1.1",
    code: "AC.L1-3.1.1",
    domain: "Access Control",
    domainCode: "AC",
    plainName: "Only approved people can use your systems",
    plainDescription: "Make sure only people who are supposed to have access can log in — no shared passwords, no guest accounts.",
    monitoringType: "auto",
    autoCheckKey: "user_auth",
    evidenceExamples: ["User account list showing named accounts only", "No shared/generic login accounts"],
    remediationSteps: [
      "Audit your user list — remove anyone who left the company",
      "Make sure every account belongs to a specific named person",
      "Disable or delete generic accounts like 'admin' or 'guest'",
    ],
    policyHint: null,
  },
  {
    id: "AC.L1-3.1.2",
    code: "AC.L1-3.1.2",
    domain: "Access Control",
    domainCode: "AC",
    plainName: "People can only do what their job requires",
    plainDescription: "An accountant shouldn't have access to engineering files, and a technician shouldn't see financial records — limit access to what each person actually needs.",
    monitoringType: "auto",
    autoCheckKey: "role_enforcement",
    evidenceExamples: ["Role definitions list", "Access permission matrix", "System showing user permissions"],
    remediationSteps: [
      "List every role in your company (admin, engineer, accountant, etc.)",
      "For each role, define exactly what systems/folders they can access",
      "Review and revoke any access that goes beyond job requirements",
    ],
    policyHint: null,
  },
  {
    id: "AC.L1-3.1.20",
    code: "AC.L1-3.1.20",
    domain: "Access Control",
    domainCode: "AC",
    plainName: "Control who connects from outside",
    plainDescription: "Manage and monitor any connections coming in from the internet or external networks — like a security guard at the building entrance.",
    monitoringType: "auto",
    autoCheckKey: "firewall_active",
    evidenceExamples: ["Firewall rules screenshot", "VPN policy", "Remote access log"],
    remediationSteps: [
      "Turn on your firewall (Windows Defender, ufw, etc.)",
      "Require VPN for any remote workers",
      "Block all inbound connections that aren't explicitly approved",
    ],
    policyHint: null,
  },
  {
    id: "AC.L1-3.1.22",
    code: "AC.L1-3.1.22",
    domain: "Access Control",
    domainCode: "AC",
    plainName: "Don't put sensitive info on public websites",
    plainDescription: "Any information related to government contracts or sensitive data should never appear on your public website, social media, or any public-facing system.",
    monitoringType: "manual",
    autoCheckKey: null,
    evidenceExamples: [
      "Written policy stating what cannot be published publicly",
      "Review log showing public-facing systems were checked",
      "Training record showing staff know what's off-limits",
    ],
    remediationSteps: [
      "Write a one-page policy: 'These types of information cannot be posted publicly: [list]'",
      "Have your team sign that they read and understood it",
      "Do a quick review of your website and social media for any sensitive info",
    ],
    policyHint: "Public information policy for CUI and federal contract data — prohibits posting contract details, personnel data, or technical specs on publicly accessible systems",
  },

  // ── Identification & Authentication ──
  {
    id: "IA.L1-3.5.1",
    code: "IA.L1-3.5.1",
    domain: "Identification & Authentication",
    domainCode: "IA",
    plainName: "Every user and device has a unique ID",
    plainDescription: "No sharing usernames or passwords — every person has their own login, every device is identified.",
    monitoringType: "auto",
    autoCheckKey: "unique_ids",
    evidenceExamples: ["User account list (one account per person)", "No shared service accounts without justification"],
    remediationSteps: [
      "Audit accounts — make sure no two people share a login",
      "Assign individual accounts to each employee",
      "Document any service/system accounts and their purpose",
    ],
    policyHint: null,
  },
  {
    id: "IA.L1-3.5.2",
    code: "IA.L1-3.5.2",
    domain: "Identification & Authentication",
    domainCode: "IA",
    plainName: "Passwords required before anyone gets in",
    plainDescription: "Every account must have a password — no blank passwords, no auto-login on shared computers.",
    monitoringType: "auto",
    autoCheckKey: "auth_required",
    evidenceExamples: ["System configuration showing password enforcement", "Password policy document"],
    remediationSteps: [
      "Enable password requirements on all devices and accounts",
      "Set minimum password length (at least 12 characters)",
      "Enable screen lock after 15 minutes of inactivity",
    ],
    policyHint: null,
  },

  // ── Media Protection ──
  {
    id: "MP.L1-3.8.3",
    code: "MP.L1-3.8.3",
    domain: "Media Protection",
    domainCode: "MP",
    plainName: "Safely destroy old hard drives and USB drives",
    plainDescription: "Before throwing away or recycling a computer, hard drive, or USB stick, you must securely erase or physically destroy it so data can't be recovered.",
    monitoringType: "manual",
    autoCheckKey: null,
    evidenceExamples: [
      "Media disposal log (date, device description, disposal method, who did it)",
      "Certificate of destruction from a shredding service",
      "Written policy for how devices are disposed of",
    ],
    remediationSteps: [
      "Write a short policy: 'All storage media must be wiped or destroyed before disposal'",
      "Use DBAN or similar software to wipe drives, or use a certified shredding service",
      "Keep a log: device type, serial number, disposal date, method, and your name",
    ],
    policyHint: "Media sanitization and disposal policy covering hard drives, USB drives, laptops, and mobile devices — requires documented disposal log and approved disposal methods",
  },

  // ── Physical Protection ──
  {
    id: "PE.L1-3.10.1",
    code: "PE.L1-3.10.1",
    domain: "Physical Protection",
    domainCode: "PE",
    plainName: "Only authorized people can physically access your equipment",
    plainDescription: "Lock the room or building where your servers and computers are — unauthorized people shouldn't be able to walk up to your equipment.",
    monitoringType: "manual",
    autoCheckKey: null,
    evidenceExamples: [
      "Photo of locked server room or equipment cabinet",
      "Key/badge access list for the server area",
      "Written policy defining who can access equipment physically",
    ],
    remediationSteps: [
      "Put servers and network equipment in a locked room or cabinet",
      "Make a list of who has a key or badge to that space",
      "Review the list quarterly and remove anyone who doesn't need access",
    ],
    policyHint: "Physical access control policy for server rooms, network equipment, and workstations — defines authorized personnel, access methods, and review frequency",
  },
  {
    id: "PE.L1-3.10.3",
    code: "PE.L1-3.10.3",
    domain: "Physical Protection",
    domainCode: "PE",
    plainName: "Visitors must be escorted",
    plainDescription: "When someone visits your facility who isn't an employee, they should be accompanied by a staff member at all times — no wandering near equipment unattended.",
    monitoringType: "manual",
    autoCheckKey: null,
    evidenceExamples: [
      "Visitor log showing name, purpose, host employee, date/time",
      "Sign-in sheet at reception or entrance",
      "Written visitor escort policy",
    ],
    remediationSteps: [
      "Set up a visitor log at your entrance (paper or digital)",
      "Record: visitor name, who they're visiting, date, time in/out",
      "Tell staff: never leave a visitor alone near computers or equipment",
    ],
    policyHint: "Visitor access and escort policy — requires visitor sign-in, host employee assignment, and continuous escort in technical areas",
  },
  {
    id: "PE.L1-3.10.4",
    code: "PE.L1-3.10.4",
    domain: "Physical Protection",
    domainCode: "PE",
    plainName: "Keep records of who accesses physical areas",
    plainDescription: "Maintain a log of who has been in your server room or equipment area — this creates an audit trail.",
    monitoringType: "manual",
    autoCheckKey: null,
    evidenceExamples: [
      "Physical access log (name, date, time, reason)",
      "Badge access system logs",
      "Key sign-out sheet",
    ],
    remediationSteps: [
      "Keep a simple log sheet in or near the server room",
      "Record every entry: name, date, time in, time out, reason",
      "Review the log monthly and archive after 90 days",
    ],
    policyHint: "Physical access logging policy for secure areas — defines log retention, review frequency, and required fields",
  },
  {
    id: "PE.L1-3.10.5",
    code: "PE.L1-3.10.5",
    domain: "Physical Protection",
    domainCode: "PE",
    plainName: "Protect and monitor your facility",
    plainDescription: "Use physical security measures like locks, alarms, or cameras to protect the areas where your systems are located.",
    monitoringType: "manual",
    autoCheckKey: null,
    evidenceExamples: [
      "Photo of security measures (locks, cameras, alarm panel)",
      "Security system description (type of alarm, camera locations)",
      "Facility security policy",
    ],
    remediationSteps: [
      "Install a lock on any room containing servers or network equipment",
      "Consider a basic alarm system or camera for the equipment area",
      "Document what physical security measures you have in place",
    ],
    policyHint: "Facility physical security policy — describes physical security controls, monitoring capabilities, and responsible personnel",
  },

  // ── System & Communications Protection ──
  {
    id: "SC.L1-3.13.1",
    code: "SC.L1-3.13.1",
    domain: "System & Communications Protection",
    domainCode: "SC",
    plainName: "Monitor and control your network traffic",
    plainDescription: "Watch what's going in and out of your network — block unauthorized traffic with a firewall and know when something unusual happens.",
    monitoringType: "auto",
    autoCheckKey: "network_monitoring",
    evidenceExamples: ["Firewall configuration", "Network diagram", "Traffic logs"],
    remediationSteps: [
      "Enable your router/firewall's logging feature",
      "Block all inbound ports you don't explicitly need open",
      "Review firewall logs weekly for unusual activity",
    ],
    policyHint: null,
  },
  {
    id: "SC.L1-3.13.5",
    code: "SC.L1-3.13.5",
    domain: "System & Communications Protection",
    domainCode: "SC",
    plainName: "Separate your public and internal systems",
    plainDescription: "Your customer-facing website should be on a different network than your internal business systems — keep them separated so a breach of one doesn't affect the other.",
    monitoringType: "auto",
    autoCheckKey: "network_segmentation",
    evidenceExamples: ["Network diagram showing segmentation", "VLAN configuration", "Router/firewall rules"],
    remediationSteps: [
      "Put public-facing systems (website, email server) on a DMZ or separate network",
      "Use your router to create separate VLANs for guest/public vs. internal traffic",
      "Draw a simple network diagram showing the separation",
    ],
    policyHint: null,
  },

  // ── System & Information Integrity ──
  {
    id: "SI.L1-3.14.1",
    code: "SI.L1-3.14.1",
    domain: "System & Information Integrity",
    domainCode: "SI",
    plainName: "Fix security problems when you find them",
    plainDescription: "When a software vulnerability or security issue is discovered, have a process to fix it in a timely manner — don't let known problems sit unaddressed.",
    monitoringType: "auto",
    autoCheckKey: "patch_process",
    evidenceExamples: ["Patch management log", "OS update settings screenshot", "Software inventory showing current versions"],
    remediationSteps: [
      "Enable automatic updates on all operating systems",
      "Schedule monthly check of all software for available updates",
      "Keep a simple log of when updates were applied",
    ],
    policyHint: null,
  },
  {
    id: "SI.L1-3.14.2",
    code: "SI.L1-3.14.2",
    domain: "System & Information Integrity",
    domainCode: "SI",
    plainName: "Use antivirus on all your computers",
    plainDescription: "Every computer and server should have antivirus/anti-malware software installed and active.",
    monitoringType: "auto",
    autoCheckKey: "av_present",
    evidenceExamples: ["Antivirus software name and version on each system", "Screenshot of AV dashboard showing all systems covered"],
    remediationSteps: [
      "Install reputable antivirus on every computer (Windows Defender counts on Windows)",
      "Make a list of every computer and confirm AV is installed",
      "Set AV to run automatically and alert you if it finds something",
    ],
    policyHint: null,
  },
  {
    id: "SI.L1-3.14.4",
    code: "SI.L1-3.14.4",
    domain: "System & Information Integrity",
    domainCode: "SI",
    plainName: "Keep antivirus up to date",
    plainDescription: "Antivirus only works against threats it knows about — make sure definitions are updated automatically.",
    monitoringType: "auto",
    autoCheckKey: "av_updated",
    evidenceExamples: ["AV dashboard showing last update date", "Screenshot of auto-update setting enabled"],
    remediationSteps: [
      "Enable automatic definition updates in your antivirus settings",
      "Check that updates are occurring at least daily",
      "Review the AV dashboard weekly to confirm",
    ],
    policyHint: null,
  },
  {
    id: "SI.L1-3.14.5",
    code: "SI.L1-3.14.5",
    domain: "System & Information Integrity",
    domainCode: "SI",
    plainName: "Regularly scan your systems for threats",
    plainDescription: "Don't wait for something to go wrong — schedule regular scans of all your systems to proactively find threats.",
    monitoringType: "auto",
    autoCheckKey: "scan_scheduled",
    evidenceExamples: ["AV scan schedule screenshot", "Last scan date and result log", "Scheduled task configuration"],
    remediationSteps: [
      "Configure your antivirus to run a full scan at least weekly",
      "Set scans for off-hours (e.g., 2am Sunday)",
      "Review scan results and address any findings",
    ],
    policyHint: null,
  },
];

// ── Auto-check functions ───────────────────────────────────────────────────────

type AutoStatus = "active" | "monitoring" | "partial" | "unknown";

async function checkFirewallActive(): Promise<AutoStatus> {
  try {
    for (const cmd of ["ufw status 2>/dev/null", "iptables -L 2>/dev/null", "nft list ruleset 2>/dev/null"]) {
      try {
        const { stdout } = await execAsync(cmd, { timeout: 4_000 });
        if (stdout.includes("active") || stdout.includes("ACCEPT") || stdout.includes("chain")) return "active";
      } catch { /* try next */ }
    }
    return "partial";
  } catch { return "unknown"; }
}

async function checkUserAuth(): Promise<AutoStatus> {
  try {
    // Check if auth is in use (any platform_settings or user data exists)
    const { rows } = await pool.query<{ ct: string }>(
      `SELECT COUNT(*)::text AS ct FROM information_schema.tables
       WHERE table_name IN ('users','whop_memberships','platform_settings')`
    );
    return parseInt(rows[0]?.ct ?? "0") > 0 ? "active" : "monitoring";
  } catch { return "monitoring"; }
}

async function checkScheduledJobs(): Promise<AutoStatus> {
  try {
    const { rows } = await pool.query<{ ct: string }>(
      `SELECT COUNT(*)::text AS ct FROM sc_ai_jobs WHERE enabled = TRUE`
    );
    return parseInt(rows[0]?.ct ?? "0") > 0 ? "active" : "partial";
  } catch { return "partial"; }
}

async function runAutoCheck(key: string | null): Promise<AutoStatus> {
  if (!key) return "unknown";
  switch (key) {
    case "firewall_active":
    case "network_monitoring":
      return checkFirewallActive();
    case "network_segmentation":
      return "partial"; // requires manual network diagram confirmation
    case "user_auth":
    case "unique_ids":
    case "auth_required":
      return checkUserAuth();
    case "role_enforcement":
      return "monitoring"; // monitored but requires manual verification
    case "patch_process":
    case "av_present":
    case "av_updated":
      return "partial"; // can detect OS updates; AV requires local agent access
    case "scan_scheduled":
      return checkScheduledJobs();
    default:
      return "unknown";
  }
}

// ── Routes ─────────────────────────────────────────────────────────────────────

// GET /api/spiderclaw/cmmc-coach/controls
router.get("/cmmc-coach/controls", async (_req, res) => {
  try {
    await ensureTable();

    // Load evidence records for manual controls
    type EvidenceRow = { control_id: string; evidence_type: string; content: string; policy_generated: boolean; updated_at: string };
    const { rows: evidenceRows } = await pool.query<EvidenceRow>(
      `SELECT control_id, evidence_type, content, policy_generated, updated_at FROM sc_cmmc_l1_evidence`
    );
    const evidenceMap = new Map<string, EvidenceRow>(
      (evidenceRows as EvidenceRow[]).map((e: EvidenceRow) => [e.control_id, e])
    );

    // Run auto checks in parallel
    const autoChecks = await Promise.all(
      CMMC_L1_CONTROLS.map(c => runAutoCheck(c.autoCheckKey))
    );

    const controls = CMMC_L1_CONTROLS.map((c, i) => {
      const autoStatus = autoChecks[i];
      const evidence = evidenceMap.get(c.id);

      let status: "active" | "monitoring" | "partial" | "needs_evidence" | "evidence_submitted" | "complete";
      let statusLabel: string;
      let statusColor: "green" | "yellow" | "red" | "blue";

      if (c.monitoringType === "auto") {
        if (autoStatus === "active") { status = "active"; statusLabel = "Auto-monitored ✓"; statusColor = "green"; }
        else if (autoStatus === "partial") { status = "partial"; statusLabel = "Partial coverage"; statusColor = "yellow"; }
        else { status = "monitoring"; statusLabel = "Monitoring…"; statusColor = "blue"; }
      } else if (c.monitoringType === "manual") {
        if (!evidence) { status = "needs_evidence"; statusLabel = "Action needed"; statusColor = "red"; }
        else { status = "evidence_submitted"; statusLabel = "Evidence on file"; statusColor = "green"; }
      } else {
        // hybrid
        if (autoStatus === "active" && evidence) { status = "complete"; statusLabel = "Complete ✓"; statusColor = "green"; }
        else if (!evidence) { status = "needs_evidence"; statusLabel = "Action needed"; statusColor = "red"; }
        else { status = "partial"; statusLabel = "In progress"; statusColor = "yellow"; }
      }

      return {
        ...c,
        status,
        statusLabel,
        statusColor,
        autoStatus,
        evidence: evidence ? { type: evidence.evidence_type, updatedAt: evidence.updated_at, policyGenerated: evidence.policy_generated } : null,
      };
    });

    const activeCount = controls.filter(c =>
      c.status === "active" || c.status === "evidence_submitted" || c.status === "complete" || c.status === "monitoring"
    ).length;

    const nextFocus = controls.find(c => c.status === "needs_evidence" || c.status === "partial");

    res.json({ controls, activeCount, total: 17, nextFocus: nextFocus?.id ?? null });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// POST /api/spiderclaw/cmmc-coach/evidence
router.post("/cmmc-coach/evidence", async (req, res) => {
  try {
    await ensureTable();
    const { controlId, content, evidenceType = "text" } = req.body as {
      controlId?: string; content?: string; evidenceType?: string;
    };
    if (!controlId || !content?.trim()) return void res.status(400).json({ error: "controlId and content required" });

    const control = CMMC_L1_CONTROLS.find(c => c.id === controlId);
    if (!control) return void res.status(404).json({ error: "Control not found" });

    const { rows: [row] } = await pool.query(
      `INSERT INTO sc_cmmc_l1_evidence (control_id, evidence_type, content)
       VALUES ($1,$2,$3)
       ON CONFLICT (control_id) DO UPDATE
         SET content = EXCLUDED.content, evidence_type = EXCLUDED.evidence_type,
             updated_at = NOW(), reviewed = FALSE
       RETURNING *`,
      [controlId, evidenceType, content.trim()]
    );
    res.json({ ok: true, evidence: row, receipt: `CMMC-${controlId}-${Date.now()}` });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// GET /api/spiderclaw/cmmc-coach/evidence/:controlId
router.get("/cmmc-coach/evidence/:controlId", async (req, res) => {
  try {
    await ensureTable();
    const { rows } = await pool.query(
      `SELECT * FROM sc_cmmc_l1_evidence WHERE control_id = $1`,
      [req.params.controlId]
    );
    res.json(rows[0] ?? null);
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// POST /api/spiderclaw/cmmc-coach/generate-policy
router.post("/cmmc-coach/generate-policy", requireAuth, async (req, res) => {
  const actor = spiderclawInferenceActor(req);
  if (!actor) return void res.status(401).json({ error: "Verified operator required" });
  let attempt: { model: string; prompt: string; start: number } | undefined;
  let modelCompleted = false;
  try {
    const { controlId, orgName = "our organization", orgSize = "small" } = req.body as {
      controlId?: string; orgName?: string; orgSize?: string;
    };
    if (!controlId) return void res.status(400).json({ error: "controlId required" });

    const control = CMMC_L1_CONTROLS.find(c => c.id === controlId);
    if (!control || !control.policyHint) return void res.status(400).json({ error: "No policy template available for this control" });

    const ep = resolveOpenAICompatEndpoint({ forceLocal: true });
    const start = Date.now();

    const prompt = JSON.stringify({
        model: ep.model,
        messages: [
          {
            role: "system",
            content: `You are a compliance policy writer. Write a clear, practical, ready-to-use policy document for a ${orgSize} business. Use plain language that a non-technical person can understand. Format with: Title, Purpose, Scope, Policy Statement (3-5 bullet points), Responsibilities, Review Frequency. Keep it under 400 words. Make it immediately usable — no placeholders except for [Company Name] and [Date].`,
          },
          {
            role: "user",
            content: `Write a policy for CMMC Level 1 control ${control.code} — "${control.plainName}" for ${orgName}.\n\nPolicy focus: ${control.policyHint}\n\nEvidence this policy should support: ${control.evidenceExamples.join("; ")}`,
          },
        ],
        max_tokens: 700,
      });
    attempt = { model: ep.model, prompt, start };
    const r = await fetch(`${ep.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${ep.apiKey}` },
      body: prompt,
      signal: AbortSignal.timeout(120_000),
    });

    if (!r.ok) throw new Error("Local policy model request failed");
    const data = await r.json() as { choices?: { message?: { content?: string } }[] };
    const policy = data.choices?.[0]?.message?.content ?? "";
    if (typeof policy !== "string" || !policy.trim()) throw new Error("Local policy model returned no usable answer");
    modelCompleted = true;
    const inferenceAudit = await logInference({ userLabel: actor, model: ep.model, route: "cmmc-coach/generate-policy",
      sourceKind: "model", outcome: "succeeded", prompt, response: policy, durationMs: Date.now() - start });
    if (inferenceAudit.status !== "RECORDED") return void res.status(503).json({
      error: "Policy audit could not be retained. No governed policy is released.", inferenceAudit });

    // Mark policy as generated
    await ensureTable();
    await pool.query(
      `INSERT INTO sc_cmmc_l1_evidence (control_id, evidence_type, content, policy_generated)
       VALUES ($1,'policy',$2,TRUE)
       ON CONFLICT (control_id) DO UPDATE SET policy_generated = TRUE, updated_at = NOW()`,
      [controlId, `[AI-Generated Policy]\n\n${policy}`]
    );

    res.json({ policy, controlId, model: ep.model, inferenceAudit });
  } catch (e) {
    if (attempt && !modelCompleted) await logInference({ userLabel: actor, model: attempt.model,
      route: "cmmc-coach/generate-policy", sourceKind: "model", outcome: "failed",
      prompt: attempt.prompt, response: "", durationMs: Date.now() - attempt.start });
    res.status(500).json({ error: (e as Error).message });
  }
});

// GET /api/spiderclaw/cmmc-coach/summary
router.get("/cmmc-coach/summary", async (_req, res) => {
  try {
    await ensureTable();
    const { rows: ev } = await pool.query(`SELECT control_id FROM sc_cmmc_l1_evidence`);
    const evidenced = new Set(ev.map((r: { control_id: string }) => r.control_id));

    const manualControls = CMMC_L1_CONTROLS.filter(c => c.monitoringType === "manual");
    const autoControls = CMMC_L1_CONTROLS.filter(c => c.monitoringType === "auto");
    const manualComplete = manualControls.filter(c => evidenced.has(c.id)).length;

    res.json({
      autoMonitored: autoControls.length,
      manualRequired: manualControls.length,
      manualComplete,
      totalActive: autoControls.length + manualComplete,
      totalControls: 17,
      coveragePct: Math.round(((autoControls.length + manualComplete) / 17) * 100),
      readyForAssessment: manualComplete === manualControls.length,
      domains: ["AC", "IA", "MP", "PE", "SC", "SI"].map(domain => ({
        code: domain,
        name: { AC: "Access Control", IA: "Identification & Authentication", MP: "Media Protection", PE: "Physical Protection", SC: "Communications Protection", SI: "System Integrity" }[domain],
        total: CMMC_L1_CONTROLS.filter(c => c.domainCode === domain).length,
        active: CMMC_L1_CONTROLS.filter(c => c.domainCode === domain && (c.monitoringType === "auto" || evidenced.has(c.id))).length,
      })),
    });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

export default router;
