import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
import { Router, type Request, type Response } from "express";
import { createHash, randomBytes } from "node:crypto";
import rateLimit from "express-rate-limit";
import multer from "multer";
import { clerkClient } from "@clerk/express";
import { getCloudSession as getAuth } from "../lib/cloudSession.js";
import { isAdminEmail } from "@workspace/admin-emails";
import { pool } from "@workspace/db";
import { ObjectNotFoundError, ObjectStorageService } from "../lib/objectStorage.js";
import { whiteLabelRegistryReady } from "./white-label-registry.js";
import { registerWhiteLabelLaunchRoutes } from "./white-label-launch.js";
import { registerCompressionRoutes } from "./nucleus-compression.js";
import { registerSecureCommsEnrollmentRoutes } from "./secure-comms-enrollment.js";
import { registerCustomerCommunications } from "./customer-communications.js";
import { registerPrivateMeetings } from "./private-meetings.js";
import { registerWhiteLabelPackageRoutes } from "./white-label-package.js";
import { BackendUnavailableError, recoverableReadiness } from "../lib/recoverableReadiness.js";

const router = Router();
const storage = new ObjectStorageService();
const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const slugPattern = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const mutatingLimiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false });
const keyLimiter = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false });
const logoUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_LOGO_BYTES, files: 1 } });

export type Identity = { email: string; provider: "clerk"; clerkUserId: string };
export type Member = { id: number; role: string; status: string; last_seen: Date | string | null; email: string };

const ready = recoverableReadiness(async () => { if (CLOUD_PILOT_BUILD) return;
  await whiteLabelRegistryReady;
  await pool.query(`
  CREATE TABLE IF NOT EXISTS white_label_workspace_members (
    id SERIAL PRIMARY KEY,
    partner_slug TEXT NOT NULL,
    clerk_user_id TEXT,
    email TEXT,
    role TEXT NOT NULL DEFAULT 'viewer',
    status TEXT NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (clerk_user_id IS NOT NULL OR email IS NOT NULL)
  );
  ALTER TABLE white_label_workspace_members ADD COLUMN IF NOT EXISTS last_seen TIMESTAMPTZ;
  ALTER TABLE white_label_partners ADD COLUMN IF NOT EXISTS logo_object_path TEXT;
  CREATE UNIQUE INDEX IF NOT EXISTS uq_wl_workspace_member_user
    ON white_label_workspace_members (partner_slug, clerk_user_id) WHERE clerk_user_id IS NOT NULL;
  CREATE UNIQUE INDEX IF NOT EXISTS uq_wl_workspace_member_email
    ON white_label_workspace_members (partner_slug, LOWER(email)) WHERE email IS NOT NULL;
  CREATE TABLE IF NOT EXISTS white_label_customer_api_keys (
    id BIGSERIAL PRIMARY KEY,
    partner_slug TEXT NOT NULL,
    key_hash TEXT NOT NULL UNIQUE,
    key_prefix TEXT NOT NULL,
    scope TEXT NOT NULL CHECK (scope = 'connect:status:read'),
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_used_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ
  );
  CREATE TABLE IF NOT EXISTS white_label_customer_audit (
    id BIGSERIAL PRIMARY KEY,
    partner_slug TEXT NOT NULL,
    actor_email TEXT NOT NULL,
    action TEXT NOT NULL,
    target TEXT,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
`);
});
export const whiteLabelCustomersReady = ready;

async function identityFor(req: Request): Promise<Identity | null> {
  let userId: string | null;
  try {
    const auth = getAuth(req);
    userId = auth.userId;
  } catch {
    return null;
  }
  if (!userId) return null;
  let user;
  try {
    user = await clerkClient.users.getUser(userId);
  } catch (error) {
    if ((error as { status?: number })?.status === 404) return null;
    // A provider timeout/rate limit is not evidence of invalid credentials.
    throw new BackendUnavailableError();
  }
  const primary = user.emailAddresses.find(item => item.id === user.primaryEmailAddressId)
    ?? user.emailAddresses[0];
  if (primary?.verification?.status !== "verified" || !primary.emailAddress) return null;
  return { email: primary.emailAddress.trim().toLowerCase(), provider: "clerk", clerkUserId: userId };
}

async function audit(slug: string, actor: string, action: string, target: string | null = null, details: object = {}): Promise<void> {
  await pool.query(
    `INSERT INTO white_label_customer_audit (partner_slug, actor_email, action, target, details)
     VALUES ($1,$2,$3,$4,$5::jsonb)`,
    [slug, actor, action, target, JSON.stringify(details)],
  );
}

