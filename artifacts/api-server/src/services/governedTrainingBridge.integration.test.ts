import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { pool } from "@workspace/db";
import { domainHash, emitGovernedTrainingEvent, ensureGovernedTrainingLedger } from "./governedTrainingBridge.js";

const enabled = process.env.EPHEMERAL_DATABASE_TESTS === "1" && Boolean(process.env.DATABASE_URL);
const suite = enabled ? describe : describe.skip;
const digest = (value: string) => domainHash("governed-training/test/v1", value);
const namespace = `governed-training-it-${randomUUID()}`;
const tenantId = `${namespace}:tenant`;
const actorId = `${namespace}:actor`;
const tenantHash = domainHash("governed-training/tenant/v1", tenantId);

suite("governed training ledger transaction boundary (ephemeral PostgreSQL)", () => {
  beforeAll(async () => {
    await ensureGovernedTrainingLedger();
  });

  it("serializes parallel emissions and makes concurrent retries one event", async () => {
    const base = {
      eventClass: "usage.completed" as const, tenantId, actorId,
      toolId: "test-tool", toolVersion: "v1", runHash: digest(`${namespace}:run`), inputHash: digest(`${namespace}:input`),
    };
    const sameKey = digest(`${namespace}:same-key`);
    const [first, replay] = await Promise.all([
      emitGovernedTrainingEvent({ ...base, idempotencyKey: sameKey }),
      emitGovernedTrainingEvent({ ...base, idempotencyKey: sameKey }),
    ]);
    expect(first.eventHash).toBe(replay.eventHash);
    const [second, third] = await Promise.all([
      emitGovernedTrainingEvent({ ...base, idempotencyKey: digest(`${namespace}:second`), runHash: digest(`${namespace}:second-run`) }),
      emitGovernedTrainingEvent({ ...base, idempotencyKey: digest(`${namespace}:third`), runHash: digest(`${namespace}:third-run`) }),
    ]);
    const rows = await pool.query(
      "SELECT event_hash, previous_event_hash FROM governed_training_event_ledger WHERE tenant_hash=$1 ORDER BY created_at, event_hash",
      [tenantHash],
    );
    expect(rows.rows).toHaveLength(3);
    const eventHashes = new Set(rows.rows.map((row: any) => row.event_hash));
    expect(rows.rows.filter((row: any) => eventHashes.has(row.previous_event_hash))).toHaveLength(2);
    expect([second.previousEventHash, third.previousEventHash]).toContain(first.eventHash);
  });
});