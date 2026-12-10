"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { createHash } = require("node:crypto"), { spawnSync } = require("node:child_process");
const backup = require("./mac-hub-pinned-backup.cjs");
const custody = require("./mac-api-account-custody-readonly.cjs");
const shared = require("./mac-same-cluster-account-discovery-readonly.cjs");
const renderer = require("./render-mac-hub-pinned-backup.cjs");
function confirmation(input) {
  const bytes = Buffer.from(input); let position = 0, notices = 0;
  const result = backup.readStorageConfirmation({
    readSync: (_fd, buffer) => {
      if (position === bytes.length) return 0;
      buffer[0] = bytes[position++]; return 1;
    }
  }, 7, () => notices++);
  return { result, notices };
}
test("queued paste newlines wait for the exact explicit storage phrase, including CRLF", () => {
  for (const prefix of ["", "\n", "\n\n", "\r\n", " \t\n", "\n".repeat(8)]) {
    const observed = confirmation(prefix + "MAC_LOCAL_BACKUP_ONLY\n");
    assert.equal(observed.result, true);
    assert.equal(observed.notices, prefix ? 1 : 0);
  }
});
test("blank lines, EOF, wrong/oversized answers and modified phrases never approve storage", () => {
  for (const input of ["", "\n", "\n".repeat(9) + "MAC_LOCAL_BACKUP_ONLY\n",
    "no\nMAC_LOCAL_BACKUP_ONLY\n", "MAC_LOCAL_BACKUP_ONLY", "mac_local_backup_only\n",
    "MAC_LOCAL_BACKUP_ONLY extra\n", "MAC_LOCAL_ BACKUP_ONLY\n", "\u00a0MAC_LOCAL_BACKUP_ONLY\n",
    "MAC_LOCAL_BACKUP_ONLY\u200b\n", "x".repeat(65) + "\n"]) {
    assert.equal(confirmation(input).result, false);
  }
});
test("ordinary surrounding spaces/tabs do not erase explicit storage consent", () => {
  for (const input of [" MAC_LOCAL_BACKUP_ONLY\n", "MAC_LOCAL_BACKUP_ONLY \n",
    "\t MAC_LOCAL_BACKUP_ONLY \t\r\n", "\n\n MAC_LOCAL_BACKUP_ONLY\n"]) {
    assert.equal(confirmation(input).result, true);
  }
});
function fixture(t, options = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-backup-test-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const uid = process.getuid() || 1001, dataDirectory = path.join(home, "pg-data");
  fs.mkdirSync(dataDirectory, { mode: 0o700 });
  const calls = [], reads = [];
  const context = { cluster: "123456789", database: "synthetic_hub", databaseOid: "123",
    localClient: { path: "/opt/homebrew/Cellar/postgresql@16/16.14_1/bin/psql",
      socketDirectory: "/private/tmp", socket: "/private/tmp/.s.PGSQL.5432",
      socketIdentity: { dev: 1, ino: 2, uid }, username: "synthetic_owner", envPath: "/fixture/bin" },
    read: (database, sql) => {
      reads.push({ database, sql });
      assert.equal(database, context.database);
      assert.match(sql, /pg_control_system/);
      assert.doesNotMatch(sql, /\b(?:INSERT|UPDATE|CREATE|ALTER|DROP|DELETE)\b/i);
      return { database: context.database, databaseOid: "123", version: "160014", bytes: 4096,
        dataDirectory, ...(options.source || {}) };
    } };
  const io = Object.create(fs);
  const owned = stat => new Proxy(stat, { get: (target, key) =>
    key === "uid" ? uid : typeof target[key] === "function" ? target[key].bind(target) : target[key] });
  io.lstatSync = file => file === context.localClient.socket ? {
    isSocket: () => true, uid, dev: 1, ino: options.socketChanged ? 3 : 2
  } : owned(fs.lstatSync(file));
  io.fstatSync = fd => owned(fs.fstatSync(fd));
  io.statfsSync = () => ({ bavail: options.noSpace ? 0 : 99999999, bsize: 4096 });
  const execute = (tool, args, settings) => {
    calls.push({ tool, args, settings });
    assert.equal(settings.env.PGPASSWORD, undefined);
    assert.equal(settings.env.DATABASE_URL, undefined);
    assert.equal(settings.env.SESSION_SECRET, undefined);
    if (tool === "/bin/ls") return { status: 0, stdout: "drwx------ 2 synthetic_owner staff 64 Jan 1 12:00 fixture" +
      (options.unsafeACL ? "\n 0: everyone allow read,file_inherit" : "") };
    if (tool === "/usr/bin/fdesetup") return { status: 0, stdout: options.noFileVault ? "FileVault is Off." : "FileVault is On." };
    if (tool === "/bin/df") return { status: 0, stdout: "Filesystem blocks used avail capacity Mounted\n/dev/disk3s1 1 1 1 1% /fixture" };
    if (tool === "/usr/sbin/diskutil") return { status: 0, stdout: "<plist/>" };
    if (tool === "/usr/bin/plutil") return { status: 0, stdout: JSON.stringify({
      VolumeUUID: "12345678-1234-1234-1234-123456789ABC", FileVault: true }) };
    assert.ok(["/fixture/pg_dump", "/fixture/pg_restore"].includes(tool));
    assert.equal(settings.timeout, 300000);
    assert.equal(settings.killSignal, "SIGKILL");
    assert.equal(settings.stdio[0], "ignore");
    assert.equal(settings.env.HOME, "/nonexistent");
    if (tool === "/fixture/pg_dump") {
      assert.equal(settings.env.PGHOST, "/private/tmp");
      assert.equal(settings.env.PGPASSFILE, "/dev/null");
      assert.equal(settings.env.PGAPPNAME, "gp_hub_pinned_backup");
      assert.match(settings.env.PGOPTIONS, /default_transaction_read_only=on/);
      assert.match(settings.env.PGOPTIONS, /statement_timeout=240000/);
      assert.match(settings.env.PGOPTIONS, /lock_timeout=5000/);
      assert.ok(args.includes("--no-password"));
      fs.writeSync(settings.stdio[1], "synthetic database archive");
      if (options.dumpFails) return { status: 1, stderr: "synthetic-private-error" };
    } else {
      assert.equal(settings.env.PGHOST, undefined);
      assert.ok(!args.some(x => /^(?:--dbname|-d)/.test(x)));
      fs.writeSync(settings.stdio[1], args.includes("--list")
        ? "synthetic archive table of contents\n" : "-- synthetic schema review, not executed\n");
      if (options.reviewFails) return { status: 1, stderr: "synthetic-private-error" };
    }
    return { status: 0 };
  };
  const approval = { expectedClusterFingerprint: custody.fingerprint("pg-system-identifier", context.cluster),
    expectedBoundDatabaseFingerprint: shared.databaseFingerprint(context.cluster, "123", context.database) };
  const deps = { home, uid, fs: io, execute,
    confirmLocalStorage: () => !options.noConfirmation,
    selectClients: () => ({ pg_dump: "/fixture/pg_dump", pg_restore: "/fixture/pg_restore",
      version: options.source?.version === "150018" ? "15.18" : "16.14" }) };
  const state = { filesWritten: false, backupComplete: false, location: null };
  return { home, context, approval, deps, state, calls, reads, io };
}
test("backup writes private new snapshot/review files only; never restores or claims accepted recovery", async t => {
  const f = fixture(t), receipt = await backup.backup(f.context, f.approval, f.deps, f.state);
  assert.equal(receipt.status, "BACKUP_RETAINED_ARCHIVE_REVIEW_PENDING");
  assert.equal(receipt.restoreExecuted, false);
  assert.equal(receipt.testDatabaseCreated, false);
  assert.equal(receipt.acceptedRecovery, "NOT_VERIFIED");
  assert.equal(receipt.archiveReview, "NOT_PERFORMED");
  assert.equal(receipt.schemaExtractedNotExecuted, true);
  assert.equal(receipt.sourceDatabaseWrites, false);
  assert.equal(receipt.ownershipAndGrantMetadata, "RETAINED_REQUIRES_PRIVATE_RESTORE_REVIEW");
  assert.ok(f.calls.every(call => !call.args.some(arg => ["--no-owner", "--no-privileges"].includes(arg))));
  const directory = receipt.location.replace("$HOME", f.home);
  assert.equal(fs.statSync(directory).mode & 0o777, 0o700);
  for (const file of receipt.files) {
    const bytes = fs.readFileSync(path.join(directory, file.name));
    assert.equal(file.sha256, createHash("sha256").update(bytes).digest("hex"));
    assert.equal(file.bytes, bytes.length);
    assert.equal(fs.statSync(path.join(directory, file.name)).mode & 0o777, 0o600);
  }
  assert.deepEqual(f.calls.filter(c => c.tool.startsWith("/fixture")).map(c => c.tool),
    ["/fixture/pg_dump", "/fixture/pg_restore", "/fixture/pg_restore"]);
});
test("mismatched approved cluster/database pins stop before queries, files or tools", async t => {
  for (const field of ["expectedClusterFingerprint", "expectedBoundDatabaseFingerprint"]) {
    const f = fixture(t);
    await assert.rejects(backup.backup(f.context, { ...f.approval, [field]: "0".repeat(64) }, f.deps, f.state));
    assert.equal(f.calls.length, 0); assert.equal(f.reads.length, 0);
    assert.equal(f.state.filesWritten, false);
  }
});
test("source version/identity mismatch and socket replacement stop before writes", async t => {
  for (const options of [{ source: { version: "150014" } }, { source: { databaseOid: "456" } },
    { socketChanged: true }, { source: { bytes: "4096" } }]) {
    const f = fixture(t, options);
    await assert.rejects(backup.backup(f.context, f.approval, f.deps, f.state));
    assert.equal(f.state.filesWritten, false);
    assert.ok(!f.calls.some(c => c.tool.startsWith("/fixture")));
  }
});
test("unsafe access, missing encryption, space or local-storage confirmation stops before backup", async t => {
  for (const options of [{ unsafeACL: true }, { noFileVault: true }, { noSpace: true }, { noConfirmation: true }]) {
    const f = fixture(t, options);
    await assert.rejects(backup.backup(f.context, f.approval, f.deps, f.state));
    assert.equal(f.state.filesWritten, false);
    assert.ok(!f.calls.some(c => c.tool.startsWith("/fixture")));
  }
});
test("dump failure retains partial private file and sanitized failure receipt; never extracts or restores", async t => {
  const f = fixture(t, { dumpFails: true });
  await assert.rejects(backup.backup(f.context, f.approval, f.deps, f.state),
    e => e.code === "BACKUP_TOOL_FAILED_NO_RAW_OUTPUT");
  const directory = f.state.location.replace("$HOME", f.home);
  assert.ok(fs.existsSync(path.join(directory, "database.dump")));
  assert.ok(fs.existsSync(path.join(directory, "failure-receipt.json")));
  assert.equal(f.state.backupComplete, false);
  assert.equal(f.calls.filter(c => c.tool === "/fixture/pg_restore").length, 0);
  assert.equal(fs.readFileSync(path.join(directory, "failure-receipt.json"), "utf8").includes("synthetic-private-error"), false);
});
test("archive extraction failure retains original archive and never marks backup reviewed/recoverable", async t => {
  const f = fixture(t, { reviewFails: true });
  await assert.rejects(backup.backup(f.context, f.approval, f.deps, f.state));
  const directory = f.state.location.replace("$HOME", f.home);
  assert.ok(fs.existsSync(path.join(directory, "database.dump")));
  assert.ok(!fs.existsSync(path.join(directory, "backup-receipt.json")));
  assert.equal(f.calls.filter(c => c.tool === "/fixture/pg_restore").length, 1);
});
test("occupied/symlink recovery base stops without changing the existing target", async t => {
  const f = fixture(t);
  const occupied = path.join(f.home, "GuardianPosseHub-recovery");
  fs.symlinkSync(f.home, occupied);
  await assert.rejects(backup.backup(f.context, f.approval, f.deps, f.state));
  assert.equal(fs.lstatSync(occupied).isSymbolicLink(), true);
  assert.equal(f.state.filesWritten, false);
});
test("exclusive no-follow outputs preserve occupied files byte-for-byte", t => {
  const f = fixture(t), file = path.join(f.home, "occupied");
  fs.writeFileSync(file, "preserve me", { mode: 0o600 });
  assert.throws(() => backup.newOutput(fs, file, fd => fs.writeSync(fd, "overwrite")));
  assert.equal(fs.readFileSync(file, "utf8"), "preserve me");
});
test("digest refuses symlinks, broad access or hardlinked private files", t => {
  const f = fixture(t), original = path.join(f.home, "original");
  fs.writeFileSync(original, "synthetic", { mode: 0o600 });
  fs.symlinkSync(original, path.join(f.home, "symlink"));
  assert.throws(() => backup.digestFile(fs, path.join(f.home, "symlink"), process.getuid()));
  fs.chmodSync(original, 0o644);
  assert.throws(() => backup.digestFile(fs, original, process.getuid()));
  fs.chmodSync(original, 0o600);
  fs.linkSync(original, path.join(f.home, "hardlink"));
  assert.throws(() => backup.digestFile(fs, original, process.getuid()));
});
test("collector fails unsupported host and missing approval before local effects", async () => {
  await assert.rejects(backup.collect());
  const pin = { expectedClusterFingerprint: "a".repeat(64), expectedBoundDatabaseFingerprint: "b".repeat(64) };
  await assert.rejects(backup.collect({ approvalBinding: pin, platform: "linux" }));
});
test("failure output never includes unknown raw errors, private paths or sensitive content", () => {
  const result = backup.failure({ code: "private-code", message: "private-value" });
  assert.equal(JSON.stringify(result).includes("private-value"), false);
  assert.equal(result.restoreExecuted, false);
  assert.equal(result.acceptedRecovery, "NOT_VERIFIED");
});
test("same-major tool selection skips older clients but never installs, relinks or inherits credentials", () => {
  const calls = [], uid = process.getuid();
  const io = { existsSync: () => true,
    realpathSync: p => p.includes("@16") ? p.replace("/opt/homebrew/opt/postgresql@16", "/opt/homebrew/Cellar/postgresql@16/16.14_1") : p,
    lstatSync: () => ({ uid, mode: 0o100755, isFile: () => true, isSymbolicLink: () => false }) };
  const context = { localClient: { path: "/opt/homebrew/Cellar/postgresql@14/14.19/bin/psql", envPath: "/fixture" } };
  const clients = backup.selectClients(context, io, (tool, args, settings) => {
    calls.push({ tool, args, settings });
    return { status: 0, stdout: `${path.basename(tool)} (PostgreSQL) ${tool.includes("@14") ? "14.19" : "16.14"}` };
  }, uid);
  assert.match(clients.pg_dump, /postgresql@16/);
  assert.equal(calls.length, 3);
  assert.ok(calls.every(c => c.args[0] === "--version" && !c.settings.env.PGPASSWORD));
});
test("bundled command compiles, binds exact pins and suppresses all legacy automatic entrypoints", t => {
  const f = fixture(t), { command, sha256 } = renderer.build(f.approval);
  assert.equal(createHash("sha256").update(command).digest("hex"), sha256);
  assert.match(command, /process\.argv=\[process\.argv\[0\],"gp-pinned-mac-backup"\]/);
  const body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf(renderer.MARKER));
  const check = spawnSync(process.execPath, ["--check", "--input-type=commonjs"], { input: body, encoding: "utf8" });
  assert.equal(check.status, 0, check.stderr);
  if (process.platform !== "darwin") {
    const run = spawnSync(process.execPath, ["--input-type=commonjs"], { input: body, encoding: "utf8", timeout: 5000 });
    assert.equal(run.status, 1);
    assert.equal(JSON.parse(run.stdout).status, "STOPPED");
    assert.equal(run.stderr, "");
  }
});
test("HTML Copy/fallback return the exact complete macro; review and backup stay explicitly separate", async t => {
  const f = fixture(t), { createRequire } = require("node:module");
  const { JSDOM } = createRequire(process.cwd() + "/artifacts/guardian-qs/package.json")("jsdom");
  const html = renderer.render(f.approval);
  assert.doesNotMatch(html, /<(?:script|link|img)[^>]+(?:src|href)=/i);
  const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://local.example/" });
  let copied;
  Object.defineProperty(dom.window.navigator, "clipboard", { value: { writeText: async x => { copied = x; } } });
  dom.window.document.getElementById("copy").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(copied, renderer.build(f.approval).command);
  dom.window.navigator.clipboard.writeText = async () => { throw Error("denied"); };
  dom.window.document.getElementById("copy").click();
  await new Promise(resolve => setTimeout(resolve, 0));
  const textarea = dom.window.document.getElementById("command");
  assert.equal(textarea.selectionEnd - textarea.selectionStart, copied.length);
  dom.window.close();
});