async function authenticatedMember(req: Request, res: Response, slug: string): Promise<{ identity: Identity; member: Member } | null> {
  const identity = await identityFor(req);
  if (!identity) {
    res.status(401).json({ error: "authentication_required" });
    return null;
  }
  await ready;
  const tenant = await pool.query(
    "SELECT 1 FROM white_label_partners WHERE slug=$1 AND status IN ('active','onboarding')",
    [slug],
  );
  if (!tenant.rows.length) {
    res.status(404).json({ error: "workspace_not_found" });
    return null;
  }
  // Only Clerk's server-verified email can bind an invitation; no client id or
  // platform-account mailbox claim is authoritative for this cloud workspace.
  await pool.query(
    `UPDATE white_label_workspace_members
     SET clerk_user_id = $2, status = 'active', updated_at = NOW()
     WHERE partner_slug = $1 AND LOWER(email) = $3 AND status = 'pending'
       AND clerk_user_id IS NULL`,
    [slug, identity.clerkUserId, identity.email],
  );
  const result = await pool.query<Member>(
    `UPDATE white_label_workspace_members
     SET last_seen = NOW(), updated_at = NOW()
     WHERE partner_slug = $1 AND status = 'active'
       AND (LOWER(email) = $2 OR ($3::text IS NOT NULL AND clerk_user_id = $3))
     RETURNING id, role, status, last_seen, COALESCE(email, $2) AS email`,
    [slug, identity.email, identity.clerkUserId],
  );
  const member = result.rows[0];
  if (!member) {
    res.status(403).json({ error: "workspace_membership_required" });
    return null;
  }
  return { identity, member };
}

function requireSuperuser(res: Response, member: Member): boolean {
  if (member.role === "superuser") return true;
  res.status(403).json({ error: "workspace_superuser_required" });
  return false;
}

function validEmail(value: unknown): value is string {
  return typeof value === "string" && value.length <= 254 && emailPattern.test(value.trim());
}

function validateSlug(value: unknown): value is string {
  return typeof value === "string" && value.length <= 63 && slugPattern.test(value);
}

function providerPasswordGuidance(provider: Identity["provider"]) {
  return {
    provider,
    changePassword: "Use the password reset flow on your Clerk-branded sign-in page. Passwords are managed by Clerk and are never stored by this API.",
  };
}

router.post("/white-label-customers", mutatingLimiter, async (req: Request, res: Response): Promise<void> => {
  const identity = await identityFor(req);
  if (!identity) { res.status(401).json({ error: "authentication_required" }); return; }
  if (!isAdminEmail(identity.email)) { res.status(403).json({ error: "platform_admin_required" }); return; }

  const body = req.body && typeof req.body === "object" && !Array.isArray(req.body)
    ? req.body as Record<string, unknown>
    : {};
  const slug = body?.slug;
  const name = body?.name;
  const initialEmail = body?.superUserEmail;
  if (!validateSlug(slug) || typeof name !== "string" || !name.trim() || name.length > 160
      || !validEmail(initialEmail) || Object.keys(body ?? {}).some(key => !["slug", "name", "superUserEmail", "abbrev", "tagline", "description", "website"].includes(key))
      || Buffer.byteLength(JSON.stringify(body ?? {}), "utf8") > 4096) {
    res.status(400).json({ error: "invalid_customer_input" }); return;
  }

  await ready;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const legacy = await client.query("SELECT slug FROM white_label_partners WHERE slug=$1 FOR UPDATE", [slug]);
    if (legacy.rows.length) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: "customer_slug_already_registered" });
      return;
    }
    const partner = await client.query(
      `INSERT INTO white_label_partners (slug, name, abbrev, tagline, description, website, status)
       VALUES ($1,$2,$3,$4,$5,$6,'onboarding') RETURNING slug, name, status`,
      [slug, name.trim(), typeof body.abbrev === "string" ? body.abbrev.slice(0, 32) : "",
        typeof body.tagline === "string" ? body.tagline.slice(0, 240) : "",
        typeof body.description === "string" ? body.description.slice(0, 2000) : "",
        typeof body.website === "string" ? body.website.slice(0, 500) : ""],
    );
    await client.query(
      `INSERT INTO white_label_workspace_members (partner_slug, email, role, status)
       VALUES ($1,$2,'superuser','pending')`,
      [slug, initialEmail.trim().toLowerCase()],
    );
    await client.query(
      `INSERT INTO white_label_customer_audit (partner_slug, actor_email, action, target, details)
       VALUES ($1,$2,'customer_created',$3,'{}'::jsonb)`,
      [slug, identity.email, initialEmail.trim().toLowerCase()],
    );
    await client.query("COMMIT");
    res.status(201).json({
      customer: partner.rows[0],
      initialSuperuser: { email: initialEmail.trim().toLowerCase(), status: "pending", role: "superuser" },
    });
  } catch (error) {
    await client.query("ROLLBACK");
    const pg = error as { code?: string };
    if (pg.code === "23505") { res.status(409).json({ error: "customer_slug_already_registered" }); return; }
    req.log?.error({ err: error }, "white-label customer provisioning failed");
    res.status(500).json({ error: "customer_provisioning_failed" });
  } finally {
    client.release();
  }
});

