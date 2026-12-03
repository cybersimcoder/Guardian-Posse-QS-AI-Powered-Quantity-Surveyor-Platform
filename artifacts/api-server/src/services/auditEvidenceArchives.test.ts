import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  rows: [] as any[], query: vi.fn(), append: vi.fn(), cloud: new Map<string, { bytes: Buffer; generation: string }>(),
  save: vi.fn(), privateMissing: false, auditUnavailable: false, insertFails: false, receiptOwners: ["owner@example.test", "other@example.test"],
}));
vi.mock("@workspace/db", () => ({ pool: { query: (...args: unknown[]) => state.query(...args) } }));
vi.mock("../lib/audit-chain.js", () => ({ appendChainedAudit: (...args: unknown[]) => state.append(...args) }));
vi.mock("../lib/objectStorage.js", () => ({
  ObjectStorageService: class { getPrivateObjectDir() { if (state.privateMissing) throw new Error("missing private storage"); return "/test/private"; } },
  objectStorageClient: { bucket: (bucket: string) => ({ file: (name: string, options?: { generation: number }) => ({
    async save(bytes: Buffer, options: unknown) {
      state.save(options);
      if (state.cloud.has(`${bucket}/${name}`)) throw { code: 412 };
      state.cloud.set(`${bucket}/${name}`, { bytes: Buffer.from(bytes), generation: "18" });
    },
    async getMetadata() {
      const entry = state.cloud.get(`${bucket}/${name}`);
      if (!entry || (options && String(options.generation) !== entry.generation)) throw new Error("missing generation");
      return [{ size: String(entry.bytes.length), generation: entry.generation }];
    },
    createReadStream() {
      const iterator = (async function* () {
        const entry = state.cloud.get(`${bucket}/${name}`);
        if (!entry || (options && String(options.generation) !== entry.generation)) throw new Error("missing generation");
        yield entry.bytes;
      })();
      return Object.assign(iterator, { destroy() {} });
    },
  }) }) },
}));
import { auditEvidenceOverview, listAuditArchives, createAuditArchive, readOwnedAuditArchive } from "./auditEvidenceArchives.js";
import { auditOwnerScope, captureAuditSources } from "./auditEvidenceSources.js";
import { auditArchiveMode, readAuditArchiveFile, storeAuditArchiveFile } from "./auditEvidenceFileStore.js";

const owner = "owner@example.test";
let directory: string;
beforeEach(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), "gp-audit-vault-"));
  vi.stubEnv("GP_AUTH_MODE", "local"); vi.stubEnv("GP_AUDIT_ARCHIVE_DIR", directory); vi.stubEnv("REPLIT_DEPLOYMENT", "0");
  state.rows = []; state.cloud.clear(); state.save.mockClear(); state.privateMissing = false;
  state.auditUnavailable = false; state.insertFails = false; state.append.mockReset().mockResolvedValue(42);
  state.query.mockReset().mockImplementation(async (sql: string, args: any[] = []) => {
    if (sql.includes("CREATE TABLE")) return { rows: [] };
    if (sql.includes("INSERT INTO gp_audit_evidence_archives")) {
      if (state.insertFails) throw new Error("database unavailable after bytes were written");
      const [id, owner_email, sha256, bytes, storage_mode, object_path, object_generation, source_count, status, created_at] = args;
      const row = { id, owner_email, sha256, bytes, storage_mode, object_path, object_generation, source_count, status, created_at, audit_event_id: null };
      state.rows.push(row); return { rows: [row] };
    }
    if (sql.includes("UPDATE gp_audit_evidence_archives")) return { rows: [] };
    if (sql.includes("FROM gp_audit_evidence_archives"))
      return { rows: state.rows.filter(r => r.owner_email === args[0] && (!args[1] || r.id === args[1])) };
    if (sql.includes("FROM qs_audit_logs")) {
      if (state.auditUnavailable) throw new Error("source missing");
      return { rows: [{ id: 1, event_type: "test", method: "GET", path: "/approved", status_code: 200, created_at: "2026-11-10T00:00:00Z" }] };
    }
    if (sql.includes("FROM audit_trail_receipts")) return {
      rows: state.receiptOwners.filter(actor => actor.toLowerCase() === args[0].toLowerCase()).map((actor, index) => ({
        id: index + 1, actor, keyed: false, aur_tag: null, prev_aur_tag: "0".repeat(64), action_summary_hash: "1".repeat(64),
      })),
    };
    if (sql.includes("FROM gp_evidence_package_snapshots") || sql.includes("FROM qs_air_monitoring_uploads")) return { rows: [] };
    throw new Error("Unexpected query");
  });
});
afterEach(async () => { vi.unstubAllEnvs(); await fs.rm(directory, { recursive: true, force: true }); });

