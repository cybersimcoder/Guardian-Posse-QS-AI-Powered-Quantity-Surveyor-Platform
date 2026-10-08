"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const cfg = require("./mac-protected-hub-config-target-readonly.cjs");
const custody = require("./mac-api-account-custody-readonly.cjs");
const shared = require("./mac-same-cluster-account-discovery-readonly.cjs");
const cluster = "123456789", database = "fixture_hub", oid = "123";
const approval = {
  expectedClusterFingerprint: custody.fingerprint("pg-system-identifier", cluster),
  expectedBoundDatabaseFingerprint: shared.databaseFingerprint(cluster, oid, database)
};
const secret = "synthetic-private-value";
const configText = target => `SESSION_SECRET=${secret}\nDATABASE_URL=postgresql://fixture_role:${secret}@${target}\n`;
function fixture(text = configText("127.0.0.1:5432/fixture_hub"), changes = {}) {
  const data = Buffer.from(text), state = { configRead: false, configReadAttempted: false };
  let opens = 0, reads = 0, closes = 0;
  const base = { uid: 501, dev: 1, ino: 2, mode: 0o100600, nlink: 1, size: data.length,
    mtimeMs: 1, ctimeMs: 1, isFile: () => true, isDirectory: () => false, isSymbolicLink: () => false };
  const root = { ...base, ino: 3, mode: 0o40755, isFile: () => false, isDirectory: () => true };
  const file = { ...base, ...(changes.file || {}) };
  const io = {
    realpathSync: x => x,
    lstatSync: x => x.endsWith("GuardianPosseHub") ? { ...root, ...(changes.root || {}) } : file,
    openSync: (_file, flags) => {
      assert.equal(flags & require("node:fs").constants.O_WRONLY, 0);
      assert.ok(flags & require("node:fs").constants.O_NOFOLLOW);
      opens++; return 7;
    },
    fstatSync: () => ({ ...file, ...(changes.opened || {}) }),
    readSync: (_fd, out, offset, length, position) => {
      reads++;
      data.copy(out, offset, position, position + length);
      if (changes.bytesChanged && reads > 1) out[offset] ^= 1;
      return length;
    },
    closeSync: () => { closes++; }
  };
  const calls = [];
  const context = { cluster, database, databaseOid: oid, read(target, sql) {
    calls.push({ target, sql });
    assert.equal(target, "postgres");
    assert.match(sql, /\\if :same_cluster/);
    assert.doesNotMatch(sql, /platform_users/);
    return changes.catalog || { databases: [{ database, oid },
      { database: "archive_hub", oid: "124" }] };
  } };
  return { options: { io, uid: 501, home: "/fixture/home", state,
    lookup: changes.lookup || (async () => [{ address: "127.0.0.1" }, { address: "::1" }]) },
    context, state, calls, stats: () => ({ opens, reads, closes }) };
}
test("parser returns target only; username, password and other secret fields never leave it", () => {
  const target = cfg.parseTarget(configText("127.0.0.1:5432/fixture_hub"));
  assert.deepEqual(target, { host: "127.0.0.1", port: 5432, database });
  assert.equal(JSON.stringify(target).includes(secret), false);
  assert.equal(target.username, undefined);
  assert.equal(target.password, undefined);
  assert.equal(cfg.parseTarget('export DATABASE_URL="postgresql://role:pass@[::1]:5432/fixture_hub"').host, "::1");
});
test("missing/duplicate targets, overrides, interpolation and unsafe options are explicitly rejected", () => {
  for (const text of ["", configText("localhost:5432/fixture_hub") + "DATABASE_URL=postgresql://localhost:5432/x",
    "PGPASSWORD=private\n" + configText("localhost:5432/fixture_hub"),
    "DATABASE_URL=postgresql://localhost:5432/${DB_NAME}",
    "DATABASE_URL=postgresql://localhost/fixture_hub",
    "DATABASE_URL=postgresql://localhost:5432/fixture_hub?passfile=/private/file",
    "DATABASE_URL=postgresql://localhost:5432/fixture_hub#fragment"])
    assert.throws(() => cfg.parseTarget(text), e => !e.message.includes(secret));
});
test("approved file is read-only, unchanged, closed and accurately records credential-file reading", () => {
  const f = fixture(), target = cfg.readProtectedTarget(f.options);
  assert.equal(target.database, database);
  assert.deepEqual(f.stats(), { opens: 1, reads: 2, closes: 1 });
  assert.equal(f.state.configRead, true);
});
test("symlinks, hard links, loose permissions, foreign owners and unsafe roots stop before opening", () => {
  for (const changes of [{ file: { isSymbolicLink: () => true } }, { file: { nlink: 2 } },
    { file: { mode: 0o100644 } }, { file: { uid: 502 } },
    { file: { size: 131073 } }, { root: { isSymbolicLink: () => true } },
    { root: { mode: 0o40777 } }]) {
    const f = fixture(undefined, changes);
    assert.throws(() => cfg.readProtectedTarget(f.options));
    assert.equal(f.stats().opens, 0);
    assert.equal(f.state.configRead, false);
  }
});
test("descriptor substitution and changed file bytes stop, with descriptor cleanup", () => {
  for (const changes of [{ opened: { ino: 999 } }, { bytesChanged: true }]) {
    const f = fixture(undefined, changes);
    assert.throws(() => cfg.readProtectedTarget(f.options), e => e.code === "PROTECTED_CONFIG_CHANGED_DURING_READ");
    assert.equal(f.stats().closes, 1);
  }
});
test("different cluster/API fingerprints stop before credential-file access", async () => {
  for (const patch of [{ cluster: "999" }, { databaseOid: "999" }]) {
    const f = fixture();
    await assert.rejects(cfg.compare({ ...f.context, ...patch }, approval, f.options));
    assert.equal(f.stats().opens, 0);
    assert.equal(f.calls.length, 0);
  }
});
test("matching target compares only pinned catalog metadata and emits no names or credentials", async () => {
  const f = fixture(), result = await cfg.compare(f.context, approval, f.options);
  assert.equal(result.targetComparison, "CONFIGURED_TARGET_MATCHES_API_DATABASE");
  assert.equal(result.configuredDatabaseMatchesApiDatabase, true);
  assert.equal(result.configuredDatabaseFingerprint, approval.expectedBoundDatabaseFingerprint);
  assert.equal(f.calls.length, 1);
  for (const value of [database, "fixture_role", secret])
    assert.equal(JSON.stringify(result).includes(value), false);
});
test("other database, absent database and different endpoint remain separate outcomes", async () => {
  for (const [target, expected, reads] of [
    ["127.0.0.1:5432/archive_hub", "CONFIGURED_OTHER_DATABASE_ON_PINNED_CLUSTER", 1],
    ["127.0.0.1:5432/missing_hub", "CONFIGURED_DATABASE_NOT_FOUND_ON_PINNED_CLUSTER", 1],
    ["127.0.0.1:5433/fixture_hub", "CONFIGURED_ENDPOINT_DIFFERS_NOT_QUERIED", 0],
    ["remote.example:5432/fixture_hub", "CONFIGURED_ENDPOINT_DIFFERS_NOT_QUERIED", 0]
  ]) {
    const f = fixture(configText(target), { lookup: () => assert.fail("No remote resolution") });
    const result = await cfg.compare(f.context, approval, f.options);
    assert.equal(result.targetComparison, expected);
    assert.equal(f.calls.length, reads);
    assert.equal(result.connectionsDerivedFromConfiguration, false);
  }
});
test("localhost must resolve exclusively to loopback and does not initiate a configured connection", async () => {
  const yes = fixture(configText("localhost:5432/fixture_hub"));
  assert.equal((await cfg.compare(yes.context, approval, yes.options)).configuredEndpointMatchesObserved, true);
  const no = fixture(configText("localhost:5432/fixture_hub"), { lookup: async () => [{ address: "192.0.2.1" }] });
  assert.equal((await cfg.compare(no.context, approval, no.options)).configuredEndpointMatchesObserved, false);
  assert.equal(no.calls.length, 0);
});
test("guard mismatch and oversize catalogs never result in a target match", async () => {
  for (const catalog of [{ guard: "CLUSTER_SESSION_MISMATCH" },
    { databases: Array.from({ length: 14 }, (_, i) => ({ oid: String(200 + i), database: `db_${i}` })) }]) {
    const f = fixture(undefined, { catalog });
    await assert.rejects(cfg.compare(f.context, approval, f.options));
  }
});
test("failure output never includes raw errors and accurately labels a completed local configuration read", () => {
  const result = cfg.failure({ code: "PROTECTED_CONFIG_CHANGED_DURING_READ", message: secret,
    configRead: true, configReadAttempted: true });
  assert.equal(result.credentialFilesRead, true);
  assert.equal(result.credentialValuesReturned, false);
  assert.equal(JSON.stringify(result).includes(secret), false);
  assert.equal(cfg.failure({ code: secret }).reason, "CUSTODY_OBSERVATION_UNAVAILABLE");
});
test("full simulated collector keeps configured credentials out of SQL clients and reports file reading truthfully", async () => {
  const f = fixture(), originalStat = f.options.io.lstatSync;
  f.options.io.lstatSync = p => p.endsWith(".s.PGSQL.5432")
    ? { uid: 501, dev: 1, ino: 77, isSocket: () => true }
    : p === "/fixture/psql"
      ? { uid: 501, mode: 0o100755, isFile: () => true } : originalStat(p);
  let sqlCalls = 0;
  const execute = (exe, args, options) => {
    let stdout;
    if (exe === "/usr/bin/which") stdout = "/fixture/psql\n";
    else if (exe === "lsof" && args.includes("-iTCP:18080")) stdout = "p40\ncnode\n";
    else if (exe === "lsof" && args.includes("-iTCP:5432")) stdout = "p50\ncpostgres\n";
    else if (exe === "lsof" && args.includes("-U")) stdout = "p50\nn/private/tmp/.s.PGSQL.5432\n";
    else if (exe === "lsof") stdout = "p40\nn127.0.0.1:50000->127.0.0.1:5432\n";
    else {
      sqlCalls++;
      assert.equal(options.env.PGPASSWORD, undefined);
      assert.equal(options.env.DATABASE_URL, undefined);
      assert.equal(JSON.stringify(options).includes(secret), false);
      if (options.input.includes("pg_stat_activity")) stdout = JSON.stringify({
        serverPort: 5432, serverVersion: "160014", cluster,
        bindings: [{ database, pid: 99 }]
      });
      else if (options.input.includes("'databases'")) stdout = JSON.stringify({ databases: [{ database, oid }] });
      else if (options.input.includes("'accountCount'")) stdout = JSON.stringify({ safe: true, accountCount: "0" });
      else stdout = JSON.stringify({ database, databaseOid: oid, tables: [
        { oid: "456", schema: "public", kind: "r", rls: false, forced: false, children: false }
      ] });
    }
    return { status: 0, stdout };
  };
  const result = await cfg.collect({ approvalBinding: approval, platform: "darwin", uid: 501,
    home: "/fixture/home", username: "fixture_os_role", envPath: "/fixture/bin", fs: f.options.io, execute });
  assert.equal(result.status, "PROTECTED_HUB_CONFIG_TARGET_COMPARED");
  assert.equal(result.credentialFilesRead, true);
  assert.equal(result.configuredCredentialsUsed, false);
  assert.equal(result.targetComparison, "CONFIGURED_TARGET_MATCHES_API_DATABASE");
  assert.equal(result.accountCount, 0);
  assert.equal(result.historicalAccountStore, "NOT_VERIFIED");
  assert.equal(result.additionalDatabases, undefined);
  assert.equal(sqlCalls, 5);
  assert.equal(JSON.stringify(result).includes(secret), false);
  assert.equal(JSON.stringify(result).includes(database), false);
});
test("self-contained protected-config macro compiles and refuses non-Mac hosts before file reads", () => {
  const { build, render } = require("./render-mac-api-account-custody-readonly.cjs");
  const { spawnSync } = require("node:child_process");
  const options = { configTargetBinding: approval }, { command } = build(options);
  const marker = "GP_PROTECTED_HUB_CONFIG_TARGET_READONLY";
  const body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf(marker));
  const syntax = spawnSync(process.execPath, ["--check", "--input-type=commonjs"], { input: body, encoding: "utf8" });
  assert.equal(syntax.status, 0, syntax.stderr);
  assert.match(render(options), /PROTECTED_HUB_CONFIG_TARGET_COMPARED/);
  if (process.platform !== "darwin" || !process.getuid?.()) {
    const run = spawnSync(process.execPath, ["--input-type=commonjs"], { input: body, encoding: "utf8", timeout: 5000 });
    const result = JSON.parse(run.stdout);
    assert.equal(run.status, 1);
    assert.equal(result.reason, "NATIVE_MAC_NONROOT_REQUIRED");
    assert.equal(result.credentialFilesRead, false);
  }
  assert.throws(() => build({ ...options, discoveryBinding: approval }));
});
