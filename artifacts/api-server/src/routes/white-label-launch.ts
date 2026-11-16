import { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { createHash } from "node:crypto";
import { pool } from "@workspace/db";
import { z } from "zod";
import type { Identity, Member } from "./white-label-customers.js";

type Context = {
  identityFor(req: Request): Promise<Identity | null>;
  authenticatedMember(req: Request, res: Response, slug: string): Promise<{ identity: Identity; member: Member } | null>;
  requireSuperuser(res: Response, member: Member): boolean;
  ready: Promise<unknown>;
};
type Workspace = {
  slug: string; name: string; tagline: string;
  primaryColor: string; secondaryColor: string; backgroundColor: string;
  status: string; licensedModules: string[]; role?: string;
};
const fields = `slug,name,tagline,primary_color AS "primaryColor",
  secondary_color AS "secondaryColor",bg_color AS "backgroundColor",
  status,licensed_modules AS "licensedModules"`;
const brandKeys = ["name", "tagline", "primaryColor", "secondaryColor", "backgroundColor"];
const defaults = { tagline: "", primaryColor: "#1A6FD6", secondaryColor: "#C0CEDD", backgroundColor: "#050D1A" };
const limiter = rateLimit({ windowMs: 60_000, limit: 15, standardHeaders: true, legacyHeaders: false });
const governanceNoteInput = z.object({ note: z.string().trim().min(1).max(2000) }).strict();
function bodyFor(req: Request, maxBytes = 4096): Record<string, unknown> | null {
  const body = req.body;
  return body && typeof body === "object" && !Array.isArray(body) &&
    Buffer.byteLength(JSON.stringify(body), "utf8") <= maxBytes ? body : null;
}
function validBrand(body: Record<string, unknown>, partial = false): boolean {
  if (!partial && (typeof body.name !== "string" || !body.name.trim())) return false;
  if ("name" in body && (typeof body.name !== "string" || !body.name.trim() || body.name.length > 160)) return false;
  if ("tagline" in body && (typeof body.tagline !== "string" || body.tagline.length > 240)) return false;
  return ["primaryColor", "secondaryColor", "backgroundColor"].every(
    key => !(key in body) || (typeof body[key] === "string" && /^#[0-9a-f]{6}$/i.test(body[key] as string)),
  );
}
function brandingSnapshot(workspace: Workspace) {
  return { slug: workspace.slug, name: workspace.name, tagline: workspace.tagline,
    primaryColor: workspace.primaryColor, secondaryColor: workspace.secondaryColor,
    backgroundColor: workspace.backgroundColor, licensedModules: workspace.licensedModules };
}
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const row = value as Record<string, unknown>;
    return `{${Object.keys(row).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(row[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}
function digest(workspace: Workspace) {
  return createHash("sha256").update(canonicalJson(brandingSnapshot(workspace))).digest("hex");
}
const limitations = [
  "Launching opens a saved application workspace; it does not install or activate Mac/Pi software.",
  "Product licenses, node assignment, signed telemetry and native GP_RTOS acceptance remain separate.",
  "Administrative audit records and configuration checksums are not signatures, a blockchain, or compliance certification.",
];

export function registerWhiteLabelLaunchRoutes(router: Router, context: Context): void {
  router.post("/white-label-customers/self-service", limiter, async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "private, no-store");
    const identity = await context.identityFor(req);
    if (!identity) { res.status(401).json({ error: "verified_identity_required" }); return; }
    const body = bodyFor(req);
    const slug = body?.slug;
    if (!body || typeof slug !== "string" || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(slug) ||
      ["api", "default", "guardian", "guardian-posse", "launch", "workspace"].includes(slug) ||
      Object.keys(body).some(key => !["slug", ...brandKeys].includes(key)) || !validBrand(body)) {
      res.status(400).json({ error: "invalid_workspace_input" }); return;
    }
    await context.ready;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`white-label-self:${identity.clerkUserId}`]);
      const owned = await client.query("SELECT count(*) AS n FROM white_label_workspace_members WHERE clerk_user_id=$1 AND role='superuser'", [identity.clerkUserId]);
      if (Number(owned.rows[0]?.n) >= 5) {
        await client.query("ROLLBACK");
        res.status(409).json({ error: "workspace_limit_reached", message: "Contact your administrator to provision additional workspaces." }); return;
      }
      const values = { ...defaults, ...body };
      const result = await client.query<Workspace>(
        `INSERT INTO white_label_partners(slug,name,tagline,primary_color,secondary_color,bg_color,status)
         VALUES($1,$2,$3,$4,$5,$6,'onboarding') RETURNING ${fields}`,
        [slug, (body.name as string).trim(), values.tagline,
          values.primaryColor, values.secondaryColor, values.backgroundColor],
      );
      await client.query(
        `INSERT INTO white_label_workspace_members(partner_slug,clerk_user_id,email,role,status)
         VALUES($1,$2,$3,'superuser','active')`, [slug, identity.clerkUserId, identity.email],
      );
      await client.query(
        `INSERT INTO white_label_customer_audit(partner_slug,actor_email,action,target,details)
         VALUES($1,$2,'workspace_self_created',$1,$3::jsonb)`,
        [slug, identity.email, JSON.stringify({ authority: "server-verified-clerk-identity", licensedProductAccessGranted: false })],
      );
      await client.query("COMMIT");
      res.status(201).json({ workspace: { ...result.rows[0], role: "superuser" }, limitations });
    } catch (error) {
      await client.query("ROLLBACK");
      req.log?.error({ err: error }, "self-service workspace creation failed");
      res.status((error as { code?: string }).code === "23505" ? 409 : 500).json({
        error: (error as { code?: string }).code === "23505" ? "customer_slug_already_registered" : "workspace_creation_failed",
      });
    } finally { client.release(); }
  });

  router.get("/white-label-customers/:slug/workspace", async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "private, no-store");
    const slug = String(req.params.slug);
    try {
      const access = await context.authenticatedMember(req, res, slug);
      if (!access) return;
      const result = await pool.query<Workspace>(`SELECT ${fields} FROM white_label_partners WHERE slug=$1 AND status IN ('active','onboarding')`, [slug]);
      if (!result.rows[0]) { res.status(404).json({ error: "workspace_not_found" }); return; }
      const events = await pool.query(
        `SELECT id,action,target,details,created_at AS "createdAt" FROM white_label_customer_audit
         WHERE partner_slug=$1 AND action IN ('workspace_self_created','workspace_brand_updated','workspace_launch_approved')
         ORDER BY id DESC LIMIT 30`, [slug],
      );
      const current = digest(result.rows[0]);
      const approval = events.rows.find(event => event.action === "workspace_launch_approved");
      res.json({ workspace: { ...result.rows[0], role: access.member.role },
        governance: events.rows, currentConfigurationDigest: current,
        launchApprovalMatchesCurrentConfiguration: !!approval && approval.details?.configurationDigest === current,
        limitations });
    } catch (error) {
      req.log?.error({ err: error }, "customer workspace read failed");
      res.status(500).json({ error: "workspace_read_failed" });
    }
  });

  // Notes are append-only administrative records, not approval or execution authority.
  router.post("/white-label-customers/:slug/governance-notes", limiter, async (req, res): Promise<void> => {
    res.setHeader("Cache-Control", "private, no-store");
    const slug = String(req.params.slug);
    const access = await context.authenticatedMember(req, res, slug);
    if (!access || !context.requireSuperuser(res, access.member)) return;
    const input = governanceNoteInput.safeParse(bodyFor(req, 16_384));
    if (!input.success) { res.status(400).json({ error: "invalid_governance_note" }); return; }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const member = await client.query(
        `SELECT id FROM white_label_workspace_members WHERE partner_slug=$1 AND clerk_user_id=$2
         AND LOWER(email)=$3 AND role='superuser' AND status='active' FOR UPDATE`,
        [slug, access.identity.clerkUserId, access.identity.email],
      );
      if (!member.rows.length) { await client.query("ROLLBACK"); res.status(403).json({ error: "workspace_authority_changed" }); return; }
      const receipt = await client.query(
        `INSERT INTO white_label_customer_audit(partner_slug,actor_email,action,target,details)
         VALUES($1,$2,'governance_note_added',$1,$3::jsonb)
         RETURNING id,action,target,details,created_at AS "createdAt"`,
        [slug, access.identity.email, JSON.stringify({ note: input.data.note, scope: "administrative-note", approvalGranted: false })],
      );
      await client.query("COMMIT");
      res.status(201).json({ receipt: receipt.rows[0] });
    } catch (error) {
      await client.query("ROLLBACK");
      req.log?.error({ err: error }, "workspace governance note save failed");
      res.status(500).json({ error: "governance_note_save_failed" });
    } finally { client.release(); }
  });

  for (const operation of ["brand", "launch"] as const) {
    const method = operation === "brand" ? "patch" : "post";
    const path = operation === "brand" ? "/white-label-customers/:slug/workspace" : "/white-label-customers/:slug/launch";
    router[method](path, limiter, async (req, res): Promise<void> => {
      res.setHeader("Cache-Control", "private, no-store");
      const slug = String(req.params.slug);
      const access = await context.authenticatedMember(req, res, slug);
      if (!access || !context.requireSuperuser(res, access.member)) return;
      const body = bodyFor(req);
      if (!body || (operation === "launch"
        ? body.confirmLaunch !== true || Object.keys(body).some(key => key !== "confirmLaunch")
        : !Object.keys(body).length || Object.keys(body).some(key => !brandKeys.includes(key)) || !validBrand(body, true))) {
        res.status(400).json({ error: operation === "launch" ? "explicit_launch_confirmation_required" : "invalid_branding_input" }); return;
      }
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const member = await client.query(
          `SELECT id FROM white_label_workspace_members WHERE partner_slug=$1 AND clerk_user_id=$2
           AND LOWER(email)=$3 AND role='superuser' AND status='active' FOR UPDATE`,
          [slug, access.identity.clerkUserId, access.identity.email],
        );
        if (!member.rows.length) { await client.query("ROLLBACK"); res.status(403).json({ error: "workspace_authority_changed" }); return; }
        const row = await client.query<Workspace>(`SELECT ${fields} FROM white_label_partners WHERE slug=$1 AND status IN ('active','onboarding') FOR UPDATE`, [slug]);
        if (!row.rows[0]) { await client.query("ROLLBACK"); res.status(404).json({ error: "workspace_not_found" }); return; }
        const next = { ...row.rows[0], ...(operation === "brand" ? body : {}), role: access.member.role } as Workspace;
        next.name = next.name.trim();
        next.status = operation === "launch" ? "active" : "onboarding";
        const snapshot = brandingSnapshot(next);
        const details = { configurationDigest: digest(next), configurationSnapshot: snapshot,
          configurationCanonicalJson: canonicalJson(snapshot), configurationDigestAlgorithm: "sha256-canonical-json/v1",
          authority: "server-verified-clerk-superuser", operatorConfirmed: operation === "launch",
          scope: "application-workspace-only", nativeAcceptance: false, licensedProductAccessGranted: false };
        await client.query(
          `UPDATE white_label_partners SET name=$2,tagline=$3,primary_color=$4,secondary_color=$5,bg_color=$6,status=$7,updated_at=NOW() WHERE slug=$1`,
          [slug, next.name, next.tagline, next.primaryColor, next.secondaryColor, next.backgroundColor, next.status],
        );
        const receipt = await client.query(
          `INSERT INTO white_label_customer_audit(partner_slug,actor_email,action,target,details)
           VALUES($1,$2,$3,$1,$4::jsonb) RETURNING id,action,created_at AS "createdAt",details`,
          [slug, access.identity.email, operation === "launch" ? "workspace_launch_approved" : "workspace_brand_updated", JSON.stringify(details)],
        );
        await client.query("COMMIT");
        res.json({ workspace: next, receipt: receipt.rows[0], limitations,
          ...(operation === "launch" ? { launchUrl: `/sovereign-wl-composer/workspace.html?workspace=${encodeURIComponent(slug)}` } : {}) });
      } catch (error) {
        await client.query("ROLLBACK");
        req.log?.error({ err: error }, "customer workspace operation failed");
        res.status(500).json({ error: "workspace_operation_failed" });
      } finally { client.release(); }
    });
  }
}
