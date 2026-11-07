import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import { PublicTelemetryStore } from "./landingTelemetryStore.js";
import { landingTelemetrySnapshot } from "./landingTelemetry.js";
import { initializeRtosTimingSchema, installTimingApproval, admitRtosTiming, publicKeyId } from "./rtosTimingAdmission.js";
import { timingFixture } from "./__fixtures__/rtosTiming.js";

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("publication persistence and timing admission on real disposable PostgreSQL", () => {
beforeAll(async () => {
  if (process.env.EPHEMERAL_DATABASE_TESTS !== "1") throw new Error("Disposable database runner required");
  const result = await pool.query("SHOW data_directory");
  if (!String(result.rows[0].data_directory).includes("pg_ephemeral_")) throw new Error("Refusing non-fixture database");
  await new PublicTelemetryStore(pool, "platform").initialize();
  await initializeRtosTimingSchema(pool);
});

  it("retains exact event IDs/times across store reconstruction and another instance", async () => {
    const first = new PublicTelemetryStore(pool, "platform");
    const event = { id: randomUUID(), kind: "governance" as const, occurredAt: new Date().toISOString(),
      label: "Governed action authorized", policy: "Project-scoped Governor policy and authority",
      decision: "ALLOWED", receipt: "Durable governance receipt appended", assurance: "Fixture observation only" };
    await first.write(event);
    await first.write(event);
    const restored = await new PublicTelemetryStore(pool, "platform").read();
    expect(restored.filter(value => value.id === event.id)).toEqual([event]);
    expect((await new PublicTelemetryStore(pool, "sandbox").read()).some(value => value.id === event.id)).toBe(false);
    const snapshot = landingTelemetrySnapshot(new Date(Date.now() + 160000), restored);
    expect(snapshot.sources.find(source => source.id === "governance")?.state).toBe("stale");
    expect(snapshot.scope).toContain("shared durable");
  });
  it("excludes old/future metadata and prunes only its environment", async () => {
    const old = randomUUID(), future = randomUUID(), other = randomUUID();
    for (const [env, id, age] of [["platform", old, -960000], ["platform", future, 60000], ["sandbox", other, -960000]] as const) {
      await pool.query(`INSERT INTO public_landing_observations(environment,id,occurred_at,event)
        VALUES($1,$2,$3,$4::jsonb)`, [env, id, new Date(Date.now() + age), JSON.stringify({ id })]);
    }
    const store = new PublicTelemetryStore(pool, "platform");
    expect((await store.read()).some(event => [old, future].includes(event.id))).toBe(false);
    await store.prune();
    const rows = await pool.query("SELECT id FROM public_landing_observations WHERE id=ANY($1::uuid[])", [[old, other]]);
    expect(rows.rows.map(row => row.id)).toEqual([other]);
  });
  it("bounds restored history to 128 and keeps latest timestamps rather than replaying old events as new", async () => {
    await pool.query("DELETE FROM public_landing_observations WHERE environment='sandbox'");
    const store = new PublicTelemetryStore(pool, "sandbox");
    for (let n = 0; n < 135; n++) {
      const event = { id: randomUUID(), occurredAt: new Date(Date.now() - 1000 - n).toISOString(),
        kind: "cybersecurity" as const, label: "API boundary response observed", policy: "HTTP boundary",
        decision: "HTTP 200", receipt: "Process observation", assurance: "Fixture" };
      await store.write(event);
    }
    const restored = await new PublicTelemetryStore(pool, "sandbox").read();
    expect(restored).toHaveLength(128);
    expect(Date.parse(restored.at(-1)!.occurredAt)).toBeLessThan(Date.now());
  });
  it("commits a signed receipt and sanitized event atomically, retaining independent verification material", async () => {
    const f = timingFixture();
    await installTimingApproval(pool, f.approval, f.authorityPem, publicKeyId(f.authorityPem));
    await admitRtosTiming(pool, f.submit());
    const receipt = await pool.query("SELECT receipt FROM rtos_timing_receipts WHERE source_id=$1", [f.body.sourceId]);
    expect(receipt.rows[0].receipt.approval).toEqual(f.approval);
    expect(receipt.rows[0].receipt.authorityKeyId).toBe(publicKeyId(f.authorityPem));
    const events = await new PublicTelemetryStore(pool, "platform").read();
    const event = events.find(event => event.label === "Signed hosted POSIX timing observed");
    expect(event?.decision).toContain("WITHIN_DECLARED_BUDGET");
    expect(JSON.stringify(event)).not.toContain(f.body.ownerId);
    await expect(admitRtosTiming(pool, f.submit())).rejects.toMatchObject({ status: 409 });
    expect((await pool.query("SELECT count(*)::int AS n FROM rtos_timing_receipts WHERE source_id=$1",
      [f.body.sourceId])).rows[0].n).toBe(1);
  });
  it("rejects unknown sources and rolls back receipts whose publication cannot commit", async () => {
    const f = timingFixture();
    await expect(admitRtosTiming(pool, f.submit())).rejects.toMatchObject({ status: 403 });
    await installTimingApproval(pool, f.approval, f.authorityPem, publicKeyId(f.authorityPem));
    await pool.query(`CREATE FUNCTION reject_fixture_timing_publication() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.event->>'label'='Signed hosted POSIX timing observed' THEN
        RAISE EXCEPTION 'fixture publication denied'; END IF; RETURN NEW; END $$;
      CREATE TRIGGER fixture_timing_publication BEFORE INSERT ON public_landing_observations
      FOR EACH ROW EXECUTE FUNCTION reject_fixture_timing_publication();`);
    try { await expect(admitRtosTiming(pool, f.submit())).rejects.toThrow(); }
    finally { await pool.query("DROP TRIGGER fixture_timing_publication ON public_landing_observations; DROP FUNCTION reject_fixture_timing_publication();"); }
    expect((await pool.query("SELECT count(*)::int AS n FROM rtos_timing_receipts WHERE source_id=$1",
      [f.body.sourceId])).rows[0].n).toBe(0);
  });
  it("serializes duplicate admission and honors signed revocation without losing historical evidence", async () => {
    const f = timingFixture();
    await installTimingApproval(pool, f.approval, f.authorityPem, publicKeyId(f.authorityPem));
    const results = await Promise.allSettled([admitRtosTiming(pool, f.submit()), admitRtosTiming(pool, f.submit())]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
    const revoked = f.approve({ ...f.body, enabled: false, sequence: 2 });
    await installTimingApproval(pool, revoked, f.authorityPem, publicKeyId(f.authorityPem));
    await expect(installTimingApproval(pool, f.approval, f.authorityPem, publicKeyId(f.authorityPem))).rejects.toMatchObject({ status: 409 });
    await expect(admitRtosTiming(pool, f.submit({ ...f.measurement, runId: randomUUID() }))).rejects.toMatchObject({ status: 403 });
    expect((await pool.query("SELECT count(*)::int AS n FROM rtos_timing_receipts WHERE source_id=$1",
      [f.body.sourceId])).rows[0].n).toBe(1);
  });
});
