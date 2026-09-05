import { beforeAll, describe, expect, it } from "vitest";
import { pool } from "@workspace/db";
import { domainHash, emitGovernedTrainingEvent, ensureGovernedTrainingLedger } from "./governedTrainingBridge.js";

const enabled = process.env.EPHEMERAL_DATABASE_TESTS === "1" && Boolean(process.env.DATABASE_URL);
const suite = enabled ? describe : describe.skip;
const digest = (value: string) => domainHash("governed-training/test/v1", value);

suite("governed training ledger transaction boundary (ephemeral PostgreSQL)", () => {
  beforeAll(async () => {
    await ensureGovernedTrainingLedger();
    await pool.query("DELETE FROM governed_training_event_ledger");
  });

  it("serializes parallel emissions and makes concurrent retries one event", async () => {
    const base = {
      eventClass: "usage.completed" as const, tenantId: "tenant-test", actorId: "actor-test",
      toolId: "test-tool", toolVersion: "v1", runHash: digest("run"), inputHash: digest("input"),
    };
    const sameKey = digest("same-key");
    const [first, replay] = await Promise.all([
      emitGovernedTrainingEvent({ ...base, idempotencyKey: sameKey }),
      emitGovernedTrainingEvent({ ...base, idempotencyKey: sameKey }),
    ]);
    expect(first.eventHash).toBe(replay.eventHash);
    const [second, third] = await Promise.all([
      emitGovernedTrainingEvent({ ...base, idempotencyKey: digest("second"), runHash: digest("second-run") }),
      emitGovernedTrainingEvent({ ...base, idempotencyKey: digest("third"), runHash: digest("third-run") }),
    ]);
    const rows = await pool.query("SELECT event_hash, previous_event_hash FROM governed_training_event_ledger ORDER BY created_at, event_hash");
    expect(rows.rows).toHaveLength(3);
    expect(rows.rows.filter((row: any) => row.previous_event_hash === null)).toHaveLength(1);
    expect([second.previousEventHash, third.previousEventHash]).toContain(first.eventHash);
  });
});