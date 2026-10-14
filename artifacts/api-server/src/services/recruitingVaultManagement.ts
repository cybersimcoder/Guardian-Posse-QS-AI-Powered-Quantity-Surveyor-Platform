import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { ensureCareerTables } from "./recruitingCareer.js";
import { ObjectStorageService } from "../lib/objectStorage.js";

export class VaultManagementError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export type VaultSource = "scout" | "primary" | "application";
export function vaultIdentity(source: unknown, id: unknown): { source:VaultSource; id:string } {
  if (typeof source!=="string" || typeof id!=="string" || !["scout","primary","application"].includes(source)) throw new VaultManagementError(400,"Invalid resume source.");
  if (source === "primary" ? id !== "me" : !/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) {
    throw new VaultManagementError(400,"Invalid resume ID.");
  }
  return {source:source as VaultSource,id};
}
async function ownedSource(tx: any, owner: string, source: VaultSource, id: string, lock=false) {
  const suffix = lock ? sql`FOR UPDATE` : sql``;
  const result = source === "scout"
    ? await tx.execute(sql`SELECT filename,object_path FROM recruiting_resumes WHERE owner_key=${owner} AND id=${Number(id)} ${suffix}`)
    : source === "primary"
      ? await tx.execute(sql`SELECT filename FROM recruiting_user_resumes WHERE owner_key=${owner} ${suffix}`)
      : await tx.execute(sql`SELECT resume_filename AS filename FROM recruiting_job_applications
          WHERE owner_key=${owner} AND id=${Number(id)} ${suffix}`);
  return result.rows[0];
}
export async function vaultAnnotations(owner: string, keys:string[]) {
  await ensureCareerTables();
  if (!keys.length) return [];
  return (await db.execute(sql`SELECT * FROM recruiting_vault_metadata WHERE owner_key=${owner}
    AND source||':'||source_id IN (SELECT jsonb_array_elements_text(${JSON.stringify(keys)}::jsonb))`)).rows;
}
export function vaultDocumentVisible(owner:string,source:VaultSource,idColumn:any) {
  return sql`NOT EXISTS (SELECT 1 FROM recruiting_vault_metadata vm WHERE vm.owner_key=${owner}
    AND vm.source=${source} AND vm.source_id=${idColumn}::text AND vm.deleted_at IS NOT NULL)`;
}
export function applyVaultAnnotation(record: any, annotations: any[]): any | null {
  const saved = annotations.find(a => a.source === record.source && a.source_id === String(record.id));
  if (saved?.deleted_at) return null;
  return {...record, filename:saved?.filename ?? record.filename, vaultNotes:saved?.notes ?? ""};
}
export function vaultAnnotationMatch(owner:string, source:VaultSource, idColumn:any, pattern:string) {
  return sql`EXISTS (SELECT 1 FROM recruiting_vault_metadata vm WHERE vm.owner_key=${owner}
    AND vm.source=${source} AND vm.source_id=${idColumn}::text AND vm.deleted_at IS NULL
    AND (vm.filename ILIKE ${pattern} OR vm.notes ILIKE ${pattern}))`;
}
export async function getVaultMetadata(owner: string, source:VaultSource, id:string) {
  await ensureCareerTables();
  const row = await ownedSource(db,owner,source,id);
  const meta:any = (await db.execute(sql`SELECT * FROM recruiting_vault_metadata
    WHERE owner_key=${owner} AND source=${source} AND source_id=${id}`)).rows[0];
  if (!row || meta?.deleted_at) throw new VaultManagementError(404,"Resume not found in your Vault.");
  return { filename:meta?.filename ?? row.filename ?? "Resume", notes:meta?.notes ?? "" };
}
export async function updateVaultMetadata(owner:string, source:VaultSource,id:string,input:{filename?:string;notes?:string}) {
  await ensureCareerTables();
  return db.transaction(async tx => {
    const row=await ownedSource(tx,owner,source,id,true);
    const meta:any=(await tx.execute(sql`SELECT * FROM recruiting_vault_metadata WHERE
      owner_key=${owner} AND source=${source} AND source_id=${id} FOR UPDATE`)).rows[0];
    if (!row || meta?.deleted_at) throw new VaultManagementError(404,"Resume not found in your Vault.");
    const filename=input.filename === undefined ? meta?.filename ?? row.filename ?? "Resume" : input.filename.trim();
    const notes=input.notes === undefined ? meta?.notes ?? "" : input.notes;
    await tx.execute(sql`INSERT INTO recruiting_vault_metadata(owner_key,source,source_id,filename,notes)
      VALUES (${owner},${source},${id},${filename},${notes})
      ON CONFLICT(owner_key,source,source_id) DO UPDATE SET filename=EXCLUDED.filename,notes=EXCLUDED.notes,updated_at=NOW()`);
    return {filename,notes};
  });
}
type ObjectRemover = (path:string)=>Promise<void>;
const removeOriginal:ObjectRemover = path => new ObjectStorageService().deleteCandidateResumeObject(path);
// Retry previously authorized deletions only. A failed cloud request does not
// restore an erased document or pretend its original bytes have been removed.
export async function cleanVaultOriginals(owner:string, remove:ObjectRemover=removeOriginal) {
  await ensureCareerTables();
  const pending=(await db.execute(sql`SELECT object_path FROM recruiting_resume_object_cleanup
    WHERE owner_key=${owner} ORDER BY created_at LIMIT 3`)).rows;
  for (const row of pending) {
    try {
      await remove(String(row.object_path));
      await db.execute(sql`DELETE FROM recruiting_resume_object_cleanup WHERE owner_key=${owner} AND object_path=${row.object_path}`);
    } catch { /* The durable pending receipt remains explicit and retryable. */ }
  }
}
export async function deleteVaultDocument(owner:string,source:VaultSource,id:string,remove:ObjectRemover=removeOriginal) {
  await ensureCareerTables();
  await db.transaction(async tx => {
    if (source === "primary") await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`recruiting-personal:${owner}`},0))`);
    const row=await ownedSource(tx,owner,source,id,true);
    const prior:any=(await tx.execute(sql`SELECT * FROM recruiting_vault_metadata WHERE
      owner_key=${owner} AND source=${source} AND source_id=${id} FOR UPDATE`)).rows[0];
    if (!row && prior?.deleted_at) return;
    if (!row) throw new VaultManagementError(404,"Resume not found in your Vault.");
    const paths:string[]=[];
    if (source === "scout") {
      if (row.object_path) paths.push(row.object_path);
      await tx.execute(sql`DELETE FROM recruiting_resumes WHERE owner_key=${owner} AND id=${Number(id)}`);
    } else if (source === "primary") {
      const versions=await tx.execute(sql`DELETE FROM recruiting_personal_resume_versions
        WHERE owner_key=${owner} AND is_primary=TRUE RETURNING object_path`);
      paths.push(...versions.rows.flatMap((v:any)=>v.object_path ? [v.object_path] : []));
      await tx.execute(sql`DELETE FROM recruiting_user_resumes WHERE owner_key=${owner}`);
    } else {
      // Keep the application itself, including its historical submission name.
      await tx.execute(sql`UPDATE recruiting_job_applications SET resume_snapshot=NULL
        WHERE owner_key=${owner} AND id=${Number(id)}`);
    }
    for (const path of paths) await tx.execute(sql`INSERT INTO recruiting_resume_object_cleanup(owner_key,object_path)
      VALUES (${owner},${path}) ON CONFLICT(object_path) DO NOTHING`);
    await tx.execute(sql`INSERT INTO recruiting_vault_metadata(owner_key,source,source_id,deleted_at)
      VALUES (${owner},${source},${id},NOW()) ON CONFLICT(owner_key,source,source_id)
      DO UPDATE SET notes='',filename=NULL,deleted_at=NOW(),updated_at=NOW()`);
  });
  await cleanVaultOriginals(owner,remove);
  const pending=await db.execute(sql`SELECT 1 FROM recruiting_resume_object_cleanup WHERE owner_key=${owner} LIMIT 1`);
  return {removed:true,historyPreserved:true,fileCleanupPending:pending.rows.length > 0};
}
