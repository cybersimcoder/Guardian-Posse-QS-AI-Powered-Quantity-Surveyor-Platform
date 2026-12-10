import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile } from "node:fs/promises";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { assertGovernorTestDatabase } from "../../scripts/guardian-governor-test-isolation.js";

const isolated = vi.hoisted(() => ({ schema: "" }));
vi.mock("@workspace/db", async importOriginal => {
  const original = await importOriginal<typeof import("@workspace/db")>();
  const { Pool } = await import("pg");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { randomUUID } = await import("node:crypto");
  isolated.schema = `api_audit_${randomUUID().replaceAll("-", "")}`;
  const pool = new Pool({ connectionString: process.env.DATABASE_URL,
    options: `-c search_path=${isolated.schema}`, max: 5, connectionTimeoutMillis: 5000 });
  return { ...original, pool, db: drizzle(pool) };
});
import { db, pool } from "@workspace/db";
import { sql } from "drizzle-orm";
import type { PoolClient } from "pg";
import { beginApiOperation, retainApiOperation, deliverApiOperation, replayApiOperations, readApiOperationJournalHealth, recoverPendingApiAuditRecords } from "./apiOperationJournal.js";
import { readAuditCollectionHealth } from "./auditCollectionHealth.js";
import { ensureAuditEvidenceSchema } from "./auditEvidenceSchema.js";
import { verifyStoredAur } from "./aurVerification.js";
import { verifyAuditRecord } from "../lib/audit-integrity.js";

