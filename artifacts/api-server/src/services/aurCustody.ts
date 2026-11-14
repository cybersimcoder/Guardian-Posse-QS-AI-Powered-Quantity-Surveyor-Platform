import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import { z } from "zod/v4";
import { sha256, snapshotDescriptor } from "@workspace/governance-documents/aur-integrity";
import { captureAurVerificationBundle } from "./aurVerification.js";
import { AUR_SNAPSHOT_MAX_BYTES } from "./auditTrailReceipt.js";
import { readAuditArchiveFile, storeAuditArchiveFile, AuditArchiveError, type AuditFileRef } from "./auditEvidenceFileStore.js";

export const AurBaselineSchema = z.object({
  schema: z.literal("gp.aur.monitor-baseline.v1"), snapshotDigest: z.string().regex(/^[a-f0-9]{64}$/),
  ref: z.object({
    mode: z.enum(["hub-local", "hosted-private"]), objectPath: z.string().max(512),
    generation: z.string().regex(/^\d+$/).nullable(), ownerScope: z.string().regex(/^[a-f0-9]{64}$/),
    id: z.uuid(), bytes: z.number().int().min(1).max(AUR_SNAPSHOT_MAX_BYTES), sha256: z.string().regex(/^[a-f0-9]{64}$/),
  }).strict(),
}).strict();
export type AurBaseline = z.infer<typeof AurBaselineSchema>;
let ready: Promise<void> | undefined;
export async function ensureAurCustodySchema() {
  if (!ready) ready = pool.query(`
    SELECT pg_advisory_xact_lock(hashtextextended('gp.aur.custody-monitor-schema.v1',0));
    CREATE TABLE IF NOT EXISTS gp_aur_custody (
      id UUID PRIMARY KEY,owner_email TEXT NOT NULL,file_ref JSONB NOT NULL,snapshot_digest TEXT NOT NULL,
      receipt_count INTEGER NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now());
    CREATE INDEX IF NOT EXISTS gp_aur_custody_owner_created_idx ON gp_aur_custody(owner_email,created_at DESC);
    CREATE OR REPLACE FUNCTION gp_aur_custody_immutable() RETURNS trigger LANGUAGE plpgsql AS $guard$
      BEGIN RAISE EXCEPTION 'Retained AUR custody references are immutable; approved disposal requires separate archive policy' USING ERRCODE='55000'; END;
    $guard$;
    DROP TRIGGER IF EXISTS gp_aur_custody_immutable_guard ON gp_aur_custody;
    CREATE TRIGGER gp_aur_custody_immutable_guard BEFORE UPDATE OR DELETE ON gp_aur_custody
      FOR EACH ROW EXECUTE FUNCTION gp_aur_custody_immutable();
    CREATE TABLE IF NOT EXISTS gp_aur_monitor_runs (
      id BIGSERIAL PRIMARY KEY,baseline_key TEXT NOT NULL,report JSONB NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS gp_aur_monitor_alerts (
      id UUID PRIMARY KEY,baseline_key TEXT NOT NULL,code TEXT NOT NULL,severity TEXT NOT NULL,
      first_seen TIMESTAMPTZ NOT NULL DEFAULT now(),last_seen TIMESTAMPTZ NOT NULL DEFAULT now(),occurrences INTEGER NOT NULL DEFAULT 1,
      active BOOLEAN NOT NULL DEFAULT true,recovered_at TIMESTAMPTZ,acknowledged_at TIMESTAMPTZ,
      acknowledged_by TEXT,acknowledgement_note TEXT);
    CREATE UNIQUE INDEX IF NOT EXISTS gp_aur_monitor_active_fault_idx ON gp_aur_monitor_alerts(baseline_key,code) WHERE active;
  `).then(() => undefined).catch(error => { ready = undefined; throw error; });
  await ready;
}
function owner(value: string) {
  const email = value.trim().toLowerCase();
  if (!email || email.length > 320 || email.startsWith("unverified:")) throw new AuditArchiveError(401, "Verified administrator account required.");
  return email;
}
function publicSnapshot(row: any) {
  const ref = row.file_ref as AuditFileRef;
  return { id: row.id, createdAt: new Date(row.created_at).toISOString(), snapshotDigest: row.snapshot_digest,
    archiveSha256: ref.sha256, bytes: ref.bytes, receiptCount: row.receipt_count,
    storageMode: ref.mode, readbackVerified: true, independentCustodyVerified: false };
}
export async function retainAurCustody(email: string) {
  const normalizedOwner = owner(email);
  await ensureAurCustodySchema();
  const bundle = await captureAurVerificationBundle();
  if (!bundle.receipts.length) throw new AuditArchiveError(409, "An empty chain cannot establish a custody baseline.");
  const id = randomUUID(), scope = sha256("gp.aur.custody-owner.v1:" + normalizedOwner);
  const bytes = Buffer.from(JSON.stringify(bundle), "utf8");
  const ref = await storeAuditArchiveFile(scope, id, bytes, AUR_SNAPSHOT_MAX_BYTES);
  const reopened = JSON.parse((await readAuditArchiveFile(ref, AUR_SNAPSHOT_MAX_BYTES)).toString("utf8"));
  if (snapshotDescriptor(reopened.receipts).snapshotDigest !== bundle.snapshotDigest)
    throw new AuditArchiveError(422, "Private retained snapshot readback did not match.");
  const baseline = AurBaselineSchema.parse({ schema: "gp.aur.monitor-baseline.v1", snapshotDigest: bundle.snapshotDigest, ref });
  let row;
  try {
    const saved = await pool.query(`INSERT INTO gp_aur_custody(id,owner_email,file_ref,snapshot_digest,receipt_count)
      VALUES($1,$2,$3,$4,$5) RETURNING *`, [id, normalizedOwner, JSON.stringify(ref), bundle.snapshotDigest, bundle.receipts.length]);
    row = saved.rows[0];
  } catch {
    process.emitWarning(JSON.stringify({ event: "aur.custody.index-unavailable", retainedObjectId: id, snapshotDigest: bundle.snapshotDigest }),
      { code: "GP_AUR_CUSTODY_INDEX_FAILED" });
    throw new AuditArchiveError(503, "The private object was retained but its index could not be saved. No object was deleted or overwritten.");
  }
  return { snapshot: publicSnapshot(row), baseline };
}
export async function listAurCustody(email: string) {
  await ensureAurCustodySchema();
  const result = await pool.query("SELECT * FROM gp_aur_custody WHERE owner_email=$1 ORDER BY created_at DESC,id DESC LIMIT 101", [owner(email)]);
  return { snapshots: result.rows.slice(0, 100).map(publicSnapshot), truncated: result.rows.length > 100 };
}
async function verifiedOwnedAurCustody(email: string, id: string) {
  await ensureAurCustodySchema();
  const result = await pool.query("SELECT * FROM gp_aur_custody WHERE owner_email=$1 AND id=$2", [owner(email), id]);
  const row = result.rows[0];
  if (!row) throw new AuditArchiveError(404, "Retained snapshot not found in this administrator account.");
  if (row.file_ref?.ownerScope !== sha256("gp.aur.custody-owner.v1:" + owner(email)) || row.file_ref?.id !== id)
    throw new AuditArchiveError(422, "Custody index does not match the authenticated account and snapshot.");
  const bytes = await readAuditArchiveFile(row.file_ref, AUR_SNAPSHOT_MAX_BYTES);
  if (snapshotDescriptor(JSON.parse(bytes.toString("utf8")).receipts).snapshotDigest !== row.snapshot_digest)
    throw new AuditArchiveError(422, "Custody snapshot digest changed.");
  return { bytes, baseline: AurBaselineSchema.parse({ schema: "gp.aur.monitor-baseline.v1",
    snapshotDigest: row.snapshot_digest, ref: row.file_ref }) };
}
export async function readOwnedAurCustody(email: string, id: string) {
  return (await verifiedOwnedAurCustody(email, id)).bytes;
}
export async function ownedAurCustodyBaseline(email: string, id: string) {
  return (await verifiedOwnedAurCustody(email, id)).baseline;
}
/** Trusted configuration is deliberately separate from the editable database index and HTTP inputs. */
export function protectedAurBaseline(): AurBaseline | null {
  const raw = process.env.GP_AUR_MONITOR_BASELINE;
  if (!raw) return null;
  try {
    if (raw.length > 8192) throw new Error();
    return AurBaselineSchema.parse(JSON.parse(raw));
  } catch { throw new AuditArchiveError(503, "Protected AUR baseline configuration is invalid; no replacement was inferred."); }
}
