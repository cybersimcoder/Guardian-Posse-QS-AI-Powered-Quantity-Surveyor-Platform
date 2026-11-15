import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
// ssc.ts — Sovereign Site Composer download-access gate
// POST /ssc/bundle-access-request  — submit a request (public)
// GET  /ssc/bundle-access-check    — check current user's status (auth)
// GET  /ssc/bundle-access-requests — admin: list all requests
// POST /ssc/bundle-access-approve  — admin: approve or deny a request

import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { requireAuth, requireAdmin } from "../middleware/security.js";
import { sendMail } from "../lib/mailer.js";

const router = Router();

const VALID_PROFILE_IDS = new Set([
  "nuclear",
  "hospital",
  "grid",
  "maritime",
  "defense",
  "financial",
]);

const PROFILE_BUNDLES: Record<string, string[]> = {
  nuclear: [
    "NDP + DFI Pi images (ARM64)",
    "QPCM codec firmware",
    "ARCS certification scripts",
    "NERC CIP evidence pack",
    "OTComply CMMC L2 controls",
    "SpiderClaw offline installer",
    "Emergency ICS receipt chain",
    "DOE financial attestation modules",
  ],
  hospital: [
    "CIED/CGM/BCI firmware attestation",
    "EHR note hash chain",
    "RX DDI gate scripts",
    "SFX sensor fusion engine",
    "HIPAA audit log exporter",
    "Emergency COOP receipt chain",
    "SpiderClaw local AI",
  ],
  grid: [
    "NERC CIP evidence pack",
    "SCADA OT compliance controls",
    "Pi telemetry mesh firmware",
    "V2G/BESS attestation modules",
    "Grid topology receipt chain",
    "SpiderClaw offline installer",
    "AI transparency audit trail",
  ],
  maritime: [
    "AITB vessel identity receipts",
    "AIS frame integrity chain",
    "Drone C2 attestation scripts",
    "Port OT ISPS compliance pack",
    "Emergency ICS receipt chain",
    "SpiderClaw offline installer",
    "Pi mesh perimeter firmware",
  ],
  defense: [
    "CMMC L2 110-practice evidence pack",
    "FedRAMP continuous ATO package",
    "SpiderClaw CMMC coach offline",
    "Drone ISR C2 attestation",
    "AI RMF transparency audit trail",
    "ITAR boundary configuration",
    "NIST 800-171 evidence workbook",
  ],
  financial: [
    "FFIEC CAT evidence pack",
    "SWIFT CSP attestation modules",
    "PCI DSS L1 receipt chain",
    "DORA ICT risk governance",
    "AML/BSA transaction attestation",
    "Business continuity COOP chain",
    "SpiderClaw offline installer",
  ],
};

type ComposerInput = {
  profileId: string;
  organization: string;
  domain: string;
  computeTier: boolean;
};

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function parseComposerInput(body: unknown): ComposerInput | null {
  if (!body || typeof body !== "object") return null;
  const input = body as Record<string, unknown>;
  const profileId = typeof input.profileId === "string" ? input.profileId.trim() : "";
  const organization = typeof input.organization === "string" ? input.organization.trim() : "";
  const rawDomain = typeof input.domain === "string" ? input.domain.trim().toLowerCase() : "";
  const domain = rawDomain.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const validDomain = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain);
  if (
    !VALID_PROFILE_IDS.has(profileId) ||
    organization.length < 2 ||
    organization.length > 120 ||
    !validDomain
  ) return null;
  return {
    profileId,
    organization,
    domain,
    computeTier: input.computeTier === true,
  };
}

