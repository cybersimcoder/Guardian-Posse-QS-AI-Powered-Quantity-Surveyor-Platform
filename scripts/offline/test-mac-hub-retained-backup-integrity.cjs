"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), crypto = require("node:crypto");
const { verifyRetainedBackups, collectApiBoundRecovery } = require("./mac-hub-retained-backup-integrity.cjs");
const hash = text => crypto.createHash("sha256").update(text).digest("hex");
const identity = { schema: "gp.mac-api.database-identity-observation.v1",
  status: "BOUND_API_DATABASE_IDENTITY_METADATA_OBSERVED", apiWorkingDirectoryMatch: true,
  readOnlyIdentitySession: true, customerTableQueries: false,
  clusterFingerprint: "c".repeat(64), databaseFingerprint: "d".repeat(64) };
function fixture(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-backup-check-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const relative = "GuardianPosseHub-recovery/backup_" + "a".repeat(24);
  const target = path.join(home, relative), base = path.dirname(target);
  fs.mkdirSync(target, { recursive: true, mode: 0o700 }); fs.chmodSync(base, 0o700);
  const files = ["database.dump", "archive-list.txt", "schema-review.sql"].map(name => {
    const text = "PRIVATE_BYTES_" + name;
    fs.writeFileSync(path.join(target, name), text, { mode: 0o600 });
    return { name, bytes: Buffer.byteLength(text), sha256: hash(text) };
  });
  const receiptFile = path.join(target, "backup-receipt.json");
  const receipt = { schema: "gp.mac-hub.pinned-backup.v1",
    status: "BACKUP_RETAINED_ARCHIVE_REVIEW_PENDING", files,
    clusterFingerprint: identity.clusterFingerprint, databaseFingerprint: identity.databaseFingerprint };
  fs.writeFileSync(receiptFile, JSON.stringify(receipt), { mode: 0o600 });
  const io = Object.create(fs), uid = process.getuid() || 1001, opened = [];
  io.openSync = (file, flags) => {
    opened.push(file);
    assert.ok(["backup-receipt.json", ...files.map(item => item.name)].includes(path.basename(file)));
    return fs.openSync(file, flags);
  };
  if (process.getuid() === 0) for (const method of ["lstatSync", "fstatSync"]) io[method] = (...args) => {
    const stat = fs[method](...args);
    return new Proxy(stat, { get: (target, key) => key === "uid" ? uid :
      typeof target[key] === "function" ? target[key].bind(target) : target[key] });
  };
  const options = { relativeBackups: [relative], observedIdentity: identity };
  const deps = { fs: io, home, uid, platform: "darwin" };
  return { home, target, base, relative, receiptFile, receipt, io, opened, options, deps,
    run: changes => verifyRetainedBackups({ ...options, ...changes }, deps) };
}
test("hashes only selected retained bytes, compares identity claims, never marks recovery accepted", t => {
  const f = fixture(t), out = f.run(), row = out.backups[0];
  assert.equal(row.status, "CHECKSUMS_MATCH_UNSIGNED_RECEIPT");
  assert.equal(row.receiptIdentityClaimsMatchObservedDatabase, true);
  assert.ok(row.files.every(file => file.checksumVerified && file.checksumMatchesReceipt));
  assert.equal(out.acceptedRecovery, "NOT_VERIFIED"); assert.equal(out.databaseConnected, false);
  assert.equal(out.signaturesVerified, false); assert.equal(out.productionReady, false);
  assert.doesNotMatch(JSON.stringify(out), /PRIVATE_BYTES|gp-backup-check-/);
});
test("same-length corruption fails checksums even when file sizes match", t => {
  const f = fixture(t), file = path.join(f.target, "database.dump"), bytes = fs.readFileSync(file);
  bytes[0] ^= 1; fs.writeFileSync(file, bytes);
  const row = f.run().backups[0];
  assert.equal(row.status, "RETAINED_FILE_MISMATCH");
  assert.equal(row.files[0].bytesMatch, true); assert.equal(row.files[0].checksumMatchesReceipt, false);
});
test("another database's receipt is not promoted by matching payload checksums", t => {
  const f = fixture(t);
  fs.writeFileSync(f.receiptFile, JSON.stringify({ ...f.receipt, databaseFingerprint: "e".repeat(64) }));
  const row = f.run().backups[0];
  assert.equal(row.status, "CHECKSUMS_MATCH_UNSIGNED_RECEIPT");
  assert.equal(row.receiptIdentityClaimsMatchObservedDatabase, false);
});
test("unapproved paths and missing identity cannot open backup files", t => {
  const f = fixture(t);
  for (const relativeBackups of [["../private"], ["/absolute"], Array(5).fill(f.relative), [f.relative, f.relative]])
    assert.equal(f.run({ relativeBackups }).reason, "APPROVED_BACKUP_SET_REQUIRED");
  assert.equal(f.run({ observedIdentity: null }).reason, "BOUND_DATABASE_IDENTITY_REQUIRED");
  assert.equal(f.opened.length, 0);
});
test("symlinked dump, directory and unsafe permissions are refused without changing them", t => {
  for (const kind of ["dump", "directory", "mode"]) {
    const f = fixture(t), selected = kind === "directory" ? f.target : path.join(f.target, "database.dump");
    if (kind === "mode") fs.chmodSync(selected, 0o644);
    else { fs.renameSync(selected, selected + "-retained"); fs.symlinkSync(selected + "-retained", selected); }
    const row = f.run().backups[0];
    assert.equal(row.status, "VERIFICATION_STOPPED");
    assert.ok(!f.opened.includes(path.join(f.target, "database.dump")));
  }
});
test("size drift never causes an unexpected-length payload read", t => {
  const f = fixture(t), selected = path.join(f.target, "database.dump");
  fs.appendFileSync(selected, "extra");
  const row = f.run().backups[0];
  assert.equal(row.status, "RETAINED_FILE_MISMATCH");
  assert.equal(row.files[0].status, "SIZE_MISMATCH_NOT_READ");
  assert.ok(!f.opened.includes(selected));
});
test("invalid receipt, missing files and expired budget remain explicit", t => {
  const f = fixture(t);
  fs.writeFileSync(f.receiptFile, JSON.stringify({ ...f.receipt, files: [] }));
  assert.equal(f.run().backups[0].reason, "BACKUP_RECEIPT_REQUIRES_REVIEW");
  fs.writeFileSync(f.receiptFile, JSON.stringify(f.receipt));
  fs.unlinkSync(path.join(f.target, "schema-review.sql"));
  assert.equal(f.run().backups[0].reason, "ENOENT");
  let ticks = 0;
  const out = verifyRetainedBackups(f.options, { ...f.deps, now: () => ticks++ ? 60001 : 0 });
  assert.equal(out.reason, "TIME_BUDGET_REACHED");
});
test("receipt mutation during hashing never establishes a database match", t => {
  const f = fixture(t), nativeRead = fs.readSync;
  let changed = false;
  f.io.readSync = (...args) => {
    const count = nativeRead(...args);
    if (!changed && f.opened.at(-1)?.endsWith("database.dump")) {
      changed = true;
      fs.appendFileSync(f.receiptFile, " ");
    }
    return count;
  };
  const row = f.run().backups[0];
  assert.equal(row.status, "VERIFICATION_STOPPED");
  assert.equal(row.receiptIdentityClaimsMatchObservedDatabase, null);
});

