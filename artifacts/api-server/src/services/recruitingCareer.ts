import { createHash, randomUUID } from "node:crypto";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { ObjectStorageService } from "../lib/objectStorage.js";

export const CAREER_DDL = [
  `CREATE TABLE IF NOT EXISTS recruiting_vault_metadata (
    owner_key TEXT NOT NULL, source TEXT NOT NULL, source_id TEXT NOT NULL,
    filename TEXT, notes TEXT NOT NULL DEFAULT '', deleted_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY(owner_key,source,source_id))`,
  `CREATE TABLE IF NOT EXISTS recruiting_resume_object_cleanup (
    object_path TEXT PRIMARY KEY,owner_key TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
  `ALTER TABLE recruiting_resumes ADD COLUMN IF NOT EXISTS object_path TEXT`,
  `ALTER TABLE recruiting_resumes ADD COLUMN IF NOT EXISTS object_sha256 TEXT`,
  `CREATE INDEX IF NOT EXISTS recruiting_resumes_owner_hash_idx
    ON recruiting_resumes(owner_key,object_sha256) WHERE object_sha256 IS NOT NULL`,
  // Native/offline upgrades use the same additive compatibility schema as
  // published installs. No existing document, contact, or application is reset.
  `ALTER TABLE recruiting_resumes ALTER COLUMN scout_id DROP NOT NULL`,
  `ALTER TABLE recruiting_resumes ADD COLUMN IF NOT EXISTS received_application_id INTEGER`,
  `CREATE UNIQUE INDEX IF NOT EXISTS recruiting_resumes_received_application_unique
    ON recruiting_resumes(owner_key,received_application_id)`,
  `CREATE TABLE IF NOT EXISTS recruiting_personal_resume_versions (
    id SERIAL PRIMARY KEY, owner_key TEXT NOT NULL, origin TEXT NOT NULL,
    filename TEXT NOT NULL, mime_type TEXT, size_bytes INTEGER, extracted_text TEXT,
    parsed JSONB, object_path TEXT, object_sha256 TEXT,
    is_primary BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
  `CREATE UNIQUE INDEX IF NOT EXISTS recruiting_personal_resume_origin_unique
    ON recruiting_personal_resume_versions(owner_key, origin)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS recruiting_personal_resume_primary_unique
    ON recruiting_personal_resume_versions(owner_key) WHERE is_primary`,
  `CREATE INDEX IF NOT EXISTS recruiting_personal_resume_owner_hash_idx
    ON recruiting_personal_resume_versions(owner_key,object_sha256) WHERE object_sha256 IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS recruiting_candidate_applications (
    id SERIAL PRIMARY KEY, owner_key TEXT NOT NULL, candidate_key TEXT NOT NULL,
    job_id INTEGER NOT NULL, job_title TEXT NOT NULL, company_name TEXT,
    resume_key TEXT NOT NULL, resume_filename TEXT NOT NULL, status TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '', applied_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
  `CREATE UNIQUE INDEX IF NOT EXISTS recruiting_candidate_application_job_unique
    ON recruiting_candidate_applications(owner_key, candidate_key, job_id)`,
  `ALTER TABLE recruiting_candidate_applications ALTER COLUMN job_id DROP NOT NULL`,
  `ALTER TABLE recruiting_candidate_applications ADD COLUMN IF NOT EXISTS job_key TEXT`,
  `ALTER TABLE recruiting_candidate_applications ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'operator_recorded'`,
  `CREATE UNIQUE INDEX IF NOT EXISTS recruiting_candidate_application_job_key_unique
    ON recruiting_candidate_applications(owner_key, candidate_key, job_key)`,
  `CREATE TABLE IF NOT EXISTS recruiting_resume_history_links (
    id SERIAL PRIMARY KEY, owner_key TEXT NOT NULL, pipeline_id INTEGER NOT NULL,
    resume_key TEXT NOT NULL, candidate_key TEXT NOT NULL,
    confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
  `CREATE UNIQUE INDEX IF NOT EXISTS recruiting_resume_history_pipeline_unique
    ON recruiting_resume_history_links(owner_key, pipeline_id)`,
];
let schemaReady: Promise<void> | undefined;
export async function ensureCareerTables() {
  if (!schemaReady) schemaReady = (async () => {
    for (const ddl of CAREER_DDL) await db.execute(sql.raw(ddl));
  })().catch(error => { schemaReady = undefined; throw error; });
  await schemaReady;
}

export async function storeResumeOriginal(bytes: Buffer, mimeType: string) {
  const objectPath = `/objects/candidate-resumes/${randomUUID()}`;
  await new ObjectStorageService().storeCandidateResumeObject(objectPath, bytes, mimeType);
  return { objectPath, objectSha256: createHash("sha256").update(bytes).digest("hex") };
}

// Exact bytes only: names and parsed emails are not document identity. Never
// disclose another owner's resume, nor merge changed versions automatically.
export async function assertNoDuplicateResume(connection: Pick<typeof db, "execute">, owner: string, digest: string) {
  const found = await connection.execute(sql`
    SELECT id FROM recruiting_resumes WHERE owner_key=${owner} AND object_sha256=${digest}
    UNION ALL
    SELECT id FROM recruiting_personal_resume_versions WHERE owner_key=${owner} AND object_sha256=${digest}
    LIMIT 1`);
  if (found.rows.length) throw Object.assign(new Error(
    "This exact resume is already retained in your resume history. No duplicate was uploaded."),
    { resumeConflict: "duplicate_resume" });
}

// Preserve the older primary before any overwrite, including an older install's
// existing primary. Serializing per owner also protects simultaneous uploads.
async function archiveExistingPrimary(tx: any, owner: string) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`recruiting-personal:${owner}`}, 0))`);
  await tx.execute(sql`INSERT INTO recruiting_personal_resume_versions
    (owner_key, origin, filename, mime_type, size_bytes, extracted_text, parsed, is_primary, created_at)
    SELECT u.owner_key, 'legacy:' || u.updated_at::text, u.filename, u.mime_type,
      u.size_bytes, u.extracted_text, u.parsed, TRUE, u.updated_at
    FROM recruiting_user_resumes u WHERE u.owner_key = ${owner}
      AND NOT EXISTS (SELECT 1 FROM recruiting_personal_resume_versions v WHERE v.owner_key = ${owner})
    ON CONFLICT (owner_key, origin) DO NOTHING`);
}
export async function ensurePersonalHistory(owner: string) {
  await ensureCareerTables();
  await db.transaction(tx => archiveExistingPrimary(tx, owner));
}
export async function clearPersonalPrimary(owner: string) {
  await ensureCareerTables();
  await db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`recruiting-personal:${owner}`},0))`);
    await tx.execute(sql`UPDATE recruiting_personal_resume_versions SET is_primary = FALSE WHERE owner_key = ${owner}`);
    await tx.execute(sql`DELETE FROM recruiting_user_resumes WHERE owner_key = ${owner}`);
  });
}
export async function savePersonalResume(
  owner: string,
  input: { filename: string; mimeType: string; sizeBytes: number; extractedText: string; parsed: unknown },
  original: { objectPath: string; objectSha256: string } | (() => Promise<{ objectPath: string; objectSha256: string }>),
  digest?: string,
) {
  await ensureCareerTables();
  return db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`recruiting-resume:${owner}`},0))`);
    if (!digest && typeof original === "function") throw new Error("resume_digest_required");
    if (digest) await assertNoDuplicateResume(tx, owner, digest);
    else if (typeof original !== "function") await assertNoDuplicateResume(tx, owner, original.objectSha256);
    const retained = typeof original === "function" ? await original() : original;
    await archiveExistingPrimary(tx, owner);
    await tx.execute(sql`DELETE FROM recruiting_vault_metadata WHERE owner_key=${owner} AND source='primary' AND source_id='me'`);
    await tx.execute(sql`UPDATE recruiting_personal_resume_versions SET is_primary = FALSE WHERE owner_key = ${owner}`);
    const result = await tx.execute(sql`INSERT INTO recruiting_personal_resume_versions
      (owner_key, origin, filename, mime_type, size_bytes, extracted_text, parsed, object_path, object_sha256, is_primary)
      VALUES (${owner}, ${randomUUID()}, ${input.filename}, ${input.mimeType || null},
        ${input.sizeBytes}, ${input.extractedText}, ${JSON.stringify(input.parsed)}::jsonb,
        ${retained.objectPath}, ${retained.objectSha256}, TRUE) RETURNING id`);
    await tx.execute(sql`INSERT INTO recruiting_user_resumes
      (owner_key,filename,mime_type,size_bytes,extracted_text,parsed)
      VALUES (${owner},${input.filename},${input.mimeType || null},${input.sizeBytes},
        ${input.extractedText},${JSON.stringify(input.parsed)}::jsonb)
      ON CONFLICT (owner_key) DO UPDATE SET filename = EXCLUDED.filename,
        mime_type = EXCLUDED.mime_type, size_bytes = EXCLUDED.size_bytes,
        extracted_text = EXCLUDED.extracted_text, parsed = EXCLUDED.parsed, updated_at = NOW()`);
    return Number(result.rows[0].id);
  });
}

export const APPLICATION_STATUSES = ["shortlisted", "applied", "interview", "offer", "hired", "rejected", "withdrawn"] as const;
export type ApplicationStatus = typeof APPLICATION_STATUSES[number];
export function careerKpis(applications: { status: string }[], portalSubmissions = 0) {
  return {
    trackedJobs: applications.length,
    applied: applications.filter(a => a.status !== "shortlisted").length,
    interviews: applications.filter(a => ["interview", "offer", "hired"].includes(a.status)).length,
    offers: applications.filter(a => ["offer", "hired"].includes(a.status)).length,
    portalSubmissions,
  };
}
export function validateApplicationInput(body: any) {
  if (!body || !APPLICATION_STATUSES.includes(body.status)) throw new Error("invalid_application_status");
  if (body.notes !== undefined && (typeof body.notes !== "string" || body.notes.length > 4000))
    throw new Error("invalid_application_notes");
  if (body.appliedAt !== undefined && body.appliedAt !== null &&
      (typeof body.appliedAt !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(body.appliedAt) ||
        !Number.isFinite(Date.parse(body.appliedAt)) || Date.parse(body.appliedAt) > Date.now() + 60000))
    throw new Error("invalid_application_date");
  return { status: body.status as ApplicationStatus, notes: body.notes as string | undefined,
    appliedAt: body.appliedAt as string | null | undefined };
}