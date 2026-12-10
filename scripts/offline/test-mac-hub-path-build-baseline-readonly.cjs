"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), vm = require("node:vm");
const { collectNativeBaseline, nativeCommand } = require("./mac-hub-path-build-baseline-readonly.cjs");

function fixture(t, change = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-baseline-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  fs.mkdirSync(path.join(home, "Builds"));
  for (const root of [path.join(home, "GuardianPosseHub"), path.join(home, "Builds/GuardianPosseHub-old")]) {
    fs.mkdirSync(root, { mode: 0o700 });
    fs.mkdirSync(path.join(root, "scripts/offline"), { recursive: true });
    fs.writeFileSync(path.join(root, "scripts/offline/start.sh"), "public launcher\n");
    fs.writeFileSync(path.join(root, "scripts/offline/start-hub-full.sh"), "public full-Hub launcher\n");
    fs.writeFileSync(path.join(root, "package.json"), '{"private":true}\n');
    fs.writeFileSync(path.join(root, ".env.offline"), "NEVER_READ_CREDENTIAL");
  }
  fs.mkdirSync(path.join(home, "Builds/GuardianPosseHub-recovery"));
  fs.symlinkSync(path.join(home, "GuardianPosseHub"), path.join(home, "GuardianPosseHub-link"));
  const calls = [], opened = [];
  const uid = process.getuid() || 1001;
  const io = Object.create(fs);
  io.openSync = (file, flags) => {
    opened.push(file);
    assert.match(path.basename(file), /^(?:start\.sh|start-hub-full\.sh|package\.json|mac-hub-path-build-baseline-readonly\.cjs)$/);
    return fs.openSync(file, flags);
  };
  io.lstatSync = file => {
    const st = fs.lstatSync(file);
    // Tests remain portable when the test runner itself is root.
    return new Proxy(st, { get: (target, key) => key === "uid" ? uid :
      typeof target[key] === "function" ? target[key].bind(target) : target[key] });
  };
  const execute = (file, args, options) => {
    calls.push([file, args]);
    assert.equal(options.shell, undefined);
    assert.equal(options.env.GIT_OPTIONAL_LOCKS, "0");
    assert.equal(options.env.GIT_CONFIG_GLOBAL, "/dev/null");
    assert.ok(options.timeout <= 3000);
    if (change.failCommands) return { status: 1, stdout: "DO_NOT_EMIT_PRIVATE_STDOUT", stderr: "DO_NOT_EMIT_PRIVATE_STDERR" };
    if (file === "/usr/bin/git") {
      assert.deepEqual(Array.from(args.slice(-3)), ["rev-parse", "--show-toplevel", "HEAD"]);
      const root = args[args.indexOf("-C") + 1];
      return { status: 0, stdout: root + "\n" + (root.endsWith("-old") ? "b" : "a").repeat(40) + "\n" };
    }
    if (file === "/bin/launchctl" && args[0] === "list")
      return { status: 0, stdout: "PID Status Label\n44 0 com.guardianposse.hub\n- 78 com.sovereign.worker\n55 0 com.private.unrelated\n" };
    if (file === "/bin/launchctl" && args[0] === "print")
      return { status: 0, stdout: "gui/service = {\n\tprogram = /bin/bash\n\tworking directory = " + home +
        "/Builds/GuardianPosseHub-old\n\tenvironment = {\n\t\tworking directory = /DO_NOT_EMIT_NESTED_ENVIRONMENT\n\t\tTOKEN = DO_NOT_EMIT_SECRET\n\t}\n\targuments = {\n\t\tDO_NOT_EMIT_ARGUMENT\n\t}\n}\n" };
    if (file === "/usr/sbin/lsof" && args.includes("-iTCP:8080"))
      return { status: 0, stdout: "p99\n" };
    if (file === "/usr/sbin/lsof" && args.includes("-iTCP:18080"))
      return { status: 1, stdout: "" };
    if (file === "/usr/sbin/lsof" && args.includes("cwd"))
      return { status: 0, stdout: "p" + args[args.indexOf("-p") + 1] + "\nn" + home + "/Builds/GuardianPosseHub-old\n" };
    throw Error("Unexpected executable or command");
  };
  return { deps: { fs: io, home, uid, platform: "darwin", execute }, calls, opened };
}

