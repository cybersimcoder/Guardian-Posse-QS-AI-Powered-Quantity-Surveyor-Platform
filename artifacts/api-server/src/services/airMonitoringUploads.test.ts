import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  rows: [] as any[], query: vi.fn(), cloud: new Map<string, { bytes: Buffer; generation: string }>(),
  cloudWrite: vi.fn(), uploadURL: "https://storage.googleapis.com/test/private/air-monitoring/staging/aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa?signature=redacted",
}));
vi.mock("@workspace/db", () => ({ pool: { query: (...args: unknown[]) => state.query(...args), connect: async () => ({
  query: (...args: unknown[]) => state.query(...args), release: vi.fn(),
}) } }));
vi.mock("../lib/objectStorage.js", () => ({
  ObjectStorageService: class {
    getPrivateObjectDir() { return "/test/private"; }
    async getObjectEntityUploadURL() { return state.uploadURL; }
    normalizeObjectEntityPath() { return "/objects/air-monitoring/staging/aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa"; }
  },
  objectStorageClient: { bucket: (bucket: string) => ({ file: (name: string, options?: { generation: number }) => ({
    async getMetadata() {
      const entry = state.cloud.get(`${bucket}/${name}`);
      if (!entry || (options && String(options.generation) !== entry.generation)) throw new Error("missing generation");
      return [{ generation: entry.generation, size: String(entry.bytes.length) }];
    },
    async *createReadStream() {
      const entry = state.cloud.get(`${bucket}/${name}`);
      if (!entry || (options && String(options.generation) !== entry.generation)) throw new Error("missing generation");
      yield entry.bytes;
    },
    async save(bytes: Buffer, options: unknown) {
      state.cloudWrite(options);
      if (state.cloud.has(`${bucket}/${name}`)) throw { code: 412 };
      state.cloud.set(`${bucket}/${name}`, { bytes: Buffer.from(bytes), generation: "10" });
    },
  }) }) },
}));
import { airStorageMode, reserveAirUpload, writeLocalAirUpload, completeAirUploadRecord,
  readRetainedAirUpload, readAirCalculation, listAirUploadRecords, verifyAirBytes, validateAirDraft, airDraftLabels, AIR_UPLOAD_LIMIT } from "./airMonitoringUploads.js";

const bytes = Buffer.from("PK\u0003\u0004bounded-test-xlsx");
const digest = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const input = () => ({ filename: "0118.xlsx", bytes: bytes.length, sha256: digest(bytes) });
const draft = () => JSON.stringify({ version: 1, status: "unapproved", sourceSha256: digest(bytes), daily: [], method: "equal-per-sample" });
let directory: string;
beforeEach(async () => {
  state.rows = []; state.cloud.clear(); state.cloudWrite.mockReset();
  directory = await fs.mkdtemp(path.join(os.tmpdir(), "gp-air-test-"));
  vi.stubEnv("GP_AIR_MONITORING_DIR", directory);
  vi.stubEnv("GP_AUTH_MODE", "local"); vi.stubEnv("REPLIT_DEPLOYMENT", "0");
  state.query.mockImplementation(async (sql: string, params: any[] = []) => {
    if (/CREATE TABLE|^(BEGIN|COMMIT|ROLLBACK)$/.test(sql.trim())) return { rows: [] };
    if (sql.includes("INSERT INTO")) {
      const [id, project_id, uploaded_by, filename, count, sha256, storage_mode, staging_path] = params;
      state.rows.push({ id, project_id, uploaded_by, filename, bytes: count, sha256, storage_mode, staging_path,
        state: "pending", created_at: new Date(), draft: null, object_path: null, object_generation: null });
      return { rows: [] };
    }
    if (/^\s*UPDATE/.test(sql)) {
      const row = state.rows.find(r => r.project_id === params[0] && r.id === params[1]);
      Object.assign(row, { state: "retained", object_path: params[2], object_generation: params[3], draft: JSON.parse(params[4]) });
      return { rows: [row] };
    }
    if (sql.includes("draft=$3")) {
      const row = state.rows.find(r => r.project_id === params[0] && r.id === params[1]);
      return { rows: [{ same: JSON.stringify(row.draft) === JSON.stringify(JSON.parse(params[2])) }] };
    }
    if (sql.includes("state='retained'")) return { rows: state.rows.filter(r => r.project_id === params[0] && r.state === "retained").slice(params[1], params[1] + 51) };
    if (sql.includes("SELECT *")) return { rows: state.rows.filter(r => r.project_id === params[0] && r.id === params[1]) };
    throw new Error(`Unhandled test SQL: ${sql}`);
  });
});
afterEach(async () => { vi.unstubAllEnvs(); await fs.rm(directory, { recursive: true, force: true }); });

