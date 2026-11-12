/**
 * Opt-in development qualification: real PostgreSQL and private App Storage.
 * Uses a unique disposable account and its own synthetic log, never customer
 * records or native runtime files. Removes only its own files and DB rows.
 */
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "@workspace/db";
import { ObjectStorageService } from "../lib/objectStorage.js";
import { createAuditArchive, readOwnedAuditArchive, listAuditArchives, ensureAuditArchiveTable } from "./auditEvidenceArchives.js";
const enabled = process.env.GP_RUN_AUDIT_ARCHIVE_TEST === "1" && process.env.REPLIT_DEPLOYMENT !== "1";
let owner: string, directory: string | undefined;
describe.runIf(enabled)("real owner-bound audit archive storage", () => {
  beforeEach(async () => {
    owner = `audit-archive-qa-${randomUUID()}@example.invalid`;
    await ensureAuditArchiveTable();
    await pool.query("INSERT INTO qs_audit_logs(event_type,user_email,path,status_code,metadata) VALUES ($1,$2,$3,$4,$5)",
      ["audit_archive_storage_qualification", owner, "/qa/audit?private=omit", 200, JSON.stringify({ testOnly: "DO_NOT_CAPTURE_RAW_METADATA" })]);
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    const rows = await pool.query<{ object_path: string; storage_mode: string }>(
      "SELECT object_path,storage_mode FROM gp_audit_evidence_archives WHERE owner_email=$1", [owner]);
    for (const row of rows.rows) {
      if (row.storage_mode === "hosted-private") {
        const file = await new ObjectStorageService().getObjectEntityFile(row.object_path);
        await file.delete({ ignoreNotFound: true });
      }
    }
    await pool.query("DELETE FROM gp_audit_evidence_archives WHERE owner_email=$1", [owner]);
    await pool.query("DELETE FROM qs_audit_logs WHERE user_email=$1", [owner]);
    if (directory) { await fs.rm(directory, { recursive: true, force: true }); directory = undefined; }
  });
  afterAll(async () => { if (enabled) await pool.end(); });
  it("retains native bytes and reopens the source-bounded archive through a real database index", async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), "gp-audit-archive-qa-"));
    vi.stubEnv("GP_AUTH_MODE", "local"); vi.stubEnv("GP_AUDIT_ARCHIVE_DIR", directory);
    const saved = await createAuditArchive(owner), reopened = await readOwnedAuditArchive(owner, saved.id);
    expect(saved.storageMode).toBe("hub-local");
    expect((await listAuditArchives(owner)).archives[0]?.sha256).toBe(saved.sha256);
    const payload = JSON.parse(reopened.bytes.toString("utf8"));
    const logs = payload.sources.find((s: { id: string }) => s.id === "audit-log");
    expect(logs.records[0].path).toBe("/qa/audit");
    expect(reopened.bytes.toString("utf8")).not.toContain("DO_NOT_CAPTURE_RAW_METADATA");
    expect(payload.signature).toBeNull(); expect(payload.receiptChainsVerified).toBe(false);
    await expect(readOwnedAuditArchive("another-account@example.invalid", saved.id)).rejects.toMatchObject({ status: 404 });
  }, 90_000);
  it("retains and verifies a sealed hosted archive through real private App Storage", async () => {
    vi.stubEnv("GP_AUTH_MODE", "hosted");
    const saved = await createAuditArchive(owner);
    expect(saved.storageMode).toBe("hosted-private");
    const reopened = await readOwnedAuditArchive(owner, saved.id);
    expect(reopened.bytes.length).toBe(saved.bytes);
    expect(reopened.record.sha256).toBe(saved.sha256);
    expect(JSON.parse(reopened.bytes.toString("utf8")).scope.type).toBe("authenticated-account");
  }, 90_000);
});
