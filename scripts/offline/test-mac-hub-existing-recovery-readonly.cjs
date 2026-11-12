"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const crypto = require("node:crypto"), vm = require("node:vm");
const { inspectExistingRecovery, nativeCommand } = require("./mac-hub-existing-recovery-readonly.cjs");
const sha = text => crypto.createHash("sha256").update(text).digest("hex");
function fixture(t, options = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-existing-recovery-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const root = path.join(home, "GuardianPosseHub"), builds = path.join(home, "Builds");
  const base = path.join(builds, "GuardianPosseHub-recovery");
  const backup = path.join(base, "backup_94bba76b33ce43b851102481");
  for (const p of [root, builds, base, backup]) fs.mkdirSync(p, { mode: 0o700 });
  const config = path.join(root, ".env.offline");
  fs.writeFileSync(config, options.config || "DATABASE_URL=postgresql://native:private-password@localhost:5432/hub\n", { mode: 0o600 });
  const names = ["database.dump","archive-list.txt","schema-review.sql"];
  const files = names.map(name => {
    const text = "private-test-bytes-" + name;
    fs.writeFileSync(path.join(backup, name), text, { mode: 0o600 });
    return { name, bytes: Buffer.byteLength(text), sha256: sha(text) };
  });
  const receipt = { schema: "gp.mac-hub.pinned-backup.v1", status: "BACKUP_RETAINED_ARCHIVE_REVIEW_PENDING",
    clusterFingerprint: sha("pg-system-identifier:123"),
    databaseFingerprint: sha("pg-database:123:456:hub"), files, ...options.receipt };
  fs.writeFileSync(path.join(backup, "backup-receipt.json"), JSON.stringify(receipt), { mode: 0o600 });
  const realClient = "/opt/homebrew/Cellar/postgresql@16/16.14_1/bin/psql", calls = [];
  const io = Object.create(fs);
  io.realpathSync = p => p === "/opt/homebrew/opt/postgresql@16/bin/psql" ? realClient : fs.realpathSync(p);
  io.lstatSync = p => p === realClient ? {
    isFile: () => true, isSymbolicLink: () => false, uid: process.getuid(), mode: 0o100755
  } : fs.lstatSync(p);
  const execute = (tool, args, opts) => {
    calls.push({ tool, args, opts });
    if (args[0] === "--version") return { status: 0, stdout: "psql (PostgreSQL) 16.14" };
    if (options.sqlFailure) return { status: 1, stderr: "private-password private-role" };
    options.onSql?.({ config, backup });
    return { status: 0, stdout: JSON.stringify({
      database: "hub", user: "native", oid: "456", cluster: "123", readOnly: "on",
      version: "160014", address: "127.0.0.1", port: 5432, ...options.metadata }) };
  };
  const run = () => inspectExistingRecovery({ platform: "darwin", uid: process.getuid(),
    home, fs: io, execute, now: options.now });
  return { run, calls, config, backup, root };
}
test("configured local metadata and exact retained bytes, no application or restore execution", t => {
  const f = fixture(t), r = f.run();
  assert.equal(r.database.status, "CONFIGURED_LOCAL_DATABASE_METADATA_OBSERVED");
  assert.equal(r.backup.status, "RETAINED_FILES_MATCH_UNSIGNED_RECEIPT");
  assert.equal(r.backup.matchesConfiguredDatabaseIdentity, true);
  assert.equal(r.acceptedRecovery, "NOT_VERIFIED");
  assert.equal(f.calls.length, 2);
  const sql = f.calls[1];
  assert.match(sql.opts.input, /^BEGIN READ ONLY;/);
  assert.match(sql.opts.input, /ROLLBACK;/);
  assert.equal(sql.opts.env.PGPASSFILE, "/dev/null");
  assert.equal(sql.opts.env.HOME, "/nonexistent");
  assert.equal(sql.opts.env.PGPASSWORD, "private-password");
  assert.equal(JSON.stringify(r).includes("private-password"), false);
  for (const flag of ["filesWritten","servicesChanged","applicationCodeExecuted","tableContentsRead",
    "backupCreated","restoreExecuted","schemaChanged","credentialsReturned"]) assert.equal(r[flag], false);
});
test("client failure withholds stderr and still verifies backup without claiming identity", t => {
  const r = fixture(t, { sqlFailure: true }).run();
  assert.equal(r.database.status, "DATABASE_CHECK_STOPPED");
  assert.equal(r.backup.status, "RETAINED_FILES_MATCH_UNSIGNED_RECEIPT");
  assert.equal(r.backup.matchesConfiguredDatabaseIdentity, null);
  assert.doesNotMatch(JSON.stringify(r), /private-password|private-role/);
});
test("checksum mismatch and different database stay explicit", t => {
  const f = fixture(t, { receipt: { databaseFingerprint: "0".repeat(64) } });
  const name = path.join(f.backup, "database.dump");
  const bytes = fs.readFileSync(name); bytes[0] ^= 1; fs.writeFileSync(name, bytes);
  const r = f.run();
  assert.equal(r.backup.status, "RETAINED_FILE_MISMATCH");
  assert.equal(r.backup.matchesConfiguredDatabaseIdentity, false);
});
test("missing retained backup is a safe stop, never a new export", t => {
  const f = fixture(t); fs.renameSync(f.backup, f.backup + "-preserved");
  const r = f.run();
  assert.equal(r.backup.reason, "ENOENT");
  assert.equal(r.backupCreated, false);
});
test("unsafe and remote configs never connect", t => {
  const f = fixture(t, { config: "DATABASE_URL=postgresql://native:p@remote.example:5432/hub" });
  assert.equal(f.run().database.status, "DATABASE_CHECK_STOPPED");
  assert.equal(f.calls.length, 0);
  fs.chmodSync(f.config, 0o644);
  assert.equal(f.run().database.reason, "PRIVATE_FILE_METADATA_REQUIRES_REVIEW");
});
test("symlinked config and backup directory are not followed", t => {
  const f = fixture(t), retained = f.config + "-retained";
  fs.renameSync(f.config, retained); fs.symlinkSync(retained, f.config);
  assert.equal(f.run().database.reason, "PRIVATE_FILE_METADATA_REQUIRES_REVIEW");
  fs.renameSync(f.backup, f.backup + "-retained"); fs.symlinkSync(f.backup + "-retained", f.backup);
  assert.equal(f.run().backup.reason, "DIRECTORY_METADATA_REQUIRES_REVIEW");
});
test("configuration drift and non-read-only result fail database identity", t => {
  const f = fixture(t, { onSql: ({ config }) => fs.appendFileSync(config, "OTHER=changed\n") });
  assert.equal(f.run().database.reason, "CONFIG_CHANGED_DURING_CHECK");
  const g = fixture(t, { metadata: { readOnly: "off" } });
  assert.equal(g.run().database.reason, "DATABASE_IDENTITY_OR_READ_ONLY_MISMATCH");
});
test("lack of cluster privilege does not invent backup binding", t => {
  const r = fixture(t, { metadata: { cluster: null } }).run();
  assert.equal(r.database.clusterIdentityAvailable, false);
  assert.equal(r.backup.matchesConfiguredDatabaseIdentity, null);
});
test("time and size bounds stop without writes", t => {
  let tick = 0;
  const f = fixture(t, { now: () => tick++ === 0 ? 0 : 60001 });
  assert.equal(f.run().database.reason, "READ_TIME_BOUND_REACHED");
  const g = fixture(t, { receipt: { files: [
    { name: "database.dump", bytes: 2 ** 32, sha256: "0".repeat(64) },
    { name: "archive-list.txt", bytes: 1, sha256: "0".repeat(64) },
    { name: "schema-review.sql", bytes: 1, sha256: "0".repeat(64) }
  ] } });
  assert.equal(g.run().backup.reason, "BACKUP_BYTE_BOUND_EXCEEDED");
});
test("delivered command is plain source, self-contained, and parses without app imports", () => {
  const command = nativeCommand(), start = command.indexOf("\n") + 1;
  const script = command.slice(start, command.lastIndexOf("GP_EXISTING_RECOVERY_READONLY"));
  new vm.Script(script);
  const output = [];
  vm.runInNewContext(script, { require, process, console: { log: s => output.push(s) } });
  assert.equal(JSON.parse(output[0]).reason, "NATIVE_MAC_USER_REQUIRED");
  assert.doesNotMatch(command, /base64|gunzip|curl|launchctl|pg_dump|pg_restore/);
});
