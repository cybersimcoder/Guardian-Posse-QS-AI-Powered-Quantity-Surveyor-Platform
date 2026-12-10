import { randomUUID } from "node:crypto";
import path from "node:path";
import { promises as fs } from "node:fs";
import { pool } from "@workspace/db";
import { macOwnerProtocol } from "../lib/macOwnerAccess.js";
import { canonicalEvidenceJson, evidenceSha256 } from "./evidencePackageIntegrity.js";
import { HUB_LOG_SOURCES, readHubLog, type HubLogSource, type LogCursor } from "./nativeHubLogReader.js";
import { AuditArchiveError } from "./auditEvidenceFileStore.js";

let ready: Promise<void> | undefined;
export async function ensureNativeLogSchema() {
  if (!ready) ready = pool.query(`
    CREATE TABLE IF NOT EXISTS gp_native_log_approvals (
      owner_email TEXT NOT NULL, installation_id TEXT NOT NULL, source TEXT NOT NULL,
      binding TEXT NOT NULL, approved BOOLEAN NOT NULL, cursor JSONB,
      approved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY(owner_email,installation_id,source));
    CREATE TABLE IF NOT EXISTS gp_native_log_batches (
      id UUID PRIMARY KEY, owner_email TEXT NOT NULL, installation_id TEXT NOT NULL,
      source TEXT NOT NULL, digest TEXT NOT NULL, evidence JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now());
    CREATE INDEX IF NOT EXISTS gp_native_log_owner_created ON gp_native_log_batches(owner_email,created_at DESC);
    CREATE TABLE IF NOT EXISTS gp_native_log_collections (
      id UUID PRIMARY KEY, owner_email TEXT NOT NULL, evidence JSONB NOT NULL,digest TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now());
    CREATE INDEX IF NOT EXISTS gp_native_collection_owner_created ON gp_native_log_collections(owner_email,created_at DESC);
  `).then(() => undefined).catch(e => { ready = undefined; throw e; });
  await ready;
}
export async function nativeLogContext() {
  if (process.env.GP_AUTH_MODE !== "local" || process.env.REPLIT_DEPLOYMENT === "1") throw new AuditArchiveError(403, "Collection requires the native local Hub, not a hosted session.");
  const pin = macOwnerProtocol.readPin();
  const productRoot = process.env.GP_HUB_PRODUCT_ROOT;
  if (!productRoot) throw new AuditArchiveError(403, "Native Hub source root is not configured.");
  const directory = path.resolve(process.env.GP_LOG_DIR || path.join(productRoot, ".nucleus/logs"));
  if (await fs.realpath(directory) !== directory) throw new AuditArchiveError(403, "Symlinked log directories are not supported.");
  return { installationId: pin.installationId as string, directory,
    binding: evidenceSha256(canonicalEvidenceJson({ installationId: pin.installationId, directory, root: await fs.realpath(productRoot) })) };
}
const owner = (s: string) => s.trim().toLowerCase();
export async function nativeLogState(email: string) {
  await ensureNativeLogSchema();
  let context: Awaited<ReturnType<typeof nativeLogContext>> | null = null;
  try { context = await nativeLogContext(); } catch { /* history remains readable; collection unavailable */ }
  const approvals = context ? await pool.query(`SELECT source,approved,approved_at,binding FROM gp_native_log_approvals
    WHERE owner_email=$1 AND installation_id=$2`, [owner(email), context.installationId]) : { rows: [] };
  const batches = await pool.query(`SELECT id,installation_id,source,digest,evidence,created_at FROM gp_native_log_batches
    WHERE owner_email=$1 ORDER BY created_at DESC,id DESC LIMIT 21`, [owner(email)]);
  const quota = await pool.query("SELECT count(*)::int AS count FROM gp_native_log_batches WHERE owner_email=$1", [owner(email)]);
  const coverage = await pool.query("SELECT evidence,digest FROM gp_native_log_collections WHERE owner_email=$1 ORDER BY created_at DESC,id DESC LIMIT 1", [owner(email)]);
  const last = coverage.rows[0];
  return { collectionAvailable: !!context, installationId: context?.installationId ?? null,
    directory: context?.directory ?? null, quotaUsed: Number(quota.rows[0]?.count ?? 0), quotaLimit: 100,
    sources: HUB_LOG_SOURCES.map(source => ({ source, approved: approvals.rows.some(r => r.source === source && r.approved && r.binding === context?.binding) })),
    batches: batches.rows.slice(0, 20).map(r => ({ ...r, created_at: new Date(r.created_at).toISOString(), status: "received",
      checksumVerified: evidenceSha256(canonicalEvidenceJson(r.evidence)) === r.digest, signatureVerified: false })),
    truncated: batches.rows.length > 20,
    latestCollection: last ? { ...last.evidence, checksumVerified: evidenceSha256(canonicalEvidenceJson(last.evidence)) === last.digest } : null,
    gaps: ["Remote Pi files and hosted stdout are not collected.", "Only approved fixed Hub sources; missing files, incomplete lines, unread rotations and bounded backlog are gaps.",
      "Received means retained redacted metadata. Checksum readback is not a signature, clock attestation or complete process history.",
      "Physical Mac/Pi restart and readback have not been qualified by cloud tests."] };
}
export async function setNativeLogApproval(email: string, source: HubLogSource, approved: boolean) {
  const c = await nativeLogContext();
  await ensureNativeLogSchema();
  await pool.query(`INSERT INTO gp_native_log_approvals(owner_email,installation_id,source,binding,approved)
    VALUES($1,$2,$3,$4,$5) ON CONFLICT(owner_email,installation_id,source) DO UPDATE
    SET approved=EXCLUDED.approved,binding=EXCLUDED.binding,approved_at=now(),
    cursor=CASE WHEN gp_native_log_approvals.binding=EXCLUDED.binding THEN gp_native_log_approvals.cursor ELSE NULL END`,
  [owner(email), c.installationId, source, c.binding, approved]);
}
export async function collectNativeLogs(email: string) {
  const c = await nativeLogContext();
  await ensureNativeLogSchema();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Approval/revocation and collection lock the same rows; quota is serialized across installations.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`native-log:${owner(email)}`]);
    const approvals = await client.query(`SELECT source,cursor,approved_at FROM gp_native_log_approvals
      WHERE owner_email=$1 AND installation_id=$2 AND binding=$3 AND approved=true ORDER BY source FOR UPDATE`,
    [owner(email), c.installationId, c.binding]);
    if (!approvals.rows.length) throw new AuditArchiveError(403, "No current installation-bound source approval.");
    const count = await client.query("SELECT count(*)::int AS count FROM gp_native_log_batches WHERE owner_email=$1", [owner(email)]);
    const attempts = await client.query("SELECT count(*)::int AS count FROM gp_native_log_collections WHERE owner_email=$1", [owner(email)]);
    if (Number(attempts.rows[0].count) >= 100) throw new AuditArchiveError(409, "Retained collection-attempt quota reached. No sources read or cursors advanced; retention review is required.");
    let used = Number(count.rows[0].count);
    const results: Array<{ source: string; status: string; cursorAdvanced: boolean }> = [];
    for (const a of approvals.rows) {
      if (!HUB_LOG_SOURCES.includes(a.source)) continue;
      if (used >= 100) { results.push({ source: a.source, status: "quota-full", cursorAdvanced: false }); continue; }
      let batch;
      try { batch = await readHubLog(c.directory, a.source, a.cursor as LogCursor | null); }
      catch { results.push({ source: a.source, status: "unavailable-or-unsafe", cursorAdvanced: false }); continue; }
      if (!batch.bytes && !batch.gap) { results.push({ source: a.source, status: batch.remainingBytes ? "incomplete-line" : "no-new-bytes", cursorAdvanced: false }); continue; }
      const id = randomUUID();
      const evidence = { schema: "gp-native-log/v1", id, ownerScope: evidenceSha256(owner(email)),
        installationId: c.installationId, binding: c.binding, receivedAt: new Date().toISOString(),
        status: "received", signatureVerified: false, approvedAt: new Date(a.approved_at).toISOString(),
        previousCursor: a.cursor, ...batch };
      await client.query(`INSERT INTO gp_native_log_batches(id,owner_email,installation_id,source,digest,evidence)
        VALUES($1,$2,$3,$4,$5,$6::jsonb)`, [id, owner(email), c.installationId, a.source,
        evidenceSha256(canonicalEvidenceJson(evidence)), JSON.stringify(evidence)]);
      await client.query(`UPDATE gp_native_log_approvals SET cursor=$4::jsonb
        WHERE owner_email=$1 AND installation_id=$2 AND source=$3`,
      [owner(email), c.installationId, a.source, JSON.stringify(batch.cursor)]);
      used++;
      results.push({ source: a.source, status: "received", cursorAdvanced: true });
    }
    const collectionId = randomUUID();
    const coverage = { collectionId, installationId: c.installationId, binding: c.binding,
      receivedAt: new Date().toISOString(), results, unapprovedSources: HUB_LOG_SOURCES.filter(s => !approvals.rows.some(a => a.source === s)),
      remotePiCollected: false, nativeRestartQualified: false, status: "received", signatureVerified: false };
    await client.query("INSERT INTO gp_native_log_collections(id,owner_email,evidence,digest) VALUES($1,$2,$3::jsonb,$4)",
      [collectionId, owner(email), JSON.stringify(coverage), evidenceSha256(canonicalEvidenceJson(coverage))]);
    await client.query("COMMIT");
    return { results };
  } catch (e) { await client.query("ROLLBACK"); throw e; }
  finally { client.release(); }
}
