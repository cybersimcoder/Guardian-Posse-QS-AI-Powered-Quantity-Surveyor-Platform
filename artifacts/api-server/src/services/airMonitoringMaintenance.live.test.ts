/**
 * Opt-in real DB/filesystem/cloud qualification, isolated disposable projects.
 * Process restart is measured on this test host, NOT a witnessed Mac Hub reboot.
 */
import { createHash, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "@workspace/db";
import { cleanupInterruptedAirUploads } from "./airMonitoringCleanup.js";
import { ensureAirUploadTable, reserveAirUpload, writeLocalAirUpload, completeAirUploadRecord,
  readRetainedAirUpload, readAirCalculation, localPath, cloudFile } from "./airMonitoringUploads.js";
const enabled = process.env.GP_RUN_AIR_STORAGE_TEST === "1" && process.env.REPLIT_DEPLOYMENT !== "1";
const execute = promisify(execFile);
const bytes = Buffer.from("PK\u0003\u0004GP-disposable-maintenance-fixture");
const sha256 = createHash("sha256").update(bytes).digest("hex");
const input = { filename: "maintenance-qualification.xlsx", bytes: bytes.length, sha256 };
const draft = JSON.stringify({ version: 1, status: "unapproved", sourceSha256: sha256, daily: [], method: "equal-per-sample" });
let projects: number[], directory: string;
async function project() {
  const result = await pool.query<{ id: number }>("INSERT INTO qs_projects(name,owner_email) VALUES ($1,$2) RETURNING id",
    ["Disposable air maintenance qualification", `air-maintenance-${randomUUID()}@example.invalid`]);
  projects.push(result.rows[0]!.id); return result.rows[0]!.id;
}
async function upload(projectId: number, retained = false) {
  const reservation = await reserveAirUpload(projectId, "disposable-storage-qualification", input);
  if (reservation.storageMode === "hub-local") await writeLocalAirUpload(projectId, reservation.id, bytes);
  else {
    const result = await fetch(reservation.uploadUrl, { method: "PUT", body: bytes, headers: { "Content-Type": "application/octet-stream" } });
    expect(result.ok).toBe(true);
  }
  if (retained) await completeAirUploadRecord(projectId, reservation.id, draft);
  return reservation;
}
async function age(id: string) {
  await pool.query("UPDATE qs_air_monitoring_uploads SET created_at=NOW()-INTERVAL '25 hours' WHERE id=$1", [id]);
}
describe.runIf(enabled)("air-monitoring cleanup and fresh-process persistence", () => {
  beforeEach(async () => {
    projects = []; directory = await fs.mkdtemp(path.join(os.tmpdir(), "gp-air-maintenance-"));
    vi.stubEnv("GP_AUTH_MODE", "local"); vi.stubEnv("GP_AIR_MONITORING_DIR", directory);
    await ensureAirUploadTable();
  });
  afterEach(async () => {
    for (const projectId of projects) {
      const rows = await pool.query<{ id: string; staging_path: string | null; storage_mode: string }>("SELECT id,staging_path,storage_mode FROM qs_air_monitoring_uploads WHERE project_id=$1", [projectId]);
      for (const row of rows.rows) if (row.storage_mode === "hosted-private") {
        // Only this test's exact generated objects, including its orphan-final fixture.
        const paths = new Set([row.staging_path, `/objects/air-monitoring/${row.id}`].filter((p): p is string => !!p));
        for (const objectPath of paths) await cloudFile(objectPath).delete({ ignoreNotFound: true });
      }
      await pool.query("DELETE FROM qs_air_monitoring_uploads WHERE project_id=$1", [projectId]);
      await pool.query("DELETE FROM qs_projects WHERE id=$1", [projectId]);
    }
    await fs.rm(directory, { recursive: true, force: true }); vi.unstubAllEnvs();
  });
  afterAll(async () => { if (enabled) await pool.end(); });
  it("defaults to dry-run and cleans only expired pending bytes, preserving reports, active uploads and other projects", async () => {
    const first = await project(), other = await project();
    const abandoned = await upload(first), active = await upload(first), saved = await upload(first, true), foreign = await upload(other);
    await age(abandoned.id); await age(saved.id); await age(foreign.id);
    const preview = await cleanupInterruptedAirUploads({ projectId: first });
    expect(preview.mode).toBe("dry-run"); expect(preview.results).toEqual([{ id: abandoned.id, outcome: "would-clean" }]);
    expect(await fs.readFile(localPath(abandoned.id))).toEqual(bytes);
    const result = await cleanupInterruptedAirUploads({ projectId: first, apply: true });
    expect(result.results).toEqual([{ id: abandoned.id, outcome: "cleaned" }]);
    await expect(fs.stat(localPath(abandoned.id))).rejects.toMatchObject({ code: "ENOENT" });
    expect((await readRetainedAirUpload(first, saved.id)).bytes).toEqual(bytes);
    expect(JSON.parse((await readAirCalculation(first, saved.id)).draftJson)).toEqual(JSON.parse(draft));
    expect(await fs.readFile(localPath(active.id))).toEqual(bytes);
    expect(await fs.readFile(localPath(foreign.id))).toEqual(bytes);
    const tombstone = await pool.query("SELECT state,cleanup_object_identity,cleanup_completed_at FROM qs_air_monitoring_uploads WHERE id=$1", [abandoned.id]);
    expect(tombstone.rows[0]).toMatchObject({ state: "expired-cleaned" }); expect(tombstone.rows[0].cleanup_completed_at).toBeTruthy();
    expect((await cleanupInterruptedAirUploads({ projectId: first, apply: true })).results).toEqual([]);
    await expect(completeAirUploadRecord(first, abandoned.id, draft)).rejects.toMatchObject({ status: 410 });
  }, 60_000);
  it("skips in-flight completion/write locks and rechecks the retained state before deletion", async () => {
    const projectId = await project(), abandoned = await upload(projectId); await age(abandoned.id);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT id FROM qs_air_monitoring_uploads WHERE id=$1 FOR UPDATE", [abandoned.id]);
      expect((await cleanupInterruptedAirUploads({ projectId, apply: true })).results).toEqual([{ id: abandoned.id, outcome: "skipped" }]);
      expect(await fs.readFile(localPath(abandoned.id))).toEqual(bytes);
    } finally { await client.query("ROLLBACK"); client.release(); }
    expect((await cleanupInterruptedAirUploads({ projectId, apply: true })).results[0]?.outcome).toBe("cleaned");
  }, 60_000);
  it("recovers a crash after deletion, but refuses a source changed after its durable cleanup claim", async () => {
    const projectId = await project(), absent = await upload(projectId), changed = await upload(projectId);
    await age(absent.id); await age(changed.id);
    await pool.query("UPDATE qs_air_monitoring_uploads SET state='cleanup-pending',cleanup_object_identity='file:original' WHERE id=ANY($1::text[])", [[absent.id, changed.id]]);
    await fs.unlink(localPath(absent.id));
    const result = await cleanupInterruptedAirUploads({ projectId, apply: true });
    expect(result.results.find(r => r.id === absent.id)?.outcome).toBe("cleaned");
    expect(result.results.find(r => r.id === changed.id)).toMatchObject({ outcome: "failed", code: "staging_changed_after_claim" });
    expect(await fs.readFile(localPath(changed.id))).toEqual(bytes);
  }, 60_000);
  it("refuses symlinks and pending rows with retained metadata, with no target deletion", async () => {
    const projectId = await project(), link = await upload(projectId), protectedRow = await upload(projectId);
    await age(link.id); await age(protectedRow.id);
    const target = path.join(directory, "protected.xlsx"); await fs.writeFile(target, bytes);
    await fs.unlink(localPath(link.id)); await fs.symlink(target, localPath(link.id));
    await pool.query("UPDATE qs_air_monitoring_uploads SET draft=$2::jsonb WHERE id=$1", [protectedRow.id, draft]);
    const result = await cleanupInterruptedAirUploads({ projectId, apply: true });
    expect(result.results.find(r => r.id === link.id)).toMatchObject({ outcome: "failed", code: "unsafe_local_file" });
    expect(result.results.find(r => r.id === protectedRow.id)).toMatchObject({ outcome: "failed", code: "retained_metadata_present" });
    expect(await fs.readFile(target)).toEqual(bytes); expect(await fs.readFile(localPath(protectedRow.id))).toEqual(bytes);
  }, 60_000);
  it("bounds age and batches, and never cleans native rows from a hosted-mode maintenance run", async () => {
    const projectId = await project();
    for (let index = 0; index < 3; index++) await age((await upload(projectId)).id);
    await expect(cleanupInterruptedAirUploads({ projectId, olderThanHours: 1, apply: true })).rejects.toMatchObject({ code: "invalid_cleanup_scope" });
    expect((await cleanupInterruptedAirUploads({ projectId, limit: 2 })).truncated).toBe(true);
    vi.stubEnv("GP_AUTH_MODE", "hosted");
    expect((await cleanupInterruptedAirUploads({ projectId, apply: true })).results).toEqual([]);
  }, 60_000);
  it("deletes exact expired hosted staging only, preserving retained and orphan-final objects", async () => {
    vi.stubEnv("GP_AUTH_MODE", "hosted");
    const projectId = await project(), abandoned = await upload(projectId), saved = await upload(projectId, true);
    await age(abandoned.id); await age(saved.id);
    const orphan = cloudFile(`/objects/air-monitoring/${abandoned.id}`);
    await orphan.save(bytes, { resumable: false, preconditionOpts: { ifGenerationMatch: 0 } });
    const stage = (await pool.query("SELECT staging_path FROM qs_air_monitoring_uploads WHERE id=$1", [abandoned.id])).rows[0].staging_path;
    expect((await cleanupInterruptedAirUploads({ projectId, apply: true })).results).toEqual([{ id: abandoned.id, outcome: "cleaned" }]);
    expect((await cloudFile(stage).exists())[0]).toBe(false);
    expect((await orphan.exists())[0]).toBe(true);
    expect((await readRetainedAirUpload(projectId, saved.id)).bytes).toEqual(bytes);
  }, 90_000);
  it("refuses changed hosted generations and shared references without deleting either source", async () => {
    vi.stubEnv("GP_AUTH_MODE", "hosted");
    const projectId = await project(), changed = await upload(projectId), shared = await upload(projectId), other = await upload(projectId);
    await age(changed.id); await age(shared.id);
    await pool.query("UPDATE qs_air_monitoring_uploads SET state='cleanup-pending',cleanup_object_identity='generation:1' WHERE id=$1", [changed.id]);
    const stage = (await pool.query("SELECT staging_path FROM qs_air_monitoring_uploads WHERE id=$1", [shared.id])).rows[0].staging_path;
    // Restore this fixture's original stage in finally so no test object is orphaned.
    const original = (await pool.query("SELECT staging_path FROM qs_air_monitoring_uploads WHERE id=$1", [other.id])).rows[0].staging_path;
    try {
      await pool.query("UPDATE qs_air_monitoring_uploads SET staging_path=$2 WHERE id=$1", [other.id, stage]);
      const result = await cleanupInterruptedAirUploads({ projectId, apply: true });
      expect(result.results.find(r => r.id === changed.id)).toMatchObject({ outcome: "failed", code: "staging_changed_after_claim" });
      expect(result.results.find(r => r.id === shared.id)).toMatchObject({ outcome: "failed", code: "shared_staging_reference" });
      expect((await cloudFile(stage).exists())[0]).toBe(true);
    } finally { await pool.query("UPDATE qs_air_monitoring_uploads SET staging_path=$2 WHERE id=$1", [other.id, original]); }
  }, 90_000);
  it("reopens real native originals and unapproved calculations in two independent Node processes", async () => {
    const projectId = await project(), saved = await upload(projectId, true), checkpoint = path.join(directory, "baseline.json");
    const script = path.resolve("scripts/check-air-monitoring-restart.ts");
    const first = await execute(process.execPath, ["--import", "tsx", script, "--capture", `--project-id=${projectId}`,
      `--upload-id=${saved.id}`, `--checkpoint=${checkpoint}`], { timeout: 45_000 });
    expect(JSON.parse(first.stdout)).toMatchObject({ status: "baseline-retained", sourceSha256: sha256 });
    expect((await fs.stat(checkpoint)).mode & 0o777).toBe(0o600);
    const second = await execute(process.execPath, ["--import", "tsx", script, "--verify", `--checkpoint=${checkpoint}`], { timeout: 45_000 });
    expect(JSON.parse(second.stdout)).toMatchObject({ status: "readback-verified", differentProcessIdObserved: true,
      checks: { sourceBytesMatch: true, calculationMatches: true, storageRootMatches: true, platformMatches: true },
      managedHubRestartWitnessed: false, operatingSystemRebootWitnessed: false });
    // Never overwrite an operator's earlier baseline.
    await expect(execute(process.execPath, ["--import", "tsx", script, "--capture", `--project-id=${projectId}`,
      `--upload-id=${saved.id}`, `--checkpoint=${checkpoint}`], { timeout: 45_000 })).rejects.toMatchObject({ code: 1 });
    await fs.writeFile(localPath(saved.id), Buffer.from("PK-tampered"));
    await expect(execute(process.execPath, ["--import", "tsx", script, "--verify", `--checkpoint=${checkpoint}`], { timeout: 45_000 })).rejects.toMatchObject({ code: 1 });
  }, 180_000);
});
