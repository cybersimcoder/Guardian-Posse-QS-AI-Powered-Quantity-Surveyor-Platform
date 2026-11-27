import test from "node:test";
import assert from "node:assert/strict";
import { checkDatabase, databaseTarget } from "./windows-install-database.mjs";

const local = "postgresql://operator:synthetic@localhost:5432/gp_fixture";
function fixture({ missing = false, tables = 0, error, wrongIdentity = false, queryError } = {}) {
  const events = [];
  let attempts = 0;
  class Client {
    constructor(config) { this.url = config.connectionString; events.push(["client", this.url]); }
    async connect() {
      events.push(["connect"]);
      if (error) throw error;
      if (missing && ++attempts === 1) throw Object.assign(Error("missing"), { code: "3D000" });
    }
    async query(sql) {
      events.push(["query", sql]);
      if (queryError) throw Object.assign(Error("synthetic query error"), { code: "42501" });
      if (sql.startsWith("SELECT current_database()")) {
        return { rows: [{ database: wrongIdentity ? "other" : "gp_fixture", role: "operator" }] };
      }
      return { rows: [{ count: tables }] };
    }
    async end() { events.push(["end"]); }
  }
  return { Client, events };
}
const prepare = { connectionString: local, mode: "prepare", confirmation: "gp_fixture" };

test("exact application role and database are authenticated without schema effects", async () => {
  const f = fixture();
  const result = await checkDatabase({ connectionString: local, ...f });
  assert.equal(result.authenticated, true);
  assert.equal(result.schemaApplied, false);
  assert.ok(!f.events.some(([kind, sql]) => kind === "query" && /CREATE|ALTER|DROP/.test(sql)));
});
test("schema preparation rejects absent/wrong confirmation before opening a connection", async () => {
  const f = fixture();
  await assert.rejects(checkDatabase({ ...prepare, confirmation: "wrong", ...f }), /exact confirmed/);
  assert.equal(f.events.length, 0);
});
test("authentication failures never retry another role or disclose server error details", async () => {
  const f = fixture({ error: Object.assign(Error("synthetic-password-sensitive"), { code: "28P01" }) });
  await assert.rejects(checkDatabase({ ...prepare, createLocal: true, ...f }), (error) => {
    assert.match(error.message, /28P01/);
    assert.doesNotMatch(error.message, /sensitive|synthetic-password/);
    return true;
  });
  assert.equal(f.events.filter(([kind]) => kind === "client").length, 1);
});
test("driver errors without SQLSTATE also withhold arbitrary server details", async () => {
  await assert.rejects(checkDatabase({ ...prepare, ...fixture({ error: Error("synthetic-password-sensitive") }) }), (error) => {
    assert.match(error.message, /details withheld/);
    assert.doesNotMatch(error.message, /synthetic-password|sensitive/);
    return true;
  });
});
test("verify cannot create even a missing local database", async () => {
  const f = fixture({ missing: true });
  await assert.rejects(checkDatabase({ connectionString: local, createLocal: true, ...f }), /3D000/);
  assert.ok(!f.events.some(([kind, sql]) => kind === "query" && /CREATE/.test(sql)));
});
test("only confirmed local preparation can create a missing database", async () => {
  const f = fixture({ missing: true });
  const result = await checkDatabase({ ...prepare, createLocal: true, ...f });
  assert.equal(result.created, true);
  assert.ok(f.events.some(([kind, sql]) => kind === "query" && sql === 'CREATE DATABASE "gp_fixture"'));
});
test("remote missing database is never auto-created", async () => {
  const f = fixture({ missing: true });
  await assert.rejects(checkDatabase({ ...prepare, connectionString: local.replace("localhost", "db.example") + "?sslmode=verify-full",
    createLocal: true, ...f }), /3D000/);
  assert.ok(!f.events.some(([kind, sql]) => kind === "query" && /CREATE/.test(sql)));
});
test("populated targets require both real backup bytes and recovery attestation", async () => {
  for (const options of [
    {}, { backup: "synthetic.dump", inspectBackup: () => ({ isFile: () => true, size: 10 }) },
    { backupVerified: true, backup: "empty.dump", inspectBackup: () => ({ isFile: () => true, size: 0 }) },
    { backupVerified: true, backup: "folder", inspectBackup: () => ({ isFile: () => false, size: 10 }) },
  ]) {
    await assert.rejects(checkDatabase({ ...prepare, ...fixture({ tables: 5 }), ...options }), /Populated database/);
  }
});
test("explicit backup/recovery evidence admits populated target preparation, not schema execution", async () => {
  const result = await checkDatabase({ ...prepare, ...fixture({ tables: 5 }), backup: "synthetic.dump",
    backupVerified: true, inspectBackup: () => ({ isFile: () => true, size: 10 }) });
  assert.equal(result.authenticated, true);
  assert.equal(result.schemaApplied, false);
});
test("wrong database identity and failed queries stop preparation", async () => {
  await assert.rejects(checkDatabase({ ...prepare, ...fixture({ wrongIdentity: true }) }), /identity/);
  await assert.rejects(checkDatabase({ ...prepare, ...fixture({ queryError: true }) }), /42501/);
});
test("database names, credentials, query overrides, and remote TLS fail closed", () => {
  for (const url of [
    "postgresql://localhost/gp_fixture", "postgresql://operator@./gp_fixture",
    "postgresql://operator@localhost/gp%2Fother", `${local}?host=other`,
    `${local}?dbname=other`, `${local}?options=-c%20search_path=other`,
    local.replace("localhost", "db.example"),
    local.replace("localhost", "db.example") + "?sslmode=no-verify",
    `${local}\nOTHER=value`,
  ]) assert.throws(() => databaseTarget(url));
  assert.equal(databaseTarget(local).database, "gp_fixture");
});
