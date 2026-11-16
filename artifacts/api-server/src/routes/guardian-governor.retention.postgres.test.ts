import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "@workspace/db";
import { assertGovernorTestDatabase } from "../../scripts/guardian-governor-test-isolation.js";

const tables = [
  "guardian_governor_agents", "guardian_governor_tools", "guardian_governor_policies",
  "guardian_governor_proposals", "guardian_governor_approvals", "guardian_governor_receipts",
];
const fixtures = [
  "(project_id,agent_id,status) VALUES($1,'fixture-agent','revoked')",
  "(project_id,tool_id,action_scopes,status) VALUES($1,'fixture-tool',ARRAY['record'],'revoked')",
  "(project_id,version,digest,document,enabled) VALUES($1,1,'fixture-digest','{}',false)",
  `(project_id,proposal_id,agent_id,tool_id,action,payload,payload_hash,policy_digest,policy_version,
    approval_required,state,lease_id,lease_expires_at)
    VALUES($1,'fixture-proposal','a','t','record','{}','h','d',1,false,'expired','l',now())`,
  `(project_id,proposal_id,agent_id,tool_id,action,payload_hash,policy_digest,policy_version,receipt_id)
    VALUES($1,'fixture-proposal','a','t','record','h','d',1,1)`,
  `(project_id,sequence,event_type,outcome,actor,detail,predecessor_hash,receipt_hash)
    VALUES($1,1,'fixture.recorded','recorded','fixture@example.invalid','{"retained":true}','genesis','fixture-hash')`,
];
const enabled = process.env.EPHEMERAL_DATABASE_TESTS === "1" || Boolean(process.env.GUARDIAN_GOVERNOR_TEST_ROOT);
const restriction = { code: expect.stringMatching(/^(23001|23503)$/) };
describe.runIf(enabled)("Governor database retention in verified disposable PostgreSQL", () => {
  const ids: number[] = [];
  let migration: string;
  beforeAll(async () => {
    await assertGovernorTestDatabase(pool);
    migration = await readFile(new URL("../../../../lib/db/scripts/retain-governor-project-history.sql", import.meta.url), "utf8");
  });
  afterAll(async () => {
    if (ids.length) {
      for (const table of tables) await pool.query(`DELETE FROM ${table} WHERE project_id=ANY($1::int[])`, [ids]);
      await pool.query("DELETE FROM qs_projects WHERE id=ANY($1::int[])", [ids]);
    }
    await pool.end();
  });
  async function project() {
    const result = await pool.query(
      "INSERT INTO qs_projects(name,owner_email,status) VALUES('database-retention-fixture','fixture@example.invalid','active') RETURNING id",
    );
    const id = result.rows[0].id as number;
    ids.push(id);
    return id;
  }
  async function waitForLock(blocker: number) {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      const result = await pool.query("SELECT 1 FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid))", [blocker]);
      if (result.rows.length) return;
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    throw new Error("Expected PostgreSQL lock waiter was not observed");
  }
  it("declares six validated, nondeferrable RESTRICT project foreign keys in the actual schema", async () => {
    const result = await pool.query(
      `SELECT c.conrelid::regclass::text AS child, c.confdeltype, c.convalidated, c.condeferrable
       FROM pg_constraint c WHERE c.contype='f' AND c.confrelid='qs_projects'::regclass
       AND c.conrelid=ANY($1::regclass[]) ORDER BY child`, [tables],
    );
    expect(result.rows).toHaveLength(6);
    for (const row of result.rows) expect(row).toMatchObject({ confdeltype: "r", convalidated: true, condeferrable: false });
  });
  it.each(tables)("blocks direct SQL project deletion and retains exact %s rows", async table => {
    const id = await project();
    await pool.query(`INSERT INTO ${table} ${fixtures[tables.indexOf(table)]}`, [id]);
    const before = (await pool.query(`SELECT * FROM ${table} WHERE project_id=$1`, [id])).rows;
    await expect(pool.query("DELETE FROM qs_projects WHERE id=$1", [id])).rejects.toMatchObject(restriction);
    expect((await pool.query(`SELECT * FROM ${table} WHERE project_id=$1`, [id])).rows).toEqual(before);
    expect((await pool.query("SELECT id FROM qs_projects WHERE id=$1", [id])).rows).toHaveLength(1);
  });
  it("allows history-free deletion while governed projects remain", async () => {
    const id = await project();
    expect((await pool.query("DELETE FROM qs_projects WHERE id=$1 RETURNING id", [id])).rowCount).toBe(1);
  });
  it("rolls back an entire multi-project DELETE when any project has history", async () => {
    const empty = await project();
    const retained = await project();
    await pool.query(`INSERT INTO ${tables[0]} ${fixtures[0]}`, [retained]);
    await expect(pool.query("DELETE FROM qs_projects WHERE id=ANY($1::int[])", [[empty, retained]]))
      .rejects.toMatchObject(restriction);
    expect((await pool.query("SELECT id FROM qs_projects WHERE id=ANY($1::int[])", [[empty, retained]])).rows).toHaveLength(2);
  });
  it("waits for a child writer then rejects direct deletion after its commit", async () => {
    const id = await project();
    const writer = await pool.connect();
    let deletion: Promise<unknown> | undefined;
    try {
      await writer.query("BEGIN");
      const pid = (await writer.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
      await writer.query(`INSERT INTO ${tables[0]} ${fixtures[0]}`, [id]);
      deletion = pool.query("DELETE FROM qs_projects WHERE id=$1", [id]).then(
        () => "unexpected-deletion", error => error.code,
      );
      await waitForLock(pid);
      await writer.query("COMMIT");
      expect(await deletion).toMatch(/^(23001|23503)$/);
      expect((await pool.query(`SELECT * FROM ${tables[0]} WHERE project_id=$1`, [id])).rows).toHaveLength(1);
    } finally {
      await writer.query("ROLLBACK");
      writer.release();
      await deletion;
    }
  }, 15000);
  it("rejects a later child insert after a history-free deletion wins", async () => {
    const id = await project();
    const remover = await pool.connect();
    let insertion: Promise<unknown> | undefined;
    try {
      await remover.query("BEGIN");
      const pid = (await remover.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
      await remover.query("DELETE FROM qs_projects WHERE id=$1", [id]);
      insertion = pool.query(`INSERT INTO ${tables[0]} ${fixtures[0]}`, [id]).then(
        () => "unexpected-insert", error => error.code,
      );
      await waitForLock(pid);
      await remover.query("COMMIT");
      expect(await insertion).toBe("23503");
    } finally {
      await remover.query("ROLLBACK");
      remover.release();
      await insertion;
    }
  }, 15000);
  async function legacy(run: (client: PoolClient, schema: string) => Promise<void>) {
    const client = await pool.connect();
    const schema = `retention_${randomUUID().replaceAll("-", "")}`;
    try {
      await client.query(`CREATE SCHEMA ${schema}`);
      await client.query(`SET search_path TO ${schema}`);
      await client.query("CREATE TABLE qs_projects(id integer PRIMARY KEY); INSERT INTO qs_projects VALUES(1),(2)");
      for (const table of tables) {
        await client.query(`CREATE TABLE ${table}(
          id integer PRIMARY KEY, project_id integer NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE,
          evidence jsonb NOT NULL)`);
        await client.query(`INSERT INTO ${table} VALUES(1,1,'{"retained":"exact"}')`);
      }
      await run(client, schema);
    } finally {
      await client.query("ROLLBACK");
      await client.query("RESET search_path");
      await client.query(`DROP SCHEMA ${schema} CASCADE`);
      client.release();
    }
  }
  it("migrates actual legacy CASCADE constraints atomically without changing evidence and is repeatable", async () => {
    await legacy(async (client, schema) => {
      const before = [];
      for (const table of tables) before.push(await client.query(`SELECT * FROM ${table}`));
      await client.query("BEGIN");
      await client.query("DELETE FROM qs_projects WHERE id=1");
      for (const table of tables) expect((await client.query(`SELECT * FROM ${table}`)).rows).toEqual([]);
      await client.query("ROLLBACK");
      await client.query(migration);
      await client.query(migration);
      const constraints = await client.query(
        `SELECT confdeltype FROM pg_constraint WHERE contype='f' AND connamespace=$1::regnamespace`, [schema],
      );
      expect(constraints.rows).toHaveLength(6);
      expect(constraints.rows.every(row => row.confdeltype === "r")).toBe(true);
      for (const [index, table] of tables.entries()) {
        await expect(client.query("DELETE FROM qs_projects WHERE id=1")).rejects.toMatchObject(restriction);
        expect((await client.query(`SELECT * FROM ${table}`)).rows).toEqual(before[index].rows);
      }
      expect((await client.query("DELETE FROM qs_projects WHERE id=2")).rowCount).toBe(1);
    });
  });
  it("times out behind a busy final table and rolls back every earlier replacement", async () => {
    await legacy(async (client, schema) => {
      const blocker = await pool.connect();
      try {
        await blocker.query("BEGIN");
        await blocker.query(`LOCK TABLE ${schema}.${tables.at(-1)} IN ACCESS SHARE MODE`);
        await expect(client.query(migration)).rejects.toMatchObject({ code: "55P03" });
        await client.query("ROLLBACK");
        const constraints = await client.query(
          "SELECT confdeltype FROM pg_constraint WHERE contype='f' AND connamespace=$1::regnamespace", [schema],
        );
        expect(constraints.rows).toHaveLength(6);
        expect(constraints.rows.every(row => row.confdeltype === "c")).toBe(true);
      } finally {
        await blocker.query("ROLLBACK");
        blocker.release();
      }
    });
  }, 15000);
  it.each(["missing-table", "wrong-target", "unexpected-delete-action"])("refuses %s and rolls back earlier changes", async drift => {
    await legacy(async (client, schema) => {
      const table = tables.at(-1)!;
      if (drift === "missing-table") await client.query(`DROP TABLE ${table}`);
      else {
        await client.query(`ALTER TABLE ${table} DROP CONSTRAINT ${table}_project_id_fkey`);
        if (drift === "wrong-target") await client.query("CREATE TABLE foreign_projects(id integer PRIMARY KEY); INSERT INTO foreign_projects VALUES(1)");
        await client.query(`ALTER TABLE ${table} ADD FOREIGN KEY(project_id) REFERENCES
          ${drift === "wrong-target" ? "foreign_projects" : "qs_projects"}(id)
          ON DELETE ${drift === "wrong-target" ? "CASCADE" : "SET NULL"}`);
      }
      await expect(client.query(migration)).rejects.toThrow();
      await client.query("ROLLBACK");
      const first = await client.query(
        `SELECT confdeltype FROM pg_constraint WHERE conrelid=$1::regclass AND contype='f'`, [`${schema}.${tables[0]}`],
      );
      expect(first.rows).toEqual([{ confdeltype: "c" }]);
      expect((await client.query(`SELECT evidence FROM ${tables[0]}`)).rows).toEqual([{ evidence: { retained: "exact" } }]);
    });
  });
});
