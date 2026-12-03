import { createHash } from "node:crypto";
import { constants, promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { objectStorageClient, ObjectStorageService } from "../lib/objectStorage.js";

export type AuditArchiveMode = "hub-local" | "hosted-private";
export const MAX_AUDIT_ARCHIVE_BYTES = 8_000_000;
export class AuditArchiveError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const storage = new ObjectStorageService();
/** Intended destination only; never authorizes a write or claims storage is ready. */
export function auditArchiveTargetMode(): AuditArchiveMode {
  return process.env.GP_AUTH_MODE?.trim() === "local" ? "hub-local" : "hosted-private";
}
export function auditArchiveMode(): AuditArchiveMode {
  if (auditArchiveTargetMode() === "hub-local") {
    if (process.env.REPLIT_DEPLOYMENT === "1") throw new AuditArchiveError(503, "Local audit archives are not permitted on a hosted deployment.");
    return "hub-local";
  }
  storage.getPrivateObjectDir();
  return "hosted-private";
}
export function auditArchiveDestination(mode: AuditArchiveMode): string {
  return mode === "hub-local" ? "Local Hub · GP_AUDIT_ARCHIVE_DIR or ~/.guardian-posse/audit-evidence/<account-scope>/<archive-id>.json"
    : "Private App Storage · /objects/audit-evidence/<account-scope>/<archive-id>.json; PostgreSQL index gp_audit_evidence_archives";
}
const root = () => path.resolve(process.env.GP_AUDIT_ARCHIVE_DIR || path.join(os.homedir(), ".guardian-posse", "audit-evidence"));
export const archiveHash = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
function validateRef(scope: string, id: string): void {
  if (!/^[a-f0-9]{64}$/.test(scope) || !/^[a-f0-9-]{36}$/.test(id)) throw new AuditArchiveError(400, "Invalid archive reference.");
}
function fileFor(objectPath: string, generation?: string) {
  if (!/^\/objects\/audit-evidence\/[a-f0-9]{64}\/[a-f0-9-]{36}\.json$/.test(objectPath)) throw new Error("Invalid private audit namespace");
  if (generation && !/^\d+$/.test(generation)) throw new Error("Invalid archive generation");
  const full = `${storage.getPrivateObjectDir().replace(/\/+$/, "")}/${objectPath.slice(9)}`.replace(/^\//, "");
  const slash = full.indexOf("/");
  if (slash < 1) throw new Error("Invalid private audit storage configuration");
  return objectStorageClient.bucket(full.slice(0, slash)).file(full.slice(slash + 1), generation ? { generation: Number(generation) } : undefined);
}
export interface AuditFileRef {
  mode: AuditArchiveMode; objectPath: string; generation: string | null;
  ownerScope: string; id: string; bytes: number; sha256: string;
}
function captureLimit(maximum: number) {
  if (!Number.isSafeInteger(maximum) || maximum < 1 || maximum > 64 * 1024 * 1024)
    throw new AuditArchiveError(422, "Invalid private archive capture limit.");
  return maximum;
}
async function archiveMetadata(file: ReturnType<typeof fileFor>) {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([file.getMetadata(), new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new AuditArchiveError(503, "Private archive metadata read timed out.")), 15000);
      timeout.unref();
    })]);
  } finally { if (timeout) clearTimeout(timeout); }
}
async function privateDirectory(directory: string) {
  const stat = await fs.lstat(directory);
  if (!stat.isDirectory() || stat.isSymbolicLink() || stat.uid !== process.getuid?.() || (stat.mode & 0o077) !== 0)
    throw new AuditArchiveError(503, "Archive directory must already be owner-private; no permissions were changed.");
}
export async function readAuditArchiveFile(ref: AuditFileRef, maximumBytes = MAX_AUDIT_ARCHIVE_BYTES): Promise<Buffer> {
  validateRef(ref.ownerScope, ref.id);
  if (ref.mode !== auditArchiveMode()) throw new AuditArchiveError(503, "Archive belongs to a different storage mode; no migration or copying was attempted.");
  if (!Number.isSafeInteger(ref.bytes) || ref.bytes < 1 || ref.bytes > captureLimit(maximumBytes)) throw new AuditArchiveError(422, "Invalid archive size.");
  const expectedPath = `/objects/audit-evidence/${ref.ownerScope}/${ref.id}.json`;
  if (ref.objectPath !== expectedPath) throw new AuditArchiveError(422, "Archive index scope does not match its object path.");
  let bytes: Buffer;
  if (ref.mode === "hub-local") {
    await privateDirectory(root()); await privateDirectory(path.join(root(), ref.ownerScope));
    const handle = await fs.open(path.join(root(), ref.ownerScope, `${ref.id}.json`), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size !== ref.bytes || stat.nlink !== 1 || stat.uid !== process.getuid?.() || (stat.mode & 0o077) !== 0)
        throw new AuditArchiveError(422, "Archive file is not an unchanged owner-private regular file.");
      bytes = Buffer.alloc(ref.bytes); let offset = 0;
      while (offset < bytes.length) {
        const r = await handle.read(bytes, offset, bytes.length - offset, offset);
        if (!r.bytesRead) throw new AuditArchiveError(422, "Archive file is incomplete.");
        offset += r.bytesRead;
      }
    } finally { await handle.close(); }
  } else {
    if (!ref.generation) throw new AuditArchiveError(422, "Archive generation is missing.");
    const file = fileFor(ref.objectPath, ref.generation);
    const [meta] = await archiveMetadata(file);
    if (Number(meta.size) !== ref.bytes || String(meta.generation) !== ref.generation) throw new AuditArchiveError(422, "Archive object metadata changed.");
    const chunks: Buffer[] = []; let total = 0;
    const stream = file.createReadStream();
    const timeout = setTimeout(() => stream.destroy(new AuditArchiveError(503, "Private archive read timed out.")), 30000);
    timeout.unref();
    try {
      for await (const chunk of stream) {
        const b = Buffer.from(chunk); total += b.length;
        if (total > ref.bytes) throw new AuditArchiveError(422, "Archive exceeds recorded size.");
        chunks.push(b);
      }
    } finally { clearTimeout(timeout); stream.destroy(); }
    bytes = Buffer.concat(chunks);
  }
  if (bytes.length !== ref.bytes || archiveHash(bytes) !== ref.sha256) throw new AuditArchiveError(422, "Archive SHA-256 verification failed. No file was released.");
  return bytes;
}
export async function storeAuditArchiveFile(scope: string, id: string, bytes: Buffer, maximumBytes = MAX_AUDIT_ARCHIVE_BYTES): Promise<AuditFileRef> {
  validateRef(scope, id);
  if (!bytes.length || bytes.length > captureLimit(maximumBytes)) throw new AuditArchiveError(413, "Archive exceeds its capture limit. No truncated file was saved.");
  const mode = auditArchiveMode(), objectPath = `/objects/audit-evidence/${scope}/${id}.json`;
  let generation: string | null = null;
  if (mode === "hub-local") {
    const directory = path.join(root(), scope);
    await fs.mkdir(root(), { recursive: true, mode: 0o700 });
    await privateDirectory(root());
    await fs.mkdir(directory, { recursive: true, mode: 0o700 });
    for (const dir of [root(), directory]) await privateDirectory(dir);
    const handle = await fs.open(path.join(directory, `${id}.json`), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
  } else {
    const file = fileFor(objectPath);
    await file.save(bytes, { resumable: false, preconditionOpts: { ifGenerationMatch: 0 },
      metadata: { contentType: "application/json", cacheControl: "private, no-store" } });
    const [meta] = await archiveMetadata(file); generation = String(meta.generation ?? "");
    if (!/^\d+$/.test(generation)) throw new AuditArchiveError(503, "Archive object generation could not be pinned.");
  }
  const ref = { mode, objectPath, generation, ownerScope: scope, id, bytes: bytes.length, sha256: archiveHash(bytes) };
  await readAuditArchiveFile(ref, maximumBytes);
  return ref;
}
