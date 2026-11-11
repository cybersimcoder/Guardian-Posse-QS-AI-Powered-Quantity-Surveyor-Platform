import { afterAll, beforeAll, expect, it } from "vitest";
import { pool } from "@workspace/db";
import type { PoolClient } from "pg";
import { LSOA_SESSION_UPGRADE_SQL, LSOA_CONNECTION_CHECK_SQL, isLsoaStorageFailure } from "./lsoaSessionSchema";

let client: PoolClient;
beforeAll(async () => {
  client = await pool.connect();
  await client.query("BEGIN");
  // Connection-local temporary tables shadow public tables; no real sessions are read or modified.
  await client.query("CREATE TEMP TABLE lsoa_sessions (session_id TEXT PRIMARY KEY) ON COMMIT DROP");
  await client.query("CREATE TEMP TABLE lsoa_session_relay_credentials (credential_hash TEXT) ON COMMIT DROP");
  await client.query("INSERT INTO lsoa_sessions VALUES ('isolated-legacy-fixture')");
});
afterAll(async () => { if (client) { await client.query("ROLLBACK"); client.release(); } });

it("upgrades an older session table twice without removing its retained record", async () => {
  await client.query(LSOA_SESSION_UPGRADE_SQL);
  await client.query(LSOA_SESSION_UPGRADE_SQL);
  const result = await client.query("SELECT session_id, os, agent_ip, qualification_hash FROM lsoa_sessions");
  expect(result.rows).toEqual([{ session_id: "isolated-legacy-fixture", os: null, agent_ip: null, qualification_hash: null }]);
  expect((await client.query(LSOA_CONNECTION_CHECK_SQL)).rows).toEqual([]);
});

it("classifies storage failures without exposing raw database errors", () => {
  expect(isLsoaStorageFailure({ code: "42703" })).toBe(true);
  expect(isLsoaStorageFailure({ code: "42P01" })).toBe(true);
  expect(isLsoaStorageFailure(new Error("unrelated"))).toBe(false);
});
