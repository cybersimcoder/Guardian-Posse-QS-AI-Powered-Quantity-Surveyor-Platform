"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), vm = require("node:vm");
const { inspectHubProcessesAndDependencies, nativeCommand, inspectHubListenerOwnership, ownershipCommand } =
  require("./mac-hub-process-dependencies-readonly.cjs");
function fixture(t, options = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-process-dep-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const root = path.join(home, "GuardianPosseHub"), calls = [], uid = process.getuid();
  fs.mkdirSync(root, { mode: 0o700 });
  for (const relative of ["artifacts/api-server/node_modules/.bin","artifacts/api-server/node_modules/tsx/dist","lib/nucleus-sdk/dist"])
    fs.mkdirSync(path.join(root, relative), { mode: 0o700, recursive: true });
  const wrapper = path.join(root, "artifacts/api-server/node_modules/.bin/tsx");
  fs.writeFileSync(wrapper, '#!/bin/sh\nPRIVATE_WRAPPER_VALUE\nif [ -x "$basedir/node" ]; then\n' +
    'exec "$basedir/node" "$basedir/../tsx/dist/cli.mjs" "$@"\nelse\nexec node "$basedir/../tsx/dist/cli.mjs" "$@"\nfi\n' +
    'export NODE_PATH="' + home + '/Builds/previous/node_modules"\n');
  fs.writeFileSync(path.join(root, "artifacts/api-server/node_modules/tsx/dist/cli.mjs"), "throw Error('DO_NOT_EXECUTE')");
  fs.writeFileSync(path.join(root, "lib/nucleus-sdk/dist/index.js"), "throw Error('DO_NOT_EXECUTE')");
  let pidReads = 0;
  const execute = (tool, args, opts) => {
    calls.push({ tool, args, opts });
    assert.equal(opts.timeout, 3000);
    assert.equal(opts.shell, undefined);
    assert.deepEqual(Object.keys(opts.env).sort(), ["HOME","LANG","LC_ALL","PATH"]);
    if (tool === "/bin/launchctl") return { status: 0, stdout:
      (options.pidChanged && pidReads++ ? "791" : "790") + "\t0\tcom.guardianposse.hub\n" };
    if (tool === "/bin/ps") {
      assert.deepEqual(args, ["-axo","pid=,ppid=,uid=,comm="]);
      if (options.psFailure) return { status: 1, stderr: "PRIVATE_RAW_ERROR" };
      const children = options.many ? Array.from({ length: 60 }, (_, i) => `${900+i} 790 ${uid} node\n`).join("") :
        `800 790 ${uid} /opt/homebrew/bin/node\n810 800 ${uid} /private/PRIVATE_COMMAND\n`;
      return { status: 0, stdout: `790 1 ${uid} /bin/bash\n` + children +
        `100 1 ${uid + 1} /private/OTHER_USER\n` };
    }
    assert.equal(tool, "/usr/sbin/lsof");
    return { status: 0, stdout: "p800\nfcwd\nn" + root + (args.includes("800") ? "/artifacts/api-server" : "") + "\n" };
  };
  return { root, wrapper, calls, run: () => inspectHubProcessesAndDependencies({
    home, uid, platform: "darwin", execute }) };
}
test("bounded process snapshot and wrapper targets without arguments, environment or execution", t => {
  const f = fixture(t), r = f.run();
  assert.equal(r.processes.length, 3);
  assert.equal(r.processes[1].workingDirectory, "EXPECTED_API_DIRECTORY");
  assert.equal(r.processes[2].executableClass, "OTHER_WITHHELD");
  assert.equal(r.hubPidStableDuringProcessProbe, true);
  assert.equal(r.tsxWrapper.knownRelativeCliReference, true);
  assert.equal(r.tsxWrapper.referencesBuildsPath, true);
  assert.equal(r.dependencyPaths[0].status, "RESOLVES");
  assert.equal(r.dependencyPaths[1].reason, "ENOENT");
  assert.equal(r.wrapperLocalNodeIsOptionalWhenPathFallbackExists, true);
  for (const key of ["filesWritten","servicesChanged","databaseConnected","configRead","logsRead",
    "processArgumentsRead","environmentRead","applicationCodeExecuted"]) assert.equal(r[key], false);
  assert.doesNotMatch(JSON.stringify(r), /PRIVATE_|DO_NOT_EXECUTE|gp-process-dep-/);
  assert.ok(f.calls.every(c => ["/bin/launchctl","/bin/ps","/usr/sbin/lsof"].includes(c.tool)));
});
test("process query failure withholds errors but still observes wrapper", t => {
  const r = fixture(t, { psFailure: true }).run();
  assert.equal(r.processProbe.status, "STOPPED");
  assert.equal(r.tsxWrapper.status, "STATIC_WRAPPER_OBSERVED");
  assert.doesNotMatch(JSON.stringify(r), /PRIVATE_RAW_ERROR/);
});
test("Hub PID change remains explicit", t => {
  assert.equal(fixture(t, { pidChanged: true }).run().hubPidStableDuringProcessProbe, false);
});
test("process and working-directory query limits stay bounded", t => {
  const f = fixture(t, { many: true }), r = f.run();
  assert.equal(r.processes.length, 48);
  assert.equal(r.processListTruncated, true);
  assert.equal(f.calls.filter(c => c.tool === "/usr/sbin/lsof").length, 16);
});
test("missing CLI and outside-root dependency targets do not count as healthy imports", t => {
  const f = fixture(t), cli = path.join(f.root, "artifacts/api-server/node_modules/tsx/dist/cli.mjs");
  fs.unlinkSync(cli);
  assert.equal(f.run().dependencyPaths[0].status, "UNRESOLVED");
  fs.symlinkSync(f.wrapper, cli);
  const r = f.run();
  assert.equal(r.pathPresenceDoesNotEstablishImportability, true);
  assert.equal(r.startupCause, "NOT_ESTABLISHED");
});
test("symlinked and unsafe wrappers are never read or executed", t => {
  const f = fixture(t);
  fs.renameSync(f.wrapper, f.wrapper + "-retained"); fs.symlinkSync(f.wrapper + "-retained", f.wrapper);
  assert.equal(f.run().dependencyProbe.status, "STOPPED");
  fs.unlinkSync(f.wrapper); fs.renameSync(f.wrapper + "-retained", f.wrapper);
  fs.chmodSync(f.wrapper, 0o666);
  assert.equal(f.run().dependencyProbe.reason, "WRAPPER_METADATA_REQUIRES_REVIEW");
});
test("exact delivered command is self-contained and refuses unsupported hosts", () => {
  const command = nativeCommand(), logs = [], script = command.slice(command.indexOf("\n") + 1,
    command.lastIndexOf("GP_PROCESS_DEPENDENCY_CHECK"));
  new vm.Script(script);
  vm.runInNewContext(script, { require, process, console: { log: s => logs.push(s) } });
  const r = JSON.parse(logs[0]);
  assert.equal(r.processProbe.reason, "NATIVE_MAC_USER_REQUIRED");
  assert.equal(r.dependencyProbe.reason, "NATIVE_MAC_USER_REQUIRED");
  assert.doesNotMatch(command, /base64|gunzip|execSync|eval\(/);
});
function ownershipFixture(options = {}) {
  const uid = 501, home = "/synthetic", calls = [], root = home + "/GuardianPosseHub";
  const execute = (tool, args) => {
    calls.push({ tool, args });
    if (tool === "/bin/launchctl") return { status: 0, stdout: "790 0 com.guardianposse.hub\n" };
    if (tool === "/bin/ps") {
      assert.deepEqual(args, ["-axo","pid=,ppid=,uid="]);
      const children = Array.from({ length: options.tooMany ? 65 : 30 },
        (_, i) => `${900+i} 790 ${uid}\n`).join("");
      return { status: 0, stdout: "790 1 501\n" + children };
    }
    assert.equal(tool, "/usr/sbin/lsof");
    if (args.includes("cwd")) return { status: 0, stdout:
      "p790\nn" + root + "\np929\nn" + root + "/artifacts/api-server\np928\nnPRIVATE_UNKNOWN_DIRECTORY\n" };
    if (options.listenerFailure) return { status: 1, stdout: "", stderr: "PRIVATE_RAW_ERROR" };
    if (args.includes("-iTCP:18080")) return { status: 1, stdout: "", stderr: "" };
    return { status: 0, stdout: "p929\np555\n" };
  };
  return { calls, deps: { uid, home, execute, platform: "darwin" } };
}
test("batch ownership query includes API child beyond the old per-process cwd limit", () => {
  const f = ownershipFixture(), r = inspectHubListenerOwnership(f.deps);
  assert.equal(r.processes.length, 31);
  assert.equal(r.processes.find(p => p.pid === 929).workingDirectory, "api-server");
  assert.equal(r.listeners[0].owners[0].inHubSnapshot, true);
  assert.equal(r.listeners[0].owners[1].inHubSnapshot, false);
  assert.equal(r.listeners[1].status, "NO_MATCH_REPORTED_NOT_HEALTH_PROOF");
  assert.equal(r.hubPidStableDuringProbe, true);
  assert.equal(f.calls.filter(c => c.args.includes("cwd")).length, 1);
  assert.doesNotMatch(JSON.stringify(r), /PRIVATE_|synthetic/);
});
test("listener errors are not mistaken for confirmed absence", () => {
  const r = inspectHubListenerOwnership(ownershipFixture({ listenerFailure: true }).deps);
  assert.ok(r.listeners.every(row => row.status === "LISTENER_QUERY_UNAVAILABLE"));
  assert.doesNotMatch(JSON.stringify(r), /PRIVATE_RAW_ERROR/);
});
test("ownership probe refuses an oversized child set before batch query", () => {
  const f = ownershipFixture({ tooMany: true }), r = inspectHubListenerOwnership(f.deps);
  assert.equal(r.reason, "HUB_CHILD_BOUND_EXCEEDED");
  assert.equal(f.calls.some(c => c.tool === "/usr/sbin/lsof"), false);
});
test("exact batch ownership delivery refuses unsupported hosts without commands", () => {
  const command = ownershipCommand(), logs = [];
  const script = command.slice(command.indexOf("\n") + 1, command.lastIndexOf("GP_HUB_LISTENER_OWNERSHIP"));
  new vm.Script(script);
  vm.runInNewContext(script, { require, process, console: { log: v => logs.push(v) } });
  assert.equal(JSON.parse(logs[0]).reason, "NATIVE_MAC_USER_REQUIRED");
});
test("current port-owner names distinguish nginx without returning unknown command text", () => {
  const { inspectPort8080OwnerClasses } = require("./mac-hub-process-dependencies-readonly.cjs");
  const r = inspectPort8080OwnerClasses({ platform: "darwin", uid: 501,
    execute: (tool, args, opts) => {
      assert.equal(tool, "/usr/sbin/lsof");
      assert.deepEqual(args, ["-nP","-iTCP:8080","-sTCP:LISTEN","-Fpc"]);
      assert.equal(opts.timeout, 4000);
      return { status: 0, stdout: "p789\ncnginx\np947\ncnginx\np948\ncPRIVATE_COMMAND\n" };
    } });
  assert.deepEqual(r.owners.map(r => r.executableClass), ["NGINX","NGINX","OTHER_WITHHELD"]);
  assert.doesNotMatch(JSON.stringify(r), /PRIVATE_COMMAND/);
});
test("failed name lookup never claims absence and withholds stderr", () => {
  const { inspectPort8080OwnerClasses } = require("./mac-hub-process-dependencies-readonly.cjs");
  const r = inspectPort8080OwnerClasses({ platform: "darwin", uid: 501,
    execute: () => ({ status: 1, stdout: "", stderr: "PRIVATE_ERROR" }) });
  assert.equal(r.status, "LISTENER_OWNER_QUERY_UNAVAILABLE");
  assert.equal(r.absenceNotEstablished, true);
  assert.doesNotMatch(JSON.stringify(r), /PRIVATE_ERROR/);
});
test("exact port-owner class command runs independently and refuses non-Mac", () => {
  const { portOwnerClassCommand } = require("./mac-hub-process-dependencies-readonly.cjs");
  const command = portOwnerClassCommand(), logs = [];
  const script = command.slice(command.indexOf("\n") + 1, command.lastIndexOf("GP_PORT_8080_OWNERS"));
  new vm.Script(script);
  vm.runInNewContext(script, { require, process, console: { log: v => logs.push(v) } });
  assert.equal(JSON.parse(logs[0]).reason, "NATIVE_MAC_USER_REQUIRED");
});