function buildManifestBase(input: ComposerInput) {
  const payloads = [
    ...PROFILE_BUNDLES[input.profileId].map(name => ({
      name,
      delivery: "release-attachment-required",
    })),
    ...(input.computeTier
      ? [{ name: "QGXGF-CR compute governor firmware", delivery: "release-attachment-required" }]
      : []),
  ];
  const identity = {
    organization: input.organization,
    domain: input.domain,
    profileId: input.profileId,
    computeTier: input.computeTier,
  };
  const receipts = [
    "VSFSM-CR",
    "VSFCR-CR",
    "VSFWL-CR",
    "VSFRM-CR",
    "VSFBP-CR",
    ...(input.computeTier ? ["QGXGF-CR"] : []),
    "VSFGF-CR",
    "VSFSD-CR",
  ].map(code => ({
    code,
    hash: sha256(`${code}|${canonicalJson(identity)}`),
  }));
  const base = {
    schemaVersion: "SSC-1",
    product: "Guardian Posse Sovereign Site Composer",
    manifestType: "air-gap-release-manifest",
    identity,
    payloads,
    receipts,
  };
  return { ...base, manifestHash: sha256(canonicalJson(base)) };
}

function buildManifest(input: ComposerInput, requester: string) {
  const generatedAt = new Date().toISOString();
  return {
    ...buildManifestBase(input),
    generatedAt,
    generatedFor: requester,
    review: {
      status: "review-required",
      autoPromotionToMet: false,
      note: "A manifest or evidence artifact is not an attestation that controls are MET.",
    },
  };
}

function tarHeader(name: string, size: number): Buffer {
  const header = Buffer.alloc(512, 0);
  header.write(name.slice(0, 100), 0, "utf8");
  header.write("0000644\0", 100, "ascii");
  header.write("0000000\0", 108, "ascii");
  header.write("0000000\0", 116, "ascii");
  header.write(size.toString(8).padStart(11, "0") + "\0", 124, "ascii");
  header.write("00000000000\0", 136, "ascii");
  header[156] = "0".charCodeAt(0);
  header.write("ustar\0", 257, "ascii");
  header.write("00", 263, "ascii");
  header.write("guardian-posse", 265, "ascii");
  header.write("ssc", 297, "ascii");
  header.fill(0x20, 148, 156);
  let checksum = 0;
  for (const byte of header) checksum += byte;
  header.write(checksum.toString(8).padStart(6, "0") + "\0 ", 148, "ascii");
  return header;
}

function createTarGz(files: Record<string, string>): Buffer {
  const parts: Buffer[] = [];
  for (const [name, content] of Object.entries(files)) {
    const bytes = Buffer.from(content, "utf8");
    parts.push(tarHeader(name, bytes.length), bytes);
    const padding = (512 - (bytes.length % 512)) % 512;
    if (padding) parts.push(Buffer.alloc(padding));
  }
  parts.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(parts));
}

async function requireApprovedBundleAccess(req: Request, res: Response): Promise<boolean> {
  const email = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim();
  if ((req as any).verifiedIsAdmin === true) return true;
  const rows = await db.execute(sql`
    SELECT status FROM ssc_bundle_access_requests
    WHERE email = ${email}
    ORDER BY created_at DESC LIMIT 1
  `);
  const status = rows.rows.length > 0 ? (rows.rows[0] as { status: string }).status : "none";
  if (status !== "approved") {
    res.status(403).json({
      ok: false,
      error: "Approved bundle access is required.",
      code: "bundle_access_required",
      status,
    });
    return false;
  }
  return true;
}

