import { createHash, randomUUID } from "node:crypto";
import { constants, promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pool } from "@workspace/db";
import { ObjectStorageService, objectStorageClient } from "../lib/objectStorage.js";

export const AIR_UPLOAD_LIMIT = 50_000_000;
export type AirStorageMode = "hub-local" | "hosted-private";
export class AirUploadError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
interface UploadRow {
  id: string; project_id: number; uploaded_by: string; filename: string; bytes: number;
  sha256: string; storage_mode: AirStorageMode; staging_path: string | null;
  object_path: string | null; object_generation: string | null;
  state: string; draft: unknown; created_at: Date | string;
}
const storage = new ObjectStorageService();
let ready: Promise<void> | undefined;
export async function ensureAirUploadTable(): Promise<void> {
  if (!ready) ready = pool.query(`
    CREATE TABLE IF NOT EXISTS qs_air_monitoring_uploads (
      id TEXT PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES qs_projects(id),
      uploaded_by TEXT NOT NULL, filename TEXT NOT NULL, bytes INTEGER NOT NULL,
      sha256 TEXT NOT NULL, storage_mode TEXT NOT NULL, staging_path TEXT,
      object_path TEXT, object_generation TEXT, state TEXT NOT NULL DEFAULT 'pending',
      draft JSONB, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS qs_air_uploads_project_created_idx
      ON qs_air_monitoring_uploads(project_id, created_at);
    ALTER TABLE qs_air_monitoring_uploads
      ADD COLUMN IF NOT EXISTS cleanup_started_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS cleanup_completed_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS cleanup_object_identity TEXT,
      ADD COLUMN IF NOT EXISTS cleanup_error_code TEXT,
      ADD COLUMN IF NOT EXISTS cleanup_attempts INTEGER NOT NULL DEFAULT 0;
  `).then(() => undefined).catch(e => { ready = undefined; throw e; });
  await ready;
}

