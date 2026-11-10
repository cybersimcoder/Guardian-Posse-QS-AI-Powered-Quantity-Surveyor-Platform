import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ rows: [] as any[], query: vi.fn(), locked: false, shared: false }));
vi.mock("@workspace/db", () => ({ pool: {
  query: (...args: unknown[]) => state.query(...args),
  connect: async () => ({ query: (...args: unknown[]) => state.query(...args), release() {} }),
} }));
vi.mock("../lib/objectStorage.js", () => ({
  ObjectStorageService: class { getPrivateObjectDir() { return "/test/private"; } },
  objectStorageClient: { bucket() { throw new Error("Native cleanup must not touch hosted storage."); } },
}));
import { cleanupInterruptedAirUploads } from "./airMonitoringCleanup.js";
let directory: string;
const id = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", savedId = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
function row(uploadId = id) {
  return { id: uploadId, project_id: 4, storage_mode: "hub-local", state: "pending", staging_path: null,
    object_path: null, object_generation: null, draft: null, cleanup_object_identity: null, created_at: Date.now() - 25 * 3600_000 };
}
beforeEach(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), "gp-air-cleanup-unit-"));
  vi.stubEnv("GP_AUTH_MODE", "local"); vi.stubEnv("REPLIT_DEPLOYMENT", "0"); vi.stubEnv("GP_AIR_MONITORING_DIR", directory);
  state.rows = [row()]; state.locked = false; state.shared = false; state.query.mockReset();
  await fs.writeFile(path.join(directory, `${id}.xlsx`), "partial-pending-fixture");
  state.query.mockImplementation(async (sql: string, args: any[] = []) => {
    if (/CREATE TABLE|^(BEGIN|COMMIT|ROLLBACK)$/.test(sql.trim())) return { rows: [] };
    if (sql.startsWith("SELECT id FROM")) return { rows: state.shared ? [{ id: "shared" }] : [] };
    if (sql.includes("SELECT *")) {
      if (state.locked && sql.includes("FOR UPDATE")) return { rows: [] };
      if (sql.includes("state='cleanup-pending'")) return { rows: state.rows.filter(r => r.project_id === args[0] && r.id === args[1] && r.storage_mode === args[2] && r.state === "cleanup-pending") };
      return { rows: state.rows.filter(r => r.project_id === args[0] && r.storage_mode === args[1] &&
        ["pending", "cleanup-pending"].includes(r.state) && r.created_at < Date.now() - args[2] * 3600_000 &&
        (!sql.includes("AND id=$4") || r.id === args[3])).slice(0, sql.includes("LIMIT $4") ? args[3] : undefined) };
    }
    if (sql.includes("UPDATE")) {
      const target = state.rows.find(r => r.project_id === args[0] && r.id === args[1]);
      if (sql.includes("SET state='cleanup-pending'")) Object.assign(target, { state: "cleanup-pending", cleanup_object_identity: args[2] });
      else if (sql.includes("SET state='expired-cleaned'")) Object.assign(target, { state: "expired-cleaned", cleanup_error_code: null });
      else Object.assign(target, { cleanup_error_code: args[2] });
      return { rows: [] };
    }
    throw new Error("Unexpected maintenance query");
  });
});
afterEach(async () => { vi.restoreAllMocks(); vi.unstubAllEnvs(); await fs.rm(directory, { recursive: true, force: true }); });
describe("safe interrupted-upload maintenance", () => {
  it("defaults to metadata-only dry-run, leaves bytes untouched and writes no cleanup state", async () => {
    expect((await cleanupInterruptedAirUploads({ projectId: 4 })).results).toEqual([{ id, outcome: "would-clean" }]);
    expect((await fs.stat(path.join(directory, `${id}.xlsx`))).isFile()).toBe(true);
    expect(state.rows[0].state).toBe("pending");
    expect(state.query.mock.calls.some(([sql]) => /^\s*UPDATE/.test(sql))).toBe(false);
  });
  it("records a durable intent before deleting only eligible pending bytes", async () => {
    state.rows.push({ ...row(savedId), state: "retained" });
    await fs.writeFile(path.join(directory, `${savedId}.xlsx`), "retained");
    const result = await cleanupInterruptedAirUploads({ projectId: 4, apply: true });
    expect(result.results).toEqual([{ id, outcome: "cleaned" }]);
    expect(state.rows[0].state).toBe("expired-cleaned"); expect(state.rows[1].state).toBe("retained");
    expect(await fs.readFile(path.join(directory, `${savedId}.xlsx`), "utf8")).toBe("retained");
    const sql = state.query.mock.calls.map(([value]) => value as string);
    const claim = sql.findIndex(s => s.includes("SET state='cleanup-pending'"));
    const done = sql.findIndex(s => s.includes("SET state='expired-cleaned'"));
    expect(sql.slice(claim + 1, done)).toContain("COMMIT");
  });
  it("retains a retryable tombstone after I/O failure and succeeds on an exact-identity retry", async () => {
    vi.spyOn(fs, "unlink").mockRejectedValueOnce(new Error("temporary I/O failure"));
    expect((await cleanupInterruptedAirUploads({ projectId: 4, apply: true })).results[0]).toMatchObject({ outcome: "failed" });
    expect(state.rows[0].state).toBe("cleanup-pending"); expect(state.rows[0].cleanup_object_identity).toMatch(/^file:/);
    expect((await cleanupInterruptedAirUploads({ projectId: 4, apply: true })).results[0]?.outcome).toBe("cleaned");
  });
  it("skips a completion/write-held lock instead of racing a retained file", async () => {
    state.locked = true;
    expect((await cleanupInterruptedAirUploads({ projectId: 4, apply: true })).results).toEqual([{ id, outcome: "skipped" }]);
    expect(state.rows[0].state).toBe("pending");
    expect((await fs.stat(path.join(directory, `${id}.xlsx`))).isFile()).toBe(true);
  });
  it("protects suspicious retained metadata, symbolic links and their targets", async () => {
    state.rows[0].draft = { source: "possibly-retained" };
    expect((await cleanupInterruptedAirUploads({ projectId: 4, apply: true })).results[0]).toMatchObject({ outcome: "failed", code: "retained_metadata_present" });
    state.rows[0].draft = null;
    const target = path.join(directory, "target.xlsx"); await fs.writeFile(target, "never-delete");
    await fs.unlink(path.join(directory, `${id}.xlsx`)); await fs.symlink(target, path.join(directory, `${id}.xlsx`));
    expect((await cleanupInterruptedAirUploads({ projectId: 4, apply: true })).results[0]).toMatchObject({ outcome: "failed", code: "unsafe_local_file" });
    expect(await fs.readFile(target, "utf8")).toBe("never-delete");
  });
  it("refuses changed identities, treats an already missing file as a recoverable deletion, and never follows a final path", async () => {
    state.rows[0].state = "cleanup-pending"; state.rows[0].cleanup_object_identity = "file:old";
    expect((await cleanupInterruptedAirUploads({ projectId: 4, apply: true })).results[0]).toMatchObject({ outcome: "failed", code: "staging_changed_after_claim" });
    await fs.unlink(path.join(directory, `${id}.xlsx`));
    expect((await cleanupInterruptedAirUploads({ projectId: 4, apply: true })).results[0]?.outcome).toBe("cleaned");
    state.rows = [{ ...row(), storage_mode: "hosted-private", staging_path: `/objects/air-monitoring/${id}` }];
    vi.stubEnv("GP_AUTH_MODE", "hosted");
    expect((await cleanupInterruptedAirUploads({ projectId: 4, apply: true })).results[0]).toMatchObject({ outcome: "failed", code: "invalid_staging_namespace" });
  });
  it("rejects an unsafe age, missing project or excessive batch before mutation", async () => {
    for (const opt of [{ projectId: 0 }, { projectId: 4, olderThanHours: 1 }, { projectId: 4, limit: 101 }])
      await expect(cleanupInterruptedAirUploads({ ...opt, apply: true })).rejects.toMatchObject({ code: "invalid_cleanup_scope" });
    expect(state.query).not.toHaveBeenCalled();
  });
});