const enabled = process.env.EPHEMERAL_DATABASE_TESTS === "1";
let created = false;
const fixture = () => ({
  requestId: randomUUID(), method: "POST", path: "/api/fixture?private=not-retained", ipAddress: null, userAgent: null,
  startedAt: new Date("2026-11-16T12:00:00Z"), terminalAt: new Date("2026-11-16T12:00:00.010Z"),
  completion: "completed" as const, statusCode: 201, latencyMs: 10, userEmail: "journal-fixture@example.invalid",
});
describe.runIf(enabled)("durable API journal in a verified disposable PostgreSQL schema", () => {
  it("recovers retained log delivery automatically without replaying an action or duplicating a record", async () => {
    vi.stubEnv("GP_API_AUDIT_JOURNAL_ENABLED", "1");
    const input = fixture();
    await retainApiOperation(input);
    expect(await recoverPendingApiAuditRecords()).toMatchObject({ selected: 1, delivered: 1, failed: 0 });
    expect(await recoverPendingApiAuditRecords()).toMatchObject({ selected: 0, delivered: 0, failed: 0 });
    const rows = await pool.query("SELECT id FROM qs_audit_logs WHERE metadata->'audit'->>'requestId'=$1", [input.requestId]);
    expect(rows.rows).toHaveLength(1);
  });
  beforeAll(async () => {
    await assertGovernorTestDatabase(pool);
    await pool.query(`CREATE SCHEMA ${isolated.schema}`);
    created = true;
    for (const [table, sequence] of [["qs_audit_logs", "log_id"], ["audit_trail_receipts", "receipt_id"]]) {
      await pool.query(`CREATE TABLE ${table} (LIKE public.${table} INCLUDING ALL)`);
      await pool.query(`CREATE SEQUENCE ${sequence} OWNED BY ${table}.id`);
      await pool.query(`ALTER TABLE ${table} ALTER COLUMN id SET DEFAULT nextval('${sequence}')`);
    }
    await pool.query(await readFile(new URL("../../../../lib/db/scripts/create-api-operation-journal.sql", import.meta.url), "utf8"));
    await ensureAuditEvidenceSchema();
  });
  beforeEach(async () => {
    vi.stubEnv("AUDIT_KEY_AUTHORITY", "local");
    vi.stubEnv("AUDIT_SIGNING_KEY", "");
    vi.stubEnv("AUDIT_SIGNING_KEY_ID", "journal-audit-fixture");
    vi.stubEnv("AUDIT_SIGNING_KEY_RING", "[]");
    vi.stubEnv("AUDIT_HMAC_ALG", "sha384");
    for (const name of ["AUDIT_PQC_SECRET_KEY", "AUDIT_PQC_PUBLIC_KEY", "AUDIT_PQC_KEY_ID", "AUDIT_REQUIRE_PQC"]) {
      vi.stubEnv(name, undefined);
    }
    vi.stubEnv("COMPLIANCE_RECEIPT_KEY", "public-synthetic-journal-fixture-key-".repeat(2));
    vi.stubEnv("COMPLIANCE_RECEIPT_KEY_ID", "journal-fixture");
    vi.stubEnv("COMPLIANCE_RECEIPT_KEY_RING", "[]");
    await pool.query("DROP FUNCTION IF EXISTS reject_fixture_receipt() CASCADE");
    await pool.query("TRUNCATE gp_api_operation_journal,qs_audit_logs,audit_trail_receipts RESTART IDENTITY");
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });
  afterAll(async () => {
    try { if (created) await pool.query(`DROP SCHEMA ${isolated.schema} CASCADE`); }
    finally { await pool.end(); }
  });
  it("leaves admission-only records unknown instead of replaying invented outcomes", async () => {
    const input = fixture(); await beginApiOperation(input);
    expect(await replayApiOperations()).toMatchObject({ selected: 0, delivered: 0, unfinished: 1 });
    expect((await pool.query("SELECT completion,terminal_at FROM gp_api_operation_journal")).rows)
      .toEqual([{ completion: null, terminal_at: null }]);
    expect((await pool.query("SELECT * FROM qs_audit_logs")).rows).toHaveLength(0);
  });
  it.each([false, true])("commits the log, bound keyed receipt and delivery marker atomically with audit signing=%s", async keyed => {
    if (keyed) vi.stubEnv("AUDIT_SIGNING_KEY", "public-synthetic-journal-audit-key-".repeat(2));
    const before = readAuditCollectionHealth();
    const input = fixture(); await beginApiOperation(input); await retainApiOperation(input);
    expect(await deliverApiOperation(input.requestId)).toBe(true);
    const [row] = (await pool.query("SELECT * FROM gp_api_operation_journal")).rows;
    expect(row.delivered_at).toBeInstanceOf(Date); expect(row.audit_event_id).toBeGreaterThan(0);
    expect(JSON.stringify(row)).not.toContain("not-retained");
    expect(await verifyStoredAur()).toMatchObject({ errors: [], apiBindingsChecked: 1, verifiedCount: 1 });
    const [log] = (await pool.query("SELECT * FROM qs_audit_logs")).rows;
    const record = { eventType: log.event_type, userEmail: log.user_email, ipAddress: log.ip_address,
      method: log.method, path: log.path, statusCode: log.status_code, metadata: log.metadata };
    expect(log.metadata.integrity).toMatchObject({ keyed, alg: keyed ? "HMAC-SHA384" : "none" });
    expect(await verifyAuditRecord(record, log.metadata.integrity)).toMatchObject({ keyed, valid: keyed });
    if (keyed) {
      expect((await verifyAuditRecord({ ...record, statusCode: 500 }, log.metadata.integrity)).valid).toBe(false);
    }
    const after = readAuditCollectionHealth();
    expect(after.committed - before.committed).toBe(1);
    expect(after.unsigned - before.unsigned).toBe(keyed ? 0 : 1);
    expect(after.unsignedReceipts - before.unsignedReceipts).toBe(0);
  });
  it("binds an interruption to a partial receipt, never an invented 200 or 499", async () => {
    const input = { ...fixture(), completion: "interrupted" as const, statusCode: null };
    await retainApiOperation(input); await deliverApiOperation(input.requestId);
    expect((await pool.query("SELECT status_code,metadata FROM qs_audit_logs")).rows[0]).toMatchObject({
      status_code: null, metadata: { collection: "api-response-interrupted", audit: { completion: "interrupted", outcome: "partial" } },
    });
    expect(await verifyStoredAur()).toMatchObject({ errors: [], apiBindingsChecked: 1 });
    await pool.query(`UPDATE qs_audit_logs SET metadata=jsonb_set(metadata,'{audit,completion}','"completed"')`);
    expect((await verifyStoredAur()).errors).toContainEqual(expect.objectContaining({ code: "api-receipt-source-mismatch" }));
  });
  it("preserves installation attribution through durable replay without storing user-agent content", async () => {
    const actor = { kind: "installation-operator" as const, subject: "synthetic-installation",
      source: "platform-session" as const, humanIdentityEstablished: false as const };
    const input = { ...fixture(), actor, userAgent: null };
    await beginApiOperation(input);
    await retainApiOperation(input);
    expect((await pool.query("SELECT actor FROM gp_api_operation_journal")).rows[0].actor).toEqual(actor);
    expect(await replayApiOperations()).toMatchObject({ selected: 1, delivered: 1, failed: 0 });
    const stored = (await pool.query("SELECT metadata,user_agent FROM qs_audit_logs")).rows[0];
    expect(stored.metadata.audit.actor).toEqual(actor);
    expect(stored.metadata.receiptPreimage.actor).toEqual(actor);
    expect(stored.user_agent).toBeNull();
    expect(await verifyStoredAur()).toMatchObject({ errors: [], apiBindingsChecked: 1 });
  });
  it("does not overwrite the first terminal observation when close follows finish", async () => {
    const input = fixture(); await retainApiOperation(input);
    await retainApiOperation({ ...input, completion: "interrupted", statusCode: null, userEmail: "other@example.invalid" });
    await deliverApiOperation(input.requestId);
    expect((await pool.query("SELECT completion,user_email,status_code FROM gp_api_operation_journal")).rows[0])
      .toMatchObject({ completion: "completed", user_email: input.userEmail, status_code: 201 });
    expect(await verifyStoredAur()).toMatchObject({ errors: [], apiBindingsChecked: 1 });
  });
  it("rolls back a log when receipt storage fails, then replays the retained terminal observation", async () => {
    const before = readAuditCollectionHealth();
    const input = fixture(); await retainApiOperation(input);
    await pool.query(`CREATE FUNCTION reject_fixture_receipt() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN RAISE EXCEPTION 'synthetic receipt failure'; END $$;
      CREATE TRIGGER reject_fixture_receipt BEFORE INSERT ON audit_trail_receipts
      FOR EACH ROW EXECUTE FUNCTION reject_fixture_receipt()`);
    await expect(deliverApiOperation(input.requestId)).rejects.toThrow();
    expect((await pool.query("SELECT * FROM qs_audit_logs")).rows).toHaveLength(0);
    expect(readAuditCollectionHealth().committed).toBe(before.committed);
    expect(readAuditCollectionHealth().failed - before.failed).toBe(1);
    expect((await pool.query("SELECT delivered_at FROM gp_api_operation_journal")).rows[0].delivered_at).toBeNull();
    expect(await replayApiOperations()).toMatchObject({ failed: 1, delivered: 0 });
    await pool.query("DROP FUNCTION reject_fixture_receipt() CASCADE");
    expect(await replayApiOperations()).toMatchObject({ failed: 0, delivered: 1 });
    expect(await verifyStoredAur()).toMatchObject({ errors: [], apiBindingsChecked: 1 });
  });
  it("does not duplicate a committed event on retry or concurrent replay", async () => {
    const before = readAuditCollectionHealth();
    const input = fixture(); await retainApiOperation(input);
    const results = await Promise.all([deliverApiOperation(input.requestId), deliverApiOperation(input.requestId)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await deliverApiOperation(input.requestId)).toBe(false);
    expect((await pool.query("SELECT * FROM qs_audit_logs")).rows).toHaveLength(1);
    expect((await pool.query("SELECT * FROM audit_trail_receipts")).rows).toHaveLength(1);
    expect(readAuditCollectionHealth().committed - before.committed).toBe(1);
    expect(readAuditCollectionHealth().skipped - before.skipped).toBe(2);
  });
  it("leaves a retained terminal unchanged on connection acquisition timeout and later recovers exactly once", async () => {
    vi.stubEnv("GP_API_AUDIT_JOURNAL_ENABLED", "1");
    const input = fixture(); await retainApiOperation(input);
    const before = readAuditCollectionHealth();
    const stored = (await pool.query("SELECT * FROM gp_api_operation_journal")).rows;
    // Reproduce the pg acquisition rejection without sleeping or opening a
    // connection to any remote database. The transaction callback never runs.
    const timeout = Error("timeout exceeded when trying to connect");
    vi.spyOn(db, "transaction").mockRejectedValueOnce(timeout);
    await expect(deliverApiOperation(input.requestId)).rejects.toBe(timeout);
    expect((await pool.query("SELECT * FROM gp_api_operation_journal")).rows).toEqual(stored);
    expect((await pool.query("SELECT count(*)::int AS count FROM qs_audit_logs")).rows[0].count).toBe(0);
    expect(readAuditCollectionHealth().committed).toBe(before.committed);
    expect(readAuditCollectionHealth().failed - before.failed).toBe(1);
    expect(await recoverPendingApiAuditRecords()).toMatchObject({ delivered: 1, failed: 0 });
    expect(await recoverPendingApiAuditRecords()).toMatchObject({ selected: 0, delivered: 0 });
    expect((await pool.query("SELECT user_email FROM qs_audit_logs")).rows).toEqual([{ user_email: input.userEmail }]);
    expect((await pool.query("SELECT count(*)::int AS count FROM audit_trail_receipts")).rows[0].count).toBe(1);
    expect(await verifyStoredAur()).toMatchObject({ errors: [], apiBindingsChecked: 1 });
  });
  it("recovers after a real database session terminates before commit without duplicating actor-bound records", async () => {
    vi.stubEnv("GP_API_AUDIT_JOURNAL_ENABLED", "1");
    const inputs = [fixture(), { ...fixture(), userEmail: "second-account@example.invalid" }];
    for (const input of inputs) await retainApiOperation(input);
    const before = readAuditCollectionHealth();
    const transaction = db.transaction.bind(db);
    // pg can report disconnection again on the checked-out client (or pool if
    // already released). Assert that independent asynchronous error channel
    // as well as the failed query, without disabling global error handling.
    let onDisconnect!: (error: Error) => void;
    const disconnect = new Promise<Error>(resolve => { onDisconnect = resolve; });
    let victim: PoolClient | undefined;
    const onAcquire = (client: PoolClient) => { victim = client; client.once("error", onDisconnect); };
    pool.once("acquire", onAcquire);
    pool.once("error", onDisconnect);
    // Kill only this disposable test transaction after its writes, before COMMIT.
    vi.spyOn(db, "transaction").mockImplementationOnce(async (run, config) => {
      await transaction(async tx => {
        await run(tx);
        await tx.execute(sql`SELECT pg_terminate_backend(pg_backend_pid())`);
        throw Error("Test session termination unexpectedly returned");
      }, config);
      throw Error("Test transaction unexpectedly returned");
    });
    try {
      await expect(deliverApiOperation(inputs[0]!.requestId)).rejects.toThrow();
      await expect(disconnect).resolves.toMatchObject({ message: "Connection terminated unexpectedly" });
    } finally {
      pool.off("acquire", onAcquire); pool.off("error", onDisconnect);
      victim?.off("error", onDisconnect);
    }
    expect(readAuditCollectionHealth().failed - before.failed).toBe(1);
    expect((await pool.query("SELECT count(*)::int AS count FROM qs_audit_logs")).rows[0].count).toBe(0);
    expect((await pool.query("SELECT count(*)::int AS count FROM gp_api_operation_journal WHERE delivered_at IS NULL")).rows[0].count).toBe(2);
    expect(await recoverPendingApiAuditRecords()).toMatchObject({ selected: 2, delivered: 2, failed: 0 });
    expect(await recoverPendingApiAuditRecords()).toMatchObject({ selected: 0, delivered: 0, failed: 0 });
    for (const input of inputs) {
      const rows = await pool.query("SELECT user_email FROM qs_audit_logs WHERE metadata->'audit'->>'requestId'=$1", [input.requestId]);
      expect(rows.rows).toEqual([{ user_email: input.userEmail }]);
    }
    expect((await pool.query("SELECT count(*)::int AS count FROM audit_trail_receipts")).rows[0].count).toBe(2);
    expect(await verifyStoredAur()).toMatchObject({ errors: [], apiBindingsChecked: 2 });
    expect(readAuditCollectionHealth().state).toBe("attention-required");
  });
  it("does not count an unacknowledged commit as success or duplicate it on recovery", async () => {
    const input = fixture(); await retainApiOperation(input);
    const before = readAuditCollectionHealth();
    const transaction = db.transaction.bind(db);
    const lostAck = Error("Connection terminated unexpectedly");
    // Real database COMMIT, then inject transport acknowledgement loss at the
    // caller boundary. This is not a wire-level proxy or a production outage.
    vi.spyOn(db, "transaction").mockImplementationOnce(async (run, config) => {
      await transaction(run, config);
      throw lostAck;
    });
    await expect(deliverApiOperation(input.requestId)).rejects.toBe(lostAck);
    expect(readAuditCollectionHealth().committed).toBe(before.committed);
    expect(readAuditCollectionHealth().failed - before.failed).toBe(1);
    const stored = (await pool.query("SELECT * FROM gp_api_operation_journal WHERE request_id=$1", [input.requestId])).rows;
    expect(stored[0].delivered_at).toBeInstanceOf(Date);
    expect(await deliverApiOperation(input.requestId)).toBe(false);
    expect(await replayApiOperations()).toMatchObject({ delivered: 0, selected: 0 });
    expect((await pool.query("SELECT * FROM gp_api_operation_journal WHERE request_id=$1", [input.requestId])).rows).toEqual(stored);
    expect((await pool.query("SELECT count(*)::int AS count FROM qs_audit_logs")).rows[0].count).toBe(1);
    expect((await pool.query("SELECT count(*)::int AS count FROM audit_trail_receipts")).rows[0].count).toBe(1);
    expect(readAuditCollectionHealth().committed).toBe(before.committed);
    expect(readAuditCollectionHealth().skipped - before.skipped).toBe(1);
    expect(await verifyStoredAur()).toMatchObject({ errors: [], apiBindingsChecked: 1 });
  });
  it("reads at most 100 oldest undelivered entries without mutating or exposing request content", async () => {
    const first = fixture(); await beginApiOperation(first);
    const terminal = { ...fixture(), startedAt: new Date("2026-11-16T12:00:01Z") };
    await retainApiOperation(terminal);
    const before = (await pool.query("SELECT * FROM gp_api_operation_journal ORDER BY request_id")).rows;
    const result = await readApiOperationJournalHealth();
    expect(result).toMatchObject({ state: "observed", terminalPending: 1, unfinished: 1, limited: false });
    expect(result.oldestStartedAt).toBe(first.startedAt.toISOString());
    expect((await pool.query("SELECT * FROM gp_api_operation_journal ORDER BY request_id")).rows).toEqual(before);
    expect(JSON.stringify(result)).not.toContain(first.requestId);
    expect(JSON.stringify(result)).not.toContain(terminal.userEmail);
    for (let i = 0; i < 100; i++) await beginApiOperation(fixture());
    const capped = await readApiOperationJournalHealth();
    expect(capped.limited).toBe(true);
    expect(capped.terminalPending + capped.unfinished).toBe(100);
  });
  it("replays committed journal bytes from a genuinely fresh CLI process", async () => {
    const input = fixture(); await retainApiOperation(input);
    // Launch the actual CLI directly, not a package-manager parent that can
    // exit while a descendant retains the captured output pipes.
    const { stdout } = await promisify(execFile)(process.execPath, ["--import", "tsx", "scripts/replay-api-operation-audit.ts", "--limit", "2"], {
      cwd: process.cwd(), env: { ...process.env, PGOPTIONS: `-c search_path=${isolated.schema}` },
      timeout: 45_000, killSignal: "SIGKILL", signal: AbortSignal.timeout(45_000),
    });
    expect(JSON.parse(stdout.trim().split("\n").at(-1)!)).toMatchObject({ delivered: 1, failed: 0, unfinished: 0 });
    expect(await deliverApiOperation(input.requestId)).toBe(false);
    expect(await verifyStoredAur()).toMatchObject({ errors: [], apiBindingsChecked: 1 });
    expect(stdout).not.toContain(input.userEmail);
  }, 60000);
  it("skips an entry locked by another worker instead of blocking or writing twice", async () => {
    const input = fixture(); await retainApiOperation(input);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT * FROM gp_api_operation_journal WHERE request_id=$1 FOR UPDATE", [input.requestId]);
      expect(await replayApiOperations()).toMatchObject({ selected: 1, skipped: 1, delivered: 0 });
    } finally { await client.query("ROLLBACK"); client.release(); }
    expect(await replayApiOperations()).toMatchObject({ delivered: 1 });
  });
  it("bounds each replay batch and rejects invalid limits", async () => {
    for (let i = 0; i < 3; i++) await retainApiOperation(fixture());
    expect(await replayApiOperations(2)).toMatchObject({ selected: 2, delivered: 2 });
    expect(await replayApiOperations(2)).toMatchObject({ selected: 1, delivered: 1 });
    for (const limit of [0, -1, 101, 1.5]) await expect(replayApiOperations(limit)).rejects.toThrow("INVALID_LIMIT");
  });
  it.each([null, "unverified:claimed@example.invalid"])("does not adopt %s into an account receipt", async userEmail => {
    const input = { ...fixture(), userEmail }; await retainApiOperation(input); await deliverApiOperation(input.requestId);
    expect((await pool.query("SELECT * FROM qs_audit_logs")).rows).toHaveLength(1);
    expect((await pool.query("SELECT * FROM audit_trail_receipts")).rows).toHaveLength(0);
  });
  it("rejects ambiguous null terminal shapes at the database boundary", async () => {
    await expect(pool.query(`INSERT INTO gp_api_operation_journal
      (request_id,method,path,started_at,terminal_at,completion,latency_ms)
      VALUES ($1,'POST','/fixture',now(),now(),'completed',1)`, [randomUUID()])).rejects.toMatchObject({ code: "23514" });
  });
});
