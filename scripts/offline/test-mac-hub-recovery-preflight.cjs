"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const vm = require("node:vm");
const { run, metadataSQL, restoreChecks, volumeInfo, encryptedVolume, noGrantingACL } =
  require("./mac-hub-recovery-preflight.cjs");
const { build } = require("./build-mac-hub-recovery-preflight-command.cjs");
const UUID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
function fixture(changes = {}) {
  const calls = [], home = "/native/home", dataDir = "/opt/homebrew/var/postgresql@16";
  const config = Buffer.from("DATABASE_URL=postgresql://tester:synthetic-secret@localhost:5432/hub\n");
  let configReads = 0;
  const meta = { version: "160014", database: "hub", user: "tester", readOnly: "on",
    address: "::1", port: 5432, dataDirectory: dataDir, systemIdentifier: "1234567890123456789",
    databaseBytes: 1000000, canCreateDatabase: true, restoreNameExists: false,
    extensions: ["plpgsql"], customFunctions: 0, eventTriggers: 0,
    foreignServers: 0, foreignTables: 0, subscriptions: 0, publications: 0, ...changes.meta };
  const io = {
    realpathSync: p => p,
    lstatSync: p => ({ uid: 501, mode: p.endsWith(".env.offline") ? 0o600 :
      p.includes("/bin/") ? 0o755 : p === dataDir ? 0o700 : 0o750, size: config.length,
      isDirectory: () => !p.includes("/bin/") && !p.endsWith(".env.offline"),
      isFile: () => p.includes("/bin/") || p.endsWith(".env.offline"), isSymbolicLink: () => false }),
    readFileSync: () => { configReads++; return changes.changedConfig && configReads > 1
      ? Buffer.from("DATABASE_URL=changed") : config; },
    existsSync: p => changes.collision ? p.endsWith("/20261004_230000") : false,
    statfsSync: () => ({ bavail: changes.lowSpace ? 1 : 10000000, bsize: 4096 }),
    ...changes.fs
  };
  const execute = (file, args, options) => {
    calls.push({ file, args, options });
    if (changes.throwChild) throw Error("synthetic-secret");
    if (args[0] === "--version") return { status: 0, stdout: `${file.split("/").pop()} (PostgreSQL) 16.14\n` };
    if (file.endsWith("/psql")) return { status: 0, stdout: JSON.stringify(meta) };
    if (file.endsWith("/fdesetup")) return { status: 0, stdout: changes.fileVaultOff ? "FileVault is Off." : "FileVault is On." };
    if (file.endsWith("/df")) return { status: 0, stdout: "Filesystem 512-blocks Used Available Capacity Mounted on\n/dev/disk3s5 100 10 90 10% /System/Volumes/Data\n" };
    if (file.endsWith("/diskutil")) return { status: 0, stdout: "<plist>private-volume-metadata</plist>" };
    if (file.endsWith("/plutil")) return { status: 0, stdout: JSON.stringify({
      VolumeUUID: changes.unprotectedVolume ? UUID.replace("aaaaaaaa", "11111111") : UUID
    }) };
    if (file.endsWith("/ls")) return { status: 0, stdout: changes.grantACL
      ? "drwx------+ 2 owner group 64 Oct 4 23:00 directory\n 0: group:everyone allow read,file_inherit,directory_inherit\n"
      : "drwx------ 2 owner group 64 Oct 4 23:00 directory\n" };
    throw Error("Unexpected command");
  };
  return { calls, io, meta, execute, deps: { fs: io, execute, platform: "darwin", uid: 501,
    home, macUser: "native-user", lookup: async () => ({ address: "::1" }),
    now: new Date("2026-10-04T23:00:00Z") } };
}
test("successful catalog/storage preflight never exports, creates DB/files or prints private metadata", async () => {
  const f = fixture(), out = await run(f.deps);
  assert.equal(out.status, "RECOVERY_PREFLIGHT_METADATA_OBSERVED");
  assert.equal(out.plannedRestoreDatabase, "gp_hub_recovery_20261004_230000");
  assert.equal(Object.values(out.checks).every(v => v === true), true);
  assert.equal(out.archiveReview, "NOT_RUN_REQUIRED_BEFORE_RESTORE");
  assert.equal(out.syncOrExternalBackupExclusion, "NOT_ESTABLISHED_REQUIRES_OPERATOR_CONFIRMATION");
  assert.equal(out.productionReady, false);
  const text = JSON.stringify(out);
  for (const secret of ["synthetic-secret", "/native/home", f.meta.dataDirectory, f.meta.systemIdentifier])
    assert.equal(text.includes(secret), false);
  for (const c of f.calls) {
    assert.equal(c.args.includes("synthetic-secret"), false);
    assert.equal(c.options.env.ADMIN_KEY, undefined);
    if (c.file.endsWith("/pg_dump") || c.file.endsWith("/pg_restore"))
      assert.deepEqual(c.args, ["--version"]);
  }
  assert.equal(f.calls.filter(c => c.file.endsWith("/psql") && c.args[0] !== "--version").length, 1);
});
test("catalog risk screening rejects each unsupported or external-effect prerequisite", async () => {
  for (const meta of [{ canCreateDatabase: false }, { restoreNameExists: true }, { databaseBytes: "unknown" },
    { customFunctions: 1 }, { eventTriggers: 1 }, { foreignServers: 1 }, { foreignTables: 1 },
    { subscriptions: 1 }, { publications: 1 }, { extensions: ["plpgsql", "postgres_fdw"] }]) {
    const f = fixture({ meta });
    await assert.rejects(run(f.deps), e => e.code === "RESTORE_PREREQUISITES_REQUIRE_REVIEW" &&
      Object.values(e.checks).some(v => v === false));
  }
});
test("SQL uses only fixed read-only catalog metadata; restore name cannot inject SQL", () => {
  const sql = metadataSQL("gp_hub_recovery_20261004_230000");
  assert.match(sql, /^BEGIN READ ONLY;/); assert.match(sql, /ROLLBACK;$/);
  assert.doesNotMatch(sql, /\b(?:INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|COPY)\b/i);
  assert.match(sql, /pg_catalog\.host\(pg_catalog\.inet_server_addr\(\)\)/);
  assert.throws(() => metadataSQL("x'; DROP DATABASE hub; --"));
  assert.equal(restoreChecks({}).databaseCreationPrivilege, false);
});
test("FileVault off, low space, collision, granting ACL or changed config stops before writing", async () => {
  for (const [change, code] of [[{ fileVaultOff: true }, "STARTUP_FILEVAULT_NOT_CONFIRMED"],
    [{ lowSpace: true }, "STORAGE_PREREQUISITES_REQUIRE_REVIEW"],
    [{ collision: true }, "RECOVERY_DIRECTORY_COLLISION"],
    [{ grantACL: true }, "STORAGE_PREREQUISITES_REQUIRE_REVIEW"],
    [{ changedConfig: true }, "CONFIG_CHANGED_DURING_CHECK"]]) {
    const f = fixture(change);
    await assert.rejects(run(f.deps), e => e.code === code);
  }
});
test("only FileVault-protected or verified startup Data volume identities qualify; hardware encryption is insufficient", () => {
  const startup = { VolumeUUID: UUID };
  assert.equal(encryptedVolume({ VolumeUUID: UUID }, startup), true);
  assert.equal(encryptedVolume({ VolumeUUID: "other", Encrypted: true }, startup), false);
  assert.equal(encryptedVolume({ VolumeUUID: "other", FileVault: true }, startup), true);
});
test("volume parsing requires positive structured evidence and suppresses arbitrary output", () => {
  assert.throws(() => volumeInfo("/private", {}, () => ({ status: 0, stdout: "synthetic-secret" })));
  let n = 0;
  assert.throws(() => volumeInfo("/private", {}, () => ({ status: 0,
    stdout: ++n === 1 ? "header\n/dev/disk3s5 rest" : n === 2 ? "<plist/>" : '{"VolumeUUID":"------------------------------------"}' })));
});
test("ACL absence must have valid directory metadata; arbitrary or malformed stdout never passes", () => {
  for (const stdout of ["synthetic-secret", "", "drwx------ header\nunexpected-extra-output"])
    assert.throws(() => noGrantingACL("/private", {}, () => ({ status: 0, stdout })),
      e => e.code === "ACL_METADATA_UNRECOGNIZED");
  assert.equal(noGrantingACL("/private", {}, () => ({ status: 0,
    stdout: "drwx------+ 2 owner group 64 Oct 4 directory\n 0: group:everyone deny delete" })), true);
});
test("changed endpoint/version, unsafe config or untrusted client cannot pass", async () => {
  for (const meta of [{ version: "160013" }, { address: "::2" }, { database: "other" }, { readOnly: "off" }])
    await assert.rejects(run(fixture({ meta }).deps));
  const f = fixture({ fs: { realpathSync: p => p.includes("/bin/") ? "/untrusted/client" : p } });
  await assert.rejects(run(f.deps), e => e.code === "PINNED_CLIENT_METADATA_REQUIRES_REVIEW");
  assert.equal(f.calls.length, 0);
});
test("native child errors never expose secret-bearing messages", async () => {
  await assert.rejects(run(fixture({ throwChild: true }).deps), e => !e.message.includes("synthetic-secret"));
});
test("checksum-checked combined delivery executes both exact modules once with the same read-only result", async () => {
  const f = fixture(), messages = [], fakeProcess = { argv: ["node"], platform: "darwin", getuid: () => 501 };
  const fakeRequire = name => {
    if (name === "node:fs") return f.io;
    if (name === "node:os") return { homedir: () => "/native/home", userInfo: () => ({ username: "native-user" }) };
    if (name === "node:dns/promises") return { lookup: f.deps.lookup };
    if (name === "node:child_process") return { spawnSync: f.execute };
    return require(name);
  };
  vm.runInNewContext(build().script, { require: fakeRequire, process: fakeProcess, Buffer, URL,
    console: { log: s => messages.push(s), error: s => messages.push(s) } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(messages.length, 1);
  assert.equal(JSON.parse(messages[0]).status, "RECOVERY_PREFLIGHT_METADATA_OBSERVED");
  assert.equal(f.calls.filter(c => c.file.endsWith("/psql") && c.args[0] !== "--version").length, 1);
  assert.equal(messages[0].includes("synthetic-secret"), false);
});
test("a corrupted delivery is rejected before any native command or private config read", () => {
  const f = fixture(), fakeProcess = { argv: ["node"], platform: "darwin", getuid: () => 501 };
  const delivered = build();
  const corrupted = delivered.script.replace(delivered.digest, "0".repeat(64));
  assert.throws(() => vm.runInNewContext(corrupted, { require, process: fakeProcess, Buffer, URL }),
    /checksum mismatch/);
  assert.equal(f.calls.length, 0);
});