test("coordinator rechecks database identity around hashing and keeps recovery unaccepted", async t => {
  const f = fixture(t), calls = [];
  const out = await collectApiBoundRecovery({ relativeBackups: f.options.relativeBackups,
    expectedApiWorkingDirectory: "/fixture/api-server" }, {
    ...f.deps,
    observeDatabase: async input => { calls.push("database"); assert.equal(input.metadataOnly, true); return identity; },
    verifyBackups: input => { calls.push("hash"); return verifyRetainedBackups(input, f.deps); }
  });
  assert.deepEqual(calls, ["database", "hash", "database"]);
  assert.equal(out.status, "READ_ONLY_VERIFICATION_COMPLETED_NOT_RECOVERY_ACCEPTED");
  assert.equal(out.integrity.backups[0].receiptIdentityClaimsMatchObservedDatabase, true);
  assert.equal(out.acceptedRecovery, "NOT_VERIFIED");
});
test("ambiguous initial binding stops before any payload verification", async () => {
  const out = await collectApiBoundRecovery({}, {
    observeDatabase: async () => { throw Object.assign(new Error("private"), { code: "API_DATABASE_BINDING_AMBIGUOUS" }); },
    verifyBackups: () => assert.fail("No payload verification allowed")
  });
  assert.equal(out.stage, "INITIAL_DATABASE_BINDING");
  assert.equal(out.reason, "API_DATABASE_BINDING_AMBIGUOUS");
  assert.equal(out.integrity, null);
  assert.doesNotMatch(JSON.stringify(out), /private/);
});
test("final identity drift clears database matches while retaining checksum evidence", async t => {
  const f = fixture(t); let pass = 0;
  const out = await collectApiBoundRecovery({ relativeBackups: [f.relative] }, {
    ...f.deps, observeDatabase: async () => ++pass === 1 ? identity :
      { ...identity, databaseFingerprint: "e".repeat(64) }
  });
  assert.equal(out.reason, "BINDING_CHANGED_DURING_OBSERVATION");
  assert.equal(out.integrity.backups[0].status, "CHECKSUMS_MATCH_UNSIGNED_RECEIPT");
  assert.equal(out.integrity.backups[0].receiptIdentityClaimsMatchObservedDatabase, null);
  assert.equal(out.databaseBindingAcrossChecks, "NOT_VERIFIED");
});