router.get("/white-label-customers/:slug/me", async (req: Request, res: Response): Promise<void> => {
  const access = await authenticatedMember(req, res, req.params.slug as string);
  if (!access) return;
  res.json({
    email: access.identity.email,
    role: access.member.role,
    status: access.member.status,
    lastSeen: access.member.last_seen,
    passwordGuidance: providerPasswordGuidance(access.identity.provider),
  });
});

router.get("/white-label-customers/me", async (req: Request, res: Response): Promise<void> => {
  const identity = await identityFor(req);
  if (!identity) { res.status(401).json({ error: "authentication_required" }); return; }
  await ready;
  await pool.query(
    `UPDATE white_label_workspace_members pending
     SET clerk_user_id=$2,status='active',updated_at=NOW()
     WHERE LOWER(pending.email)=$1 AND pending.status='pending' AND pending.clerk_user_id IS NULL
       AND NOT EXISTS (
         SELECT 1 FROM white_label_workspace_members linked
         WHERE linked.partner_slug=pending.partner_slug AND linked.clerk_user_id=$2
       )`,
    [identity.email, identity.clerkUserId],
  );
  const memberships = await pool.query(
    `SELECT DISTINCT ON (m.partner_slug)
       m.partner_slug AS slug,p.name,m.role,m.status
     FROM white_label_workspace_members m
     JOIN white_label_partners p ON p.slug=m.partner_slug
     WHERE m.status IN ('active','pending')
       AND (LOWER(m.email)=$1 OR ($2::text IS NOT NULL AND m.clerk_user_id=$2))
       AND p.status != 'archived'
     ORDER BY m.partner_slug,
       CASE WHEN m.status='active' THEN 0 ELSE 1 END,
       CASE WHEN m.role='superuser' THEN 0 ELSE 1 END,
       m.created_at DESC`,
    [identity.email, identity.clerkUserId],
  );
  res.json({
    memberships: memberships.rows,
    canProvision: isAdminEmail(identity.email),
  });
});

router.get("/white-label-customers/:slug/users", async (req: Request, res: Response): Promise<void> => {
  const slug = req.params.slug as string;
  const access = await authenticatedMember(req, res, slug);
  if (!access) return;
  if (!requireSuperuser(res, access.member)) return;
  await ready;
  const users = await pool.query(
    `SELECT id, email, role, status, last_seen, created_at
     FROM white_label_workspace_members WHERE partner_slug = $1 ORDER BY created_at`,
    [slug],
  );
  res.json({ users: users.rows });
});

router.get("/white-label-customers/:slug/audit", async (req: Request, res: Response): Promise<void> => {
  const slug = req.params.slug as string;
  const access = await authenticatedMember(req, res, slug);
  if (!access) return;
  if (!requireSuperuser(res, access.member)) return;
  const rawLimit = req.query.limit;
  const rawBeforeId = req.query.beforeId;
  const limit = rawLimit === undefined ? 50 : Number(rawLimit);
  const beforeId = rawBeforeId === undefined ? null : Number(rawBeforeId);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100
      || (beforeId !== null && (!Number.isSafeInteger(beforeId) || beforeId < 1))) {
    res.status(400).json({ error: "invalid_audit_pagination" });
    return;
  }
  await ready;
  const result = await pool.query(
    `SELECT id,actor_email,action,target,details,created_at
     FROM white_label_customer_audit
     WHERE partner_slug=$1 AND ($2::bigint IS NULL OR id < $2)
     ORDER BY id DESC LIMIT $3`,
    [slug, beforeId, limit],
  );
  res.setHeader("Cache-Control", "private, no-store");
  res.json({
    events: result.rows.map(event => ({
      id: event.id,
      actor: event.actor_email,
      action: event.action,
      target: event.target,
      details: event.details,
      createdAt: event.created_at,
    })),
    nextBeforeId: result.rows.length === limit ? result.rows[result.rows.length - 1].id : null,
  });
});

