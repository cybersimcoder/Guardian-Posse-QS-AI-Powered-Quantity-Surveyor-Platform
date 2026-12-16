import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { canonicalize } from "@workspace/verigate-contract";
import { assertGovernorTestDatabase, governorTestPreflight } from "../../scripts/guardian-governor-test-isolation.js";

let pool: (typeof import("@workspace/db"))["pool"];
beforeAll(async () => {
  // Refuse even importing the application's pool until the disposable runner's
  // private marker, socket and process have been checked.
  await governorTestPreflight();
  ({ pool } = await import("@workspace/db"));
  await assertGovernorTestDatabase(pool);
});
afterAll(async () => { await pool?.end(); });

describe("disposable PostgreSQL SpiderClaw evidence", () => {
  it("waits for the database-wide DDL lock before creating SERIAL catalogue types", async () => {
    const { ensureSpiderclawSchema } = await import("./spiderclawSchema.js");
    const suffix = randomUUID().replaceAll("-", "");
    const table = `sc_schema_fixture_${suffix}`, key = `fixture-${suffix}`;
    const locker = await pool.connect();
    let pending: Promise<void> | undefined;
    try {
      await locker.query("BEGIN");
      await locker.query("SELECT pg_advisory_xact_lock(hashtext($1)::bigint)", [`gp:spiderclaw:schema:${key}`]);
      pending = ensureSpiderclawSchema(key, `CREATE TABLE IF NOT EXISTS ${table}(id SERIAL PRIMARY KEY)`);
      let waiting = false;
      for (let i = 0; i < 100; i++) {
        const { rows } = await pool.query("SELECT EXISTS(SELECT 1 FROM pg_locks WHERE locktype='advisory' AND NOT granted) AS waiting");
        if (rows[0].waiting) { waiting = true; break; }
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      expect(waiting).toBe(true);
      expect((await pool.query("SELECT to_regclass($1) AS present", [table])).rows[0].present).toBeNull();
      await locker.query("COMMIT");
      await pending;
      await Promise.all(Array.from({ length: 20 }, () => ensureSpiderclawSchema(key, `CREATE TABLE IF NOT EXISTS ${table}(id SERIAL PRIMARY KEY)`)));
      expect((await pool.query(`INSERT INTO ${table} DEFAULT VALUES RETURNING id`)).rows[0].id).toBe(1);
    } finally {
      await locker.query("ROLLBACK").catch(() => undefined); locker.release();
      await pending?.catch(() => undefined);
      await pool.query(`DROP TABLE IF EXISTS ${table}`);
    }
  });

  it("verifies actual keyed readback, rejects recomputed checksums, and retains no raw fixture content", async () => {
    const { logInference, verifyInferenceRecord } = await import("./inferenceAudit.js");
    const { hashGovernanceValue } = await import("./governance-action.js");
    const result = await logInference({
      userLabel: "legacy:synthetic-fixture-only", model: "fixture-not-a-model-call", route: "fixture/reported-observation",
      prompt: "RAW_FIXTURE_INPUT_DO_NOT_RETAIN", response: "RAW_FIXTURE_OUTPUT_DO_NOT_RETAIN",
      durationMs: 1, sourceKind: "external-reported",
    });
    expect(result).toMatchObject({ status: "RECORDED", governance: "LINKED", receiverAdmission: "NOT_VERIFIED" });
    const { rows: [row] } = await pool.query("SELECT * FROM sc_inference_audit WHERE id=$1", [result.id]);
    expect(JSON.stringify(row)).not.toContain("RAW_FIXTURE_");
    expect(await verifyInferenceRecord(row)).toMatchObject({ bindingValid: true, governance: "AUTHENTICATED", receiverAdmission: "NOT_VERIFIED" });
    row.receipt.recordedAt = new Date(0).toISOString();
    row.created_at = new Date(0);
    row.receipt_hash = hashGovernanceValue(canonicalize(row.receipt));
    expect(await verifyInferenceRecord(row)).toMatchObject({ bindingValid: true, governance: "UNVERIFIED" });
  });
});
