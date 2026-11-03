"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), vm = require("node:vm");
const { collectHubSupervisorSource, nativeCommand } = require("./mac-hub-supervisor-source-readonly.cjs");
function fixture(change = {}) {
  const source = Buffer.from("Public startup source\n"), reads = [], calls = [];
  const stat = () => ({ isFile: () => true, uid: 501, nlink: 1, mode: 0o664,
    size: change.tooLarge ? 131073 : source.length, dev: 1, ino: 2, mtimeMs: 1, ctimeMs: 1 });
  const fs = { constants: require("node:fs").constants,
    openSync(file, flags) {
      assert.ok(["/synthetic/GuardianPosseHub/scripts/offline/start.sh",
        "/synthetic/GuardianPosseHub/scripts/offline/start-hub-full.sh"].includes(file));
      assert.ok(flags & this.constants.O_NOFOLLOW);
      if (change.symlink) throw Error("PRIVATE_DATA"); return file;
    },
    fstatSync: () => stat(),
    lstatSync: () => ({ ...stat(), ino: change.changed ? 3 : 2 }),
    readSync(fd, b, offset, length, position) {
      reads.push(length); const n = Math.min(length, 5); source.copy(b, offset, position, position + n); return n;
    }, closeSync() {},
  };
  const execute = (file, args, options) => {
    calls.push([file, args]);
    assert.equal(file, "/bin/launchctl");
    assert.deepEqual(Array.from(args), ["print", "gui/501/com.guardianposse.hub"]);
    assert.equal(options.timeout, 3000);
    assert.equal(options.shell, undefined);
    return { status: change.failed ? 1 : 0, stdout:
      "gui/service = {\n\tprogram = /bin/bash\n\tworking directory = /synthetic/GuardianPosseHub\n\targuments = {\n" +
      "\t\t/bin/bash\n\t\t/synthetic/GuardianPosseHub/scripts/offline/start.sh\n\t\t--no-open\n\t\t--keep-running-not-ready\n" +
      "\t\tPRIVATE_DATA\n\t}\n\tenvironment = {\n\t\tTOKEN = PRIVATE_DATA\n\t}\n}\n" };
  };
  return { deps: { fs, execute, home: "/synthetic", uid: 501, platform: "darwin" }, reads, calls };
}
test("inspects only the Hub definition and bounded public startup fingerprints", () => {
  const f = fixture(), out = collectHubSupervisorSource(f.deps);
  assert.equal(out.status, "READ_ONLY_HUB_SUPERVISOR_SOURCE");
  assert.equal(out.workingDirectoryMatchesExpectedRoot, true);
  assert.equal(out.loadedProgram, "SYSTEM_BASH");
  assert.deepEqual(out.recognizedScriptArguments, ["scripts/offline/start.sh"]);
  assert.deepEqual(out.recognizedFlags, ["--no-open", "--keep-running-not-ready"]);
  assert.ok(out.sourceFiles.every(r => r.status === "FINGERPRINT_OBSERVED" && r.groupOrOtherWritable));
  assert.equal(f.reads.reduce((a, b) => a + Math.min(b, 5), 0), 2 * Buffer.byteLength("Public startup source\n"));
  assert.doesNotMatch(JSON.stringify(out), /PRIVATE_DATA|\/synthetic|Public startup source/);
});
test("changed, symlinked and oversized source files are never fingerprinted as stable", () => {
  for (const change of [{ changed: true }, { symlink: true }, { tooLarge: true }]) {
    const f = fixture(change), out = collectHubSupervisorSource(f.deps);
    assert.ok(out.sourceFiles.every(r => r.sha256 === undefined));
    if (change.tooLarge || change.symlink) assert.equal(f.reads.length, 0);
  }
});
test("unsupported hosts and failed service queries do not read source files", () => {
  const f = fixture({ failed: true });
  assert.equal(collectHubSupervisorSource(f.deps).status, "HUB_SOURCE_CHECK_STOPPED");
  assert.equal(f.reads.length, 0);
  assert.equal(collectHubSupervisorSource({ platform: "linux", uid: 501 }).status, "HUB_SOURCE_CHECK_STOPPED");
});
test("the delivered inline native command runs self-contained and withholds private fields", () => {
  const f = fixture(), logs = [], command = nativeCommand();
  const script = command.slice(command.indexOf("\n") + 1, command.lastIndexOf("GP_HUB_SOURCE_CHECK"));
  vm.runInNewContext(script, {
    require: n => n === "node:fs" ? f.deps.fs : n === "node:os" ? { homedir: () => "/synthetic" } :
      n === "node:child_process" ? { spawnSync: f.deps.execute } : require(n),
    Buffer, process: { platform: "darwin", getuid: () => 501 }, console: { log: s => logs.push(s) },
  }, { timeout: 3000 });
  assert.equal(logs.length, 1);
  const out = JSON.parse(logs[0]);
  assert.deepEqual(out.recognizedScriptArguments, ["scripts/offline/start.sh"]);
  assert.equal(out.sourceFiles[0].status, "FINGERPRINT_OBSERVED");
  assert.equal(f.calls.length, 1);
  assert.doesNotMatch(logs[0], /PRIVATE_DATA|\/synthetic|Public startup source/);
});
