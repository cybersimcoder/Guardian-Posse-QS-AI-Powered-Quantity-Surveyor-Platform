import { randomUUID } from "node:crypto";
import { ADMIN_EMAILS, SUPER_ADMINS } from "@workspace/admin-emails";
import { pool } from "@workspace/db";

export const secureCommsEnrollmentReady = pool.query(`
  CREATE TABLE IF NOT EXISTS secure_comms_enrollments (
    id UUID PRIMARY KEY,
    scope_key TEXT NOT NULL,
    principal_email TEXT NOT NULL,
    source_role TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_identity_and_credentials'
      CHECK(status = 'pending_identity_and_credentials'),
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(scope_key, principal_email)
  );
  CREATE TABLE IF NOT EXISTS secure_comms_enrollment_events (
    id UUID PRIMARY KEY,
    scope_key TEXT NOT NULL,
    actor_id TEXT NOT NULL,
    prepared_count INTEGER NOT NULL CHECK(prepared_count >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
`);
// The routes report unavailable, rather than treating a failed store as an empty directory.
void secureCommsEnrollmentReady.catch(() => {});

type Scope = { kind: "platform" } | { kind: "workspace"; slug: string };
export type EnrollmentActor = { clerkUserId: string; email: string };
const scopeKey = (scope: Scope) => scope.kind === "platform" ? "platform" : `workspace:${scope.slug}`;

/** Metadata only. Never writes recipient keys, CUI, membership, or activation. */
export async function secureCommsEnrollments(scope: Scope, actor: EnrollmentActor, prepare: boolean) {
  await secureCommsEnrollmentReady;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`secure-comms:${scopeKey(scope)}`]);
    let admins: Array<{ email: string; role: string }>;
    if (scope.kind === "workspace") {
      // Match membership mutation lock order: registry row first, then member.
      const authorized = await client.query(
        `SELECT p.slug FROM white_label_partners p
         WHERE p.slug=$1 AND p.status IN ('active','onboarding') FOR SHARE`, [scope.slug]);
      const membership = await client.query(
        `SELECT id FROM white_label_workspace_members WHERE partner_slug=$1
         AND clerk_user_id=$2 AND LOWER(email)=$3 AND role='superuser' AND status='active' FOR SHARE`,
        [scope.slug, actor.clerkUserId, actor.email]);
      if (!authorized.rowCount || !membership.rowCount) throw Object.assign(Error("workspace_superuser_required"), { status: 403 });
      const directory = await client.query(
        `SELECT LOWER(email) AS email,role FROM white_label_workspace_members
         WHERE partner_slug=$1 AND role='superuser' AND status='active'
         AND clerk_user_id IS NOT NULL AND email IS NOT NULL ORDER BY id`, [scope.slug]);
      admins = directory.rows;
    } else {
      admins = [...new Set([...ADMIN_EMAILS, ...SUPER_ADMINS].map(email => email.toLowerCase()))].map(email => ({ email, role: "platform_admin" }));
      if (!admins.some(admin => admin.email === actor.email)) throw Object.assign(Error("platform_admin_required"), { status: 403 });
    }
    let preparedCount = 0;
    if (prepare) {
      for (const admin of admins) {
        const inserted = await client.query(
          `INSERT INTO secure_comms_enrollments(id,scope_key,principal_email,source_role,created_by)
           VALUES($1,$2,$3,$4,$5) ON CONFLICT(scope_key,principal_email) DO NOTHING`,
          [randomUUID(), scopeKey(scope), admin.email, admin.role, actor.clerkUserId]);
        preparedCount += inserted.rowCount ?? 0;
      }
      await client.query(
        `INSERT INTO secure_comms_enrollment_events(id,scope_key,actor_id,prepared_count) VALUES($1,$2,$3,$4)`,
        [randomUUID(), scopeKey(scope), actor.clerkUserId, preparedCount]);
    }
    const result = await client.query(
      `SELECT id,principal_email,source_role,status,created_at FROM secure_comms_enrollments
       WHERE scope_key=$1 ORDER BY created_at,id`, [scopeKey(scope)]);
    const eligible = new Set(admins.map(admin => admin.email));
    const response = {
      scope: scope.kind, workspaceSlug: scope.kind === "workspace" ? scope.slug : null,
      enrollments: result.rows.map(row => ({
        id: row.id, email: row.principal_email, sourceRole: row.source_role, status: row.status,
        sourceEligible: eligible.has(row.principal_email),
        createdAt: new Date(row.created_at).toISOString(),
      })),
      activation: "requires_verified_enclave_enrollment" as const, preparedCount,
    };
    await client.query("COMMIT");
    return response;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally { client.release(); }
}