describe("private project iCAM upload retention", () => {
  it("retains and reads an individual 25 MB source while rejecting a reservation above 50 MB", async () => {
    const big = Buffer.alloc(25_000_000); big.write("PK");
    const sha256 = digest(big);
    const reservation = await reserveAirUpload(4, "operator", { filename: "large.xlsx", bytes: big.length, sha256 });
    await writeLocalAirUpload(4, reservation.id, big);
    await completeAirUploadRecord(4, reservation.id, JSON.stringify({ ...JSON.parse(draft()), sourceSha256: sha256 }));
    const retained = await readRetainedAirUpload(4, reservation.id);
    expect(retained.bytes.length).toBe(big.length);
    expect(digest(retained.bytes)).toBe(sha256);
    await expect(reserveAirUpload(4, "operator", { ...input(), bytes: AIR_UPLOAD_LIMIT + 1 })).rejects.toMatchObject({ status: 400 });
  });

  it("keeps thirteen monitor downloads separately in one project and preserves assignment labels", async () => {
    for (let n = 1; n <= 13; n++) {
      const r = await reserveAirUpload(4, "operator", { ...input(), filename: `monitor-${n}.xlsx` });
      await writeLocalAirUpload(4, r.id, bytes);
      await completeAirUploadRecord(4, r.id, JSON.stringify({ ...JSON.parse(draft()), rawContext: {
        serial: String(100 + n), assignment: { monitorId: `ICAM-${String(n).padStart(2, "0")}`,
          building: n <= 6 ? "Building A" : "Building B", location: `Location ${n}`, startDate: "2026-11-01", endDate: "2026-11-07" },
      } }));
    }
    const list = await listAirUploadRecords(4, 0);
    expect(list.uploads).toHaveLength(13);
    expect(new Set(list.uploads.map(r => r.id)).size).toBe(13);
    expect(list.uploads[0]).toMatchObject({ monitorId: "ICAM-01", building: "Building A", instrumentSerial: "101" });
    expect(list.uploads[12]).toMatchObject({ monitorId: "ICAM-13", building: "Building B" });
    expect((await listAirUploadRecords(9, 0)).uploads).toHaveLength(0);
    expect(airDraftLabels(null)).toEqual({});
    expect(airDraftLabels({ rawContext: { serial: { forged: true }, assignment: { monitorId: ["ICAM-01"] } } })).toEqual({});
  });

  it("retains exact local source bytes and calculation after reload without making an approval claim", async () => {
    const r = await reserveAirUpload(4, "local-operator", input());
    expect(r.storageMode).toBe("hub-local");
    expect((await listAirUploadRecords(4, 0)).uploads).toEqual([]);
    await writeLocalAirUpload(4, r.id, bytes);
    const saved = await completeAirUploadRecord(4, r.id, draft());
    expect(saved.status).toBe("retained-draft");
    expect((await listAirUploadRecords(4, 0)).uploads[0]?.sha256).toBe(digest(bytes));
    expect((await readRetainedAirUpload(4, r.id)).bytes).toEqual(bytes);
    expect(JSON.parse((await readAirCalculation(4, r.id)).draftJson).status).toBe("unapproved");
    expect((await fs.stat(path.join(directory, `${r.id}.xlsx`))).mode & 0o777).toBe(0o600);
  });
  it("allows exact-byte transfer and completion retries, but never rewrites a retained draft", async () => {
    const r = await reserveAirUpload(4, "operator", input());
    await writeLocalAirUpload(4, r.id, bytes); await writeLocalAirUpload(4, r.id, bytes);
    await completeAirUploadRecord(4, r.id, draft());
    expect((await completeAirUploadRecord(4, r.id, draft())).id).toBe(r.id);
    await expect(completeAirUploadRecord(4, r.id, JSON.stringify({ ...JSON.parse(draft()), method: "different" }))).rejects.toMatchObject({ status: 409 });
  });
  it("rejects cross-project access for sources, snapshots, upload writes and completion", async () => {
    const r = await reserveAirUpload(4, "operator", input());
    await expect(writeLocalAirUpload(9, r.id, bytes)).rejects.toMatchObject({ status: 404 });
    await expect(completeAirUploadRecord(9, r.id, draft())).rejects.toMatchObject({ status: 404 });
    await expect(readRetainedAirUpload(9, r.id)).rejects.toMatchObject({ status: 404 });
    await expect(readAirCalculation(9, r.id)).rejects.toMatchObject({ status: 404 });
  });
  it("fails incomplete uploads and tampered source readback without substituting data", async () => {
    const r = await reserveAirUpload(4, "operator", input());
    await expect(completeAirUploadRecord(4, r.id, draft())).rejects.toThrow();
    await expect(writeLocalAirUpload(4, r.id, Buffer.from("PK-different"))).rejects.toMatchObject({ status: 422 });
    await writeLocalAirUpload(4, r.id, bytes); await completeAirUploadRecord(4, r.id, draft());
    const changed = Buffer.from(bytes); changed[5] ^= 1;
    await fs.writeFile(path.join(directory, `${r.id}.xlsx`), changed);
    await expect(readRetainedAirUpload(4, r.id)).rejects.toMatchObject({ status: 422 });
  });
  it("rejects symlink source files and expired upload reservations", async () => {
    const r = await reserveAirUpload(4, "operator", input());
    const target = path.join(directory, "target.xlsx"); await fs.writeFile(target, bytes);
    await fs.symlink(target, path.join(directory, `${r.id}.xlsx`));
    await expect(writeLocalAirUpload(4, r.id, bytes)).rejects.toThrow();
    state.rows[0].created_at = new Date(Date.now() - 3_600_001);
    await expect(completeAirUploadRecord(4, r.id, draft())).rejects.toMatchObject({ status: 410 });
  });
  it("requires a source-bound unapproved draft and blocks raw payload top-level fields", () => {
    for (const value of ["null", "{}", "[]", '{"status":"approved"}', JSON.stringify({ ...JSON.parse(draft()), sourceSha256: "0".repeat(64) }),
      JSON.stringify({ ...JSON.parse(draft()), samples: [] })]) {
      expect(() => validateAirDraft(value, digest(bytes))).toThrow();
    }
    expect(() => verifyAirBytes(Buffer.from("not-zip"), { bytes: 7, sha256: digest(Buffer.from("not-zip")) })).toThrow();
  });
  it("never permits a local-filesystem fallback in hosted production", () => {
    vi.stubEnv("REPLIT_DEPLOYMENT", "1");
    expect(() => airStorageMode()).toThrow(/not permitted/);
  });
  it("seals hosted staging bytes in a separate create-only private object before confirming retention", async () => {
    vi.stubEnv("GP_AUTH_MODE", "hosted");
    const r = await reserveAirUpload(4, "operator", input());
    expect(r.storageMode).toBe("hosted-private"); expect(r.uploadUrl).toContain("staging");
    await expect(writeLocalAirUpload(4, r.id, bytes)).rejects.toMatchObject({ status: 409 });
    state.cloud.set("test/private/air-monitoring/staging/aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", { bytes, generation: "1" });
    await completeAirUploadRecord(4, r.id, draft());
    expect(state.cloudWrite).toHaveBeenCalledWith(expect.objectContaining({ preconditionOpts: { ifGenerationMatch: 0 } }));
    // Reusing the staging PUT cannot change the sealed original.
    state.cloud.set("test/private/air-monitoring/staging/aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", { bytes: Buffer.from("tampered"), generation: "2" });
    expect((await readRetainedAirUpload(4, r.id)).bytes).toEqual(bytes);
    expect(state.rows[0].object_generation).toBe("10");
  });
  it("does not confirm retention when hosted staging bytes fail verification", async () => {
    vi.stubEnv("GP_AUTH_MODE", "hosted");
    const r = await reserveAirUpload(4, "operator", input());
    const bad = Buffer.from(bytes); bad[5] ^= 1;
    state.cloud.set("test/private/air-monitoring/staging/aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", { bytes: bad, generation: "1" });
    await expect(completeAirUploadRecord(4, r.id, draft())).rejects.toMatchObject({ status: 422 });
    expect(state.rows[0].state).toBe("pending"); expect(state.cloudWrite).not.toHaveBeenCalled();
  });
});
