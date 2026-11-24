import { productAuthorized, readDeploymentWorkspace } from "./customerDeployment.js";
import { pool } from "@workspace/db";
import { randomUUID } from "node:crypto";
import { recoverableReadiness } from "../lib/recoverableReadiness.js";
import { apply, audit, digest, expire, fail, initialState, openState, sealState, view, type Actor, type Command, type State } from "./customerCommsPolicy.js";
import { customerCommsMail, type CommsMail } from "./customerCommsMail.js";
import { logger } from "../lib/logger.js";
import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
type PoolClient = Awaited<ReturnType<typeof pool.connect>>;

export const customerCommsReady = recoverableReadiness(async () => {
  if (CLOUD_PILOT_BUILD) return;
  await pool.query(`CREATE TABLE IF NOT EXISTS customer_comms_projects (
    project_id INTEGER PRIMARY KEY REFERENCES qs_projects(id) ON DELETE CASCADE,
    tenant TEXT NOT NULL REFERENCES white_label_partners(slug),
    sealed_state TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
});
const key = () => process.env.PLATFORM_ENCRYPTION_KEY ?? "";
const scope = (tenant: string, project: number) => JSON.stringify(["gp.customer-comms.v1", tenant, project]);
async function boundedProvider<T>(operation: Promise<T>, controller?: AbortController): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([operation, new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => { controller?.abort(); reject(new Error("provider_deadline")); }, 8_000);
    })]);
  } finally { if (timer) clearTimeout(timer); }
}

async function membership(client: PoolClient, tenant: string, actor: Actor): Promise<Actor> {
  // Hold member and tenant rows while effects are authorized, so disablement cannot
  // race past the last membership check. Never adopt a platform-admin override.
  const tenantRow = await client.query(`SELECT 1 FROM white_label_partners
    WHERE slug=$1 AND status IN ('active','onboarding') FOR SHARE`, [tenant]);
  if (!tenantRow.rows.length) fail(403, "active_workspace_membership_required");
  const r = await client.query(`SELECT role FROM white_label_workspace_members
    WHERE partner_slug=$1 AND clerk_user_id=$2 AND LOWER(email)=$3 AND status='active' FOR SHARE`,
  [tenant, actor.id, actor.email]);
  if (!r.rows.length) fail(403, "active_workspace_membership_required");
  const workspace = await readDeploymentWorkspace(tenant, client);
  if (!workspace || !productAuthorized(workspace, "communications", true)) {
    fail(403, "workspace_communications_not_enabled");
  }
  return { ...actor, role: r.rows[0].role };
}
async function transaction<T>(fn: (client: PoolClient) => Promise<T>) {
  const client = await pool.connect();
  try { await client.query("BEGIN"); const value = await fn(client); await client.query("COMMIT"); return value; }
  catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
export async function commsDirectory(tenant: string, actor: Actor) {
  await customerCommsReady;
  return transaction(async c => {
    const member = await membership(c, tenant, actor);
    const projects = await c.query(`SELECT q.id,q.name FROM customer_comms_projects b JOIN qs_projects q ON q.id=b.project_id WHERE b.tenant=$1 ORDER BY q.id`, [tenant]);
    const owned = member.role === "superuser" ? await c.query(`SELECT id,name FROM qs_projects WHERE LOWER(owner_email)=$1 ORDER BY id LIMIT 100`, [actor.email]) : { rows: [] };
    return { projects: projects.rows, ownedProjects: owned.rows };
  });
}
export async function bindCommsProject(tenant: string, project: number, actor: Actor) {
  await customerCommsReady;
  return transaction(async c => {
    if ((await membership(c, tenant, actor)).role !== "superuser") fail(403, "workspace_superuser_required");
    const owned = await c.query("SELECT id FROM qs_projects WHERE id=$1 AND LOWER(owner_email)=$2 FOR SHARE", [project, actor.email]);
    if (!owned.rows.length) fail(403, "verified_project_owner_required");
    await c.query(`INSERT INTO customer_comms_projects(project_id,tenant,sealed_state) VALUES($1,$2,$3)
      ON CONFLICT(project_id) DO NOTHING`, [project, tenant, sealState(initialState(), scope(tenant, project), key())]);
    const bound = await c.query("SELECT tenant FROM customer_comms_projects WHERE project_id=$1", [project]);
    if (bound.rows[0]?.tenant !== tenant) fail(409, "project_already_bound_to_another_workspace");
    return { bound: true };
  });
}
async function withState<T>(tenant: string, project: number, actor: Actor, fn: (s: State, a: Actor, c: PoolClient) => Promise<T>) {
  await customerCommsReady;
  return transaction(async c => {
    const member = await membership(c, tenant, actor);
    const rows = await c.query("SELECT sealed_state FROM customer_comms_projects WHERE tenant=$1 AND project_id=$2 FOR UPDATE", [tenant, project]);
    if (!rows.rows.length) fail(404, "communications_project_not_found");
    const s = openState(rows.rows[0].sealed_state, scope(tenant, project), key());
    const original = JSON.stringify(s);
    const auditStart = s.audit.length;
    expire(s);
    const activeVideo = s.messages.filter(m => m.channel === "video" && m.status === "active");
    if (activeVideo.length) {
      const active = await c.query(`SELECT LOWER(email) AS email FROM white_label_workspace_members
        WHERE partner_slug=$1 AND status='active' AND clerk_user_id IS NOT NULL FOR SHARE`, [tenant]);
      const emails = new Set(active.rows.map((r: { email: string }) => r.email));
      for (const m of activeVideo) if (!emails.has(m.author) || !emails.has(m.recipient)) {
        m.status = "ended"; delete m.offer; delete m.answer; audit(s, "video_membership_revoked");
      }
    }
    const result = await fn(s, member, c);
    for (const event of s.audit.slice(auditStart)) event.actorRef = digest([tenant, member.id]);
    if (JSON.stringify(s) !== original) await c.query("UPDATE customer_comms_projects SET sealed_state=$3,updated_at=NOW() WHERE tenant=$1 AND project_id=$2", [tenant, project, sealState(s, scope(tenant, project), key())]);
    return result;
  });
}
export async function customerComms(tenant: string, project: number, actor: Actor, command?: Command, mail: CommsMail = customerCommsMail) {
  let dispatchId: string | undefined;
  const result = await withState(tenant, project, actor, async (s, member, c) => {
    if (!command) return view(s, member);
    if (command.action === "connect") {
      if (command.authorized !== true || member.role === "viewer") fail(403, "explicit_mailbox_owner_authorization_required");
      if (await boundedProvider(mail.profile()) !== actor.email) fail(403, "connected_mailbox_is_not_your_account");
      s.connections[actor.email] = { email: actor.email, generation: randomUUID() }; s.epoch++;
      audit(s, "mail_owner_connected");
    } else {
      // Internal recipients need an existing ACTIVE member. Invitations are not admission.
      if (command.action === "send") {
        const m = s.messages.find(m => m.id === command.id);
        if (m && m.channel !== "email") {
          const r = await c.query(`SELECT 1 FROM white_label_workspace_members WHERE partner_slug=$1
            AND LOWER(email)=$2 AND status='active' AND clerk_user_id IS NOT NULL FOR SHARE`, [tenant, m.recipient]);
          if (!r.rows.length) fail(403, "active_internal_recipient_required");
          if (m.channel === "video" && m.author === m.recipient) fail(400, "video_requires_two_members");
        }
      }
      const m = apply(s, member, command);
      if (command.action === "send" && m?.channel === "email") dispatchId = m.id;
      if (command.action === "readback" && m?.providerId) {
        if (!s.connections[actor.email]) fail(409, "owner_mailbox_not_connected");
        const received = await boundedProvider(mail.readback(actor.email, m.providerId));
        m.providerResult = received.labels.includes("INBOX") ? "owner_inbox_readback_observed" : "provider_record_readback_observed_not_recipient_delivery";
        audit(s, "mail_readback_observed");
      }
    }
    return view(s, member);
  });
  if (!dispatchId) return result;
  // Persist dispatching BEFORE any external effect. A crash/lost reply stays
  // unresolved, never automatically retransmitted (Gmail has no idempotency key).
  return withState(tenant, project, actor, async (s, member) => {
    const m = s.messages.find(m => m.id === dispatchId);
    if (!m || m.status !== "dispatching") fail(409, "dispatch_already_claimed");
    const current = view(s, member).messages.find(v => v.id === m.id);
    if (!current || m.reviewedDigest !== current.digest || !s.connections[actor.email]) {
      m.status = "authorization_changed"; audit(s, "dispatch_authority_changed"); return view(s, member);
    }
    try {
      const controller = new AbortController();
      m.providerId = await boundedProvider(mail.send(actor.email, m, controller.signal), controller);
      m.status = "provider_accepted"; m.providerResult = "accepted_not_delivery_confirmation";
      audit(s, "mail_provider_accepted");
    } catch {
      m.status = "outcome_unknown"; m.providerResult = "do_not_retry_until_operator_reconciles_provider";
      audit(s, "mail_outcome_unknown");
    }
    return view(s, member);
  });
}

/** Explicit maintenance entry point: no content or keys in logs. Expired content
 * is also denied and erased on each authorized project access. */
export async function purgeExpiredComms() {
  await customerCommsReady;
  const rows = await pool.query("SELECT tenant,project_id FROM customer_comms_projects ORDER BY project_id");
  for (const r of rows.rows) await transaction(async c => {
    const row = await c.query("SELECT sealed_state FROM customer_comms_projects WHERE tenant=$1 AND project_id=$2 FOR UPDATE", [r.tenant, r.project_id]);
    if (!row.rows.length) return;
    const context = scope(r.tenant, r.project_id), s = openState(row.rows[0].sealed_state, context, key());
    expire(s);
    await c.query("UPDATE customer_comms_projects SET sealed_state=$3 WHERE tenant=$1 AND project_id=$2", [r.tenant, r.project_id, sealState(s, context, key())]);
  });
  return { projectsExamined: rows.rowCount };
}

let retentionStarted = false;
import { backgroundInterval } from "../lib/applicationLifecycle.js";
export function startCustomerCommsRetention() {
  if (CLOUD_PILOT_BUILD || retentionStarted) return;
  retentionStarted = true;
  let running = false;
  const timer = backgroundInterval(async () => {
    if (running) return;
    running = true;
    try { await purgeExpiredComms(); }
    catch { logger.warn("Customer communications retention sweep unavailable"); }
    finally { running = false; }
  }, 60 * 60 * 1000);
  timer.unref();
}
