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
export function auditArchiveMode(): AuditArchiveMode {
  if (process.env.GP_AUTH_MODE?.trim() === "local") {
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
export async function readAuditArchiveFile(ref: AuditFileRef): Promise<Buffer> {
  validateRef(ref.ownerScope, ref.id);
  if (ref.mode !== auditArchiveMode()) throw new AuditArchiveError(503, "Archive belongs to a different storage mode; no migration or copying was attempted.");
  if (!Number.isSafeInteger(ref.bytes) || ref.bytes < 1 || ref.bytes > MAX_AUDIT_ARCHIVE_BYTES) throw new AuditArchiveError(422, "Invalid archive size.");
  const expectedPath = `/objects/audit-evidence/${ref.ownerScope}/${ref.id}.json`;
  if (ref.objectPath !== expectedPath) throw new AuditArchiveError(422, "Archive index scope does not match its object path.");
  let bytes: Buffer;
  if (ref.mode === "hub-local") {
    const handle = await fs.open(path.join(root(), ref.ownerScope, `${ref.id}.json`), constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size !== ref.bytes) throw new AuditArchiveError(422, "Archive file size changed.");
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
    const [meta] = await file.getMetadata();
    if (Number(meta.size) !== ref.bytes || String(meta.generation) !== ref.generation) throw new AuditArchiveError(422, "Archive object metadata changed.");
    const chunks: Buffer[] = []; let total = 0;
    for await (const chunk of file.createReadStream()) {
      const b = Buffer.from(chunk); total += b.length;
      if (total > ref.bytes) throw new AuditArchiveError(422, "Archive exceeds recorded size.");
      chunks.push(b);
    }
    bytes = Buffer.concat(chunks);
  }
  if (bytes.length !== ref.bytes || archiveHash(bytes) !== ref.sha256) throw new AuditArchiveError(422, "Archive SHA-256 verification failed. No file was released.");
  return bytes;
}
export async function storeAuditArchiveFile(scope: string, id: string, bytes: Buffer): Promise<AuditFileRef> {
  validateRef(scope, id);
  if (!bytes.length || bytes.length > MAX_AUDIT_ARCHIVE_BYTES) throw new AuditArchiveError(413, "Archive exceeds the 8 MB capture limit. No truncated file was saved.");
  const mode = auditArchiveMode(), objectPath = `/objects/audit-evidence/${scope}/${id}.json`;
  let generation: string | null = null;
  if (mode === "hub-local") {
    const directory = path.join(root(), scope);
    await fs.mkdir(directory, { recursive: true, mode: 0o700 });
    for (const dir of [root(), directory]) {
      const stat = await fs.lstat(dir);
      if (!stat.isDirectory() || stat.isSymbolicLink()) throw new AuditArchiveError(503, "Audit archive directory is not a regular directory.");
    }
    const handle = await fs.open(path.join(directory, `${id}.json`), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
  } else {
    const file = fileFor(objectPath);
    await file.save(bytes, { resumable: false, preconditionOpts: { ifGenerationMatch: 0 },
      metadata: { contentType: "application/json", cacheControl: "private, no-store" } });
    const [meta] = await file.getMetadata(); generation = String(meta.generation ?? "");
    if (!/^\d+$/.test(generation)) throw new AuditArchiveError(503, "Archive object generation could not be pinned.");
  }
  const ref = { mode, objectPath, generation, ownerScope: scope, id, bytes: bytes.length, sha256: archiveHash(bytes) };
  await readAuditArchiveFile(ref);
  return ref;
}