const apiRelative = "GuardianPosseHub-install.fixture/source-inventory-corrected/artifacts/api-server";
function profile15(f, verifyApiBinding = async () => {}) {
  return { ...f.deps, serverVersion: "150018",
    expectedApiWorkingDirectory: path.join(f.home, apiRelative), verifyApiBinding };
}
test("PostgreSQL 15.18 requires an explicit API-directory profile and still refuses unknown versions", async t => {
  const f = fixture(t, { source: { version: "150018" } });
  for (const execution of [{ serverVersion: "150018" }, { serverVersion: "150019" },
    { serverVersion: "150018", expectedApiWorkingDirectory: "/fixture/../wrong" }])
    assert.throws(() => backup.validateBackupProfile(execution));
  await assert.rejects(backup.backup(f.context, f.approval,
    { ...profile15(f), verifyApiBinding: undefined }, f.state), { code: "BACKUP_API_RECHECK_REQUIRED" });
  assert.equal(f.state.filesWritten, false);
  assert.throws(() => renderer.build(f.approval, { serverVersion: "150018" }));
  assert.throws(() => renderer.build(f.approval, { serverVersion: "150019", relativeApiWorkingDirectory: apiRelative }));
});
test("explicit PostgreSQL 15.18 backup preserves grants and rechecks API binding without upgrading", async t => {
  const f = fixture(t, { source: { version: "150018" } }); let rechecks = 0;
  const receipt = await backup.backup(f.context, f.approval, profile15(f, async () => rechecks++), f.state);
  assert.equal(receipt.observedSourceServerVersion, "150018");
  assert.equal(receipt.backupClientVersion, "15.18");
  assert.equal(receipt.apiWorkingDirectoryRechecked, true);
  assert.equal(receipt.productionReady, false);
  assert.equal(receipt.activationAuthorized, false);
  assert.equal(rechecks, 4);
  assert.ok(f.calls.every(call => !call.args.some(arg => ["--no-owner", "--no-privileges"].includes(arg))));
  assert.equal(receipt.restoreExecuted, false);
});
test("a patch-version change in the selected PostgreSQL 15 profile stops before export", async t => {
  const f = fixture(t, { source: { version: "150019" } });
  await assert.rejects(backup.backup(f.context, f.approval, profile15(f), f.state),
    { code: "PINNED_BACKUP_SOURCE_METADATA_UNVERIFIED" });
  assert.equal(f.state.filesWritten, false);
  assert.equal(f.calls.length, 0);
});
test("API drift after storage consent stops before creating any new backup path", async t => {
  const f = fixture(t, { source: { version: "150018" } });
  await assert.rejects(backup.backup(f.context, f.approval, profile15(f, async () => {
    throw Object.assign(new Error("private detail"), { code: "BACKUP_API_BINDING_CHANGED" });
  }), f.state), { code: "BACKUP_API_BINDING_CHANGED" });
  assert.equal(f.state.filesWritten, false);
  assert.ok(!f.calls.some(call => call.tool === "/fixture/pg_dump"));
});
test("API drift after dump retains private partial files and blocks archive extraction", async t => {
  const f = fixture(t, { source: { version: "150018" } }); let rechecks = 0;
  await assert.rejects(backup.backup(f.context, f.approval, profile15(f, async () => {
    if (++rechecks === 3) throw Object.assign(new Error("private detail"), { code: "BACKUP_API_BINDING_CHANGED" });
  }), f.state), { code: "BACKUP_API_BINDING_CHANGED" });
  assert.equal(f.state.backupComplete, false);
  assert.equal(f.calls.filter(call => call.tool === "/fixture/pg_dump").length, 1);
  assert.equal(f.calls.filter(call => call.tool === "/fixture/pg_restore").length, 0);
  const directory = f.state.location.replace("$HOME", f.home);
  assert.ok(fs.existsSync(path.join(directory, "database.dump")));
  const receipt = JSON.parse(fs.readFileSync(path.join(directory, "failure-receipt.json"), "utf8"));
  assert.equal(receipt.reason, "BACKUP_API_BINDING_CHANGED");
  assert.doesNotMatch(JSON.stringify(receipt), /private detail/);
});
test("new backup never replaces an existing retained directory or its contents", async t => {
  const f = fixture(t, { source: { version: "150018" } });
  const existing = path.join(f.home, "GuardianPosseHub-recovery", "backup_" + "a".repeat(24));
  fs.mkdirSync(existing, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(existing, "keep"), "immutable prior bytes", { mode: 0o600 });
  const receipt = await backup.backup(f.context, f.approval, profile15(f), f.state);
  assert.notEqual(receipt.location.replace("$HOME", f.home), existing);
  assert.equal(fs.readFileSync(path.join(existing, "keep"), "utf8"), "immutable prior bytes");
});
test("PostgreSQL 15 selection rejects PostgreSQL 16 substitutes and mixed minor-version pairs", () => {
  const uid = process.getuid();
  const io = { existsSync: () => true,
    realpathSync: p => p.replace("/opt/homebrew/opt/postgresql@15", "/opt/homebrew/Cellar/postgresql@15/15.18")
      .replace("/opt/homebrew/opt/libpq", "/opt/homebrew/Cellar/libpq/16.14"),
    lstatSync: () => ({ uid, mode: 0o100755, isFile: () => true, isSymbolicLink: () => false }) };
  const context = { localClient: { path: "/opt/homebrew/Cellar/postgresql@16/16.14/bin/psql", envPath: "/fixture" } };
  for (const mixed of [false, true]) {
    const execute = (tool, args, settings) => {
      assert.deepEqual(args, ["--version"]);
      assert.equal(settings.env.HOME, "/nonexistent");
      const version = tool.includes("@15") ? (mixed && tool.endsWith("pg_restore") ? "15.19" : "15.18") : "16.14";
      return { status: 0, stdout: `${path.basename(tool)} (PostgreSQL) ${version}` };
    };
    if (mixed) assert.throws(() => backup.selectClients(context, io, execute, uid, "15"),
      { code: "EXISTING_POSTGRES15_MATCHED_BACKUP_CLIENTS_REQUIRED" });
    else assert.equal(backup.selectClients(context, io, execute, uid, "15").version, "15.18");
  }
  assert.throws(() => backup.runTool("/fixture", [], {}, () => ({ status: 0, signal: "SIGKILL" })),
    { code: "BACKUP_TOOL_FAILED_NO_RAW_OUTPUT" });
});
test("the full PostgreSQL 15 handoff binds real collector paths and creates only fixture backups", async t => {
  const f = fixture(t, { source: { version: "150018" } }), vm = require("node:vm");
  const psql = f.context.localClient.path, clients = "/opt/homebrew/Cellar/postgresql@15/15.18_1/bin/";
  const originalLstat = f.io.lstatSync.bind(f.io), originalFstat = f.io.fstatSync.bind(f.io);
  const ttyFd = 999999, consent = Buffer.from("\r\n MAC_LOCAL_BACKUP_ONLY \n"); let cursor = 0;
  const realpath = file => file === "/opt/homebrew/opt/postgresql@16/bin/psql" ? psql :
    file.startsWith("/opt/homebrew/opt/postgresql@15/bin/") ? clients + path.basename(file) :
    file === "/private/tmp" || file.startsWith("/opt/homebrew/Cellar/") ? file : fs.realpathSync(file);
  f.io.realpathSync = realpath;
  f.io.existsSync = file => file.startsWith("/opt/homebrew/") || fs.existsSync(file);
  f.io.lstatSync = file => file.startsWith("/opt/homebrew/Cellar/") ?
    { uid: f.deps.uid, mode: 0o100755, isFile: () => true, isSymbolicLink: () => false } : originalLstat(file);
  f.io.openSync = (file, ...rest) => file === "/dev/tty" ? ttyFd : fs.openSync(file, ...rest);
  f.io.fstatSync = fd => fd === ttyFd ? { isCharacterDevice: () => true } : originalFstat(fd);
  f.io.readSync = (fd, buffer, ...rest) => fd === ttyFd ? (cursor < consent.length ?
    (buffer[0] = consent[cursor++], 1) : 0) : fs.readSync(fd, buffer, ...rest);
  f.io.writeSync = (fd, data, ...rest) => fd === ttyFd ? Buffer.byteLength(data) : fs.writeSync(fd, data, ...rest);
  f.io.closeSync = fd => fd === ttyFd ? undefined : fs.closeSync(fd);
  const sqlCalls = [], logs = [];
  const execute = (tool, args, settings) => {
    if (tool === "lsof") {
      let stdout;
      if (args.includes("-iTCP:18080")) stdout = "p40\ncnode\n";
      else if (args.includes("cwd")) stdout = `p40\nu${f.deps.uid}\nfcwd\nn${path.join(f.home, apiRelative)}\n`;
      else if (args.includes("-iTCP:5432")) stdout = "p50\ncpostgres\n";
      else if (args.includes("-U")) stdout = "p50\nn/private/tmp/.s.PGSQL.5432\n";
      else stdout = "p40\nn127.0.0.1:50000->127.0.0.1:5432\n";
      return { status: 0, stdout };
    }
    if (tool === psql) {
      sqlCalls.push(settings.input);
      assert.doesNotMatch(settings.input, /platform_users|accountCount|FROM ONLY/);
      const value = settings.input.includes("pg_stat_activity") ?
        { serverPort: 5432, serverVersion: "150018", cluster: f.context.cluster,
          bindings: [{ database: f.context.database, pid: 99 }] } :
        settings.input.includes("'readOnly'") ?
          { database: f.context.database, databaseOid: "123", cluster: f.context.cluster, readOnly: "on" } :
          f.context.read(f.context.database, settings.input);
      return { status: 0, stdout: JSON.stringify(value) };
    }
    if (tool.startsWith("/opt/homebrew/Cellar/")) {
      if (args.includes("--version")) return { status: 0, stdout:
        `${path.basename(tool)} (PostgreSQL) ${tool.includes("@15") ? "15.18" : "16.14"}` };
      return f.deps.execute("/fixture/" + path.basename(tool), args, settings);
    }
    return f.deps.execute(tool, args, settings);
  };
  const requireNative = name => name === "node:fs" ? f.io : name === "node:os" ?
    { homedir: () => f.home, userInfo: () => ({ homedir: f.home, username: "fixture_owner" }) } :
    name === "node:child_process" ? { spawnSync: execute } : require(name);
  const command = renderer.build(f.approval, { serverVersion: "150018", relativeApiWorkingDirectory: apiRelative }).command;
  const body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf(renderer.MARKER));
  const processFixture = { argv: ["node"], platform: "darwin", arch: "arm64", getuid: () => f.deps.uid,
    versions: { node: "22.0.0" }, env: { PATH: "/fixture/bin" } };
  await vm.runInNewContext(body, { require: requireNative, Buffer, process: processFixture,
    console: { log: value => logs.push(value) } }, { timeout: 5000 });
  const result = JSON.parse(logs[0]);
  assert.equal(result.status, "BACKUP_RETAINED_ARCHIVE_REVIEW_PENDING", JSON.stringify(result));
  assert.equal(result.observedSourceServerVersion, "150018");
  assert.equal(result.backupClientVersion, "15.18");
  assert.equal(result.apiWorkingDirectoryRechecked, true);
  assert.equal(result.restoreExecuted, false);
  assert.equal(result.productionReady, false);
  assert.equal(processFixture.exitCode, 20);
  assert.ok(sqlCalls.length >= 15);
  assert.doesNotMatch(logs[0], /synthetic_hub|fixture_owner|synthetic database archive|pg-data/);
  assert.equal(fs.statSync(result.location.replace("$HOME", f.home)).mode & 0o777, 0o700);
});
test("PostgreSQL 15 HTML has exact copy bytes and never implies restore approval", () => {
  const pins = { expectedClusterFingerprint: "a".repeat(64), expectedBoundDatabaseFingerprint: "b".repeat(64) };
  const settings = { serverVersion: "150018", relativeApiWorkingDirectory: apiRelative };
  const html = renderer.render(pins, settings), { command } = renderer.build(pins, settings);
  const decoded = html.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)[1].replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"').replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&");
  assert.equal(decoded, command);
  assert.match(html, /PostgreSQL 15\.18/);
  assert.match(html, /PostgreSQL 15 dump\/restore/);
  assert.match(html, /separately authorized/);
  assert.doesNotMatch(html, /already-approved isolated restore|PostgreSQL 16\.14/);
});
test("collector refuses changed API identity, version or scope before writing new backup files", async t => {
  let active;
  t.mock.method(custody, "collect", async input => {
    assert.equal(input.metadataOnly, true);
    assert.equal(input.expectedApiWorkingDirectory, path.join(active.home, apiRelative));
    if (input.afterBoundObservation)
      return { additionalDatabases: await input.afterBoundObservation(active.context) };
    return { schema: "gp.mac-api.database-identity-observation.v1",
      status: "BOUND_API_DATABASE_IDENTITY_METADATA_OBSERVED", serverVersion: "150018",
      clusterFingerprint: active.approval.expectedClusterFingerprint,
      databaseFingerprint: active.approval.expectedBoundDatabaseFingerprint,
      apiWorkingDirectoryMatch: true, readOnlyIdentitySession: true, customerTableQueries: false,
      ...active.changed };
  });
  for (const changed of [{ serverVersion: "150019" }, { clusterFingerprint: "0".repeat(64) },
    { databaseFingerprint: "0".repeat(64) }, { apiWorkingDirectoryMatch: false },
    { readOnlyIdentitySession: false }, { customerTableQueries: true },
    { schema: "gp.mac-api.account-custody-observation.v1" }]) {
    active = { ...fixture(t, { source: { version: "150018" } }), changed };
    await assert.rejects(backup.collect({ ...active.deps, approvalBinding: active.approval,
      platform: "darwin", arch: "arm64", node: 22, serverVersion: "150018",
      expectedApiWorkingDirectory: path.join(active.home, apiRelative) }), error => {
      const failure = backup.failure(error);
      assert.equal(failure.localFilesWritten, false);
      return error.code === "BACKUP_API_BINDING_CHANGED";
    });
    assert.ok(!active.calls.some(call => call.tool === "/fixture/pg_dump"));
  }
});
test("corrupted handoff source stops before module loading or native activity", async () => {
  const vm = require("node:vm");
  const { command } = renderer.build({ expectedClusterFingerprint: "a".repeat(64),
    expectedBoundDatabaseFingerprint: "b".repeat(64) },
  { serverVersion: "150018", relativeApiWorkingDirectory: apiRelative });
  const body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf(renderer.MARKER))
    .replace(/("sha256":")[a-f0-9]{64}/, "$1" + "0".repeat(64));
  const logs = [];
  await vm.runInNewContext(body, {
    require: name => { assert.equal(name, "node:crypto"); return require(name); },
    process: { argv: ["node"] }, console: { log: value => logs.push(value) }
  }, { timeout: 1000 });
  const result = JSON.parse(logs[0]);
  assert.equal(result.reason, "DELIVERY_CHECK_FAILED");
  assert.equal(result.localFilesWritten, false);
});
