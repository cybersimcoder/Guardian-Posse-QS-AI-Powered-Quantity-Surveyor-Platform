"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const crypto = require("node:crypto"), cp = require("node:child_process");
const { edit } = require("./mac-telemetry-launcher-edit.cjs");
const { backup } = require("./mac-telemetry-recovery-backup.cjs");
const { candidate, LIFECYCLE_FILES } = require("./mac-telemetry-activation-preflight.cjs");
const renderer = require("./render-mac-telemetry-launcher-edit.cjs");
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
async function fixture(run) {
  const home = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-launcher-edit-"));
  const root = path.join(home, "runtime"), lifecycleHashes = {};
  const create = dir => fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  create(path.join(home, "Library/LaunchAgents")); create(path.join(root, "scripts/offline"));
  const telemetry = path.join(home, "Library/Application Support/GuardianPosse/Telemetry"); create(telemetry);
  const launcherFile = path.join(root, "scripts/offline/start.sh");
  const original = fs.readFileSync(path.resolve(__dirname, "start.sh"), "utf8");
  fs.writeFileSync(launcherFile, original, { mode: 0o755 });
  for (const file of LIFECYCLE_FILES) {
    const target = path.join(root, file); create(path.dirname(target));
    const bytes = fs.readFileSync(path.resolve(__dirname, "../..", file));
    fs.writeFileSync(target, bytes, { mode: 0o600 }); lifecycleHashes[file] = hash(bytes);
  }
  const plist = path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist");
  fs.writeFileSync(plist, "PRIVATE_PLIST", { mode: 0o644 });
  const expectedCandidateHash = hash(candidate(original, path.join(telemetry, "mirrors"), hash(original)));
  const module = { inspectAgents(selected) {
    assert.equal(selected, root); const st = fs.statSync(plist);
    return [{ label: "com.guardianposse.hub", file: plist, digest: hash(fs.readFileSync(plist)),
      dev: st.dev, ino: st.ino, loaded: true }];
  } };
  const options = { approval: "LAUNCHER_EDIT_ONLY", home, runtimeRoot: root, lifecycleHashes,
    expectedStartHash: hash(original), expectedCandidateHash, expectedPlistHash: hash("PRIVATE_PLIST"),
    host: { platform: "darwin", arch: "arm64", uid: process.getuid(), node: 22 },
    rehearsal: async () => ({ status: "READ_ONLY_ACTIVATION_PREFLIGHT", blockers: [],
      launcher: { candidateSha256: expectedCandidateHash } }),
    loadLifecycle: async () => module };
  try {
    const baseline = await backup(options);
    assert.equal(baseline.backupVerified, true, JSON.stringify(baseline));
    const recovery = path.join(telemetry, "activation", baseline.recoveryId);
    const saved = Object.fromEntries(fs.readdirSync(recovery).map(file =>
      [file, fs.readFileSync(path.join(recovery, file))]));
    await run({ home, root, telemetry, launcherFile, plist, original, options, module, recovery, saved,
      staging: path.join(telemetry, "activation/launcher-edit-only") });
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
}
test("preparation defaults to refusal before host or filesystem access", async () => {
  const lstat = fs.lstatSync; fs.lstatSync = () => assert.fail("unapproved access");
  try {
    const result = await edit({});
    assert.equal(result.reason, "EXPLICIT_LAUNCHER_EDIT_APPROVAL_REQUIRED");
    assert.equal(result.filesWritten, false); assert.equal(result.launcherEditAuthorized, false);
  } finally { fs.lstatSync = lstat; }
});
test("approved exact one-line edit preserves ownership/mode, baseline and services; repeated run writes nothing", () => fixture(async f => {
  const before = fs.statSync(f.launcherFile), result = await edit(f.options);
  assert.equal(result.status, "LAUNCHER_EDIT_VERIFIED_NO_RESTART", JSON.stringify(result));
  assert.equal(result.backupReverified, true); assert.equal(result.installedChecksumVerified, true);
  assert.equal(result.launcherChanged, true);
  for (const [file, bytes] of Object.entries(f.saved))
    assert.deepEqual(fs.readFileSync(path.join(f.recovery, file)), bytes);
  const installed = fs.readFileSync(f.launcherFile, "utf8"), st = fs.statSync(f.launcherFile);
  const extra = installed.split("\n").filter(line => !f.original.split("\n").includes(line));
  assert.equal(extra.length, 1); assert.ok(extra[0].includes('NUCLEUS_TELEMETRY_MIRROR_CONFIG='));
  assert.equal(installed.replace(extra[0] + "\n", ""), f.original);
  assert.equal(hash(installed), f.options.expectedCandidateHash);
  assert.equal(st.uid, before.uid); assert.equal(st.gid, before.gid); assert.equal(st.mode & 0o7777, 0o755);
  assert.equal(fs.existsSync(path.join(f.staging, "start.candidate.sh")), false);
  for (const key of ["servicesChanged", "startupRegistrationsChanged", "keychainAccessed", "journalContentsRead",
    "telemetrySent", "activationAuthorized", "downtimeAuthorized", "productionReady"]) assert.equal(result[key], false);
  assert.ok(!JSON.stringify(result).includes(f.home)); assert.ok(!JSON.stringify(result).includes("PRIVATE_PLIST"));
  const retry = await edit(f.options);
  assert.equal(retry.reason, "INSTALLED_LAUNCHER_CHANGED_OR_ALREADY_EDITED"); assert.equal(retry.filesWritten, false);
}));
test("identity, hashes, permissions, source graph, preflight and active operations refuse before staging", async () => {
  for (const change of [
    f => { f.options.host.platform = "linux"; },
    f => fs.appendFileSync(f.launcherFile, "CHANGED"),
    f => fs.chmodSync(f.launcherFile, 0o700),
    f => fs.appendFileSync(f.plist, "CHANGED"),
    f => { f.options.expectedCandidateHash = "0".repeat(64); },
    f => fs.appendFileSync(path.join(f.root, LIFECYCLE_FILES[0]), "CHANGED"),
    f => { delete f.options.lifecycleHashes[LIFECYCLE_FILES[0]]; },
    f => { f.options.rehearsal = async () => ({ status: "READ_ONLY_ACTIVATION_PREFLIGHT", blockers: ["X"] }); },
    f => fs.mkdirSync(path.join(f.root, ".nucleus/hub-control/operation.lock"), { recursive: true, mode: 0o700 }),
    f => fs.linkSync(f.launcherFile, path.join(f.root, "second")),
    f => { fs.renameSync(f.launcherFile, f.launcherFile + ".old"); fs.symlinkSync(f.launcherFile + ".old", f.launcherFile); },
    f => fs.chmodSync(path.dirname(f.launcherFile), 0o777),
    f => { f.module.inspectAgents = () => []; },
    f => fs.mkdirSync(f.staging, { mode: 0o700 }),
  ]) await fixture(async f => {
    change(f); const result = await edit(f.options);
    assert.equal(result.status, "STOPPED_LAUNCHER_EDIT"); assert.equal(result.filesWritten, false, JSON.stringify(result));
    assert.equal(result.launcherChanged, false);
  });
});
test("changed/missing recovery bytes, private modes and manifest bindings cannot authorize editing", async () => {
  for (const name of ["start.original.sh", "com.guardianposse.hub.original.plist", "recovery.json"]) {
    await fixture(async f => {
      fs.writeFileSync(path.join(f.recovery, name), "CORRUPT_RECOVERY");
      const result = await edit(f.options);
      assert.equal(result.status, "STOPPED_LAUNCHER_EDIT"); assert.equal(result.filesWritten, false);
      assert.equal(result.launcherChanged, false);
    });
  }
  for (const change of [
    f => fs.chmodSync(path.join(f.recovery, "start.original.sh"), 0o644),
    f => fs.chmodSync(f.recovery, 0o755),
    f => fs.unlinkSync(path.join(f.recovery, "start.original.sh")),
  ]) await fixture(async f => {
    change(f); const result = await edit(f.options);
    assert.equal(result.status, "STOPPED_LAUNCHER_EDIT"); assert.equal(result.launcherChanged, false);
  });
});
test("syntax check is non-executing with isolated environment and fails before staging", () => fixture(async f => {
  const spawn = cp.spawnSync;
  cp.spawnSync = (file, args, opts) => {
    assert.equal(file, "/bin/bash"); assert.deepEqual(args, ["-n"]);
    assert.deepEqual(Object.keys(opts.env).sort(), ["HOME", "PATH"]);
    assert.equal(hash(opts.input), f.options.expectedCandidateHash);
    return { status: 1 };
  };
  let result;
  try { result = await edit(f.options); } finally { cp.spawnSync = spawn; }
  assert.equal(result.reason, "CANDIDATE_BASH_SYNTAX_FAILED"); assert.equal(result.filesWritten, false);
}));
test("source changing during staging is retained without overwrite or rollback", () => fixture(async f => {
  const sync = fs.fsyncSync; let called = false;
  fs.fsyncSync = fd => { sync(fd); if (!called) { called = true; fs.writeFileSync(f.launcherFile, "CHANGED_DURING_STAGING"); } };
  let result;
  try { result = await edit(f.options); } finally { fs.fsyncSync = sync; }
  assert.equal(result.reason, "SOURCE_CHANGED_DURING_STAGING"); assert.equal(result.launcherChanged, false);
  assert.equal(fs.readFileSync(f.launcherFile, "utf8"), "CHANGED_DURING_STAGING");
}));
test("post-rename failure reports changed launcher honestly without automatic recovery", () => fixture(async f => {
  const rename = fs.renameSync, open = fs.openSync; let renamed = false;
  fs.renameSync = (...args) => { rename(...args); renamed = true; };
  fs.openSync = (file, ...args) => {
    if (renamed && file === f.launcherFile) throw Object.assign(Error("PRIVATE_FAILURE"), { code: "EACCES" });
    return open(file, ...args);
  };
  let result;
  try { result = await edit(f.options); } finally { fs.renameSync = rename; fs.openSync = open; }
  assert.equal(result.reason, "EACCES"); assert.equal(result.launcherChanged, true);
  assert.equal(result.installedChecksumVerified, false); assert.equal(result.servicesChanged, false);
  assert.equal(hash(fs.readFileSync(f.launcherFile)), f.options.expectedCandidateHash);
}));
test("writes are confined to exclusive staging and one exact launcher rename; no private runtime data access", () => fixture(async f => {
  const open = fs.openSync, rename = fs.renameSync, mkdir = fs.mkdirSync; let renames = 0;
  fs.openSync = (file, flags, ...args) => {
    assert.ok(!/credential-state|offline-queue|queue\.key|events\.enc|\.env/.test(String(file)));
    if (flags & (fs.constants.O_WRONLY | fs.constants.O_RDWR)) assert.equal(file, path.join(f.staging, "start.candidate.sh"));
    return open(file, flags, ...args);
  };
  fs.mkdirSync = (file, ...args) => { assert.equal(file, f.staging); return mkdir(file, ...args); };
  fs.renameSync = (from, to) => {
    assert.equal(from, path.join(f.staging, "start.candidate.sh")); assert.equal(to, f.launcherFile);
    renames++; return rename(from, to);
  };
  let result;
  try { result = await edit(f.options); } finally { fs.openSync = open; fs.renameSync = rename; fs.mkdirSync = mkdir; }
  assert.equal(result.installedChecksumVerified, true, JSON.stringify(result)); assert.equal(renames, 1);
}));
test("default review HTML contains no executable command; approved handoff is one exact, distinct phase", () => {
  const review = renderer.render();
  assert.ok(!review.includes("<textarea")); assert.ok(!review.includes("<button"));
  assert.ok(!review.includes("<<'GP_MAC_LAUNCHER_EDIT_ONLY'")); assert.ok(review.includes("automatic"));
  const html = renderer.render({ approved: true }), command = renderer.build({ approved: true }).command;
  assert.equal((html.match(/<button /g) || []).length, 1);
  const encoded = html.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)[1];
  const decoded = encoded.replace(/&(amp|lt|gt|quot|#39);/g, (_, key) =>
    ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[key]);
  assert.equal(decoded, command);
  assert.ok(!html.includes("GP_MAC_RECOVERY_BACKUP_ONLY")); assert.ok(!html.includes("repair.exports"));
  assert.equal(cp.spawnSync("/bin/bash", ["-n"], { input: command }).status, 0);
  const prepared = cp.spawnSync("/bin/bash", ["-c", renderer.build().command], { encoding: "utf8" });
  assert.equal(prepared.status, 1); assert.equal(prepared.stderr, "");
  assert.equal(JSON.parse(prepared.stdout).reason, "EXPLICIT_LAUNCHER_EDIT_APPROVAL_REQUIRED");
});
test("approved delivered loader refuses actual non-Mac host before any native mutation", () => {
  if (process.platform === "darwin" && process.arch === "arm64") return;
  const result = cp.spawnSync("/bin/bash", ["-c", renderer.build({ approved: true }).command], { encoding: "utf8" });
  assert.equal(result.status, 1); assert.equal(result.stderr, "");
  assert.equal(JSON.parse(result.stdout).reason, "NATIVE_MAC_NODE22_NONROOT_REQUIRED");
});
