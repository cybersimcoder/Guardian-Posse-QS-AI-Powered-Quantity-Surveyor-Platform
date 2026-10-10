"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const custody = require("./mac-api-account-custody-readonly.cjs");
const discovery = require("./mac-same-cluster-account-discovery-readonly.cjs");
const cluster = "123456789", bound = "fixture_hub", oid = "123";
const approval = {
  expectedClusterFingerprint: custody.fingerprint("pg-system-identifier", cluster),
  expectedBoundDatabaseFingerprint: discovery.databaseFingerprint(cluster, oid, bound)
};
const table = { oid: "456", schema: "public", kind: "r", rls: false, forced: false, children: false };
function fixture(rows = [{ database: "archive_hub", oid: "124", connectable: true }], options = {}) {
  const calls = [];
  const context = { cluster, database: bound, databaseOid: oid, read(database, sql) {
    calls.push({ database, sql });
    assert.match(sql, /AS same_cluster\n\\gset\n\\if :same_cluster/);
    assert.match(sql, /\\else\nSELECT pg_catalog\.json_build_object\('guard'/);
    assert.match(sql, /\\endif$/);
    assert.ok(sql.indexOf("\\if :same_cluster") < sql.indexOf("'otherDatabases'") ||
      !sql.includes("'otherDatabases'"));
    if (options.mismatch) return { guard: "CLUSTER_SESSION_MISMATCH" };
    if (options.accessDenied) throw Object.assign(Error("private-value"), {
      code: "LOCAL_SQL_ACCESS_OR_QUERY_UNAVAILABLE" });
    if (sql.includes("'otherDatabases'")) return { otherDatabases: rows };
    const row = rows.find(r => r.database === database);
    if (sql.includes("'accountCount'")) return { safe: true, accountCount: options.count ?? "5" };
    return { database, databaseOid: options.changedOid ? "999" : row.oid,
      tables: options.tables ?? [table] };
  } };
  return { calls, context };
}
test("wider inspection requires BOTH explicit fingerprints before any native operation", async () => {
  for (const b of [undefined, {}, { expectedClusterFingerprint: approval.expectedClusterFingerprint },
    { ...approval, expectedBoundDatabaseFingerprint: "bad" }])
    await assert.rejects(discovery.collect({ approvalBinding: b, execute: () => assert.fail("No process") }),
      e => e.code === "DISCOVERY_APPROVAL_BINDING_REQUIRED");
});
test("different cluster or API database stops before catalog discovery", async () => {
  for (const [patch, code] of [
    [{ cluster: "999" }, "APPROVED_CLUSTER_FINGERPRINT_MISMATCH"],
    [{ databaseOid: "999" }, "APPROVED_API_DATABASE_FINGERPRINT_MISMATCH"]
  ]) {
    const f = fixture();
    await assert.rejects(discovery.discover({ ...f.context, ...patch }, approval), e => e.code === code);
    assert.equal(f.calls.length, 0);
  }
});
test("catalog is non-template only, excludes bound OID and refuses oversized or duplicate catalogs", async () => {
  const sql = discovery.catalogSql(oid);
  assert.match(sql, /WHERE NOT datistemplate/);
  assert.match(sql, /oid <> 123::pg_catalog\.oid/);
  assert.match(sql, /LIMIT 13/);
  assert.throws(() => discovery.catalogSql("1;SELECT 1"));
  for (const [rows, code] of [
    [Array.from({ length: 13 }, (_, i) => ({ oid: String(200 + i), database: `db_${i}`, connectable: true })),
      "CLUSTER_DATABASE_COUNT_EXCEEDS_BOUND"],
    [[{ oid: "124", database: "archive_hub", connectable: true },
      { oid: "124", database: "duplicate_hub", connectable: true }], "CLUSTER_DATABASE_CATALOG_UNVERIFIED"],
    [[{ oid, database: bound, connectable: true }], "CLUSTER_DATABASE_CATALOG_UNVERIFIED"]
  ]) {
    const f = fixture(rows);
    await assert.rejects(discovery.discover(f.context, approval), e => e.code === code);
    assert.equal(f.calls.length, 1);
  }
});
test("counts return only fingerprints and aggregates; maintenance DB remains eligible", async () => {
  const f = fixture([{ database: "postgres", oid: "124", connectable: true },
    { database: "archive_hub", oid: "125", connectable: true }]);
  const result = await discovery.discover(f.context, approval), text = JSON.stringify(result);
  assert.equal(result.length, 2);
  assert.equal(result[0].accountCount, 5);
  assert.equal(text.includes("archive_hub"), false);
  assert.equal(text.includes("postgres"), false);
  assert.ok(result.every(r => /^[a-f0-9]{64}$/.test(r.databaseFingerprint)));
  assert.ok(f.calls.every(c => !/\b(?:INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|COPY)\b/i.test(c.sql)));
});
test("nonconnectable and unsafe libpq names produce explicit uncounted entries without connecting", async () => {
  const f = fixture([{ database: "disabled_hub", oid: "124", connectable: false },
    { database: "host=remote dbname=other", oid: "125", connectable: true }]);
  const result = await discovery.discover(f.context, approval);
  assert.equal(f.calls.length, 1);
  assert.equal(result[0].countStatus, "DATABASE_NOT_CONNECTABLE");
  assert.equal(result[1].countStatus, "DATABASE_NAME_REQUIRES_PRIVATE_REVIEW");
  assert.ok(result.every(r => r.accountCount === null && r.accountTablePresent === null));
});
test("missing, ambiguous, RLS, views and inherited tables never get counted", async () => {
  for (const [tables, expected] of [
    [[], "ACCOUNT_TABLE_NOT_PRESENT"], [[table, table], "ACCOUNT_TABLE_AMBIGUOUS"],
    [[{ ...table, rls: true }], "ACCOUNT_TABLE_REQUIRES_PRIVATE_REVIEW"],
    [[{ ...table, kind: "v" }], "ACCOUNT_TABLE_REQUIRES_PRIVATE_REVIEW"],
    [[{ ...table, children: true }], "ACCOUNT_TABLE_REQUIRES_PRIVATE_REVIEW"]
  ]) {
    const f = fixture(undefined, { tables }), result = await discovery.discover(f.context, approval);
    assert.equal(result[0].countStatus, expected);
    assert.equal(result[0].accountCount, null);
    assert.equal(f.calls.length, 2);
  }
});
test("per-session cluster mismatch, changed database OID and failed local auth stop rather than widening access", async () => {
  for (const [options, code] of [
    [{ mismatch: true }, "DISCOVERY_CLUSTER_SESSION_MISMATCH"],
    [{ changedOid: true }, "DISCOVERY_DATABASE_IDENTITY_CHANGED"],
    [{ accessDenied: true }, "LOCAL_SQL_ACCESS_OR_QUERY_UNAVAILABLE"],
    [{ count: "-1" }, "DISCOVERY_COUNT_UNVERIFIED"]
  ]) {
    const f = fixture(undefined, options);
    await assert.rejects(discovery.discover(f.context, approval), e => e.code === code);
    assert.equal(JSON.stringify(discovery.failure({ code, message: "private-value" })).includes("private-value"), false);
  }
});
test("SQL guard rejects raw input and encloses table queries in the matching-cluster branch", () => {
  assert.throws(() => discovery.guardedSql("123';SELECT 1", custody.TABLE_SQL));
  const sql = discovery.guardedSql(cluster, custody.TABLE_SQL);
  assert.ok(sql.indexOf("\\if :same_cluster") < sql.indexOf("'tables'"));
});
test("new rendered macro bundles both modules and refuses unsupported hosts without SQL", () => {
  const { build, render } = require("./render-mac-api-account-custody-readonly.cjs");
  const { spawnSync } = require("node:child_process");
  const options = { discoveryBinding: approval }, { command } = build(options);
  const marker = "GP_SAME_CLUSTER_ACCOUNT_DISCOVERY_READONLY";
  const body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf(marker));
  const syntax = spawnSync(process.execPath, ["--check", "--input-type=commonjs"], { input: body, encoding: "utf8" });
  assert.equal(syntax.status, 0, syntax.stderr);
  assert.match(render(options), /SAME_CLUSTER_ACCOUNT_METADATA_OBSERVED/);
  assert.doesNotMatch(render(options), /<(?:script|link|img)[^>]+(?:src|href)=/i);
  if (process.platform !== "darwin" || !process.getuid?.()) {
    const run = spawnSync(process.execPath, ["--input-type=commonjs"], { input: body, encoding: "utf8", timeout: 5000 });
    assert.equal(run.status, 1);
    const result = JSON.parse(run.stdout);
    assert.equal(result.reason, "NATIVE_MAC_NONROOT_REQUIRED");
    assert.equal(result.schema, "gp.mac-api.same-cluster-account-discovery.v1");
  }
});
