import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import { appendChainedAudit } from "../lib/audit-chain.js";
import { canonicalEvidenceJson, evidenceSha256 } from "./evidencePackageIntegrity.js";
import { auditOwnerScope } from "./auditEvidenceSources.js";
import { currentAuditClock, inspectAuditClock } from "./auditClockObservation.js";
import { AuditArchiveError } from "./auditEvidenceFileStore.js";
import type { AuditClockObservation, AuditClockState, AuditRetainedClock } from "@workspace/api-zod";
let ready: Promise<void> | undefined;
export async function ensureAuditClockTable() {
  if (!ready) ready = pool.query(`CREATE TABLE IF NOT EXISTS gp_audit_clock_observations (
    id TEXT PRIMARY KEY,sequence BIGSERIAL UNIQUE,owner_email TEXT NOT NULL,digest TEXT NOT NULL,observation JSONB NOT NULL,
    audit_event_id INTEGER,created_at TIMESTAMPTZ NOT NULL DEFAULT now());
    ALTER TABLE gp_audit_clock_observations ADD COLUMN IF NOT EXISTS sequence BIGSERIAL;
    CREATE INDEX IF NOT EXISTS gp_audit_clock_owner_created_idx ON gp_audit_clock_observations(owner_email,created_at);`)
    .then(() => undefined).catch(e => { ready = undefined; throw e; });
  await ready;
}
function normalizedOwner(owner: string) {
  if (!owner.trim() || owner.length > 320) throw new AuditArchiveError(401, "Verified account required.");
  return owner.trim().toLowerCase();
}
const clockDigest = (id: string, owner: string, observation: AuditClockObservation) =>
  evidenceSha256(canonicalEvidenceJson({ id, ownerScope: auditOwnerScope(owner), observation }));
export async function auditClockState(owner: string): Promise<AuditClockState> {
  const email = normalizedOwner(owner), current = await currentAuditClock();
  try {
    await ensureAuditClockTable();
    const result = await pool.query("SELECT id,digest,observation,audit_event_id FROM gp_audit_clock_observations WHERE owner_email=$1 ORDER BY sequence DESC LIMIT 1", [email]);
    const row = result.rows[0];
    if (row && clockDigest(row.id, email, row.observation) !== row.digest) throw new Error("Clock observation digest mismatch");
    return { current, historyAvailable: true, latestRetained: row ? { id: row.id, digest: row.digest,
      observation: row.observation, auditEventRecorded: Number.isSafeInteger(row.audit_event_id) } : null };
  } catch { return { current, latestRetained: null, historyAvailable: false }; }
}
export async function retainAuditClock(owner: string): Promise<AuditRetainedClock> {
  const email = normalizedOwner(owner), id = randomUUID();
  await ensureAuditClockTable();
  const observation = await inspectAuditClock(), digest = clockDigest(id, email, observation);
  await pool.query("INSERT INTO gp_audit_clock_observations(id,owner_email,digest,observation) VALUES ($1,$2,$3,$4::jsonb)", [id, email, digest, JSON.stringify(observation)]);
  let auditEventRecorded = false;
  try {
    const auditId = await appendChainedAudit({ stream: `audit-evidence:${auditOwnerScope(email)}`, eventType: "clock_observation_retained",
      userEmail: email, method: "POST", path: "/api/audit-evidence/clock/observations", statusCode: 201,
      metadata: { observationId: id, observationDigest: digest, clockStatus: observation.status, scope: observation.scope, observedAt: observation.observedAt } });
    if (auditId !== null) {
      await pool.query("UPDATE gp_audit_clock_observations SET audit_event_id=$3 WHERE id=$1 AND owner_email=$2", [id, email, auditId]);
      auditEventRecorded = true;
    }
  } catch { /* Immutable observation remains retained; event-append gap is explicit. */ }
  return { id, digest, observation, auditEventRecorded };
}
