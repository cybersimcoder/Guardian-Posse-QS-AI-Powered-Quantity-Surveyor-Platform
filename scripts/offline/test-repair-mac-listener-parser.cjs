"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const crypto = require("node:crypto"), cp = require("node:child_process");
const { repair, TARGET, OLD_HASH, NEW_HASH, GRAPH } = require("./repair-mac-listener-parser.cjs");
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const replacement = fs.readFileSync(path.resolve(__dirname, "../..", TARGET), "utf8");
// Reconstruct and hash the exact observed legacy file; no invented old-source fixture.
const legacy = replacement.replace(/\/\*\* lsof -Fpn[\s\S]*?(?=\/\*\* Passive local OS inspection)/, "")
  .replace("  return parseListenerOwnership(output, globallyListening, ports);", `  const pids = new Set();
  const attributedPorts = new Set();
  for (const line of output.trim().split("\\n")) {
    if (/^p[1-9]\\d*$/.test(line)) pids.add(Number(line.slice(1)));
    else if (/^n.*:\\d+$/.test(line)) attributedPorts.add(Number(line.slice(line.lastIndexOf(":") + 1)));
    else throw Error("LISTENER_OWNERSHIP_PROBE_UNRECOGNIZED");
  }
  if (globallyListening.some(port => !attributedPorts.has(port))) pids.add(0);
  return [...pids];`);