router.post("/white-label-customers/:slug/users", mutatingLimiter, async (req: Request, res: Response): Promise<void> => {
  const slug = req.params.slug as string;
  const access = await authenticatedMember(req, res, slug);
  if (!access) return;
  if (!requireSuperuser(res, access.member)) return;
  const body = req.body as Record<string, unknown> | null;
  const role = body?.role ?? "member";
  if (!validEmail(body?.email) || !["member", "superuser"].includes(String(role))
      || Object.keys(body ?? {}).some(key => !["email", "role"].includes(key))) {
    res.status(400).json({ error: "invalid_invitation" }); return;
  }
  await ready;
  try {
    const result = await pool.query(
      `INSERT INTO white_label_workspace_members (partner_slug, email, role, status)
       VALUES ($1,$2,$3,'pending') RETURNING id,email,role,status,last_seen,created_at`,
      [slug, body.email.trim().toLowerCase(), role],
    );
    await audit(slug, access.identity.email, "member_invited", body.email.trim().toLowerCase(), { role });
    res.status(201).json({ user: result.rows[0], passwordGuidance: "The invitee establishes or resets credentials through their existing account provider; this API never stores passwords." });
  } catch (error) {
    if ((error as { code?: string }).code === "23505") { res.status(409).json({ error: "membership_already_exists" }); return; }
    req.log?.error({ err: error }, "white-label member invitation failed");
    res.status(500).json({ error: "invitation_failed" });
  }
});

router.patch("/white-label-customers/:slug/users/:userId", mutatingLimiter, async (req: Request, res: Response): Promise<void> => {
  const slug = req.params.slug as string;
  const access = await authenticatedMember(req, res, slug);
  if (!access) return;
  if (!requireSuperuser(res, access.member)) return;
  const userId = Number(req.params.userId);
  const status = (req.body as Record<string, unknown> | null)?.status;
  if (!Number.isSafeInteger(userId) || userId <= 0 || !["active", "disabled"].includes(String(status))
      || Object.keys(req.body ?? {}).some(key => key !== "status")) {
    res.status(400).json({ error: "invalid_user_update" }); return;
  }
  await ready;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // All membership status transitions serialize on the tenant's registry row,
    // so concurrent requests cannot each observe a different "last" superuser.
    const tenant = await client.query(
      "SELECT slug FROM white_label_partners WHERE slug=$1 AND status != 'archived' FOR UPDATE",
      [slug],
    );
    if (!tenant.rows.length) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "workspace_not_found" });
      return;
    }
    const target = await client.query<Member>(
      `SELECT id,role,status,email,last_seen FROM white_label_workspace_members
       WHERE id=$1 AND partner_slug=$2 FOR UPDATE`,
      [userId, slug],
    );
    const row = target.rows[0];
    if (!row) { await client.query("ROLLBACK"); res.status(404).json({ error: "user_not_found" }); return; }
    if (row.role === "superuser" && row.status === "active" && status === "disabled") {
      const count = await client.query(
        `SELECT COUNT(*)::int AS count FROM white_label_workspace_members
         WHERE partner_slug=$1 AND role='superuser' AND status='active'`,
        [slug],
      );
      if (count.rows[0].count <= 1) {
        await client.query("ROLLBACK");
        res.status(409).json({ error: "cannot_disable_last_active_superuser" });
        return;
      }
    }
    const updated = await client.query(
      `UPDATE white_label_workspace_members SET status=$3, updated_at=NOW()
       WHERE id=$1 AND partner_slug=$2 RETURNING id,email,role,status,last_seen,created_at`,
      [userId, slug, status],
    );
    await client.query(
      `INSERT INTO white_label_customer_audit (partner_slug,actor_email,action,target,details)
       VALUES ($1,$2,'member_status_changed',$3,$4::jsonb)`,
      [slug, access.identity.email, row.email, JSON.stringify({ status })],
    );
    await client.query("COMMIT");
    res.json({ user: updated.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    req.log?.error({ err: error }, "white-label member update failed");
    res.status(500).json({ error: "user_update_failed" });
  } finally {
    client.release();
  }
});

