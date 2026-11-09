"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const crypto = require("node:crypto"), cp = require("node:child_process");
const { backup, RECOVERY_ID } = require("./mac-telemetry-recovery-backup.cjs");
const { LIFECYCLE_FILES } = require("./mac-telemetry-activation-preflight.cjs");
const renderer = require("./render-mac-telemetry-recovery-backup.cjs");
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
async function fixture(run) {
  const home = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-backup-only-"));
  const root = path.join(home, "runtime"), lifecycleHashes = {};
  const create = file => fs.mkdirSync(file, { recursive: true, mode: 0o700 });
  create(path.join(home, "Library/LaunchAgents")); create(path.join(root, "scripts/offline"));
  const telemetry = path.join(home, "Library/Application Support/GuardianPosse/Telemetry"); create(telemetry);
  const launcherFile = path.join(root, "scripts/offline/start.sh");
  fs.writeFileSync(launcherFile, "PRIVATE_LAUNCHER", { mode: 0o750 });
  for (const file of LIFECYCLE_FILES) {
    const target = path.join(root, file); create(path.dirname(target));
    const bytes = fs.readFileSync(path.resolve(__dirname, "../..", file));
    fs.writeFileSync(target, bytes, { mode: 0o600 }); lifecycleHashes[file] = hash(bytes);
  }
  for (const label of ["com.guardianposse.hub", "com.guardianposse.tray"])
    fs.writeFileSync(path.join(home, "Library/LaunchAgents", label + ".plist"), "PRIVATE_PLIST_" + label, { mode: 0o640 });
  const module = { inspectAgents(selected, opts) {
    assert.equal(selected, root); assert.equal(opts.home, home);
    return ["com.guardianposse.hub", "com.guardianposse.tray"].filter(label =>
      fs.existsSync(path.join(home, "Library/LaunchAgents", label + ".plist"))).map(label => {
      const file = path.join(home, "Library/LaunchAgents", label + ".plist"), st = fs.statSync(file);
      return { label, file, digest: hash(fs.readFileSync(file)), dev: st.dev, ino: st.ino, loaded: label.endsWith(".hub") };
    });
  } };
  const options = { home, runtimeRoot: root, lifecycleHashes, expectedStartHash: hash("PRIVATE_LAUNCHER"),
    host: { platform: "darwin", arch: "arm64", uid: process.getuid(), node: 22 },
    rehearsal: async () => ({ status: "READ_ONLY_ACTIVATION_PREFLIGHT", blockers: [] }),
    loadLifecycle: async () => module };
  try { await run({ home, root, telemetry, launcherFile, options, module,
    recovery: path.join(telemetry, "activation", RECOVERY_ID) }); }
  finally { fs.rmSync(home, { recursive: true, force: true }); }
}
test("backup verifies private original bytes, modes and loaded states without changing sources; retry writes nothing", () => fixture(async f => {
  const result = await backup(f.options);
  assert.equal(result.status, "RECOVERY_BACKUP_VERIFIED_NOT_ACTIVATED", JSON.stringify(result));
  assert.equal(result.backupVerified, true);
  assert.equal(result.originalLauncherMode, "750");
  assert.deepEqual(result.startupRegistrations.map(a => a.loaded), [true, false]);
  assert.equal(fs.statSync(f.recovery).mode & 0o7777, 0o700);
  for (const name of fs.readdirSync(f.recovery)) assert.equal(fs.statSync(path.join(f.recovery, name)).mode & 0o7777, 0o600);
  const manifest = JSON.parse(fs.readFileSync(path.join(f.recovery, "recovery.json")));
  assert.equal(manifest.files.length, 3);
  for (const file of manifest.files) {
    assert.equal(hash(fs.readFileSync(file.source)), file.sha256);
    assert.equal(hash(fs.readFileSync(path.join(f.recovery, file.backup))), file.sha256);
    assert.equal(fs.statSync(file.source).mode & 0o7777, file.originalMode);
  }
  for (const name of ["launcherChanged", "servicesChanged", "startupRegistrationsChanged", "keychainAccessed",
    "journalContentsRead", "telemetrySent", "activationAuthorized", "downtimeAuthorized", "productionReady"])
    assert.equal(result[name], false);
  for (const secret of [f.home, "PRIVATE_LAUNCHER", "PRIVATE_PLIST"]) assert.ok(!JSON.stringify(result).includes(secret));
  const retry = await backup(f.options);
  assert.equal(retry.reason, "RECOVERY_ALREADY_EXISTS_NO_OVERWRITE");
  assert.equal(retry.filesWritten, false); assert.equal(retry.filesystemWriteAttempted, false);
  assert.equal(retry.backupVerified, false);
}));
test("host guard refuses before touching files", async () => {
  const lstat = fs.lstatSync; fs.lstatSync = () => assert.fail("unexpected file access");
  try { assert.equal((await backup({ host: { platform: "linux" } })).reason, "NATIVE_MAC_NODE22_NONROOT_REQUIRED"); }
  finally { fs.lstatSync = lstat; }
});
test("preflight blockers, drift, locks, unsafe source and storage stop before backup writes", async () => {
  for (const change of [
    f => { f.options.rehearsal = async () => ({ status: "READ_ONLY_ACTIVATION_PREFLIGHT", blockers: ["X"] }); },
    f => fs.appendFileSync(f.launcherFile, "CHANGED"),
    f => fs.appendFileSync(path.join(f.root, LIFECYCLE_FILES[2]), "CHANGED"),
    f => fs.mkdirSync(path.join(f.root, ".nucleus/hub-control/operation.lock"), { recursive: true, mode: 0o700 }),
    f => fs.chmodSync(f.launcherFile, 0o777),
    f => fs.linkSync(f.launcherFile, path.join(f.root, "other")),
    f => { fs.renameSync(f.launcherFile, f.launcherFile + ".old"); fs.symlinkSync(f.launcherFile + ".old", f.launcherFile); },
    f => fs.chmodSync(path.dirname(f.launcherFile), 0o777),
    f => fs.mkdirSync(path.join(f.telemetry, "activation"), { mode: 0o755 }),
    f => { delete f.options.lifecycleHashes[LIFECYCLE_FILES[0]]; },
    f => fs.unlinkSync(path.join(f.home, "Library/LaunchAgents/com.guardianposse.hub.plist")),
    f => { f.module.inspectAgents = () => { throw Error("PRIVATE_PLIST_INVALID"); }; },
  ]) await fixture(async f => {
    change(f); const result = await backup(f.options);
    assert.equal(result.status, "STOPPED_RECOVERY_BACKUP"); assert.equal(result.filesWritten, false, JSON.stringify(result));
    assert.equal(result.backupVerified, false); assert.equal(result.launcherChanged, false);
  });
});
test("corrupted backup stays explicitly partial, never alters launcher or deletes evidence", () => fixture(async f => {
  const write = fs.writeFileSync; fs.writeFileSync = fd => write(fd, "CORRUPTED");
  let result;
  try { result = await backup(f.options); } finally { fs.writeFileSync = write; }
  assert.equal(result.reason, "BACKUP_CHECKSUM_MISMATCH"); assert.equal(result.backupCreated, true);
  assert.equal(result.backupVerified, false); assert.equal(result.launcherChanged, false);
  assert.equal(fs.readFileSync(f.launcherFile, "utf8"), "PRIVATE_LAUNCHER");
  assert.equal(fs.readFileSync(path.join(f.recovery, "start.original.sh"), "utf8"), "CORRUPTED");
}));
test("source changing while copies are written refuses verification and never restores source", () => fixture(async f => {
  const sync = fs.fsyncSync; let count = 0;
  fs.fsyncSync = fd => { sync(fd); if (++count === 1) fs.writeFileSync(f.launcherFile, "NEW_SOURCE"); };
  let result;
  try { result = await backup(f.options); } finally { fs.fsyncSync = sync; }
  assert.equal(result.reason, "SOURCE_CHANGED_DURING_BACKUP"); assert.equal(result.backupVerified, false);
  assert.equal(fs.readFileSync(f.launcherFile, "utf8"), "NEW_SOURCE");
}));
test("owned startup set changing during backup cannot be called verified", () => fixture(async f => {
  const inspect = f.module.inspectAgents; let count = 0;
  f.module.inspectAgents = (...args) => {
    const agents = inspect(...args); if (++count > 1) agents[1].loaded = true; return agents;
  };
  const result = await backup(f.options);
  assert.equal(result.reason, "STARTUP_SET_CHANGED"); assert.equal(result.backupVerified, false);
}));
test("all mutation is confined to new recovery files and directories, no runtime state is opened", () => fixture(async f => {
  const open = fs.openSync, mkdir = fs.mkdirSync;
  const base = path.join(f.telemetry, "activation");
  fs.openSync = (file, flags, ...args) => {
    assert.ok(!/credential-state|offline-queue|queue\.key|events\.enc|\.env/.test(String(file)));
    if (flags & (fs.constants.O_WRONLY | fs.constants.O_RDWR)) assert.ok(file.startsWith(f.recovery + path.sep));
    return open(file, flags, ...args);
  };
  fs.mkdirSync = (file, ...args) => {
    assert.ok(file === base || file === f.recovery); return mkdir(file, ...args);
  };
  const forbidden = ["renameSync", "unlinkSync", "rmSync", "chmodSync", "chownSync", "copyFileSync"];
  const saved = Object.fromEntries(forbidden.map(key => [key, fs[key]]));
  for (const key of forbidden) fs[key] = () => assert.fail("forbidden mutation: " + key);
  let result;
  try { result = await backup(f.options); }
  finally { fs.openSync = open; fs.mkdirSync = mkdir; Object.assign(fs, saved); }
  assert.equal(result.backupVerified, true, JSON.stringify(result));
}));
test("focused handoff has one exact command, correct marker/schema and no completed repair command", () => {
  const html = renderer.render(), command = renderer.build().command;
  assert.equal((html.match(/<button /g) || []).length, 1);
  assert.equal((html.match(/<textarea /g) || []).length, 1);
  const encoded = html.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)[1];
  const decoded = encoded.replace(/&(amp|lt|gt|quot|#39);/g, (_, key) =>
    ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[key]);
  assert.equal(decoded, command);
  assert.ok(command.split("\n")[0].includes("GP_MAC_RECOVERY_BACKUP_ONLY"));
  assert.ok(html.includes("gp.mac.telemetry.recovery-backup.v1"));
  assert.ok(!html.includes("GP_MAC_LISTENER_PARSER_REPAIR"));
  assert.ok(!command.includes("repair.exports"));
  assert.ok(renderer.instructions().includes(command));
  assert.equal(cp.spawnSync("/bin/bash", ["-n"], { input: command }).status, 0);
});
test("delivered stdin command on actual non-Mac host refuses cleanly with no writes", () => {
  if (process.platform === "darwin" && process.arch === "arm64") return;
  const result = cp.spawnSync("/bin/bash", ["-c", renderer.build().command], { encoding: "utf8" });
  assert.equal(result.status, 1); assert.equal(result.stderr, "");
  assert.equal(JSON.parse(result.stdout).reason, "NATIVE_MAC_NODE22_NONROOT_REQUIRED");
});
