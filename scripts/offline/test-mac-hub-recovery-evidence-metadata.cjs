"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { inspectRecoveryEvidenceMetadata } = require("./mac-hub-recovery-evidence-metadata.cjs");
function fixture(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-rec-meta-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const base = path.join(home, "GuardianPosseHub-recovery");
  const target = path.join(base, "backup_" + "a".repeat(24));
  fs.mkdirSync(target, { recursive: true, mode: 0o700 });
  fs.chmodSync(base, 0o700);
  const files = ["database.dump", "archive-list.txt", "schema-review.sql"].map(name => {
    fs.writeFileSync(path.join(target, name), "PRIVATE_CUSTOMER_RECORDS", { mode: 0o600 });
    return { name, bytes: Buffer.byteLength("PRIVATE_CUSTOMER_RECORDS"), sha256: "b".repeat(64) };
  });
  fs.writeFileSync(path.join(target, "backup-receipt.json"), JSON.stringify({
    schema: "gp.mac-hub.pinned-backup.v1", status: "BACKUP_RETAINED_ARCHIVE_REVIEW_PENDING",
    clusterFingerprint: "c".repeat(64), databaseFingerprint: "d".repeat(64), files,
    privateIgnoredField: "NEVER_RETURN_THIS"
  }), { mode: 0o600 });
  const opened = [], io = Object.create(fs), uid = process.getuid();
  io.openSync = (file, flags) => {
    opened.push(file); assert.equal(path.basename(file), "backup-receipt.json");
    return fs.openSync(file, flags);
  };
  const run = extra => inspectRecoveryEvidenceMetadata({ fs: io, home, uid: uid || 1001,
    platform: "darwin", ...extra });
  // Keep fixture ownership checks meaningful even under a root test runner.
  if (uid === 0) {
    for (const method of ["lstatSync", "fstatSync"]) io[method] = (...args) => {
      const stat = fs[method](...args);
      return new Proxy(stat, { get: (target, key) => key === "uid" ? 1001 :
        typeof target[key] === "function" ? target[key].bind(target) : target[key] });
    };
  }
  return { home, base, target, io, opened, run };
}
test("inspects only receipt metadata and file attributes, never payloads, config or a database", t => {
  const f = fixture(t), out = f.run(), candidate = out.locations[0].candidates[0];
  assert.equal(candidate.receipt.status, "UNSIGNED_BACKUP_RECEIPT_METADATA_OBSERVED");
  assert.ok(candidate.receipt.files.every(item => item.sizeMatchesReceipt && !item.checksumVerified));
  assert.equal(f.opened.length, 1);
  assert.equal(out.databaseConnected, false); assert.equal(out.backupPayloadsRead, false);
  assert.equal(out.acceptedRecovery, "NOT_VERIFIED"); assert.equal(out.productionReady, false);
  assert.doesNotMatch(JSON.stringify(out), /PRIVATE_CUSTOMER|NEVER_RETURN|gp-rec-meta-/);
  assert.equal(out.locations[1].reason, "ENOENT");
});
test("missing locations do not imply no backups elsewhere or trigger creation", t => {
  const f = fixture(t); fs.renameSync(f.base, f.base + "-retained");
  const out = f.run();
  assert.equal(out.locations[0].reason, "ENOENT"); assert.equal(f.opened.length, 0);
  assert.equal(out.scope, "TWO_KNOWN_RECOVERY_LOCATIONS_ONLY");
  assert.equal(out.backupCreated, false); assert.equal(out.restoreExecuted, false);
});
test("symlinked bases, candidate directories and receipts remain unopened", t => {
  for (const which of ["base", "target", "receipt"]) {
    const f = fixture(t), selected = which === "receipt" ? path.join(f.target, "backup-receipt.json") : f[which];
    fs.renameSync(selected, selected + "-retained"); fs.symlinkSync(selected + "-retained", selected);
    const out = f.run();
    assert.equal(f.opened.length, 0);
    assert.equal(out.acceptedRecovery, "NOT_VERIFIED");
  }
});
test("unsafe receipt permissions, oversized or invalid receipts are not accepted or disclosed", t => {
  const f = fixture(t), receipt = path.join(f.target, "backup-receipt.json");
  fs.chmodSync(receipt, 0o644);
  assert.equal(f.run().locations[0].candidates[0].receipt.reason, "RECEIPT_METADATA_REQUIRES_REVIEW");
  assert.equal(f.opened.length, 0);
  fs.chmodSync(receipt, 0o600); fs.writeFileSync(receipt, "x".repeat(65537));
  assert.equal(f.run().locations[0].candidates[0].receipt.reason, "RECEIPT_METADATA_REQUIRES_REVIEW");
  fs.writeFileSync(receipt, '{"schema":"SECRET_NOT_A_RECEIPT"}');
  assert.equal(f.run().locations[0].candidates[0].receipt.status, "UNRECOGNIZED_RECEIPT_RAW_CONTENT_WITHHELD");
  fs.writeFileSync(receipt, "SECRET_NOT_JSON");
  assert.doesNotMatch(JSON.stringify(f.run()), /SECRET_NOT/);
});
test("a payload size mismatch remains metadata evidence, not a checksum or restore verdict", t => {
  const f = fixture(t);
  fs.appendFileSync(path.join(f.target, "database.dump"), "extra");
  const out = f.run();
  assert.equal(out.locations[0].candidates[0].receipt.files[0].sizeMatchesReceipt, false);
  assert.equal(out.payloadIntegrity, "NOT_VERIFIED"); assert.equal(out.acceptedRecovery, "NOT_VERIFIED");
});
test("candidate and entry limits are explicit and never silently claim a complete search", t => {
  const f = fixture(t);
  for (let i = 0; i < 9; i++) fs.mkdirSync(path.join(f.base, "20261130_" + String(i).padStart(6, "0")), { mode: 0o700 });
  const out = f.run();
  assert.equal(out.locations[0].scanIncomplete, true);
  assert.equal(out.locations[0].candidates.length, 8);
  assert.ok(f.opened.length <= 1);
});
test("unsupported hosts, root and expired budgets stop without reads", () => {
  for (const patch of [{ platform: "linux" }, { uid: 0 }, { now: () => 20000, home: "/" }]) {
    const out = inspectRecoveryEvidenceMetadata({ platform: "darwin", uid: 1001, home: "/Users/fixture",
      fs: new Proxy({}, { get() { throw Error("No filesystem expected"); } }), ...patch });
    assert.equal(out.observation, "STOPPED");
  }
  let ticks = 0;
  const out = inspectRecoveryEvidenceMetadata({ platform: "darwin", uid: 1001, home: "/Users/fixture",
    now: () => ticks++ ? 16000 : 0,
    fs: new Proxy({}, { get() { throw Error("No filesystem expected"); } }) });
  assert.equal(out.reason, "OBSERVATION_BUDGET_REACHED");
});

test("self-contained observer executes with native fixture metadata and no application imports", t => {
  const f = fixture(t), logs = [];
  const vm = require("node:vm");
  const nativeRequire = name => {
    if (name === "node:fs") return f.io;
    if (name === "node:os") return { homedir: () => f.home };
    assert.equal(name, "node:path"); return path;
  };
  vm.runInNewContext(`const inspect = ${inspectRecoveryEvidenceMetadata.toString()};
    console.log(JSON.stringify(inspect()));`, {
    require: nativeRequire, Buffer, process: { platform: "darwin", getuid: () => process.getuid() || 1001 },
    console: { log: value => logs.push(value) }
  }, { timeout: 3000 });
  const out = JSON.parse(logs[0]);
  assert.equal(logs.length, 1);
  assert.equal(out.locations[0].candidates[0].receipt.status, "UNSIGNED_BACKUP_RECEIPT_METADATA_OBSERVED");
  assert.equal(out.acceptedRecovery, "NOT_VERIFIED"); assert.equal(out.databaseConnected, false);
});