router.post("/white-label-customers/:slug/api-keys", keyLimiter, async (req: Request, res: Response): Promise<void> => {
  const slug = req.params.slug as string;
  const access = await authenticatedMember(req, res, slug);
  if (!access) return;
  if (!requireSuperuser(res, access.member)) return;
  if (Object.keys(req.body ?? {}).length) { res.status(400).json({ error: "request_body_not_supported" }); return; }
  await ready;
  const rawKey = `wl_${randomBytes(32).toString("base64url")}`;
  const digest = createHash("sha256").update(rawKey).digest("hex");
  const prefix = rawKey.slice(0, 11);
  const client = await pool.connect();
  let key: { id: number; key_prefix: string; scope: string; created_at: Date | string };
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `INSERT INTO white_label_customer_api_keys
         (partner_slug,key_hash,key_prefix,scope,created_by)
       VALUES ($1,$2,$3,'connect:status:read',$4)
       RETURNING id,key_prefix,scope,created_at`,
      [slug, digest, prefix, access.identity.email],
    );
    key = result.rows[0];
    await client.query(
      `INSERT INTO white_label_customer_audit (partner_slug,actor_email,action,target,details)
       VALUES ($1,$2,'api_key_created',$3,'{"scope":"connect:status:read"}'::jsonb)`,
      [slug, access.identity.email, String(key.id)],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    req.log?.error({ err: error }, "white-label API key creation failed");
    res.status(500).json({ error: "api_key_creation_failed" });
    return;
  } finally {
    client.release();
  }
  res.status(201).json({
    apiKey: rawKey,
    displayedOnce: true,
    key,
    scope: ["GET /white-label/connect/status"],
  });
});

router.get("/white-label-customers/:slug/api-keys", async (req: Request, res: Response): Promise<void> => {
  const slug = req.params.slug as string;
  const access = await authenticatedMember(req, res, slug);
  if (!access) return;
  if (!requireSuperuser(res, access.member)) return;
  await ready;
  const result = await pool.query(
    `SELECT id,key_prefix,scope,created_by,created_at,last_used_at,revoked_at
     FROM white_label_customer_api_keys WHERE partner_slug=$1 ORDER BY created_at DESC`,
    [slug],
  );
  res.json({ keys: result.rows });
});

router.delete("/white-label-customers/:slug/api-keys/:keyId", keyLimiter, async (req: Request, res: Response): Promise<void> => {
  const slug = req.params.slug as string;
  const access = await authenticatedMember(req, res, slug);
  if (!access) return;
  if (!requireSuperuser(res, access.member)) return;
  const keyId = Number(req.params.keyId);
  if (!Number.isSafeInteger(keyId) || keyId <= 0) { res.status(400).json({ error: "invalid_key_id" }); return; }
  await ready;
  const result = await pool.query(
    `UPDATE white_label_customer_api_keys SET revoked_at=COALESCE(revoked_at,NOW())
     WHERE id=$1 AND partner_slug=$2 RETURNING id`,
    [keyId, slug],
  );
  if (!result.rows.length) { res.status(404).json({ error: "api_key_not_found" }); return; }
  await audit(slug, access.identity.email, "api_key_revoked", String(keyId));
  res.json({ revoked: true });
});

