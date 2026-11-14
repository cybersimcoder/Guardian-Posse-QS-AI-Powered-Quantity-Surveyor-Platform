import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("../lib/macOwnerAccess.js", () => ({ macOwnerProtocol: { readPin: () => ({ installationId: "synthetic-native-log-installation" }) } }));
import { pool } from "@workspace/db";
import { setNativeLogApproval, collectNativeLogs, nativeLogState } from "./nativeHubLogEvidence.js";
import { captureAuditSources } from "./auditEvidenceSources.js";
import { createAuditArchive, readOwnedAuditArchive } from "./auditEvidenceArchives.js";

// Explicit opt-in: real PostgreSQL + temporary native files, never physical-host acceptance.
describe.skipIf(process.env.GP_NATIVE_LOG_TEST !== "1")("native log custody against real PostgreSQL (synthetic installation)", () => {
  const email = `native-log-test-${randomUUID()}@example.invalid`;
  let root: string;
  beforeAll(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), "gp-native-integration-"));
    vi.stubEnv("GP_AUTH_MODE", "local"); vi.stubEnv("REPLIT_DEPLOYMENT", "0");
    vi.stubEnv("GP_HUB_PRODUCT_ROOT", root); vi.stubEnv("GP_LOG_DIR", root);
    vi.stubEnv("GP_AUDIT_ARCHIVE_DIR", path.join(root, "archives"));
  });
  afterAll(async () => {
    for (const table of ["gp_native_log_approvals", "gp_native_log_batches", "gp_native_log_collections"])
      await pool.query(`DELETE FROM ${table} WHERE owner_email=$1`, [email]);
    await pool.query("DELETE FROM gp_audit_evidence_archives WHERE owner_email=$1", [email]);
    await pool.query("DELETE FROM qs_audit_logs WHERE lower(user_email)=$1", [email]);
    vi.unstubAllEnvs(); await fs.rm(root, { recursive: true, force: true });
  });
  it("requires approval, retains exact offsets privately, preserves failure gaps and survives fresh module readback", async () => {
    await expect(collectNativeLogs(email)).rejects.toThrow("approval");
    await fs.writeFile(path.join(root, "api-server.log"), '{"level":30,"body":"PRIVATE-CREDENTIAL"}\n', { mode: 0o600 });
    await setNativeLogApproval(email, "api-server", true);
    await setNativeLogApproval(email, "guardian-qs", true); // Missing source stays a genuine gap.
    const first = await collectNativeLogs(email);
    expect(first.results).toEqual(expect.arrayContaining([
      { source: "api-server", status: "received", cursorAdvanced: true },
      { source: "guardian-qs", status: "unavailable-or-unsafe", cursorAdvanced: false },
    ]));
    const state = await nativeLogState(email);
    expect(state.batches).toHaveLength(1); expect(state.batches[0]).toMatchObject({ status: "received", checksumVerified: true, signatureVerified: false });
    expect(JSON.stringify(state)).not.toContain("PRIVATE-CREDENTIAL");
    expect(state.latestCollection.results).toEqual(first.results);
    expect((await nativeLogState(`other-${email}`)).batches).toHaveLength(0);
    vi.resetModules();
    const fresh = await import("./nativeHubLogEvidence.js");
    expect((await fresh.nativeLogState(email)).batches[0].digest).toBe(state.batches[0].digest);
    expect((await fresh.collectNativeLogs(email)).results[0].status).toBe("no-new-bytes");
    const sources = await captureAuditSources(email);
    const captured = sources.find(s => s.id === "native-hub-logs")!;
    expect(captured.records).toHaveLength(1); expect(captured.truncated).toBe(true);
    expect(sources.find(s => s.id === "native-hub-coverage")!.records.length).toBe(2);
    const archive = await createAuditArchive(email);
    expect(archive.status).toBe("retained-with-gaps");
    const readback = await readOwnedAuditArchive(email, archive.id);
    const payload = JSON.parse(readback.bytes.toString("utf8"));
    expect(payload.sources.find((s: any) => s.id === "native-hub-logs").records[0].checksumVerified).toBe(true);
    expect(payload.sources.find((s: any) => s.id === "native-hub-coverage").records).toHaveLength(2);
    expect(readback.bytes.toString()).not.toContain("PRIVATE-CREDENTIAL");
    await expect(readOwnedAuditArchive(`other-${email}`, archive.id)).rejects.toThrow();
    // Revoke must stop reads while preserving already-retained evidence.
    await fresh.setNativeLogApproval(email, "api-server", false);
    await fs.appendFile(path.join(root, "api-server.log"), "private request\n");
    expect((await fresh.collectNativeLogs(email)).results.some(r => r.source === "api-server")).toBe(false);
    expect((await fresh.nativeLogState(email)).batches).toHaveLength(1);
  });
  it("rolls source progress back with failed retention and safely retries", async () => {
    await setNativeLogApproval(email, "api-server", true);
    const before = await pool.query("SELECT cursor FROM gp_native_log_approvals WHERE owner_email=$1 AND source='api-server'", [email]);
    const connect = pool.connect.bind(pool);
    const spy = vi.spyOn(pool, "connect").mockImplementationOnce((async () => {
      const client = await connect();
      const query = client.query.bind(client);
      const intercept = vi.spyOn(client, "query").mockImplementation(((sql: string, args: unknown[]) => {
        if (sql.startsWith("INSERT INTO gp_native_log_batches")) throw new Error("synthetic retention failure");
        return query(sql, args);
      }) as never);
      const release = client.release.bind(client);
      vi.spyOn(client, "release").mockImplementationOnce(() => { intercept.mockRestore(); release(); });
      return client;
    }) as never);
    await expect(collectNativeLogs(email)).rejects.toThrow("synthetic retention failure"); spy.mockRestore();
    const after = await pool.query("SELECT cursor FROM gp_native_log_approvals WHERE owner_email=$1 AND source='api-server'", [email]);
    expect(after.rows).toEqual(before.rows);
    expect((await collectNativeLogs(email)).results.some(r => r.status === "received")).toBe(true);
  });
  it("serializes concurrent collections, detects tamper, and stops at the bounded quota", async () => {
    await fs.appendFile(path.join(root, "api-server.log"), "another line\n");
    const both = await Promise.all([collectNativeLogs(email), collectNativeLogs(email)]);
    expect(both.flatMap(b => b.results).filter(r => r.source === "api-server" && r.status === "received")).toHaveLength(1);
    const state = await nativeLogState(email);
    await pool.query("UPDATE gp_native_log_batches SET evidence=jsonb_set(evidence,'{status}','\"modified\"') WHERE id=$1 AND owner_email=$2", [state.batches[0].id, email]);
    expect((await nativeLogState(email)).batches[0].checksumVerified).toBe(false);
    // Fill only synthetic-owner quota; never touch real evidence.
    await pool.query(`INSERT INTO gp_native_log_batches(id,owner_email,installation_id,source,digest,evidence)
      SELECT gen_random_uuid(),$1,'synthetic','api-server','synthetic','{}'::jsonb
      FROM generate_series(1,100-(SELECT count(*)::int FROM gp_native_log_batches WHERE owner_email=$1))`, [email]);
    await fs.appendFile(path.join(root, "api-server.log"), "pending bytes\n");
    const result = await collectNativeLogs(email);
    expect(result.results.every(r => r.status === "quota-full" && !r.cursorAdvanced)).toBe(true);
  });
});
