import type { Router, Request, Response } from "express";
import { createHash } from "node:crypto";
import { pool } from "@workspace/db";
import { ConfigureWorkspaceSpiderclawBody } from "@workspace/api-zod";
import { sovereignPackageManifest, canonicalJson } from "../lib/sovereignPackage.js";
import { spiderclawSkillCatalog } from "./sc-skill-packs.js";
import type { Identity, Member } from "./white-label-customers.js";

type Context = {
  authenticatedMember(req: Request, res: Response, slug: string): Promise<{ identity: Identity; member: Member } | null>;
  requireSuperuser(res: Response, member: Member): boolean;
  ready: Promise<unknown>;
};
const roles = [
  { id: "evidence-collector", name: "Evidence collector", description: "Collect approved metadata and receipt references. No active scanning or remediation." },
  { id: "local-ai-reviewer", name: "Local AI reviewer", description: "Answer operator questions with selected skill packs on the installed Hub's local model. Human review required." },
  { id: "scheduled-analyst", name: "Scheduled analyst", description: "Run explicitly configured local AI jobs on the installed Hub. Selecting this role does not create or enable jobs." },
];
const manifestDigest = () => createHash("sha256").update(canonicalJson(sovereignPackageManifest)).digest("hex");
const limitations = [
  "This is the full source package manifest bound to a verified workspace, not a release signature, license grant or installation receipt.",
  "SpiderClaw is required by the customer installation profile. Saved desired state does not start a Mac or Pi service.",
  "Skill selections reference the existing catalogue; they do not copy the shared corpus, ingest documents or train a model.",
  "Use the installed Hub for local-model Q&A and scheduled jobs. A dedicated SpiderClaw Pi needs independent ARM64 media, enrollment and device acceptance.",
  "No active scanning, containment, shell execution, CUI access or automatic compliance authority is granted here.",
];

export function registerWhiteLabelPackageRoutes(router: Router, context: Context) {
  async function responseFor(slug: string, member: Member) {
    const workspace = await pool.query("SELECT slug,name FROM white_label_partners WHERE slug=$1", [slug]);
    const saved = await pool.query(
      `SELECT details,created_at FROM white_label_customer_audit
       WHERE partner_slug=$1 AND action='spiderclaw_workspace_configured' ORDER BY id DESC LIMIT 1`, [slug]);
    const record = saved.rows[0];
    return {
      workspace: { ...workspace.rows[0], role: member.role },
      manifest: sovereignPackageManifest, manifestDigest: manifestDigest(), generatedAt: new Date().toISOString(),
      spiderclaw: {
        required: true,
        desiredState: record?.details.enabled === true ? "enabled" : "not_configured",
        roleIds: record?.details.roleIds ?? [], skillPackIds: record?.details.skillPackIds ?? [],
        configuredAt: record ? new Date(record.created_at).toISOString() : null,
        runtimeState: "not_observed",
      },
      roleCatalog: roles, skillCatalog: spiderclawSkillCatalog(), limitations,
    };
  }
  router.get("/white-label-customers/:slug/package-manifest", async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    const slug = String(req.params.slug);
    const access = await context.authenticatedMember(req, res, slug);
    if (!access) return;
    await context.ready;
    res.json(await responseFor(slug, access.member));
  });
  router.post("/white-label-customers/:slug/spiderclaw-settings", async (req, res): Promise<void> => {
    res.set("Cache-Control", "private, no-store");
    const slug = String(req.params.slug);
    const access = await context.authenticatedMember(req, res, slug);
    if (!access || !context.requireSuperuser(res, access.member)) return;
    const parsed = ConfigureWorkspaceSpiderclawBody.strict().safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "invalid_spiderclaw_settings" }); return; }
    const body = parsed.data;
    const skills = new Set(spiderclawSkillCatalog().map(pack => pack.id));
    if (body.roleIds.some(id => !roles.some(role => role.id === id)) ||
        body.skillPackIds.some(id => !skills.has(id)) ||
        new Set(body.roleIds).size !== body.roleIds.length ||
        new Set(body.skillPackIds).size !== body.skillPackIds.length ||
        (body.enabled && !body.roleIds.length)) {
      res.status(400).json({ error: "select_known_roles_and_skills" }); return;
    }
    if (body.manifestDigest !== manifestDigest()) {
      res.status(409).json({ error: "package_manifest_changed_refresh_required" }); return;
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const partner = await client.query(
        "SELECT slug FROM white_label_partners WHERE slug=$1 AND status IN ('active','onboarding') FOR UPDATE", [slug]);
      const member = await client.query(
        `SELECT id FROM white_label_workspace_members WHERE partner_slug=$1 AND clerk_user_id=$2
         AND LOWER(email)=$3 AND role='superuser' AND status='active' FOR UPDATE`,
        [slug, access.identity.clerkUserId, access.identity.email]);
      if (!partner.rowCount || !member.rowCount) {
        await client.query("ROLLBACK");
        res.status(403).json({ error: "current_workspace_superuser_required" }); return;
      }
      const details = {
        enabled: body.enabled, roleIds: body.roleIds, skillPackIds: body.skillPackIds,
        manifestDigest: body.manifestDigest, runtimeActivated: false,
      };
      await client.query(
        `INSERT INTO white_label_customer_audit(partner_slug,actor_email,action,target,details)
         VALUES($1,$2,'spiderclaw_workspace_configured','spiderclaw',$3)`,
        [slug, access.identity.email, JSON.stringify(details)]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally { client.release(); }
    res.json(await responseFor(slug, access.member));
  });
}