/** Native identity mode is server-selected; missing cloud storage never enables local fallback. */
export function airStorageMode(): AirStorageMode {
  if (process.env.GP_AUTH_MODE?.trim() === "local") {
    if (process.env.REPLIT_DEPLOYMENT === "1") throw new AirUploadError(503, "Local Hub storage is not permitted in a hosted deployment.");
    return "hub-local";
  }
  storage.getPrivateObjectDir();
  return "hosted-private";
}
function hash(bytes: Buffer): string { return createHash("sha256").update(bytes).digest("hex"); }
export function verifyAirBytes(bytes: Buffer, expected: { bytes: number; sha256: string }): void {
  if (!Buffer.isBuffer(bytes) || bytes.length !== expected.bytes || bytes.length > AIR_UPLOAD_LIMIT ||
      hash(bytes) !== expected.sha256) throw new AirUploadError(422, "Source size or SHA-256 does not match the upload reservation.");
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new AirUploadError(422, "An XLSX ZIP container is required.");
}
export function localRoot(): string {
  return path.resolve(process.env.GP_AIR_MONITORING_DIR || path.join(os.homedir(), ".guardian-posse", "air-monitoring"));
}
export function localPath(id: string): string {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new AirUploadError(400, "Invalid upload ID.");
  return path.join(localRoot(), `${id}.xlsx`);
}
export function cloudFile(objectPath: string, generation?: string) {
  if (!/^\/objects\/air-monitoring\/(?:staging\/)?[a-f0-9-]{36}$/.test(objectPath))
    throw new Error("Invalid air-monitoring object namespace");
  if (generation && !/^\d+$/.test(generation)) throw new Error("Invalid object generation");
  const full = `${storage.getPrivateObjectDir().replace(/\/+$/, "")}/${objectPath.slice("/objects/".length)}`.replace(/^\//, "");
  const slash = full.indexOf("/");
  if (slash < 1) throw new Error("Invalid private storage configuration");
  return objectStorageClient.bucket(full.slice(0, slash)).file(full.slice(slash + 1), generation ? { generation: Number(generation) } : undefined);
}
async function readCloud(objectPath: string, generation: string | undefined, size: number): Promise<{ bytes: Buffer; generation: string }> {
  const file = cloudFile(objectPath, generation);
  const [metadata] = await file.getMetadata();
  const pinned = String(metadata.generation ?? "");
  if (!/^\d+$/.test(pinned) || Number(metadata.size) !== size || size > AIR_UPLOAD_LIMIT)
    throw new AirUploadError(422, "Stored source size could not be verified.");
  // Limit streamed bytes even if an unexpected storage response ignores metadata.
  const chunks: Buffer[] = []; let length = 0;
  for await (const chunk of cloudFile(objectPath, pinned).createReadStream()) {
    const buffer = Buffer.from(chunk); length += buffer.length;
    if (length > size || length > AIR_UPLOAD_LIMIT) throw new AirUploadError(422, "Stored source exceeded its declared size.");
    chunks.push(buffer);
  }
  return { bytes: Buffer.concat(chunks), generation: pinned };
}
async function readLocal(row: UploadRow): Promise<Buffer> {
  const handle = await fs.open(localPath(row.id), constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size !== row.bytes || stat.size > AIR_UPLOAD_LIMIT)
      throw new AirUploadError(422, "Local source size could not be verified.");
    const bytes = Buffer.alloc(row.bytes);
    let offset = 0;
    while (offset < bytes.length) {
      const result = await handle.read(bytes, offset, bytes.length - offset, offset);
      if (!result.bytesRead) throw new AirUploadError(422, "Local source is incomplete.");
      offset += result.bytesRead;
    }
    return bytes;
  } finally { await handle.close(); }
}
function publicRecord(row: UploadRow) {
  // Display-only, operator-assigned metadata from the retained snapshot. Never
  // infer monitor or building identity from a filename or instrument serial.
  const meta = airDraftLabels(row.draft);
  return { id: row.id, filename: row.filename, bytes: row.bytes, sha256: row.sha256,
    storageMode: row.storage_mode, createdAt: new Date(row.created_at).toISOString(), status: "retained-draft" as const, ...meta };
}
export function airDraftLabels(value: unknown): Record<string, string> {
  const object = (v: unknown): Record<string, unknown> =>
    v !== null && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {};
  const raw = object(object(value).rawContext), assignment = object(raw.assignment);
  const labels: Record<string, string> = {};
  for (const key of ["monitorId", "building", "location", "startDate", "endDate"]) {
    const v = assignment[key];
    if (typeof v === "string" && v.trim().length && v.length <= 120) labels[key] = v;
  }
  if (typeof raw.serial === "string" && raw.serial.length <= 120) labels.instrumentSerial = raw.serial;
  return labels;
}
async function find(projectId: number, id: string): Promise<UploadRow> {
  await ensureAirUploadTable();
  const result = await pool.query<UploadRow>("SELECT * FROM qs_air_monitoring_uploads WHERE project_id=$1 AND id=$2", [projectId, id]);
  if (!result.rows[0]) throw new AirUploadError(404, "Upload not found in this project.");
  return result.rows[0];
}
function assertPending(row: UploadRow): void {
  if (row.state === "cleanup-pending" || row.state === "expired-cleaned")
    throw new AirUploadError(410, "This expired upload entered cleanup. Start a new upload reservation.");
  if (row.state !== "pending") throw new AirUploadError(409, "This upload is already retained. Create a new draft for changed calculations.");
  if (Date.now() - new Date(row.created_at).getTime() > 60 * 60_000)
    throw new AirUploadError(410, "Upload reservation expired. Start the upload again.");
}
function assertMode(row: UploadRow): void {
  if (row.storage_mode !== airStorageMode()) throw new AirUploadError(503, "This source belongs to a different storage mode; no automatic migration was attempted.");
}
export async function listAirUploadRecords(projectId: number, offset: number) {
  await ensureAirUploadTable();
  const result = await pool.query<UploadRow>(
    "SELECT id,filename,bytes,sha256,storage_mode,created_at,jsonb_build_object('rawContext',jsonb_build_object('serial',draft#>'{rawContext,serial}','assignment',draft#>'{rawContext,assignment}')) AS draft FROM qs_air_monitoring_uploads WHERE project_id=$1 AND state='retained' ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET $2",
    [projectId, offset]);
  return { uploads: result.rows.slice(0, 50).map(publicRecord), hasMore: result.rows.length > 50, storageMode: airStorageMode() };
}
export async function reserveAirUpload(projectId: number, uploadedBy: string, input: { filename: string; bytes: number; sha256: string }) {
  if (!/^[^/\\\u0000-\u001f]{1,175}\.xlsx$/i.test(input.filename) || input.bytes < 1 ||
      input.bytes > AIR_UPLOAD_LIMIT || !Number.isSafeInteger(input.bytes) || !/^[a-f0-9]{64}$/.test(input.sha256))
    throw new AirUploadError(400, "Invalid XLSX source metadata.");
  await ensureAirUploadTable();
  const mode = airStorageMode(), id = randomUUID();
  let uploadUrl: string, stagingPath: string | null = null;
  if (mode === "hosted-private") {
    uploadUrl = await storage.getObjectEntityUploadURL("air-monitoring/staging");
    stagingPath = storage.normalizeObjectEntityPath(uploadUrl);
    if (!/^\/objects\/air-monitoring\/staging\/[a-f0-9-]{36}$/.test(stagingPath)) throw new Error("Invalid staging reservation");
  } else uploadUrl = `/api/projects/${projectId}/air-monitoring/uploads/${id}/bytes`;
  await pool.query(`INSERT INTO qs_air_monitoring_uploads
    (id,project_id,uploaded_by,filename,bytes,sha256,storage_mode,staging_path)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
  [id, projectId, uploadedBy, input.filename, input.bytes, input.sha256, mode, stagingPath]);
  return { id, uploadUrl, storageMode: mode };
}
export async function writeLocalAirUpload(projectId: number, id: string, bytes: Buffer): Promise<void> {
  await ensureAirUploadTable();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Serialize the entire write against completion and maintenance, not just a
    // pre-write state check. A paused writer cannot recreate an expired file.
    const result = await client.query<UploadRow>("SELECT * FROM qs_air_monitoring_uploads WHERE project_id=$1 AND id=$2 FOR UPDATE", [projectId, id]);
    const row = result.rows[0];
    if (!row) throw new AirUploadError(404, "Upload not found in this project.");
    assertPending(row); assertMode(row);
    if (row.storage_mode !== "hub-local") throw new AirUploadError(409, "Hosted sources must use the private upload URL.");
    verifyAirBytes(bytes, row);
    await fs.mkdir(localRoot(), { recursive: true, mode: 0o700 });
    const stat = await fs.lstat(localRoot());
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new AirUploadError(503, "Local source directory is not a regular directory.");
    try {
      const handle = await fs.open(localPath(id), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
      try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      verifyAirBytes(await readLocal(row), row);
    }
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
export function validateAirDraft(draftJson: string, sha256: string): unknown {
  if (typeof draftJson !== "string" || Buffer.byteLength(draftJson) > 500_000)
    throw new AirUploadError(400, "Calculation snapshot is too large.");
  let draft: Record<string, unknown>;
  try { draft = JSON.parse(draftJson); } catch { throw new AirUploadError(400, "Calculation snapshot must be JSON."); }
  if (!draft || typeof draft !== "object" || Array.isArray(draft) ||
      draft.version !== 1 || draft.status !== "unapproved" || draft.sourceSha256 !== sha256)
    throw new AirUploadError(400, "Calculation must be an unapproved version-1 draft bound to this source SHA-256.");
  // Bound the top-level reporting shape. Nested contents remain untrusted
  // browser calculations; this validation does not independently recompute them.
  const allowed = ["version", "status", "sourceSha256", "config", "rawContext", "daily", "period", "method", "generatedAt"];
  if (Object.keys(draft).some(k => !allowed.includes(k))) throw new AirUploadError(400, "Unsupported calculation snapshot fields.");
  return draft;
}
export async function completeAirUploadRecord(projectId: number, id: string, draftJson: string) {
  await ensureAirUploadTable();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<UploadRow>("SELECT * FROM qs_air_monitoring_uploads WHERE project_id=$1 AND id=$2 FOR UPDATE", [projectId, id]);
    const row = result.rows[0];
    if (!row) throw new AirUploadError(404, "Upload not found in this project.");
    const draft = validateAirDraft(draftJson, row.sha256);
    if (row.state === "retained") {
      // A lost completion response can be retried, but cannot rewrite the saved snapshot.
      if (JSON.stringify(row.draft) !== JSON.stringify(JSON.parse(JSON.stringify(draft)))) {
        // PostgreSQL JSONB reorders keys; compare semantically with SQL.
        const same = await client.query<{ same: boolean }>("SELECT draft=$3::jsonb AS same FROM qs_air_monitoring_uploads WHERE project_id=$1 AND id=$2", [projectId, id, JSON.stringify(draft)]);
        if (!same.rows[0]?.same) throw new AirUploadError(409, "The retained calculation is immutable; save a new draft.");
      }
      await client.query("COMMIT"); return publicRecord(row);
    }
    assertPending(row); assertMode(row);
    let objectPath: string | null = null, generation: string | null = null;
    if (row.storage_mode === "hub-local") verifyAirBytes(await readLocal(row), row);
    else {
      const staged = await readCloud(row.staging_path!, undefined, row.bytes);
      verifyAirBytes(staged.bytes, row);
      objectPath = `/objects/air-monitoring/${row.id}`;
      const finalFile = cloudFile(objectPath);
      try {
        await finalFile.save(staged.bytes, { resumable: false, preconditionOpts: { ifGenerationMatch: 0 },
          metadata: { contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", cacheControl: "private, no-store" } });
      } catch (error) {
        if (![409, 412].includes(Number((error as { code?: unknown }).code))) throw error;
      }
      const retained = await readCloud(objectPath, undefined, row.bytes);
      verifyAirBytes(retained.bytes, row); generation = retained.generation;
    }
    const saved = await client.query<UploadRow>(`UPDATE qs_air_monitoring_uploads
      SET state='retained',object_path=$3,object_generation=$4,draft=$5::jsonb
      WHERE project_id=$1 AND id=$2 RETURNING *`, [projectId, id, objectPath, generation, JSON.stringify(draft)]);
    await client.query("COMMIT");
    return publicRecord(saved.rows[0]!);
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
export async function readRetainedAirUpload(projectId: number, id: string) {
  const row = await find(projectId, id);
  if (row.state !== "retained") throw new AirUploadError(409, "Source has not completed retention.");
  assertMode(row);
  const bytes = row.storage_mode === "hub-local" ? await readLocal(row) :
    (await readCloud(row.object_path!, row.object_generation!, row.bytes)).bytes;
  verifyAirBytes(bytes, row);
  return { filename: row.filename, bytes };
}
export async function readAirCalculation(projectId: number, id: string) {
  const row = await find(projectId, id);
  if (row.state !== "retained") throw new AirUploadError(409, "Calculation has not completed retention.");
  return { draftJson: JSON.stringify(row.draft) };
}
