import { mkdir, writeFile, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { stateSchema, ensure, type State } from "./model.js";
import { sha256 } from "../authority.js";
import type { DocumentStore } from "./store.js";
import type { DocumentObjects } from "./storage.js";

export type BackupBinding = { deploymentId: string; workspace: string; ownerSubject: string };
export async function backupDocuments(store: DocumentStore, objects: DocumentObjects, directory: string, binding: BackupBinding) {
  ensure(path.isAbsolute(directory), 400, "absolute_backup_directory_required");
  // New directory only; operators must supply a private, encrypted backup volume.
  await mkdir(directory, { mode: 0o700 });
  const state = await store.transaction(s => structuredClone(s));
  const retained: string[] = [];
  for (const d of state.documents) {
    ensure(d.objectKey === `wl-documents/${binding.deploymentId}/${d.id}`, 409, "backup_object_binding_invalid");
    if (!d.generation || d.status === "deleted" || d.status === "deletion_pending") continue;
    const object = await objects.read(d.objectKey, d.generation);
    // Quarantined originals may intentionally mismatch their claimed hash.
    if (d.status === "available") ensure(sha256(object.bytes) === d.sha256 && object.bytes.length === d.size,
      409, "backup_document_integrity_failed");
    await writeFile(path.join(directory, `${d.id}.bytes`), object.bytes, { mode: 0o600, flag: "wx" });
    retained.push(d.id);
  }
  const metadata = JSON.stringify({ format: "gp.wl-documents.backup.v1", binding, state, retained });
  await writeFile(path.join(directory, "metadata.json"), metadata, { mode: 0o600, flag: "wx" });
  // Written last; absence means incomplete. This is a checksum, NOT a signature.
  await writeFile(path.join(directory, "COMPLETE.sha256"), sha256(metadata), { mode: 0o600, flag: "wx" });
}
export async function restoreDocuments(objects: DocumentObjects, directory: string, binding: BackupBinding): Promise<State> {
  ensure(path.isAbsolute(directory) && objects.restore, 400, "restore_configuration_required");
  const info = await stat(directory);
  ensure(info.isDirectory() && !(info.mode & 0o077), 403, "backup_directory_not_private");
  const metadata = await readFile(path.join(directory, "metadata.json"), "utf8");
  ensure(metadata.length <= 5 * 1024 * 1024 &&
    sha256(metadata) === (await readFile(path.join(directory, "COMPLETE.sha256"), "utf8")).trim(),
  409, "backup_metadata_integrity_failed");
  const manifest = JSON.parse(metadata);
  ensure(manifest.format === "gp.wl-documents.backup.v1" &&
    JSON.stringify(manifest.binding) === JSON.stringify(binding), 409, "backup_deployment_binding_mismatch");
  const state = stateSchema.parse(manifest.state);
  ensure(state.members.some(m => m.subject === binding.ownerSubject && m.role === "owner" && m.status === "active"),
    403, "backup_owner_binding_mismatch");
  for (const d of state.documents) {
    ensure(d.objectKey === `wl-documents/${binding.deploymentId}/${d.id}`, 409, "restore_object_binding_invalid");
    if (!manifest.retained.includes(d.id)) {
      ensure(d.status !== "available" && d.status !== "quarantined", 409, "backup_required_object_missing");
      continue;
    }
    const bytes = await readFile(path.join(directory, `${d.id}.bytes`));
    ensure(bytes.length > 0 && bytes.length <= 10485760, 409, "backup_object_size_invalid");
    if (d.status === "available") ensure(sha256(bytes) === d.sha256 && bytes.length === d.size,
      409, "backup_object_integrity_failed");
    // A new bucket assigns different generation numbers; bind to verified bytes,
    // never copy stale generation metadata and call the restore complete.
    d.generation = await objects.restore(d.objectKey, bytes);
  }
  return state;
}
