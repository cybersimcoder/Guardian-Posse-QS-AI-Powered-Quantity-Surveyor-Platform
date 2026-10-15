"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const path = require("node:path");
const mod = require("./mac-hub-bound-recovery-preflight.cjs");
const custody = require("./mac-api-account-custody-readonly.cjs");
const recovery = require("./mac-hub-recovery-preflight.cjs");
const context = { cluster: "123456", database: "fixture_db", databaseOid: "42" };
const approval = {
  expectedClusterFingerprint: custody.fingerprint("pg-system-identifier", context.cluster),
  expectedBoundDatabaseFingerprint: custody.fingerprint("pg-database", "123456:42:fixture_db")
};
test("both pins are enforced before filesystem or SQL inspection", async () => {
  mod.assertBinding(context, approval);
  for (const key of Object.keys(approval)) {
    await assert.rejects(mod.inspect(context, { ...approval, [key]: "0".repeat(64) },
      { fs: new Proxy({}, { get() { throw Error("must not access filesystem"); } }) }),
    /APPROVED_.*_FINGERPRINT_MISMATCH/);
  }
});
test("maintained query is wrapped with OID metadata and no nested transaction or writes", () => {
  const sql = mod.catalogSql("gp_hub_recovery_20261014_120000");
  assert.match(sql, /'databaseOid'/);
  assert.match(sql, /'customFunctions'/);
  assert.doesNotMatch(sql, /\b(?:BEGIN|ROLLBACK|CREATE|DROP|INSERT|UPDATE|DELETE)\b/);
  assert.throws(() => mod.catalogSql("unsafe';DROP DATABASE x;"),
    error => error.code === "INVALID_RESTORE_NAME");
});
test("catalog rejects replaced clusters, databases, OIDs, write transactions and versions", () => {
  const recoveryValue = { database: context.database, systemIdentifier: context.cluster,
    readOnly: "on", version: "160014" };
  const value = { databaseOid: "42", recovery: recoveryValue };
  assert.equal(mod.verifyCatalog(value, context), recoveryValue);
  for (const change of [{ database: "other" }, { systemIdentifier: "999" },
    { readOnly: "off" }, { version: "170001" }])
    assert.throws(() => mod.verifyCatalog({ ...value, recovery: { ...recoveryValue, ...change } }, context));
  assert.throws(() => mod.verifyCatalog({ ...value, databaseOid: "43" }, context));
  assert.throws(() => mod.verifyCatalog({ guard: true }, context));
});
test("changed socket identity or ownership is rejected", () => {
  const client = { socket: "/tmp/fixture", socketIdentity: { dev: 1, ino: 2 } };
  const stat = { dev: 1, ino: 2, uid: 501, isSocket: () => true };
  mod.verifySocket({ lstatSync: () => stat }, client, 501);
  for (const change of [{ dev: 2 }, { ino: 3 }, { uid: 0 }, { isSocket: () => false }])
    assert.throws(() => mod.verifySocket({ lstatSync: () => ({ ...stat, ...change }) }, client, 501));
});
test("full simulated preflight reads no config, writes nothing and retains separate review gaps", async () => {
  let sql = "", executions = [];
  const uid = 501, home = "/fixture/home", data = "/fixture/data";
  const socket = "/fixture/socket", tools = recovery.CLIENT_DIR;
  const volume = { VolumeUUID: "AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE", FileVault: true };
  const dir = { uid, mode: 0o700, isDirectory: () => true, isSymbolicLink: () => false };
  const io = {
    realpathSync: x => x, existsSync: () => false,
    statfsSync: () => ({ bavail: 20 * 1024 ** 3, bsize: 1 }),
    lstatSync(x) {
      if (x === socket) return { uid, dev: 1, ino: 2, isSocket: () => true };
      if (x.startsWith(tools + "/")) return { uid, mode: 0o755,
        isFile: () => true, isSymbolicLink: () => false };
      if ([home, path.join(home, "GuardianPosseHub"), data].includes(x)) return dir;
      throw Error("unexpected path access");
    }
  };
  const execute = (tool, args, options) => {
    executions.push([tool, args]);
    assert.equal(options.env.PGPASSWORD, undefined);
    let stdout;
    if (args[0] === "--version") stdout = path.basename(tool) + " (PostgreSQL) 16.14";
    else if (tool === "/usr/bin/fdesetup") stdout = "FileVault is On.";
    else if (tool === "/bin/df") stdout = "Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/disk3s1 1 1 1 1% /fixture";
    else if (tool === "/usr/sbin/diskutil") stdout = "fixture plist";
    else if (tool === "/usr/bin/plutil") stdout = JSON.stringify(volume);
    else if (tool === "/bin/ls") stdout = "drwx------ 1 fixture staff 1 fixture";
    else throw Error("unexpected executable");
    return { status: 0, stdout };
  };
  const v = { database: context.database, systemIdentifier: context.cluster, version: "160014",
    readOnly: "on", dataDirectory: data, databaseBytes: 1024, canCreateDatabase: true,
    restoreNameExists: false, extensions: ["plpgsql"], customFunctions: 1,
    eventTriggers: 0, foreignServers: 0, foreignTables: 0, subscriptions: 0, publications: 0 };
  const ctx = { ...context, localClient: { path: tools + "/psql", socket,
    socketIdentity: { dev: 1, ino: 2 } }, read(db, query) {
    assert.equal(db, context.database); sql = query;
    return { databaseOid: "42", recovery: v };
  } };
  const deps = { uid, home, fs: io, execute, now: new Date("2026-10-14T12:00:00Z") };
  const result = await mod.inspect(ctx, approval, deps);
  assert.equal(result.status, "BOUND_RECOVERY_PREFLIGHT_REQUIRES_REVIEW");
  assert.deepEqual(result.failedChecks, ["noCustomFunctions"]);
  assert.equal(result.filesWritten, false);
  assert.equal(result.backupCreated, false);
  assert.match(sql, /\\if :same_cluster/);
  assert.doesNotMatch(JSON.stringify(result), /fixture_db|fixture\/data|123456/);
  v.customFunctions = 0;
  assert.equal((await mod.inspect(ctx, approval, deps)).status, "BOUND_RECOVERY_PREFLIGHT_METADATA_OBSERVED");
  assert.ok(executions.every(([tool, args]) =>
    !/pg_(?:dump|restore)$/.test(tool) || args.join(" ") === "--version"));
  io.realpathSync = x => x.endsWith("/pg_dump") ? "/unexpected/tool" : x;
  await assert.rejects(mod.inspect(ctx, approval, deps), /PINNED_CLIENT_METADATA_REQUIRES_REVIEW/);
});
test("non-Mac host and absent approval stop before native work; private errors remain sanitized", async () => {
  await assert.rejects(mod.collect({ approvalBinding: approval, platform: "linux" }), /NATIVE_MAC_NONROOT_REQUIRED/);
  await assert.rejects(mod.collect({}), /DISCOVERY_APPROVAL_BINDING_REQUIRED/);
  const output = mod.failure(Object.assign(Error("private password and database"), { code: "unexpected" }));
  assert.equal(output.status, "STOPPED");
  assert.equal(output.credentialFilesRead, false);
  assert.equal(output.productionReady, false);
  assert.doesNotMatch(JSON.stringify(output), /password|unexpected|private/);
});
test("copyable bundle suppresses legacy auto-runs and produces exactly one sanitized unsupported-host result", () => {
  const { spawnSync } = require("node:child_process");
  const vm = require("node:vm");
  const { build } = require("./build-mac-hub-bound-recovery-preflight-command.cjs");
  const delivered = build(approval);
  new vm.Script(delivered.script);
  assert.ok(delivered.script.indexOf("process.argv =") < delivered.script.indexOf("const sources"));
  assert.match(delivered.command, /\/opt\/homebrew\/opt\/node@22\/bin\/node/);
  assert.match(delivered.command, /GP_BOUND_RECOVERY_PREFLIGHT_READONLY\n$/);
  const result = spawnSync(process.execPath, ["--input-type=commonjs"], { encoding: "utf8",
    input: 'Object.defineProperty(process, "platform", { value: "linux" });\n' + delivered.script,
    env: { PATH: "/usr/bin:/bin" }, timeout: 5000 });
  assert.equal(result.status, 1);
  assert.equal(result.stderr, "");
  const lines = result.stdout.trim().split("\n");
  assert.equal(lines.length, 1);
  const value = JSON.parse(lines[0]);
  assert.equal(value.reason, "NATIVE_MAC_NONROOT_REQUIRED");
  assert.equal(value.credentialFilesRead, false);
  assert.equal(value.backupCreated, false);
});
