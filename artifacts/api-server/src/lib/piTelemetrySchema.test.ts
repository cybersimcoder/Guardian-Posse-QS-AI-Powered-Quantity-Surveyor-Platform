import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { pool } from "@workspace/db";
import { ensurePiTelemetrySchema, PI_TELEMETRY_SCHEMA_CHECK_SQL } from "./piTelemetrySchema.js";

const schema = `pi_schema_test_${process.pid}_${Date.now()}`;
const isolated = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  options: `-c search_path=${schema}`,
  max: 2,
});

describe("explicit Pi telemetry schema bootstrap", () => {
  beforeAll(async () => { await pool.query(`CREATE SCHEMA ${schema}`); });
  afterAll(async () => {
    await isolated.end();
    await pool.query(`DROP SCHEMA ${schema} CASCADE`);
  });
  it("detects a missing schema without creating it", async () => {
    const result = await isolated.query(PI_TELEMETRY_SCHEMA_CHECK_SQL);
    expect(Object.values(result.rows[0]).every(value => value === false)).toBe(true);
  });
  it("creates the full schema, preserves legacy rows, and never invents enrollment", async () => {
    await ensurePiTelemetrySchema(isolated);
    const check = await isolated.query(PI_TELEMETRY_SCHEMA_CHECK_SQL);
    expect(Object.values(check.rows[0]).every(value => value === true)).toBe(true);
    await isolated.query("INSERT INTO pi_telemetry_nodes(node_id,label) VALUES('legacy-pi','Existing Pi')");
    await isolated.query("INSERT INTO pi_telemetry_packets(node_id,epoch_seq,payload) VALUES('legacy-pi',1,'{\"retained\":true}')");
    await ensurePiTelemetrySchema(isolated);
    const node = await isolated.query("SELECT label,owner_id,last_verified_at FROM pi_telemetry_nodes");
    expect(node.rows).toEqual([{ label: "Existing Pi", owner_id: null, last_verified_at: null }]);
    const packet = await isolated.query("SELECT payload,verified,crypto_status FROM pi_telemetry_packets");
    expect(packet.rows).toEqual([{ payload: { retained: true }, verified: false, crypto_status: "legacy" }]);
    expect((await isolated.query("SELECT count(*)::int AS n FROM pi_telemetry_node_keys")).rows[0].n).toBe(0);
  });
  it("serializes simultaneous initializers", async () => {
    await Promise.all([ensurePiTelemetrySchema(isolated), ensurePiTelemetrySchema(isolated)]);
    expect((await isolated.query("SELECT count(*)::int AS n FROM pi_telemetry_nodes")).rows[0].n).toBe(1);
  });
  it("skips DDL and advisory locks when the schema is already present", async () => {
    const freshPool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      options: `-c search_path=${schema}`,
      max: 2,
    });
    const queries: string[] = [];
    const origQuery = freshPool.query.bind(freshPool);
    freshPool.query = ((sqlText: unknown, ...rest: unknown[]) => {
      queries.push(String(typeof sqlText === "string" ? sqlText : (sqlText as { text?: string })?.text ?? ""));
      return (origQuery as (...a: unknown[]) => unknown)(sqlText, ...rest);
    }) as typeof freshPool.query;
    try {
      await ensurePiTelemetrySchema(freshPool);
      expect(queries.length).toBe(1);
      expect(queries[0]).not.toMatch(/ALTER TABLE|CREATE TABLE|UPDATE |pg_advisory_xact_lock/i);
      await ensurePiTelemetrySchema(freshPool);
      expect(queries.length).toBe(1);
    } finally {
      await freshPool.end();
    }
  });
});
