"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const os = require("node:os");
const mod = require("./mac-hub-backup-receipt-inventory.cjs");
const approvalBinding = { expectedClusterFingerprint: "a".repeat(64), expectedBoundDatabaseFingerprint: "b".repeat(64) };
const name = "backup_" + "c".repeat(24);
const receipt = () => ({ schema: "gp.mac-hub.pinned-backup.v1",
  status: "BACKUP_RETAINED_ARCHIVE_REVIEW_PENDING", clusterFingerprint: "a".repeat(64),
  databaseFingerprint: "b".repeat(64), privateValue: "secret not returned",
  files: ["database.dump", "archive-list.txt", "schema-review.sql"].map(name =>
    ({ name, bytes: 123, sha256: "d".repeat(64) })) });
test("projection filters by source pins, validates filenames, and never treats metadata as integrity proof", () => {
  const output = mod.project(receipt(), name, approvalBinding);
  assert.equal(output.retainedFileIntegrity, "NOT_CHECKED");
  assert.equal(output.acceptedRecovery, "NOT_VERIFIED");
  assert.doesNotMatch(JSON.stringify(output), /secret/);
  assert.equal(mod.project({ ...receipt(), databaseFingerprint: "f".repeat(64) }, name, approvalBinding), null);
  const unsafe = receipt(); unsafe.files[0].name = "../secret";
  assert.throws(() => mod.project(unsafe, name, approvalBinding));
});
test("normal OS home lookup scans only bounded private receipt files without archive reads or writes", t => {
  t.mock.method(os, "userInfo", () => ({ homedir: "/fixture" }));
  const bytes = Buffer.from(JSON.stringify(receipt()));
  const dir = { uid: 501, mode: 0o700, dev: 1, ino: 2, size: 10, nlink: 1,
    mtimeMs: 1, ctimeMs: 1, isDirectory: () => true, isSymbolicLink: () => false };
  const file = { ...dir, mode: 0o600, size: bytes.length, isFile: () => true };
  let index = 0, closed = false, fileClosed = false;
  const entries = [{ name }];
  const io = { realpathSync: x => x, existsSync: () => true,
    lstatSync: x => x.endsWith("backup-receipt.json") ? file : dir,
    opendirSync: () => ({ readSync: () => entries[index++] || null, closeSync: () => { closed = true; } }),
    openSync(x) { assert.ok(x.endsWith("backup-receipt.json")); return 7; },
    fstatSync: () => file,
    readSync(fd, buffer, offset, length, position) { return bytes.copy(buffer, offset, position, position + length); },
    closeSync: () => { fileClosed = true; } };
  const result = mod.collect({ approvalBinding, platform: "darwin", uid: 501, fs: io });
  assert.equal(result.matchingReceipts.length, 1);
  assert.equal(result.archiveContentsRead, false);
  assert.equal(result.databaseAccessed, false);
  assert.ok(closed && fileClosed);
  io.lstatSync = () => ({ ...dir, mode: 0o755 });
  assert.throws(() => mod.collect({ approvalBinding, platform: "darwin", uid: 501, fs: io }));
});
test("absent directories, unsupported host, root, invalid binding and raw errors stay explicit", () => {
  const base = { approvalBinding, platform: "darwin", uid: 501, home: "/fixture",
    fs: { realpathSync: x => x, lstatSync() { throw Object.assign(Error("missing"), { code: "ENOENT" }); } } };
  assert.equal(mod.collect(base).status, "BACKUP_RECEIPT_DIRECTORY_NOT_PRESENT");
  for (const change of [{ uid: 0 }, { platform: "linux" }, { approvalBinding: {} }])
    assert.throws(() => mod.collect({ ...base, ...change }));
  assert.doesNotMatch(JSON.stringify(mod.failure(Error("secret/private/path"))), /secret|private/);
  assert.throws(() => mod.collect({ ...base, fs: { realpathSync: x => x,
    lstatSync() { throw Object.assign(Error("private denied path"), { code: "EACCES" }); } } }),
    error => error.code === "EACCES");
});
test("symlinks, hardlinks, loose modes and changing receipt bytes are rejected before projection", () => {
  const stat = { uid: 501, mode: 0o600, nlink: 1, size: 2, dev: 1, ino: 2,
    mtimeMs: 1, ctimeMs: 1, isFile: () => true, isSymbolicLink: () => false };
  for (const change of [{ nlink: 2 }, { mode: 0o644 }, { uid: 0 }, { isSymbolicLink: () => true }]) {
    assert.throws(() => mod.readReceipt({ lstatSync: () => ({ ...stat, ...change }) }, "/fixture", 501));
  }
  let closed = false;
  assert.throws(() => mod.readReceipt({ lstatSync: () => stat, fstatSync: () => stat,
    openSync: () => 7, readSync: () => 0,
    closeSync: () => { closed = true; } }, "/fixture", 501));
  assert.ok(closed);
});
test("delivered command compiles and refuses an unsupported host without reading metadata", () => {
  const { script } = require("./build-mac-hub-backup-receipt-inventory-command.cjs").build(approvalBinding);
  new (require("node:vm").Script)(script);
  const result = require("node:child_process").spawnSync(process.execPath, ["--input-type=commonjs"], {
    input: 'Object.defineProperty(process,"platform",{value:"linux"});\n' + script,
    env: { PATH: "/usr/bin:/bin" }, encoding: "utf8", timeout: 5000 });
  assert.equal(result.status, 1);
  assert.equal(result.stderr, "");
  assert.equal(result.stdout.trim().split("\n").length, 1);
  const output = JSON.parse(result.stdout);
  assert.equal(output.reason, "NATIVE_MAC_NONROOT_REQUIRED");
  assert.equal(output.databaseAccessed, false);
  assert.equal(output.archiveContentsRead, false);
});