describe("root audit evidence archive", () => {
  it("shows readable evidence with a storage gap while archive writes stay blocked", async () => {
    vi.stubEnv("GP_AUTH_MODE", "cloud");
    state.privateMissing = true;
    const overview = await auditEvidenceOverview(owner);
    expect(overview.storageMode).toBe("hosted-private");
    expect(overview.sources.find(s => s.id === "archive-storage")).toMatchObject({ status: "unavailable", count: null });
    expect(overview.sources.find(s => s.id === "audit-log")).toMatchObject({ status: "available", count: 1 });
    await expect(createAuditArchive(owner)).rejects.toThrow("missing private storage");
    expect(state.save).not.toHaveBeenCalled();
    expect(state.rows).toHaveLength(0);
  });
  it("reports collected API operations separately from uncollected native runtime files", async () => {
    const overview = await auditEvidenceOverview(owner);
    expect(overview.scope).toBe("authenticated-account");
    expect(overview.archiveDestination).toContain("~/.guardian-posse/audit-evidence");
    expect(overview.sources.find(s => s.id === "runtime-logs")).toMatchObject({ status: "available", count: 1 });
    expect(overview.sources.find(s => s.id === "runtime-logs")?.limitation).toContain("No bodies, credentials");
    expect(overview.sources.find(s => s.id === "aur-receipts")?.count).toBe(1);
    expect(overview.sources.every(s => !("records" in s))).toBe(true);
  });
  it("retains an exact create-only private native file, lists it after reload and verifies complete bytes", async () => {
    const record = await createAuditArchive(owner);
    expect(record.status).toBe("retained-with-gaps"); expect(record.auditEventRecorded).toBe(true);
    expect((await listAuditArchives(owner)).archives[0]?.sha256).toBe(record.sha256);
    const saved = await readOwnedAuditArchive(owner, record.id);
    const payload = JSON.parse(saved.bytes.toString("utf8"));
    expect(payload.scope.ownerScopeId).toBe(auditOwnerScope(owner));
    expect(payload.signature).toBeNull(); expect(payload.receiptChainsVerified).toBe(false);
    expect(payload.sources.find((s: any) => s.id === "aur-receipts").records[0].keyed).toBe(false);
    expect((await fs.stat(path.join(directory, auditOwnerScope(owner), `${record.id}.json`))).mode & 0o777).toBe(0o600);
    expect(state.append).toHaveBeenCalledWith(expect.objectContaining({ eventType: "audit_archive_retained", userEmail: owner }));
  });
  it("never lists or opens another account's archives, even if their ID is known", async () => {
    const record = await createAuditArchive(owner);
    expect((await listAuditArchives("other@example.test")).archives).toHaveLength(0);
    await expect(readOwnedAuditArchive("other@example.test", record.id)).rejects.toMatchObject({ status: 404 });
  });
  it("keeps optional source failures isolated and retains a manifest of capture gaps", async () => {
    state.auditUnavailable = true;
    const sources = await captureAuditSources(owner);
    expect(sources.find(s => s.id === "audit-log")).toMatchObject({ status: "unavailable", count: null });
    expect(sources.find(s => s.id === "aur-receipts")).toMatchObject({ status: "available", count: 1 });
    const archive = await createAuditArchive(owner);
    expect(archive.status).toBe("retained-with-gaps");
    expect(archive.sourceCount).toBe(3);
  });
  it("preserves retained files when completion audit append fails, reporting that gap honestly", async () => {
    state.append.mockResolvedValue(null);
    const record = await createAuditArchive(owner);
    expect(record.auditEventRecorded).toBe(false);
    expect((await readOwnedAuditArchive(owner, record.id)).bytes.length).toBe(record.bytes);
  });
  it("rejects tampered file bytes and symlinked originals rather than releasing fallback content", async () => {
    const record = await createAuditArchive(owner), filename = path.join(directory, auditOwnerScope(owner), `${record.id}.json`);
    const bytes = await fs.readFile(filename); bytes[3] ^= 1; await fs.writeFile(filename, bytes);
    await expect(readOwnedAuditArchive(owner, record.id)).rejects.toMatchObject({ status: 422 });
    await fs.unlink(filename);
    const other = path.join(directory, "other.json"); await fs.writeFile(other, bytes); await fs.symlink(other, filename);
    await expect(readOwnedAuditArchive(owner, record.id)).rejects.toThrow();
  });
  it("does not claim a successful indexed save when the database fails after storing bytes", async () => {
    state.insertFails = true;
    await expect(createAuditArchive(owner)).rejects.toThrow(/database unavailable/);
    expect((await listAuditArchives(owner)).archives).toHaveLength(0);
    expect(state.append).not.toHaveBeenCalled();
    expect((await fs.readdir(path.join(directory, auditOwnerScope(owner)))).length).toBe(1);
  });
  it("uses create-only cloud objects and refuses a changed pinned generation", async () => {
    vi.stubEnv("GP_AUTH_MODE", "hosted");
    const record = await createAuditArchive(owner);
    expect(record.storageMode).toBe("hosted-private");
    expect(state.save).toHaveBeenCalledWith(expect.objectContaining({ preconditionOpts: { ifGenerationMatch: 0 } }));
    expect((await readOwnedAuditArchive(owner, record.id)).bytes.length).toBe(record.bytes);
    const entry = [...state.cloud.values()][0]!; entry.generation = "19";
    await expect(readOwnedAuditArchive(owner, record.id)).rejects.toThrow(/generation/);
  });
  it("does not permit hosted local fallback or traversal in file references", async () => {
    vi.stubEnv("REPLIT_DEPLOYMENT", "1"); expect(() => auditArchiveMode()).toThrow(/not permitted/);
    vi.stubEnv("REPLIT_DEPLOYMENT", "0");
    await expect(storeAuditArchiveFile("../scope", "../file", Buffer.from("{}"))).rejects.toMatchObject({ status: 400 });
    await expect(readAuditArchiveFile({ mode: "hub-local", objectPath: "/objects/other/file", ownerScope: auditOwnerScope(owner),
      id: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", bytes: 2, sha256: "0".repeat(64), generation: null })).rejects.toMatchObject({ status: 422 });
  });
});
