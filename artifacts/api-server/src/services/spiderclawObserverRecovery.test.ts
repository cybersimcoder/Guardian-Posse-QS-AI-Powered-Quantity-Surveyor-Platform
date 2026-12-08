import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { createServer, type Server } from "node:http";
import express from "express";
import pg from "pg";

const connection = vi.hoisted(() => ({ pool: undefined as unknown as pg.Pool }));
// Real, isolated PostgreSQL; never the project's configured database.
vi.mock("@workspace/db", () => ({
  pool: { query: (...args: unknown[]) => (connection.pool.query as Function)(...args),
    connect: () => connection.pool.connect() },
}));
import { approveObserverRecovery, inspectInitialObserverIssuance, parseRecoveryRequest, recoverObserver, type RecoveryRequest } from "./spiderclawObserverRecovery.js";
import { pairObserver, readPairedObserver, unpairObserver } from "./spiderclawObserverPairing.js";
import { createSpiderClawObserverRouter, OBSERVER_PAIR_PATH } from "../routes/spiderclaw-observer.js";

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
describe("operator-reviewed recovery on disposable PostgreSQL", () => {
  let dir: string, server: Server, api: string, request: RecoveryRequest;
  let managed = false, active = true;
  const old = "A".repeat(43), replacement = "B".repeat(43);
  const now = Date.now();
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "observer-recovery-"));
    execFileSync("initdb", ["-D", join(dir, "db"), "-A", "trust", "-U", "fixture", "--no-locale"], { stdio: "pipe" });
    execFileSync("pg_ctl", ["-D", join(dir, "db"), "-l", join(dir, "pg.log"), "-o", `-k ${dir} -h '' -F`, "-w", "start"], { stdio: "pipe" });
    connection.pool = new pg.Pool({ host: dir, user: "fixture", database: "postgres", max: 6 });
    const app = express();
    app.use(createSpiderClawObserverRouter(() => active, () => "original-hub", () => managed));
    server = createServer(app);
    await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
    const addr = server.address();
    if (!addr || typeof addr === "string") throw Error("No fixture listener");
    api = `http://127.0.0.1:${addr.port}/api`;
  }, 30_000);
  afterAll(async () => {
    if (server) { server.closeAllConnections(); await new Promise<void>(r => server.close(() => r())); }
    if (connection.pool) await connection.pool.end();
    if (dir) {
      try { execFileSync("pg_ctl", ["-D", join(dir, "db"), "-m", "immediate", "-w", "stop"], { stdio: "pipe" }); }
      finally { rmSync(dir, { recursive: true, force: true }); }
    }
  });
  beforeEach(async () => {
    active = true; managed = false;
    await connection.pool.query("DROP TABLE IF EXISTS spiderclaw_observer_recovery, spiderclaw_observer_pairing, spiderclaw_observer_issuance");
    await pairObserver("original-hub", now);
    await connection.pool.query("UPDATE spiderclaw_observer_pairing SET credential_hash = $1, hub_id = NULL, expires_at = NULL", [hash(old)]);
    request = { requestId: "1".repeat(32), hubId: "original-hub", api, oldHash: hash(old), newHash: hash(replacement) };
  });
  const post = (body: unknown = request, extra: Record<string, string> = {}) => fetch(`${api}${OBSERVER_PAIR_PATH.slice(4)}/recover`, {
    method: "POST", headers: { "Content-Type": "application/json", "X-SpiderClaw-Pairing": "jacob", ...extra },
    body: JSON.stringify(body),
  });
  it("requires independent approval, retains the original legacy row and binds only the replacement", async () => {
    expect((await post()).status).toBe(503);
    expect(await readPairedObserver("original-hub", old, now)).not.toBe("allowed");
    await approveObserverRecovery(request, "fixture-operator", now);
    const response = await post();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ kind: "recovered", hubId: "original-hub", credentialType: "observation-reader" });
    expect(await readPairedObserver("original-hub", replacement, now)).toBe("allowed");
    expect(await readPairedObserver("original-hub", old, now)).toBe("denied");
    expect(await readPairedObserver("different-hub", replacement, now)).not.toBe("allowed");
    const { rows } = await connection.pool.query("SELECT * FROM spiderclaw_observer_recovery");
    expect(rows[0].previous_pairing).toMatchObject({ credential_hash: hash(old), hub_id: null, expires_at: null });
    expect(JSON.stringify(rows)).not.toContain(old);
    expect(JSON.stringify(rows)).not.toContain(replacement);
  });
  it("renews an expired bound reader, never extends expiry on retry, and recovers a lost response after restart", async () => {
    await connection.pool.query("UPDATE spiderclaw_observer_pairing SET hub_id = $1, expires_at = $2",
      ["original-hub", new Date(now - 1).toISOString()]);
    // Expired readers cannot bypass independent approval via delete/re-pair.
    expect(await unpairObserver("original-hub", old)).toBe(false);
    expect((await pairObserver("original-hub", now)).kind).toBe("already-paired");
    await approveObserverRecovery(request, "fixture-operator", now);
    const first = await recoverObserver(request, now);
    // Simulate entirely new service connection after the response was lost.
    await connection.pool.end();
    connection.pool = new pg.Pool({ host: dir, user: "fixture", database: "postgres" });
    expect(await recoverObserver(request, now + 1000)).toEqual(first);
    expect(await readPairedObserver("original-hub", replacement, now + 3_600_001)).toBe("denied");
    // Historical acknowledgement may recover local custody, never renew authority.
    expect(await recoverObserver(request, now + 3_600_001)).toEqual(first);
  });
  it("expires approval, permits explicit re-review, and rejects changed Hub, request or reader", async () => {
    await approveObserverRecovery(request, "fixture-operator", now);
    expect(await recoverObserver(request, now + 600_001)).toEqual({ kind: "denied" });
    await approveObserverRecovery(request, "second-operator", now + 600_002);
    for (const changed of [{ hubId: "other-hub" }, { api: "http://127.0.0.1:9999/api" },
      { newHash: "c".repeat(64) }, { oldHash: "d".repeat(64) }, { requestId: "2".repeat(32) }]) {
      expect(await recoverObserver({ ...request, ...changed }, now + 600_003)).toEqual({ kind: "denied" });
    }
    expect((await recoverObserver(request, now + 600_003)).kind).toBe("recovered");
    const { rows } = await connection.pool.query("SELECT approvals FROM spiderclaw_observer_recovery");
    expect(rows[0].approvals).toHaveLength(2);
  });
  it("cannot overwrite another reader even with an earlier approval", async () => {
    await approveObserverRecovery(request, "fixture-operator", now);
    await connection.pool.query("UPDATE spiderclaw_observer_pairing SET credential_hash = $1", [hash("C".repeat(43))]);
    expect(await recoverObserver(request, now)).toEqual({ kind: "denied" });
    await expect(approveObserverRecovery({ ...request, requestId: "3".repeat(32) }, "fixture-operator", now)).rejects.toThrow();
    await connection.pool.query("UPDATE spiderclaw_observer_pairing SET credential_hash = $1, hub_id = 'other-hub'", [hash(old)]);
    expect(await recoverObserver(request, now)).toEqual({ kind: "denied" });
  });
  it("serializes competing replacements and rolls back both mutation and acknowledgement on interruption", async () => {
    await approveObserverRecovery(request, "fixture-operator", now);
    await connection.pool.query(`CREATE FUNCTION reject_recovery() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN RAISE EXCEPTION 'synthetic interruption'; END $$`);
    await connection.pool.query(`CREATE TRIGGER reject_recovery BEFORE UPDATE ON spiderclaw_observer_recovery
      FOR EACH ROW EXECUTE FUNCTION reject_recovery()`);
    await expect(recoverObserver(request, now)).rejects.toThrow("synthetic interruption");
    expect((await connection.pool.query("SELECT credential_hash FROM spiderclaw_observer_pairing")).rows[0].credential_hash).toBe(hash(old));
    await connection.pool.query("DROP FUNCTION reject_recovery() CASCADE");
    const other = { ...request, requestId: "2".repeat(32), newHash: hash("C".repeat(43)) };
    await approveObserverRecovery(other, "fixture-operator", now);
    const results = await Promise.all([recoverObserver(request, now), recoverObserver(other, now)]);
    expect(results.map(r => r.kind).sort()).toEqual(["denied", "recovered"]);
    expect((await connection.pool.query("SELECT count(*) FROM spiderclaw_observer_recovery WHERE completed_at IS NOT NULL")).rows[0].count).toBe("1");
  });
  it("denies browser, transport credentials, mismatched host, inactive and managed configuration", async () => {
    await approveObserverRecovery(request, "fixture-operator", now);
    for (const extra of [{ Origin: "https://hostile.example" }, { Cookie: "session=fixture" },
      { Authorization: `Bearer ${old}` }, { "X-Forwarded-For": "127.0.0.1" }]) {
      expect((await post(request, extra)).status).toBe(403);
    }
    expect((await post({ ...request, hubId: "other-hub" })).status).toBe(403);
    expect((await post({ ...request, api: "http://127.0.0.1:9999/api" })).status).toBe(403);
    managed = true; expect((await post()).status).toBe(503); managed = false;
    active = false; expect((await post()).status).toBe(503);
    expect((await connection.pool.query("SELECT completed_at FROM spiderclaw_observer_recovery")).rows[0].completed_at).toBeNull();
  });
  it("accepts no credential fields, alternate origins or malformed request values", () => {
    for (const extra of [{ credential: old }, { api: "https://new.example/api" }, { api: "http://localhost/api" },
      { api: "http://127.0.0.1/api?x=1" }, { newHash: request.oldHash }]) {
      expect(() => parseRecoveryRequest({ ...request, ...extra })).toThrow();
    }
  });
  it("recovers a lost first response using only original-Hub issuance evidence and independent approval", async () => {
    await connection.pool.query("TRUNCATE spiderclaw_observer_pairing, spiderclaw_observer_issuance");
    const first = await fetch(`${api}${OBSERVER_PAIR_PATH.slice(4)}`, {
      method: "POST", headers: { "X-SpiderClaw-Pairing": "jacob" },
    });
    expect(first.status).toBe(201);
    // Intentionally discard the one-time plaintext reply: no desktop key or journal.
    await first.body?.cancel();
    expect((await pairObserver("original-hub")).kind).toBe("already-paired");
    await connection.pool.end();
    connection.pool = new pg.Pool({ host: dir, user: "fixture", database: "postgres" });
    const record = await inspectInitialObserverIssuance("original-hub", api);
    request = { ...request, ...record };
    expect((await post()).status).not.toBe(200);
    await expect(inspectInitialObserverIssuance("different-hub", api)).rejects.toThrow();
    await expect(approveObserverRecovery({ ...request, issuanceId: "9".repeat(32) }, "fixture-operator")).rejects.toThrow();
    await expect(approveObserverRecovery({ ...request, hubId: "different-hub" }, "fixture-operator")).rejects.toThrow();
    await approveObserverRecovery(request, "independent-original-hub-operator");
    // A different account must generate and obtain approval for its own candidate.
    expect((await post({ ...request, requestId: "a".repeat(32), newHash: hash("C".repeat(43)) })).status).toBe(403);
    expect((await post({ ...request, issuanceId: undefined })).status).toBe(403);
    const recovered = await (await post()).json();
    expect(recovered.kind).toBe("recovered");
    expect(await (await post()).json()).toEqual(recovered);
    expect(await readPairedObserver("original-hub", replacement, Date.now())).toBe("allowed");
    const evidence = await connection.pool.query(`SELECT i.*, r.previous_pairing, r.issuance_id AS recovery_issuance
      FROM spiderclaw_observer_issuance i JOIN spiderclaw_observer_recovery r ON r.issuance_id = i.issuance_id`);
    expect(evidence.rows[0].original_pairing).toEqual(evidence.rows[0].previous_pairing);
    expect(evidence.rows[0].recovery_issuance).toBe(record.issuanceId);
    expect(JSON.stringify(evidence.rows)).not.toContain(replacement);
    // Old issuance is retained, but cannot be used to claim a later reader was initially issued.
    await expect(inspectInitialObserverIssuance("original-hub", api)).rejects.toThrow();
    await expect(approveObserverRecovery({ ...request, requestId: "b".repeat(32) }, "fixture-operator")).rejects.toThrow();
  });
  it("fails before issuance if durable evidence cannot be stored, never backfills legacy provenance", async () => {
    await expect(inspectInitialObserverIssuance("original-hub", api)).rejects.toThrow();
    await connection.pool.query("TRUNCATE spiderclaw_observer_pairing, spiderclaw_observer_issuance");
    await connection.pool.query(`CREATE FUNCTION reject_initial_issuance() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN RAISE EXCEPTION 'synthetic evidence disk failure'; END $$`);
    await connection.pool.query(`CREATE TRIGGER reject_initial_issuance BEFORE INSERT ON spiderclaw_observer_issuance
      FOR EACH ROW EXECUTE FUNCTION reject_initial_issuance()`);
    try {
      const failed = await fetch(`${api}${OBSERVER_PAIR_PATH.slice(4)}`, {
        method: "POST", headers: { "X-SpiderClaw-Pairing": "jacob" },
      });
      expect(failed.status).toBe(503);
      expect(await failed.text()).not.toContain("credential");
      expect((await connection.pool.query("SELECT * FROM spiderclaw_observer_pairing")).rows).toEqual([]);
      expect((await connection.pool.query("SELECT * FROM spiderclaw_observer_issuance")).rows).toEqual([]);
    } finally { await connection.pool.query("DROP FUNCTION reject_initial_issuance() CASCADE"); }
  });
  it("cannot replace a changed initial issuance even when its hash has been reintroduced", async () => {
    await connection.pool.query("TRUNCATE spiderclaw_observer_pairing, spiderclaw_observer_issuance");
    await pairObserver("original-hub");
    request = { ...request, ...await inspectInitialObserverIssuance("original-hub", api) };
    await approveObserverRecovery(request, "fixture-operator");
    await connection.pool.query("UPDATE spiderclaw_observer_pairing SET paired_at = paired_at + interval '1 second'");
    expect(await recoverObserver(request)).toEqual({ kind: "denied" });
    await expect(inspectInitialObserverIssuance("original-hub", api)).rejects.toThrow();
    expect((await connection.pool.query("SELECT credential_hash FROM spiderclaw_observer_pairing")).rows[0].credential_hash).toBe(request.oldHash);
  });
});
