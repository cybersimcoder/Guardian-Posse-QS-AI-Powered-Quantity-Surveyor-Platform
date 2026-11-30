"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const c = require("./mac-api-account-custody-readonly.cjs");
const table = { oid: "456", schema: "public", kind: "r", rls: false, forced: false, children: false };
const binding = { serverPort: 5432, serverVersion: "160003", cluster: "123456789",
  bindings: [{ database: "fixture_hub", pid: 99 }] };

function fixture(overrides = {}) {
  const calls = [];
  let peerScans = 0;
  const execute = (exe, args, options) => {
    calls.push({ exe, args, options });
    let stdout;
    if (exe === "/usr/bin/which") stdout = "/fixture/psql\n";
    else if (exe === "lsof" && args.includes("-iTCP:18080")) stdout = "p40\ncnode\n";
    else if (exe === "lsof" && args.includes("cwd")) stdout = "p40\nu501\nfcwd\nn" +
      (overrides.cwd || "/fixture/hub/artifacts/api-server") + "\n";
    else if (exe === "lsof" && args.includes("-iTCP:5432")) stdout = "p50\ncpostgres\n";
    else if (exe === "lsof" && args.includes("-U")) stdout = "p50\nn/private/tmp/.s.PGSQL.5432\n";
    else if (exe === "lsof") {
      peerScans++;
      stdout = overrides.peersChanged && peerScans > 1
        ? "p40\nn127.0.0.1:50001->127.0.0.1:5432\n"
        : "p40\nn127.0.0.1:50000->127.0.0.1:5432\n";
    }
    else if (exe === "/fixture/psql") {
      if (overrides.accessDenied) return { status: 2, stdout: "private-value", stderr: "private-value" };
      if (options.input.includes("pg_stat_activity")) stdout = JSON.stringify(overrides.binding || binding);
      else if (options.input.includes("'readOnly'")) stdout = JSON.stringify({
        database: "fixture_hub", databaseOid: "123", readOnly: "on", cluster: "123456789",
        ...overrides.identity });
      else if (options.input.includes("'accountCount'")) stdout = JSON.stringify(overrides.count || { safe: true, accountCount: "8" });
      else stdout = JSON.stringify({ database: "fixture_hub", databaseOid: "123",
        tables: overrides.tables ?? [table] });
    } else throw Error("Unexpected fixture command");
    return { status: 0, stdout };
  };
  let socketStats = 0;
  const io = { realpathSync: p => p, lstatSync: p => ({
    uid: 501, mode: 0o100755, dev: 1,
    ino: p.endsWith(".s.PGSQL.5432") && ++socketStats > 1 && overrides.socketChanged ? 3 : 2,
    isSocket: () => p.endsWith(".s.PGSQL.5432"),
    isFile: () => p === "/fixture/psql"
  }) };
  return { calls, deps: { platform: "darwin", uid: 501, username: "fixture_owner",
    envPath: "/fixture/bin", fs: io, execute } };
}
test("only observed loopback client sessions to 5432 are eligible", () => {
  const peers = c.apiPeers("n127.0.0.1:50000->127.0.0.1:5432\n" +
    "n[::1]:50001->[::1]:5432\nn127.0.0.1:18080->127.0.0.1:50002\n" +
    "n127.0.0.1:50003->192.0.2.1:5432\nn127.0.0.1:50004->127.0.0.1:7340\n" +
    "n127.0.0.1:50000->127.0.0.1:5432\n");
  assert.deepEqual(peers, [{ address: "127.0.0.1", port: 50000 }, { address: "::1", port: 50001 }]);
  assert.equal(c.endpoint("remote.example:5432"), null);
  assert.equal(c.endpoint("127.0.0.1:99999"), null);
});
test("binding SQL rejects injected addresses, nonintegers and unbounded sets", () => {
  for (const peers of [[], [{ address: "127.0.0.1'; SELECT 1", port: 5 }],
    [{ address: "127.0.0.1", port: 1.5 }], Array(33).fill({ address: "::1", port: 5 })])
    assert.throws(() => c.bindingSql(peers));
  const sql = c.bindingSql([{ address: "127.0.0.1", port: 50000 }]);
  assert.match(sql, /pg_stat_activity/);
  assert.doesNotMatch(sql, /query\s*,|\b(?:INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|COPY)\b/i);
});
test("only one API-bound database is accepted; never choose an arbitrary database", () => {
  assert.equal(c.boundDatabase(binding), "fixture_hub");
  assert.throws(() => c.boundDatabase({ ...binding, bindings: [] }));
  assert.throws(() => c.boundDatabase({ ...binding, serverPort: 5433 }));
  assert.throws(() => c.boundDatabase({ ...binding, bindings: [
    { database: "fixture_hub", pid: 99 }, { database: "another_hub", pid: 100 }] }));
  assert.throws(() => c.boundDatabase({ ...binding, bindings: [{ database: "host=remote", pid: 99 }] }));
});
test("unsafe account relations never get a count query", () => {
  for (const patch of [{ kind: "v" }, { kind: "p" }, { kind: "f" },
    { rls: true }, { forced: true }, { children: true }, { oid: "1;SELECT 1" },
    { schema: 'public";SELECT 1' }])
    assert.throws(() => c.countSql({ ...table, ...patch }));
  assert.match(c.countSql(table), /FROM ONLY "public"\."platform_users"/);
  assert.match(c.countSql(table), /NOT c\.relrowsecurity/);
});
test("child environment excludes passwords, app secrets, service configuration and startup rc", () => {
  const env = c.clientEnv("/private/tmp", "fixture_hub", "fixture_owner", "/fixture/bin");
  assert.equal(env.PGPASSWORD, undefined);
  assert.equal(env.DATABASE_URL, undefined);
  assert.equal(env.SESSION_SECRET, undefined);
  assert.equal(env.PGSERVICE, undefined);
  assert.equal(env.PGPASSFILE, "/dev/null");
  assert.equal(env.HOME, "/nonexistent");
  assert.match(env.PGOPTIONS, /default_transaction_read_only=on/);
  assert.throws(() => c.clientEnv("/private/tmp", "postgresql://remote", "owner", "/bin"));
});
test("every SQL invocation is bounded, noninteractive, read-only and rolled back", () => {
  c.readSql("/fixture/psql", {}, "SELECT 1;", (exe, args, options) => {
    assert.deepEqual(args, ["-X", "-w", "-qAt", "-v", "ON_ERROR_STOP=1"]);
    assert.equal(options.input, "BEGIN READ ONLY;\nSELECT 1;\nROLLBACK;\n");
    assert.equal(options.timeout, 7000);
    assert.equal(options.killSignal, "SIGKILL");
    return { status: 0, stdout: "{}\n" };
  });
  for (const result of [{ status: 2, stderr: "private-value", stdout: "private-value" },
    { status: null, error: Error("private-value") }])
    assert.throws(() => c.readSql("/fixture/psql", {}, "SELECT 1;", () => result),
      e => e.code === "LOCAL_SQL_ACCESS_OR_QUERY_UNAVAILABLE" && !e.message.includes("private-value"));
});
test("synthetic successful observation returns only fingerprints and aggregate count", async () => {
  const f = fixture(), result = await c.collect(f.deps), text = JSON.stringify(result);
  assert.equal(result.accountCount, 8);
  assert.equal(result.intendedAccountStore, "NOT_VERIFIED");
  assert.match(result.clusterFingerprint, /^[a-f0-9]{64}$/);
  assert.match(result.databaseFingerprint, /^[a-f0-9]{64}$/);
  for (const privateValue of ["fixture_owner", "fixture_hub", "/private/tmp", "123456789"])
    assert.equal(text.includes(privateValue), false);
  const sqlCalls = f.calls.filter(v => v.exe === "/fixture/psql");
  assert.equal(sqlCalls.length, 4);
  assert.equal(sqlCalls.filter(v => v.options.env.PGDATABASE === "postgres").length, 2);
  assert.ok(sqlCalls.every(v => !v.args.includes("fixture_owner") && !v.args.includes("fixture_hub")));
});
test("missing table stays distinct from a zero account count", async () => {
  const f = fixture({ tables: [] }), result = await c.collect(f.deps);
  assert.equal(result.accountTablePresent, false);
  assert.equal(result.accountCount, null);
  assert.equal(result.countStatus, "ACCOUNT_TABLE_NOT_PRESENT");
  assert.equal(f.calls.some(v => v.options.input?.includes("'accountCount'")), false);
  const zero = await c.collect(fixture({ count: { safe: true, accountCount: "0" } }).deps);
  assert.equal(zero.accountCount, 0);
  assert.equal(zero.accountTablePresent, true);
});
test("identity-only mode binds the observed API cwd and queries no customer tables or account counts", async () => {
  const f = fixture(), out = await c.collect({ ...f.deps, metadataOnly: true,
    expectedApiWorkingDirectory: "/fixture/hub/artifacts/api-server", clientPath: "/fixture/psql" });
  assert.equal(out.status, "BOUND_API_DATABASE_IDENTITY_METADATA_OBSERVED");
  assert.equal(out.customerTableQueries, false);
  assert.equal(out.accountCount, undefined);
  assert.equal(out.apiWorkingDirectoryMatch, true);
  assert.equal(f.calls.filter(call => call.args.includes("cwd")).length, 2);
  assert.equal(f.calls.some(call => call.exe === "/usr/bin/which"), false);
  const queries = f.calls.filter(call => call.exe === "/fixture/psql");
  assert.equal(queries.length, 3);
  assert.ok(queries.every(call => !/platform_users|accountCount|pg_class/.test(call.options.input)));
});
test("identity-only mode refuses missing cwd approval, wrong source, unavailable cluster and cross-session drift", async () => {
  const args = { metadataOnly: true, expectedApiWorkingDirectory: "/fixture/hub/artifacts/api-server" };
  await assert.rejects(c.collect({ ...fixture().deps, metadataOnly: true }),
    error => error.code === "API_WORKING_DIRECTORY_BINDING_REQUIRED");
  for (const [overrides, code] of [
    [{ cwd: "/fixture/other-hub/artifacts/api-server" }, "API_WORKING_DIRECTORY_MISMATCH"],
    [{ binding: { ...binding, cluster: null } }, "CLUSTER_IDENTITY_UNAVAILABLE"],
    [{ identity: { cluster: "999" } }, "BOUND_IDENTITY_SESSION_MISMATCH"],
    [{ identity: { readOnly: "off" } }, "BOUND_IDENTITY_SESSION_MISMATCH"]
  ]) await assert.rejects(c.collect({ ...fixture(overrides).deps, ...args }), error => error.code === code);
});
test("RLS, ambiguous tables, access denial and replaced socket fail closed", async () => {
  for (const [options, code] of [
    [{ tables: [{ ...table, rls: true }] }, "ACCOUNT_TABLE_REQUIRES_PRIVATE_REVIEW"],
    [{ tables: [table, { ...table, schema: "other" }] }, "ACCOUNT_TABLE_AMBIGUOUS"],
    [{ accessDenied: true }, "LOCAL_SQL_ACCESS_OR_QUERY_UNAVAILABLE"],
    [{ socketChanged: true }, "BINDING_CHANGED_DURING_OBSERVATION"],
    [{ peersChanged: true }, "BINDING_CHANGED_DURING_OBSERVATION"],
    [{ count: { safe: false, accountCount: null } }, "ACCOUNT_COUNT_UNVERIFIED"]
  ]) await assert.rejects(c.collect(fixture(options).deps), e => e.code === code);
});
test("unsupported hosts and root stop before executing any child", async () => {
  for (const v of [{ platform: "linux", uid: 501 }, { platform: "darwin", uid: 0 }])
    await assert.rejects(c.collect({ ...v, execute: () => assert.fail("Must not execute") }),
      e => e.code === "NATIVE_MAC_NONROOT_REQUIRED");
});
test("separately approved extension runs only after the API-bound observation is rechecked", async () => {
  const f = fixture();
  let invoked = false;
  const result = await c.collect({ ...f.deps, afterBoundObservation: context => {
    invoked = true;
    assert.equal(f.calls.filter(v => v.exe === "/fixture/psql").length, 4);
    assert.equal(context.database, "fixture_hub");
    assert.equal(context.cluster, "123456789");
    assert.equal(context.databaseOid, "123");
    assert.equal(context.password, undefined);
    assert.equal(context.config, undefined);
    return [{ databaseFingerprint: "a".repeat(64), accountCount: 5 }];
  } });
  assert.equal(invoked, true);
  assert.equal(result.additionalDatabases[0].accountCount, 5);
});
test("unknown error codes and private exception values never enter delivered output", () => {
  const result = c.failure({ code: "PRIVATE_VALUE", message: "private-value", stderr: "private-value" });
  assert.equal(result.reason, "CUSTODY_OBSERVATION_UNAVAILABLE");
  assert.equal(JSON.stringify(result).includes("private-value"), false);
  assert.equal(JSON.stringify(result).includes("PRIVATE_VALUE"), false);
});
test("rendered command is exact-source, self-contained and refuses this unsupported host", () => {
  const { build, render } = require("./render-mac-api-account-custody-readonly.cjs");
  const { createHash } = require("node:crypto");
  const { spawnSync } = require("node:child_process");
  const { command, sha256 } = build();
  assert.equal(createHash("sha256").update(command).digest("hex"), sha256);
  const html = render();
  assert.match(html, /<textarea id="command"/);
  assert.doesNotMatch(html, /<(?:script|link|img)[^>]+(?:src|href)=/i);
  const body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf("GP_API_ACCOUNT_CUSTODY_READONLY"));
  const syntax = spawnSync(process.execPath, ["--check", "--input-type=commonjs"], {
    input: body, encoding: "utf8"
  });
  assert.equal(syntax.status, 0, syntax.stderr);
  if (process.platform !== "darwin" || !process.getuid?.()) {
    const run = spawnSync(process.execPath, ["--input-type=commonjs"], {
      input: body, encoding: "utf8", timeout: 5000
    });
    assert.equal(run.status, 1);
    assert.equal(JSON.parse(run.stdout).reason, "NATIVE_MAC_NONROOT_REQUIRED");
  }
});
