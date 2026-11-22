import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { expect, it } from "vitest";
import { evidenceHead, genesis, type Authority, type Projection } from "./authority";
import { postgresPilotStore } from "./store";

// Never use DATABASE_URL or fall back to shared database configuration.
const url = process.env.WL_PILOT_EPHEMERAL_TEST_URL;
it.skipIf(!url)("preserves a checkpoint through isolated PostgreSQL restore and rejects rollback", async () => {
  if (!url || new URL(url).pathname !== "/wl_pilot_ephemeral") throw new Error("Dedicated disposable pilot database required");
  const admin = new Pool({ connectionString: url });
  const client = await admin.connect();
  const a: Authority = {
    host: "pilot.example.test", deploymentId: "10000000-0000-4000-8000-000000000001", workspace: "fixture",
    owner: { subject: "user_test", email: "owner@example.test" }, suspended: false, support: null, hub: null,
    checkpoint: { count: 0, head: genesis },
  };
  const row: Projection = {
    id: "one", hubId: "fixture-hub", kind: "installation-observation", outcome: "reported",
    observedAt: "2026-11-21T06:59:00-05:00", receivedAt: "2026-11-21T12:00:00Z", digest: "a".repeat(64),
  };
  try {
    await client.query(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
    await client.query("INSERT INTO wl_pilot_binding(deployment_id,workspace,name) VALUES($1,$2,$3)", [a.deploymentId, a.workspace, "Synthetic pilot"]);
    await client.query("CREATE ROLE pilot_fixture_web NOLOGIN");
    await client.query("GRANT SELECT ON wl_pilot_binding,wl_pilot_evidence TO pilot_fixture_web");
    await client.query("GRANT INSERT ON wl_pilot_evidence,wl_pilot_support_audit TO pilot_fixture_web");
    const store = postgresPilotStore({ connect: async () => {
      const conn = await admin.connect();
      await conn.query("SET ROLE pilot_fixture_web");
      return { query: conn.query.bind(conn), release: () => conn.release(true) };
    } });
    expect(await store.snapshot(a)).toEqual({ name: "Synthetic pilot", records: [] });
    await expect(store.snapshot({ ...a, workspace: "other" })).rejects.toThrow("pilot_binding_unavailable");
    expect(await Promise.all([store.append(a, row, () => true), store.append(a, row, () => true)])).toEqual(expect.arrayContaining([true, false]));
    a.checkpoint = { count: 1, head: evidenceHead([row], 1) };
    expect((await store.snapshot(a)).records).toEqual([row]);
    await store.auditSupport(a, "ticket-one", "user_support");
    expect((await client.query("SELECT ticket FROM wl_pilot_support_audit")).rows).toEqual([{ ticket: "ticket-one" }]);
    await client.query("CREATE TEMP TABLE saved_copy AS TABLE wl_pilot_evidence");
    await client.query("DELETE FROM wl_pilot_evidence");
    await expect(store.snapshot(a)).rejects.toThrow("pilot_checkpoint_mismatch");
    await client.query("INSERT INTO wl_pilot_evidence OVERRIDING SYSTEM VALUE SELECT * FROM saved_copy");
    expect((await store.snapshot(a)).records).toEqual([row]);
    await client.query("UPDATE wl_pilot_evidence SET outcome='incomplete'");
    await expect(store.snapshot(a)).rejects.toThrow("pilot_checkpoint_mismatch");
  } finally {
    client.release();
    await admin.end();
  }
});
