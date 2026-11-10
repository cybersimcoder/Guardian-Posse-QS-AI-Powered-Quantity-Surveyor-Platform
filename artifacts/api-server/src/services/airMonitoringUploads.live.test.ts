/**
 * Opt-in development storage qualification. Uses disposable projects and a
 * synthetic storage-only ZIP-header fixture, never a customer workbook.
 * GP_RUN_AIR_STORAGE_TEST=1 enables both real PostgreSQL and App Storage checks.
 */
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "@workspace/db";
import { ObjectStorageService } from "../lib/objectStorage.js";
import { ensureAirUploadTable, reserveAirUpload, writeLocalAirUpload, completeAirUploadRecord,
  readRetainedAirUpload, readAirCalculation, listAirUploadRecords } from "./airMonitoringUploads.js";

const enabled = process.env.GP_RUN_AIR_STORAGE_TEST === "1" && process.env.REPLIT_DEPLOYMENT !== "1";
let projectId: number | undefined, directory: string | undefined;
const bytes = Buffer.from("PK\u0003\u0004GP-disposable-storage-byte-fixture");
const sha256 = createHash("sha256").update(bytes).digest("hex");
const input = { filename: "storage-qualification.xlsx", bytes: bytes.length, sha256 };
const draftJson = JSON.stringify({ version: 1, status: "unapproved", sourceSha256: sha256, daily: [], method: "equal-per-sample" });
describe.runIf(enabled)("real project storage qualification (not calculation or instrument qualification)", () => {
  beforeEach(async () => {
    await ensureAirUploadTable();
    const result = await pool.query<{ id: number }>("INSERT INTO qs_projects(name,owner_email) VALUES ($1,$2) RETURNING id",
      ["Disposable air-monitoring storage qualification", "air-storage-qualification@example.invalid"]);
    projectId = result.rows[0]!.id;
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    if (projectId) {
      const result = await pool.query<{ staging_path: string | null; object_path: string | null }>(
        "SELECT staging_path,object_path FROM qs_air_monitoring_uploads WHERE project_id=$1", [projectId]);
      const storage = new ObjectStorageService();
      for (const row of result.rows) {
        for (const objectPath of [row.staging_path, row.object_path]) {
          if (objectPath) {
            const file = await storage.getObjectEntityFile(objectPath);
            await file.delete({ ignoreNotFound: true });
          }
        }
      }
      await pool.query("DELETE FROM qs_air_monitoring_uploads WHERE project_id=$1", [projectId]);
      await pool.query("DELETE FROM qs_projects WHERE id=$1", [projectId]); projectId = undefined;
    }
    if (directory) { await fs.rm(directory, { recursive: true, force: true }); directory = undefined; }
  });
  afterAll(async () => { if (enabled) await pool.end(); });
  it("retains and reloads native local bytes and the unapproved calculation through real PostgreSQL", async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), "gp-air-storage-qualification-"));
    vi.stubEnv("GP_AUTH_MODE", "local"); vi.stubEnv("GP_AIR_MONITORING_DIR", directory);
    const r = await reserveAirUpload(projectId!, "storage-qualification", input);
    await writeLocalAirUpload(projectId!, r.id, bytes);
    await completeAirUploadRecord(projectId!, r.id, draftJson);
    expect((await listAirUploadRecords(projectId!, 0)).uploads).toHaveLength(1);
    expect((await readRetainedAirUpload(projectId!, r.id)).bytes).toEqual(bytes);
    expect(JSON.parse((await readAirCalculation(projectId!, r.id)).draftJson)).toEqual(JSON.parse(draftJson));
    expect((await completeAirUploadRecord(projectId!, r.id, draftJson)).id).toBe(r.id);
    await expect(pool.query("DELETE FROM qs_projects WHERE id=$1", [projectId]))
      .rejects.toMatchObject({ code: "23503", table: "qs_air_monitoring_uploads" });
  }, 60_000);
  it("uploads directly to real private App Storage then seals and reopens the exact retained source", async () => {
    vi.stubEnv("GP_AUTH_MODE", "hosted");
    const r = await reserveAirUpload(projectId!, "storage-qualification", input);
    const response = await fetch(r.uploadUrl, { method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body: bytes });
    expect(response.ok).toBe(true);
    const saved = await completeAirUploadRecord(projectId!, r.id, draftJson);
    expect(saved.storageMode).toBe("hosted-private");
    expect((await readRetainedAirUpload(projectId!, r.id)).bytes).toEqual(bytes);
    expect((await listAirUploadRecords(projectId!, 0)).uploads[0]?.sha256).toBe(sha256);
  }, 90_000);
});