test("complete self-contained handoff binds fixture API sessions and hashes all four selected backup sets", async t => {
  const f = fixture(t), vm = require("node:vm");
  const renderer = require("./render-mac-hub-backup-integrity-readonly.cjs");
  const options = { relativeCheckout: "GuardianPosseHub-install.fixture/source-inventory-corrected",
    relativeBackups: [f.relative, ...["b", "c", "d"].map(letter =>
      "Builds/GuardianPosseHub-recovery/backup_" + letter.repeat(24))] };
  const cluster = "123456789", database = "fixture_hub", oid = "123";
  fs.writeFileSync(f.receiptFile, JSON.stringify({ ...f.receipt,
    clusterFingerprint: hash("pg-system-identifier:" + cluster),
    databaseFingerprint: hash("pg-database:" + cluster + ":" + oid + ":" + database) }));
  fs.mkdirSync(path.join(f.home, "Builds/GuardianPosseHub-recovery"), { recursive: true, mode: 0o700 });
  for (const relative of options.relativeBackups.slice(1)) {
    const copy = path.join(f.home, relative);
    fs.cpSync(f.target, copy, { recursive: true, force: false, errorOnExist: true });
    // cpSync does not preserve private directory modes on every test filesystem.
    fs.chmodSync(copy, 0o700);
    for (const name of ["backup-receipt.json", "database.dump", "archive-list.txt", "schema-review.sql"])
      fs.chmodSync(path.join(copy, name), 0o600);
  }
  const client = "/opt/homebrew/Cellar/postgresql@16/16.14/bin/psql";
  const originalLstat = f.io.lstatSync.bind(f.io);
  f.io.realpathSync = file => file === "/opt/homebrew/opt/postgresql@16/bin/psql" ? client :
    file === "/private/tmp" ? file : fs.realpathSync(file);
  f.io.lstatSync = file => file === client ? {
    uid: f.deps.uid, mode: 0o100755, isFile: () => true
  } : file === "/private/tmp/.s.PGSQL.5432" ? {
    uid: f.deps.uid, dev: 1, ino: 2, isSocket: () => true
  } : originalLstat(file);
  const sqlCalls = [], logs = [];
  const execute = (tool, args, settings) => {
    let stdout;
    if (tool === "lsof") {
      if (args.includes("-iTCP:18080")) stdout = "p40\ncnode\n";
      else if (args.includes("cwd")) stdout = "p40\nu" + f.deps.uid + "\nfcwd\nn" +
        path.join(f.home, options.relativeCheckout, "artifacts/api-server") + "\n";
      else if (args.includes("-iTCP:5432")) stdout = "p50\ncpostgres\n";
      else if (args.includes("-U")) stdout = "p50\nn/private/tmp/.s.PGSQL.5432\n";
      else stdout = "p40\nn127.0.0.1:50000->127.0.0.1:5432\n";
    } else if (tool === client) {
      sqlCalls.push(settings);
      assert.match(settings.input, /^BEGIN READ ONLY;/);
      assert.match(settings.input, /ROLLBACK;\n$/);
      assert.doesNotMatch(settings.input, /platform_users|accountCount|FROM ONLY/);
      stdout = JSON.stringify(settings.input.includes("pg_stat_activity") ?
        { serverPort: 5432, serverVersion: "160014", cluster, bindings: [{ database, pid: 99 }] } :
        { database, databaseOid: oid, readOnly: "on", cluster });
    } else assert.fail("Unexpected executable: " + tool);
    return { status: 0, stdout };
  };
  const nativeRequire = name => {
    if (name === "node:fs") return f.io;
    if (name === "node:os") return { homedir: () => f.home, userInfo: () => ({ username: "fixture_owner" }) };
    if (name === "node:child_process") return { spawnSync: execute };
    assert.ok(["node:path", "node:crypto"].includes(name)); return require(name);
  };
  const processFixture = { platform: "darwin", getuid: () => f.deps.uid,
    env: { PATH: "/fixture/bin" }, versions: { node: "22.0.0" } };
  await vm.runInNewContext(renderer.build(options).script, { require: nativeRequire, Buffer,
    process: processFixture, console: { log: value => logs.push(value) } }, { timeout: 5000 });
  const out = JSON.parse(logs[0]);
  assert.equal(logs.length, 1);
  assert.equal(out.status, "READ_ONLY_VERIFICATION_COMPLETED_NOT_RECOVERY_ACCEPTED");
  assert.equal(out.integrity.backups.length, 4);
  assert.ok(out.integrity.backups.every(row => row.status === "CHECKSUMS_MATCH_UNSIGNED_RECEIPT" &&
    row.receiptIdentityClaimsMatchObservedDatabase), JSON.stringify(out.integrity.backups));
  assert.equal(sqlCalls.length, 6); assert.equal(processFixture.exitCode, 20);
  assert.equal(out.productionReady, false);
  assert.doesNotMatch(logs[0], /PRIVATE_BYTES|fixture_owner|fixture_hub|gp-backup-check-/);
});

