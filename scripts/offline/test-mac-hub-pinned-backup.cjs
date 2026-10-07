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
  const uid = process.getuid(), dataDirectory = path.join(home, "pg-data");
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
  io.lstatSync = file => file === context.localClient.socket ? {
    isSocket: () => true, uid, dev: 1, ino: options.socketChanged ? 3 : 2
  } : fs.lstatSync(file);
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
    selectClients: () => ({ pg_dump: "/fixture/pg_dump", pg_restore: "/fixture/pg_restore" }) };
  const state = { filesWritten: false, backupComplete: false, location: null };
  return { home, context, approval, deps, state, calls, reads };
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