function fixture(run) {
  assert.equal(hash(legacy), OLD_HASH); assert.equal(hash(replacement), NEW_HASH);
  const home = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-parser-repair-"));
  const root = path.join(home, "runtime"), sourceGraph = {};
  const mkdir = p => fs.mkdirSync(p, { recursive: true, mode: 0o700 });
  mkdir(path.join(home, "Library/LaunchAgents")); mkdir(root);
  const telemetry = path.join(home, "Library/Application Support/GuardianPosse/Telemetry"); mkdir(telemetry);
  fs.writeFileSync(path.join(home, "Library/LaunchAgents/com.guardianposse.hub.plist"), "PRIVATE_PLIST", { mode: 0o600 });
  for (const file of GRAPH) {
    const p = path.join(root, file); mkdir(path.dirname(p));
    const bytes = file === TARGET ? legacy : fs.readFileSync(path.resolve(__dirname, "../..", file));
    fs.writeFileSync(p, bytes, { mode: 0o644 }); sourceGraph[file] = hash(bytes);
  }
  const start = "PRIVATE_INSTALLED_LAUNCHER";
  fs.writeFileSync(path.join(root, "scripts/offline/start.sh"), start, { mode: 0o700 });
  mkdir(path.join(root, ".nucleus"));
  fs.writeFileSync(path.join(root, ".nucleus/offline-queue.enc"), "PRIVATE_QUEUE", { mode: 0o600 });
  const options = { replacement, sourceGraph, home, runtimeRoot: root, expectedStartHash: hash(start),
    host: { platform: "darwin", arch: "arm64", uid: process.getuid(), node: 22 } };
  try { return run({ home, root, telemetry, target: path.join(root, TARGET), options, sourceGraph }); }
  finally { fs.rmSync(home, { recursive: true, force: true }); }
}
test("exact guarded replacement retains verified private recovery, source mode and other files", () => fixture(f => {
  const result = repair(f.options);
  assert.equal(result.status, "PARSER_REPAIRED_NOT_ACTIVATED", JSON.stringify(result));
  assert.equal(result.backupVerified, true); assert.equal(result.installedChecksumVerified, true);
  assert.equal(result.parserChanged, true); assert.equal(result.activationAuthorized, false);
  const recovery = path.join(f.telemetry, "source-repairs", result.recoveryId);
  assert.equal(fs.statSync(recovery).mode & 0o777, 0o700);
  const original = path.join(recovery, "listeners.original.mjs");
  assert.equal(hash(fs.readFileSync(original)), OLD_HASH); assert.equal(fs.statSync(original).mode & 0o777, 0o600);
  const metadata = JSON.parse(fs.readFileSync(path.join(recovery, "recovery.json")));
  assert.equal(metadata.originalMode, 0o644); assert.equal(metadata.source, TARGET);
  assert.equal(hash(fs.readFileSync(f.target)), NEW_HASH);
  assert.equal(fs.statSync(f.target).mode & 0o777, 0o644); assert.equal(fs.statSync(f.target).uid, process.getuid());
  for (const file of GRAPH.filter(file => file !== TARGET))
    assert.equal(hash(fs.readFileSync(path.join(f.root, file))), f.sourceGraph[file]);
  assert.equal(fs.readFileSync(path.join(f.root, ".nucleus/offline-queue.enc"), "utf8"), "PRIVATE_QUEUE");
  assert.equal(fs.readFileSync(path.join(f.root, "scripts/offline/start.sh"), "utf8"), "PRIVATE_INSTALLED_LAUNCHER");
  for (const secret of [f.home, "PRIVATE_QUEUE", "PRIVATE_PLIST", "PRIVATE_INSTALLED_LAUNCHER"])
    assert.ok(!JSON.stringify(result).includes(secret));
  const retry = repair(f.options);
  assert.equal(retry.status, "ALREADY_REPAIRED_NO_CHANGES"); assert.equal(retry.filesWritten, false);
  assert.equal(retry.backupVerified, false);
  assert.deepEqual(fs.readdirSync(path.join(f.telemetry, "source-repairs")), [result.recoveryId]);
}));
test("host guard refuses before filesystem access", () => {
  const lstat = fs.lstatSync; fs.lstatSync = () => assert.fail("host refusal accessed files");
  try {
    assert.equal(repair({ host: { platform: "linux" } }).reason, "NATIVE_MAC_NODE22_NONROOT_REQUIRED");
  } finally { fs.lstatSync = lstat; }
});
test("changed payload, parser, other graph source or launcher refuses before storage writes", () => {
  for (const change of [
    f => { f.options.replacement += "\n"; },
    f => fs.appendFileSync(f.target, "\n"),
    f => fs.appendFileSync(path.join(f.root, GRAPH[0]), "\n"),
    f => fs.appendFileSync(path.join(f.root, "scripts/offline/start.sh"), "\n"),
    f => { delete f.options.sourceGraph[GRAPH[0]]; },
  ]) fixture(f => {
    change(f);
    const before = fs.readFileSync(f.target);
    const result = repair(f.options);
    assert.equal(result.status, "STOPPED_SOURCE_REPAIR"); assert.equal(result.filesWritten, false);
    assert.equal(result.parserChanged, false); assert.deepEqual(fs.readFileSync(f.target), before);
    assert.equal(fs.existsSync(path.join(f.telemetry, "source-repairs")), false);
  });
});
test("active operation, unsafe source and unsafe recovery directory refuse without repairs", () => {
  for (const change of [
    f => fs.mkdirSync(path.join(f.root, ".nucleus/hub-control/operation.lock"), { recursive: true, mode: 0o700 }),
    f => fs.chmodSync(f.target, 0o646),
    f => fs.linkSync(f.target, path.join(f.root, "second-link")),
    f => { fs.renameSync(f.target, f.target + ".retained"); fs.symlinkSync(f.target + ".retained", f.target); },
    f => fs.mkdirSync(path.join(f.telemetry, "source-repairs"), { mode: 0o755 }),
  ]) fixture(f => {
    change(f);
    const result = repair(f.options);
    assert.equal(result.status, "STOPPED_SOURCE_REPAIR"); assert.equal(result.parserChanged, false);
    assert.equal(result.filesWritten, false);
  });
});
test("syntax failure stops before creating a backup", () => fixture(f => {
  const spawn = cp.spawnSync; cp.spawnSync = () => ({ status: 1 });
  try {
    const result = repair(f.options);
    assert.equal(result.reason, "REPLACEMENT_SYNTAX_CHECK_FAILED"); assert.equal(result.filesWritten, false);
  } finally { cp.spawnSync = spawn; }
}));
test("failed backup verification preserves partial material and never replaces source", () => fixture(f => {
  const write = fs.writeFileSync;
  fs.writeFileSync = (fd, bytes) => write(fd, "CORRUPTED_BACKUP");
  let result;
  try { result = repair(f.options); } finally { fs.writeFileSync = write; }
  assert.equal(result.reason, "WRITTEN_FILE_VERIFICATION_FAILED"); assert.equal(result.backupCreated, true);
  assert.equal(result.backupVerified, false); assert.equal(result.parserChanged, false);
  assert.equal(hash(fs.readFileSync(f.target)), OLD_HASH);
  assert.ok(fs.existsSync(path.join(f.telemetry, "source-repairs", result.recoveryId, "listeners.original.mjs")));
}));
test("source changing during staging is preserved, not overwritten or restored", () => fixture(f => {
  const sync = fs.fsyncSync, write = fs.writeFileSync; let count = 0;
  fs.fsyncSync = fd => { sync(fd); if (++count === 3) write(f.target, "CHANGED_DURING_STAGING"); };
  let result;
  try { result = repair(f.options); } finally { fs.fsyncSync = sync; }
  assert.equal(result.reason, "INSTALLED_SOURCE_GRAPH_CHANGED"); assert.equal(result.backupVerified, true);
  assert.equal(result.parserChanged, false); assert.equal(fs.readFileSync(f.target, "utf8"), "CHANGED_DURING_STAGING");
}));
test("post-rename verification failure reports the replacement without automatic rollback", () => fixture(f => {
  const rename = fs.renameSync, open = fs.openSync; let renamed = false;
  fs.renameSync = (...args) => { rename(...args); renamed = true; };
  fs.openSync = (file, ...args) => {
    if (renamed && file === f.target) throw Object.assign(Error("PRIVATE_PATH"), { code: "EACCES" });
    return open(file, ...args);
  };
  let result;
  try { result = repair(f.options); } finally { fs.renameSync = rename; fs.openSync = open; }
  assert.equal(result.reason, "EACCES"); assert.equal(result.parserChanged, true);
  assert.equal(result.installedChecksumVerified, false); assert.equal(result.backupVerified, true);
  assert.equal(hash(fs.readFileSync(f.target)), NEW_HASH); assert.ok(!JSON.stringify(result).includes("PRIVATE_PATH"));
}));
test("helper never opens private runtime data and only writes recovery files plus the target rename", () => fixture(f => {
  const open = fs.openSync, rename = fs.renameSync, mkdir = fs.mkdirSync; let renames = 0;
  const base = path.join(f.telemetry, "source-repairs");
  fs.openSync = (file, flags, ...args) => {
    assert.ok(!/credential-state|offline-queue|queue\.key|events\.enc|\.env\.offline/.test(String(file)));
    if (flags & (fs.constants.O_WRONLY | fs.constants.O_RDWR)) assert.ok(file.startsWith(base + path.sep));
    return open(file, flags, ...args);
  };
  fs.mkdirSync = (file, ...args) => { assert.ok(file === base || file.startsWith(base + path.sep)); return mkdir(file, ...args); };
  fs.renameSync = (from, to) => {
    assert.ok(from.startsWith(base + path.sep)); assert.equal(to, f.target); renames++; return rename(from, to);
  };
  let result;
  try { result = repair(f.options); } finally { fs.openSync = open; fs.renameSync = rename; fs.mkdirSync = mkdir; }
  assert.equal(result.status, "PARSER_REPAIRED_NOT_ACTIVATED"); assert.equal(renames, 1);
}));
test("delivered command refuses the actual non-Mac host without stderr or writes", () => {
  if (process.platform === "darwin" && process.arch === "arm64" && process.getuid() > 0) return;
  const renderer = require("./render-mac-listener-parser-repair.cjs");
  const result = cp.spawnSync("/bin/bash", ["-c", renderer.build().command], { encoding: "utf8" });
  assert.equal(result.status, 1); assert.equal(result.stderr, "");
  assert.equal(JSON.parse(result.stdout).reason, "NATIVE_MAC_NODE22_NONROOT_REQUIRED");
  assert.ok(renderer.instructions().includes(renderer.build().command));
  assert.ok(renderer.render().includes("SOURCE WRITE, NOT READ-ONLY"));
});
test("exact stdin loader repairs a native fixture with mocked discovery and real syntax checks", () => fixture(f => {
  const vm = require("node:vm"), renderer = require("./render-mac-listener-parser-repair.cjs");
  const command = renderer.build().command;
  let body = command.slice(command.indexOf("\n") + 1, command.lastIndexOf("\n"));
  body = body.replace("repair.exports.repair({sourceGraph:",
    `repair.exports.repair({expectedStartHash:${JSON.stringify(f.options.expectedStartHash)},sourceGraph:`);
  const output = [];
  vm.runInNewContext(body, {
    require(name) {
      if (name === "node:os") return { homedir: () => f.home };
      if (name === "node:child_process") return { spawnSync: cp.spawnSync, execFileSync(file, args) {
        assert.equal(file, "/usr/bin/plutil"); assert.equal(args[1], "WorkingDirectory"); return f.root;
      } };
      assert.ok(["node:fs", "node:path", "node:crypto", "node:http", "node:https"].includes(name), name);
      return require(name);
    },
    Buffer, URL, process: { platform: "darwin", arch: "arm64", getuid: () => process.getuid(),
      versions: { node: "22.0.0" }, execPath: process.execPath, env: {} },
    console: { log: text => output.push(text) },
  });
  assert.equal(output.length, 1);
  assert.equal(JSON.parse(output[0]).status, "PARSER_REPAIRED_NOT_ACTIVATED", output[0]);
  assert.equal(hash(fs.readFileSync(f.target)), NEW_HASH);
  assert.ok(!output[0].includes(f.home));
}));