// ── Bootstrap table + idempotency index ──────────────────────────────────────
// Step 1 — ensure the table exists.
// Step 2 — remove any legacy duplicate active rows (keep newest per email)
//           so the unique index can always be created cleanly.
// Step 3 — create the partial unique index that prevents concurrent inserts
//           from both succeeding. ON CONFLICT DO NOTHING in the INSERT below
//           relies on this index; if it cannot be created we hard-abort so that
//           duplicate alert emails are never silently permitted.
//
// sscTableReady is exported so tests can await it in beforeAll before seeding.
let sscBootstrapError: unknown;
export const sscTableReady: Promise<void> = CLOUD_PILOT_BUILD ? Promise.resolve() : db.execute(sql`
  CREATE TABLE IF NOT EXISTS ssc_bundle_access_requests (
    id          SERIAL PRIMARY KEY,
    email       TEXT NOT NULL,
    org         TEXT NOT NULL DEFAULT '',
    profile_id  TEXT NOT NULL DEFAULT '',
    reason      TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'pending',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    reviewed_at TIMESTAMPTZ
  )
`).then(() =>
  // Deduplicate: for each email keep only the most-recent active row.
  db.execute(sql`
    DELETE FROM ssc_bundle_access_requests
    WHERE id IN (
      SELECT id FROM (
        SELECT id,
               ROW_NUMBER() OVER (
                 PARTITION BY email ORDER BY created_at DESC
               ) AS rn
        FROM ssc_bundle_access_requests
        WHERE status IN ('pending', 'approved')
      ) ranked
      WHERE rn > 1
    )
  `)
).then(() =>
  db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS ssc_bundle_active_email_uidx
    ON ssc_bundle_access_requests (email)
    WHERE status IN ('pending', 'approved')
  `)
).then(() => {
  console.log("[DB] table ready: ssc_bundle_access_requests");
}).catch((e: unknown) => {
  // Fail this router closed without terminating every unrelated API route.
  // The unique index remains mandatory before any SSC operation is accepted.
  sscBootstrapError = e;
  console.error("[DB] SSC unavailable: ssc_bundle_access_requests setup failed — cannot guarantee dedup:", e);
});

// Scope the SSC bootstrap gate to SSC endpoints. This router is mounted at
// the API root, so an unscoped router.use would also block every route mounted
// after it (including Whop access) whenever SSC's table setup fails.
router.use("/ssc", async (_req, res, next) => {
  await sscTableReady;
  if (sscBootstrapError) {
    res.status(503).json({
      ok: false,
      error: "Sovereign Site Composer access service is temporarily unavailable",
    });
    return;
  }
  next();
});

// ── POST /ssc/bundle-access-request ─────────────────────────────────────────
// No auth required — prospects without accounts can also request access.
router.post("/ssc/bundle-access-request", async (req: Request, res: Response) => {
  try {
    const { email, org, profileId, reason } = req.body as {
      email?: string; org?: string; profileId?: string; reason?: string;
    };
    if (!email || !email.includes("@")) {
      res.status(400).json({ ok: false, error: "Valid email required" });
      return;
    }
    const norm = email.toLowerCase().trim();

    // Fast-path: if a non-denied request already exists, return its status.
    const existing = await db.execute(sql`
      SELECT status FROM ssc_bundle_access_requests
      WHERE email = ${norm}
      ORDER BY created_at DESC LIMIT 1
    `);
    if (existing.rows.length > 0) {
      const row = existing.rows[0] as { status: string };
      if (row.status === "approved" || row.status === "pending") {
        res.json({ ok: true, status: row.status });
        return;
      }
    }

    // ON CONFLICT DO NOTHING works in tandem with the partial unique index
    // (ssc_bundle_active_email_uidx) so that concurrent requests for the same
    // address produce rowCount=0 for the duplicate, keeping sendMail gated on
    // a genuinely net-new row.
    const insertResult = await db.execute(sql`
      INSERT INTO ssc_bundle_access_requests (email, org, profile_id, reason)
      VALUES (${norm}, ${(org ?? "").trim()}, ${(profileId ?? "").trim()}, ${(reason ?? "").trim()})
      ON CONFLICT DO NOTHING
    `);

    // Fire-and-forget admin alert — only when a net-new row was inserted.
    const adminEmail = process.env.GMAIL_EMAIL ?? "";
    if (adminEmail && (insertResult.rowCount ?? 0) > 0) {
      const orgStr      = (org ?? "").trim() || "(not provided)";
      const profileStr  = (profileId ?? "").trim() || "(not provided)";
      const reasonStr   = (reason ?? "").trim() || "(not provided)";
      const approveLink = `https://gpcybersecurity.com/api/ssc/bundle-access-approve`;

      const text =
        `New bundle access request received.\n\n` +
        `Email:      ${norm}\n` +
        `Org:        ${orgStr}\n` +
        `Profile ID: ${profileStr}\n` +
        `Reason:     ${reasonStr}\n\n` +
        `To approve or deny, POST to:\n${approveLink}\n` +
        `Body: { "id": <request_id>, "action": "approve" | "deny" }\n\n` +
        `Or review all pending requests in the admin UI.`;

      const html =
        `<p><strong>New bundle access request received.</strong></p>` +
        `<table cellpadding="4" style="border-collapse:collapse;font-family:monospace">` +
        `<tr><td><strong>Email</strong></td><td>${norm}</td></tr>` +
        `<tr><td><strong>Org</strong></td><td>${orgStr}</td></tr>` +
        `<tr><td><strong>Profile ID</strong></td><td>${profileStr}</td></tr>` +
        `<tr><td><strong>Reason</strong></td><td>${reasonStr}</td></tr>` +
        `</table>` +
        `<p>Review and action at the admin UI, or POST to <code>${approveLink}</code> ` +
        `with <code>{ "id": &lt;request_id&gt;, "action": "approve" | "deny" }</code>.</p>`;

      // Wrap in Promise.resolve() so .catch() is safe even if sendMail
      // returns undefined (e.g. in test environments without a mailer stub).
      void Promise.resolve(sendMail({
        to: adminEmail,
        subject: `[GP] Bundle access request — ${norm}`,
        text,
        html,
      })).catch(() => { /* already logged inside sendMail */ });
    }

    res.json({ ok: true, status: "pending" });
  } catch (e) {
    console.error("[ssc] bundle-access-request:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── GET /ssc/bundle-access-check ────────────────────────────────────────────
router.get("/ssc/bundle-access-check", requireAuth, async (req: Request, res: Response) => {
  try {
    const email = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim();
    if (!email) { res.json({ ok: true, status: "none" }); return; }

    const rows = await db.execute(sql`
      SELECT status FROM ssc_bundle_access_requests
      WHERE email = ${email}
      ORDER BY created_at DESC LIMIT 1
    `);
    const status = rows.rows.length > 0
      ? (rows.rows[0] as { status: string }).status
      : "none";
    res.json({ ok: true, status });
  } catch (e) {
    console.error("[ssc] bundle-access-check:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── POST /ssc/generate-bundle ────────────────────────────────────────────────
// Generates a portable, hash-anchored release-manifest archive. Runtime images
// remain release-controlled attachments and are never silently fabricated.
router.post("/ssc/generate-bundle", requireAuth, async (req: Request, res: Response) => {
  try {
    if (!(await requireApprovedBundleAccess(req, res))) return;
    const input = parseComposerInput(req.body);
    if (!input) {
      res.status(400).json({
        ok: false,
        error: "A valid profile, organization, and public domain are required.",
      });
      return;
    }
    const requester = ((req as any).verifiedEmail as string).toLowerCase().trim();
    const manifest = buildManifest(input, requester);
    const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
    const manifestFileHash = sha256(manifestText);
    const readme = [
      `${input.organization} — Sovereign Site Air-Gap Release Manifest`,
      ``,
      `Profile: ${input.profileId}`,
      `Domain: ${input.domain}`,
      `Manifest hash: ${manifest.manifestHash}`,
      ``,
      `This archive is the controlled release manifest and offline verifier for the selected site profile.`,
      `Entries marked "release-attachment-required" identify runtime payloads that must be attached by the`,
      `authorized release pipeline and independently hash-verified before deployment. This archive does not`,
      `claim that missing firmware, installers, or evidence files are present.`,
      ``,
      `Run: ./verify-manifest.sh`,
      ``,
    ].join("\n");
    const verifier = [
      "#!/usr/bin/env sh",
      "set -eu",
      `EXPECTED="${manifestFileHash}"`,
      'ACTUAL="$(sha256sum manifest.json | awk \'{print $1}\')"',
      'if [ "$ACTUAL" != "$EXPECTED" ]; then',
      '  echo "FAIL: manifest.json hash mismatch" >&2',
      "  exit 1",
      "fi",
      'echo "PASS: manifest.json matches the generated release manifest"',
      "",
    ].join("\n");
    const archive = createTarGz({
      "README.txt": readme,
      "manifest.json": manifestText,
      "manifest.sha256": `${manifestFileHash}  manifest.json\n`,
      "verify-manifest.sh": verifier,
    });
    const slug = input.organization.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "site";
    res.setHeader("Content-Type", "application/gzip");
    res.setHeader("Content-Disposition", `attachment; filename="${slug}-${input.profileId}-air-gap-manifest.tar.gz"`);
    res.setHeader("X-SSC-Manifest-Hash", manifest.manifestHash);
    res.setHeader("Cache-Control", "no-store");
    res.send(archive);
  } catch (e) {
    console.error("[ssc] generate-bundle:", e);
    res.status(500).json({ ok: false, error: "Could not generate the release manifest." });
  }
});

// ── POST /ssc/export-evidence-pack ───────────────────────────────────────────
router.post("/ssc/export-evidence-pack", requireAuth, async (req: Request, res: Response) => {
  try {
    if (!(await requireApprovedBundleAccess(req, res))) return;
    const input = parseComposerInput(req.body);
    if (!input) {
      res.status(400).json({
        ok: false,
        error: "A valid profile, organization, and public domain are required.",
      });
      return;
    }
    const requester = ((req as any).verifiedEmail as string).toLowerCase().trim();
    const manifest = buildManifest(input, requester);
    const evidencePack = {
      schemaVersion: "SSC-EVIDENCE-1",
      documentControl: {
        title: `${input.organization} Sovereign Site Evidence Package`,
        generatedAt: manifest.generatedAt,
        generatedFor: requester,
        profileId: input.profileId,
        domain: input.domain,
        manifestHash: manifest.manifestHash,
      },
      requirementStatement: "Establish a reviewable, offline-capable site governance baseline bound to the selected profile and white-label identity.",
      implementationMechanism: {
        profileMapping: "VSFSM-CR",
        identityBinding: "VSFWL-CR",
        regulatoryMatrix: "VSFRM-CR",
        bundleManifest: "VSFBP-CR",
        governanceFusion: "VSFGF-CR",
        siteDeclaration: "VSFSD-CR",
      },
      exactArtifacts: manifest.payloads,
      receiptChain: manifest.receipts,
      assessmentMethodology: [
        "Inspect manifest identity and selected profile.",
        "Confirm every required release attachment is present and independently hashed.",
        "Run the offline manifest verifier before deployment.",
        "Review control evidence; do not infer MET status from collection alone.",
      ],
      attestation: {
        status: "review-required",
        autoPromotionToMet: false,
        reviewer: null,
        reviewedAt: null,
      },
    };
    const slug = input.organization.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "site";
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${slug}-${input.profileId}-evidence-pack.json"`);
    res.setHeader("Cache-Control", "no-store");
    res.send(`${JSON.stringify(evidencePack, null, 2)}\n`);
  } catch (e) {
    console.error("[ssc] export-evidence-pack:", e);
    res.status(500).json({ ok: false, error: "Could not export the evidence package." });
  }
});

// ── POST /ssc/verify-update ──────────────────────────────────────────────────
router.post("/ssc/verify-update", requireAuth, async (req: Request, res: Response) => {
  try {
    if (!(await requireApprovedBundleAccess(req, res))) return;
    const input = parseComposerInput(req.body);
    const suppliedHash =
      req.body && typeof req.body === "object" && typeof (req.body as Record<string, unknown>).manifestHash === "string"
        ? ((req.body as Record<string, unknown>).manifestHash as string).trim().toLowerCase()
        : "";
    if (!input || !/^[a-f0-9]{64}$/.test(suppliedHash)) {
      res.status(400).json({
        ok: false,
        error: "Generate a bundle manifest before verifying the update.",
      });
      return;
    }
    const expectedHash = buildManifestBase(input).manifestHash;
    if (suppliedHash !== expectedHash) {
      res.status(409).json({
        ok: false,
        verified: false,
        error: "Manifest hash does not match the current white-label configuration.",
        expectedHash,
      });
      return;
    }
    const verifiedAt = new Date().toISOString();
    const requester = ((req as any).verifiedEmail as string).toLowerCase().trim();
    const receiptHash = sha256(`VSFUL-CR|${suppliedHash}|${requester}|${verifiedAt}`);
    res.setHeader("Cache-Control", "no-store");
    res.json({
      ok: true,
      verified: true,
      manifestHash: suppliedHash,
      receipt: {
        code: "VSFUL-CR",
        hash: receiptHash,
        verifiedAt,
        scope: "manifest-integrity-and-configuration-match",
      },
    });
  } catch (e) {
    console.error("[ssc] verify-update:", e);
    res.status(500).json({ ok: false, error: "Could not verify the update manifest." });
  }
});

// ── GET /ssc/bundle-access-requests ─────────────────────────────────────────
router.get("/ssc/bundle-access-requests", requireAuth, requireAdmin, async (_req: Request, res: Response) => {
  try {
    const rows = await db.execute(sql`
      SELECT id, email, org, profile_id, reason, status, created_at, reviewed_at
      FROM ssc_bundle_access_requests
      ORDER BY created_at DESC LIMIT 200
    `);
    res.json({ ok: true, requests: rows.rows });
  } catch (e) {
    console.error("[ssc] bundle-access-requests:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── POST /ssc/bundle-access-approve ─────────────────────────────────────────
router.post("/ssc/bundle-access-approve", requireAuth, requireAdmin, async (req: Request, res: Response) => {
  try {
    const { id, action } = req.body as { id?: number; action?: "approve" | "deny" };
    if (!id || !["approve", "deny"].includes(action ?? "")) {
      res.status(400).json({ ok: false, error: "id and action (approve|deny) required" });
      return;
    }

    // Fetch the request row first — needed for requester email notification.
    const existing = await db.execute(sql`
      SELECT email, org, profile_id, status
      FROM ssc_bundle_access_requests WHERE id = ${id}
    `);
    if (existing.rows.length === 0) {
      res.status(404).json({ ok: false, error: "Request not found" });
      return;
    }
    const row = existing.rows[0] as { email: string; org: string; profile_id: string; status: string };

    const newStatus = action === "approve" ? "approved" : "denied";

    // Idempotent: already in target state.
    if (row.status === newStatus) {
      res.json({ ok: true, status: newStatus, alreadySet: true });
      return;
    }

    await db.execute(sql`
      UPDATE ssc_bundle_access_requests
      SET status = ${newStatus}, reviewed_at = now()
      WHERE id = ${id}
    `);

    // Fire-and-forget requester notification.
    const approvedText =
      `Your Sovereign Site Composer bundle access has been approved.\n\n` +
      `You can now generate and download your air-gap bundle at:\n` +
      `https://gpcybersecurity.com/sovereign-site-composer\n\n` +
      `Profile: ${row.profile_id || "(any)"}\n` +
      `— Guardian Posse Team`;
    const deniedText =
      `Your Sovereign Site Composer bundle access request has been reviewed ` +
      `and was not approved at this time.\n\n` +
      `If you believe this is an error, reply to this email with additional context.\n\n` +
      `— Guardian Posse Team`;

    const approvedHtml =
      `<p>Your <strong>Sovereign Site Composer</strong> bundle access has been <strong style="color:#22c55e">approved</strong>.</p>` +
      `<p>You can now <a href="https://gpcybersecurity.com/sovereign-site-composer">generate and download your air-gap bundle</a>.</p>` +
      (row.profile_id ? `<p><strong>Profile:</strong> ${row.profile_id}</p>` : "") +
      `<p style="color:#64748b;font-size:0.85em">— Guardian Posse Team</p>`;
    const deniedHtml =
      `<p>Your <strong>Sovereign Site Composer</strong> bundle access request has been reviewed ` +
      `and was <strong style="color:#f43f5e">not approved</strong> at this time.</p>` +
      `<p>If you believe this is an error, reply to this email with additional context.</p>` +
      `<p style="color:#64748b;font-size:0.85em">— Guardian Posse Team</p>`;

    void Promise.resolve(sendMail({
      to: row.email,
      subject: newStatus === "approved"
        ? "[GP] Your bundle access has been approved"
        : "[GP] Bundle access request update",
      text:  newStatus === "approved" ? approvedText : deniedText,
      html:  newStatus === "approved" ? approvedHtml : deniedHtml,
    })).catch(() => { /* already logged inside sendMail */ });

    res.json({ ok: true, status: newStatus });
  } catch (e) {
    console.error("[ssc] bundle-access-approve:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

export default router;