router.get("/white-label/connect/status", keyLimiter, async (req: Request, res: Response): Promise<void> => {
  const presented = req.headers["x-white-label-key"];
  if (typeof presented !== "string" || !/^wl_[A-Za-z0-9_-]{40,60}$/.test(presented)) {
    res.status(401).json({ error: "api_key_required" }); return;
  }
  await ready;
  const digest = createHash("sha256").update(presented).digest("hex");
  const client = await pool.connect();
  let customer: { id: number; slug: string; name: string; status: string } | undefined;
  try {
    await client.query("BEGIN");
    const result = await client.query(
    `UPDATE white_label_customer_api_keys k SET last_used_at=NOW()
     FROM white_label_partners p
     WHERE k.key_hash=$1 AND k.partner_slug=p.slug AND k.scope='connect:status:read'
       AND k.revoked_at IS NULL AND p.status IN ('active','onboarding')
     RETURNING k.id,p.slug,p.name,p.status`,
      [digest],
    );
    customer = result.rows[0];
    if (!customer) {
      await client.query("ROLLBACK");
      res.status(401).json({ error: "invalid_or_revoked_api_key" });
      return;
    }
    await client.query(
      `INSERT INTO white_label_customer_audit (partner_slug,actor_email,action,target)
       VALUES ($1,'api-key','connect_status_read',$2)`,
      [customer.slug, String(customer.id)],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    req.log?.error({ err: error }, "white-label connect status audit failed");
    res.status(503).json({ error: "connect_status_unavailable" });
    return;
  } finally {
    client.release();
  }
  res.setHeader("Cache-Control", "no-store");
  res.json({ connected: true, customer: { slug: customer.slug, name: customer.name }, status: customer.status, capabilities: ["connect:status:read"] });
});

router.put("/white-label-customers/:slug/logo", mutatingLimiter, async (req: Request, res: Response): Promise<void> => {
  const slug = req.params.slug as string;
  const access = await authenticatedMember(req, res, slug);
  if (!access) return;
  if (!requireSuperuser(res, access.member)) return;
  logoUpload.single("logo")(req, res, async error => {
    if (error) {
      res.status(error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE" ? 413 : 400)
        .json({ error: "invalid_logo_upload" });
      return;
    }
    const file = req.file;
    if (!file) { res.status(400).json({ error: "logo_file_required" }); return; }
    let mime: "image/png" | "image/jpeg" | "image/webp" | null = null;
    if (file.buffer.length >= 8 && file.buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) mime = "image/png";
    else if (file.buffer.length >= 3 && file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff) mime = "image/jpeg";
    else if (file.buffer.length >= 12 && file.buffer.toString("ascii", 0, 4) === "RIFF"
      && file.buffer.toString("ascii", 8, 12) === "WEBP") mime = "image/webp";
    if (!mime || file.buffer.length > MAX_LOGO_BYTES) { res.status(400).json({ error: "unsupported_logo_image" }); return; }
    try {
      const uploadUrl = await storage.getObjectEntityUploadURL("white-label-logos");
      const objectPath = storage.normalizeObjectEntityPath(uploadUrl);
      const upload = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": mime },
        body: file.buffer,
        signal: AbortSignal.timeout(30_000),
      });
      if (!upload.ok || !objectPath.startsWith("/objects/white-label-logos/")) throw new Error("private_logo_upload_failed");
      await pool.query("UPDATE white_label_partners SET logo_object_path=$2,updated_at=NOW() WHERE slug=$1", [slug, objectPath]);
      await audit(slug, access.identity.email, "logo_updated");
      res.json({ uploaded: true, mimeType: mime, maxBytes: MAX_LOGO_BYTES });
    } catch (uploadError) {
      req.log?.error({ err: uploadError }, "white-label logo upload failed");
      res.status(503).json({ error: "logo_storage_unavailable" });
    }
  });
});

router.get("/white-label-customers/:slug/logo", async (req: Request, res: Response): Promise<void> => {
  const slug = req.params.slug as string;
  if (!await authenticatedMember(req, res, slug)) return;
  await ready;
  const result = await pool.query<{ logo_object_path: string | null }>(
    "SELECT logo_object_path FROM white_label_partners WHERE slug=$1 AND status != 'archived'",
    [slug],
  );
  const objectPath = result.rows[0]?.logo_object_path;
  if (!objectPath || !objectPath.startsWith("/objects/white-label-logos/")) { res.status(404).json({ error: "logo_not_found" }); return; }
  try {
    const file = await storage.getObjectEntityFile(objectPath);
    const response = await storage.downloadObject(file, 0);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    response.headers.forEach((value, key) => {
      if (key.toLowerCase() !== "cache-control") res.setHeader(key, value);
    });
    if (!["image/png", "image/jpeg", "image/webp"].includes(String(response.headers.get("content-type")))) {
      res.status(415).json({ error: "stored_logo_type_invalid" }); return;
    }
    if (response.body) {
      const reader = response.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(value);
      }
      res.end();
    } else res.end();
  } catch (error) {
    if (error instanceof ObjectNotFoundError) { res.status(404).json({ error: "logo_not_found" }); return; }
    req.log?.error({ err: error }, "white-label logo read failed");
    res.status(503).json({ error: "logo_unavailable" });
  }
});

registerWhiteLabelLaunchRoutes(router, { identityFor, authenticatedMember, requireSuperuser, ready });
if (!CLOUD_PILOT_BUILD) registerCompressionRoutes(router, authenticatedMember);
registerSecureCommsEnrollmentRoutes(router, { identityFor, authenticatedMember, requireSuperuser, ready });
registerCustomerCommunications(router, { authenticatedMember });
registerPrivateMeetings(router, { identityFor });
registerWhiteLabelPackageRoutes(router, { authenticatedMember, requireSuperuser, ready });

export default router;