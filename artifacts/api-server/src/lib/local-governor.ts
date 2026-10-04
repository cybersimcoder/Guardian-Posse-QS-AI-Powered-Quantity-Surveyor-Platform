import { createHash } from "node:crypto";
// Structural interface avoids this server's legacy ambient `declare module "pg"`.
export interface LocalGovernorClient {
  query(text: string, values?: unknown[]): Promise<{ rows: any[] }>;
  release(): void;
}
export interface LocalGovernorDatabase { connect(): Promise<LocalGovernorClient> }

export class LocalGovernorError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}
export function canonicalLocal(value: any): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalLocal).join(",")}]`;
  return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonicalLocal(value[k])}`).join(",")}}`;
}
const hash = (text: string) => createHash("sha256").update(text).digest("hex");
export function registrationReceipt(projectId: number, ownerUserId: string, name: string, createdAt: string) {
  const receipt = {
    projectId, sequence: 1, eventType: "local.project.create", outcome: "recorded",
    proposalId: null, agentId: null, toolId: null, action: null, policyDigest: null, policyVersion: null,
    actor: `platform:${ownerUserId}`,
    payloadHash: hash(canonicalLocal({ identityDomain: "platform", projectId, ownerUserId, name })),
    detail: { identityDomain: "platform", ownerUserId },
    predecessorHash: "0".repeat(64), createdAt,
  };
  const preimage = canonicalLocal(receipt);
  return { receipt: { ...receipt, receiptHash: hash(preimage) }, preimage };
}
export async function localActorTransaction<T>(
  pool: LocalGovernorDatabase, ownerId: string, work: (client: LocalGovernorClient, role: string) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Role and active state are current DB facts, never cached JWT/email claims.
    const actor = await client.query("SELECT role FROM platform_users WHERE id=$1 AND active=true FOR SHARE", [ownerId]);
    if (!actor.rows[0]) throw new LocalGovernorError(401, "local_session_inactive");
    const result = await work(client, actor.rows[0].role);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally { client.release(); }
}
const projectDTO = (row: any) => ({ id: row.id, name: row.name, createdAt: row.created_at.toISOString() });
export async function listLocalProjects(pool: LocalGovernorDatabase, ownerId: string) {
  return localActorTransaction(pool, ownerId, async client => {
    const rows = await client.query("SELECT id,name,created_at FROM guardian_local_projects WHERE owner_user_id=$1 ORDER BY id LIMIT 1001", [ownerId]);
    return { identityDomain: "platform" as const, ownerUserId: ownerId,
      projects: rows.rows.slice(0, 1000).map(projectDTO), truncated: rows.rows.length > 1000 };
  });
}
export async function createLocalProject(pool: LocalGovernorDatabase, ownerId: string, name: string, requestId: string) {
  return localActorTransaction(pool, ownerId, async (client, role) => {
    if (!["operator", "admin", "superAdmin"].includes(role))
      throw new LocalGovernorError(403, "local_project_registration_forbidden");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`local-governor-create:${ownerId}:${requestId}`]);
    const previous = await client.query("SELECT id,name,created_at FROM guardian_local_projects WHERE owner_user_id=$1 AND request_id=$2", [ownerId, requestId]);
    if (previous.rows[0]) {
      if (previous.rows[0].name !== name) throw new LocalGovernorError(409, "request_binding_mismatch");
      return { identityDomain: "platform" as const, ownerUserId: ownerId, project: projectDTO(previous.rows[0]), replayed: true };
    }
    const created = await client.query(
      "INSERT INTO guardian_local_projects(owner_user_id,name,request_id) VALUES($1,$2,$3) RETURNING id,name,created_at",
      [ownerId, name, requestId],
    );
    const project = projectDTO(created.rows[0]);
    const { receipt, preimage } = registrationReceipt(project.id, ownerId, name, project.createdAt);
    await client.query(
      "INSERT INTO guardian_local_governor_receipts(project_id,sequence,receipt,preimage) VALUES($1,1,$2::jsonb,$3)",
      [project.id, JSON.stringify(receipt), preimage],
    );
    return { identityDomain: "platform" as const, ownerUserId: ownerId, project, replayed: false };
  });
}
export async function readLocalEvidence(pool: LocalGovernorDatabase, ownerId: string, projectId: number) {
  return localActorTransaction(pool, ownerId, async client => {
    const found = await client.query(
      "SELECT id,name,created_at FROM guardian_local_projects WHERE id=$1 AND owner_user_id=$2 FOR SHARE", [projectId, ownerId],
    );
    if (!found.rows[0]) throw new LocalGovernorError(404, "local_project_unavailable");
    const rows = await client.query(
      "SELECT id,sequence,receipt,preimage FROM guardian_local_governor_receipts WHERE project_id=$1 ORDER BY sequence LIMIT 10001", [projectId],
    );
    if (rows.rows.length > 10000) throw new LocalGovernorError(503, "local_evidence_export_too_large");
    const receipts = rows.rows.map(row => {
      const { receiptHash, ...preimageFields } = row.receipt;
      if (row.receipt.projectId !== projectId || row.receipt.detail?.identityDomain !== "platform" ||
          row.receipt.detail?.ownerUserId !== ownerId || row.receipt.actor !== `platform:${ownerId}` ||
          row.sequence !== row.receipt.sequence || row.sequence !== 1 ||
          row.receipt.eventType !== "local.project.create" || row.receipt.outcome !== "recorded" ||
          row.receipt.predecessorHash !== "0".repeat(64) ||
          row.receipt.createdAt !== found.rows[0].created_at.toISOString() ||
          row.receipt.payloadHash !== registrationReceipt(projectId, ownerId, found.rows[0].name, row.receipt.createdAt).receipt.payloadHash ||
          row.preimage !== canonicalLocal(preimageFields) || hash(row.preimage) !== receiptHash)
        throw new LocalGovernorError(503, "local_receipt_integrity_unavailable");
      return { ...row.receipt, id: row.id };
    });
    if (receipts.length !== 1) throw new LocalGovernorError(503, "local_ownership_receipt_missing");
    return { exportFormat: "guardian-local-governor-v1" as const, identityDomain: "platform" as const,
      ownerUserId: ownerId, projectId, proposals: [], approvals: [], receipts,
      chainHead: receipts.at(-1).receiptHash,
      disclaimer: "Local project registration only. Hash-bound ownership is not independent signing, agent execution, enforcement, or physical-host acceptance." };
  });
}