test("maps distinct builds, moved loaded paths, listener PIDs and working directories without app execution", t => {
  const f = fixture(t), out = collectNativeBaseline(f.deps);
  assert.equal(out.backupFoldersSkipped, 1);
  assert.equal(out.folders.find(r => r.location === "$HOME/GuardianPosseHub").head, "a".repeat(40));
  assert.equal(out.folders[0].startScript.status, "OBSERVED");
  assert.equal(out.folders[0].fullHubStartScript.status, "OBSERVED");
  assert.equal(out.folders.find(r => r.location.endsWith("-old")).head, "b".repeat(40));
  assert.equal(out.folders.find(r => r.location.endsWith("-link")).sourceInspection, "SKIPPED_UNSAFE_OR_NON_DIRECTORY");
  assert.equal(out.services[0].fields["working directory"].location, "$HOME/Builds/GuardianPosseHub-old");
  assert.equal(out.services[1].pid, null);
  assert.equal(out.listeners[0].pids[0], 99);
  assert.equal(out.listeners[1].status, "NOT_CONFIRMED");
  assert.equal(out.processWorkingDirectories[0].paths[0], "$HOME/Builds/GuardianPosseHub-old");
  assert.equal(out.runtimeAccepted, false);
  assert.equal(out.apiStartupCause, "NOT_ESTABLISHED");
  assert.doesNotMatch(JSON.stringify(out), /DO_NOT_EMIT|NEVER_READ|com\.private|gp-baseline-/);
  assert.equal(out.databaseConnected, false);
  assert.ok(f.calls.every(([file]) => ["/usr/bin/git", "/bin/launchctl", "/usr/sbin/lsof"].includes(file)));
});

test("failed commands remain unknown and their stdout/stderr never become baseline evidence", t => {
  const f = fixture(t, { failCommands: true }), out = collectNativeBaseline(f.deps);
  assert.equal(out.serviceListStatus, "UNAVAILABLE");
  assert.ok(out.listeners.every(p => p.status === "NOT_CONFIRMED"));
  assert.ok(out.folders.filter(r => r.head).every(r => r.head === "NOT_VERIFIED"));
  assert.doesNotMatch(JSON.stringify(out), /DO_NOT_EMIT/);
});

test("many historical checkouts cannot exhaust the budget before live listener and cwd observations", t => {
  const f = fixture(t);
  for (let i = 0; i < 45; i++)
    fs.mkdirSync(path.join(f.deps.home, "GuardianPosseHub-historical-" + String(i).padStart(2, "0")), { mode: 0o700 });
  const out = collectNativeBaseline(f.deps);
  assert.equal(out.commandLimitReached, true);
  assert.equal(f.calls.length, 40);
  assert.equal(out.commandsAttempted, 40);
  assert.equal(out.listeners[0].status, "OBSERVED");
  assert.deepEqual(out.listeners[0].pids, [99]);
  assert.equal(out.processWorkingDirectories[0].pid, 99);
  assert.equal(out.processWorkingDirectories[0].status, "OBSERVED");
  assert.equal(out.services[0].loadedDefinitionStatus, "QUERIED_FIELDS_MAY_BE_ABSENT");
  assert.ok(out.folders.some(row => row.sourceInspection === "SKIPPED_COMMAND_BUDGET"));
  const firstGit = f.calls.findIndex(([tool]) => tool === "/usr/bin/git");
  const lastLsof = f.calls.findLastIndex(([tool]) => tool === "/usr/sbin/lsof");
  assert.ok(firstGit > lastLsof);
});

test("focused mode never lists or fingerprints historical checkouts or invokes Git", t => {
  const f = fixture(t);
  f.deps.fs.readdirSync = () => { throw Error("Folder scans forbidden"); };
  f.deps.fs.openSync = () => { throw Error("File contents forbidden"); };
  const out = collectNativeBaseline({ ...f.deps, scanFolders: false });
  assert.equal(out.scanScope, "SERVICE_AND_KNOWN_LISTENER_METADATA_ONLY");
  assert.deepEqual(out.folders, []);
  assert.deepEqual(out.directoryScans, []);
  assert.equal(out.listeners[0].status, "OBSERVED");
  assert.equal(out.processWorkingDirectories[0].pid, 99);
  assert.ok(f.calls.every(([tool]) => tool !== "/usr/bin/git"));
  assert.ok(out.commandsAttempted < 40);
  assert.equal(out.commandLimitReached, undefined);
});