test("handoff preserves exact command and both copy paths; unapproved selection is rejected", async () => {
  const { build, render } = require("./render-mac-hub-backup-integrity-readonly.cjs"), vm = require("node:vm");
  const options = { relativeCheckout: "GuardianPosseHub-install.fixture/source-inventory-corrected",
    relativeBackups: ["a", "b", "c", "d"].map(letter => "GuardianPosseHub-recovery/backup_" + letter.repeat(24)) };
  assert.throws(() => build({ ...options, relativeBackups: ["../private"] }));
  const html = render(options), command = build(options).command;
  const embedded = html.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)[1]
    .replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&");
  assert.equal(embedded, command);
  for (const works of [true, false]) {
    let click, copied, selected = false;
    const area = { value: command, focus() {}, select() { selected = true; } }, status = {};
    vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], {
      navigator: { clipboard: { async writeText(text) { if (!works) throw Error("blocked"); copied = text; } } },
      document: { getElementById: id => id === "copy" ? { addEventListener: (_, fn) => { click = fn; } } : id === "command" ? area : status }
    });
    await click();
    assert.equal(works ? copied === command : selected, true);
  }
});

test("handoff refuses unsupported hosts and altered delivery without accessing the Mac", async () => {
  const { build } = require("./render-mac-hub-backup-integrity-readonly.cjs"), vm = require("node:vm");
  const options = { relativeCheckout: "GuardianPosseHub-install.fixture/source-inventory-corrected",
    relativeBackups: ["a", "b", "c", "d"].map(letter => "GuardianPosseHub-recovery/backup_" + letter.repeat(24)) };
  const script = build(options).script;
  for (const [source, reason] of [[script, "NATIVE_MAC_NONROOT_REQUIRED"],
    [script.replace(/("sha256":")[a-f0-9]{64}/, "$1" + "0".repeat(64)), undefined]]) {
    const logs = [];
    await vm.runInNewContext(source, { require, Buffer,
      process: { platform: "linux", getuid: () => 1001, env: {}, versions: { node: "22.0.0" } },
      console: { log: value => logs.push(value) } }, { timeout: 3000 });
    const out = JSON.parse(logs[0]);
    if (reason) assert.equal(out.reason, reason);
    else assert.equal(out.status, "DELIVERY_OR_OBSERVATION_STOPPED");
    assert.equal(out.productionReady, false);
  }
});