test("unsupported host and root stop before filesystem access or commands", () => {
  for (const host of [{ platform: "linux", uid: 1001 }, { platform: "darwin", uid: 0 }]) {
    const out = collectNativeBaseline({ ...host, home: "/synthetic",
      fs: new Proxy({}, { get() { throw Error("Must not touch files"); } }),
      execute: () => { throw Error("Must not execute"); } });
    assert.equal(out.status, "BASELINE_CHECK_STOPPED");
  }
});

test("exact readable native command is self-contained and emits only its sanitized result", t => {
  const f = fixture(t), command = nativeCommand(), logs = [];
  const source = command.slice(command.indexOf("\n") + 1, command.lastIndexOf("GP_PATH_BUILD_BASELINE"));
  const nativeRequire = name => name === "node:fs" ? f.deps.fs : name === "node:os" ? { homedir: () => f.deps.home } :
    name === "node:child_process" ? { spawnSync: f.deps.execute } : require(name);
  vm.runInNewContext(source, { require: nativeRequire, Buffer, process: { platform: "darwin", getuid: () => f.deps.uid, version: "v20.20.0" },
    console: { log: value => logs.push(value) } }, { timeout: 3000 });
  assert.equal(logs.length, 1);
  const out = JSON.parse(logs[0]);
  assert.equal(out.status, "READ_ONLY_PATH_BUILD_OBSERVATIONS");
  assert.equal(out.folders[0].head, "a".repeat(40));
  assert.equal(out.services[0].fields["working directory"].location, "$HOME/Builds/GuardianPosseHub-old");
  assert.doesNotMatch(logs[0], /DO_NOT_EMIT|NEVER_READ/);
});

test("download launcher pins the exact source and runs it without importing installed Hub code", t => {
  const f = fixture(t), logs = [];
  const bytes = fs.readFileSync(require.resolve("./mac-hub-path-build-baseline-readonly.cjs"));
  const launcher = fs.readFileSync(require.resolve("./mac-hub-path-build-baseline-launcher.sh"), "utf8");
  assert.ok(launcher.includes(require("node:crypto").createHash("sha256").update(bytes).digest("hex")));
  const download = path.join(f.deps.home, "Downloads/mac-hub-path-build-baseline-readonly.cjs");
  fs.mkdirSync(path.dirname(download));
  fs.writeFileSync(download, bytes, { mode: 0o600 });
  f.deps.fs.fstatSync = fd => {
    const st = fs.fstatSync(fd);
    return new Proxy(st, { get: (target, key) => key === "uid" ? f.deps.uid :
      typeof target[key] === "function" ? target[key].bind(target) : target[key] });
  };
  const source = launcher.slice(launcher.indexOf("\n") + 1, launcher.lastIndexOf("GP_PATH_BUILD_FILE"));
  const nativeRequire = name => name === "node:fs" ? f.deps.fs : name === "node:os" ? { homedir: () => f.deps.home } :
    name === "node:child_process" ? { spawnSync: f.deps.execute } : require(name);
  const context = { require: nativeRequire, Buffer, process: { platform: "darwin", getuid: () => f.deps.uid, version: "v20.20.0" },
    console: { log: value => logs.push(value) } };
  vm.runInNewContext(source, context, { timeout: 3000 });
  assert.equal(logs.length, 1);
  const out = JSON.parse(logs[0]);
  assert.equal(out.status, "READ_ONLY_PATH_BUILD_OBSERVATIONS");
  assert.equal(out.folders[0].head, "a".repeat(40));
  assert.doesNotMatch(logs[0], /DO_NOT_EMIT|NEVER_READ/);
  const commandsBefore = f.calls.length;
  fs.appendFileSync(download, "\nthrow Error('DO_NOT_EXECUTE_CORRUPTED_FILE');");
  logs.length = 0;
  vm.runInNewContext(source, { ...context, process: { ...context.process } }, { timeout: 3000 });
  assert.equal(f.calls.length, commandsBefore);
  assert.equal(JSON.parse(logs[0]).status, "BASELINE_CHECK_STOPPED");
  assert.equal(JSON.parse(logs[0]).stage, "DOWNLOADED_FILE");
  assert.doesNotMatch(logs[0], /DO_NOT_EXECUTE/);
});
