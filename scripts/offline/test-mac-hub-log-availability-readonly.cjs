"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), vm = require("node:vm");
const { inspectHubLogAvailability, nativeCommand } = require("./mac-hub-log-availability-readonly.cjs");
function fixture(change = {}) {
  const calls = [], opened = [], io = {
    constants: require("node:fs").constants, realpathSync: () => "/private/tmp",
    lstatSync: file => {
      assert.ok(["/private/tmp/guardianposse-hub.log","/private/tmp/guardianposse-hub-err.log"].includes(file));
      if (change.missing) throw Object.assign(Error("PRIVATE_SENTINEL"), { code: "ENOENT" });
      return { isFile: () => !change.symlink, isSymbolicLink: () => !!change.symlink, uid: 501, nlink: 1, mode: 0o600 };
    },
    openSync: (file, flags) => {
      opened.push(file); assert.ok(flags & io.constants.O_NOFOLLOW); assert.ok(flags & io.constants.O_NONBLOCK);
      if (change.denied) throw Object.assign(Error("PRIVATE_SENTINEL"), { code: "EACCES" });
      return 3;
    }, closeSync: () => {},
    readSync: () => { throw Error("Must never read log bytes"); },
  };
  let lists = 0;
  const execute = (file, args, options) => {
    calls.push([file, args]); assert.equal(options.timeout, 3000); assert.equal(options.shell, undefined);
    if (file === "/bin/launchctl") {
      assert.deepEqual(Array.from(args), ["list"]); lists++;
      return { status: 0, stdout: (change.changedPid && lists > 1 ? "999" : "790") + " 0 com.guardianposse.hub\n- 1 private.unrelated\n" };
    }
    assert.equal(file, "/usr/sbin/lsof");
    assert.deepEqual(Array.from(args), ["-nP","+L","-a","-p","790","-d","1,2","-Fpfkt"]);
    return { status: change.lsofFailed ? 1 : 0, stdout: "p790\nf1\ntREG\n" +
      (change.noLinkCount ? "" : "k" + (change.linked ? "1" : "0") + "\n") +
      "f2\ntREG\n" + (change.noLinkCount ? "" : "k0\n") + "nPRIVATE_SENTINEL\n",
      stderr: "PRIVATE_SENTINEL" };
  };
  return { deps: { fs: io, execute, uid: 501, platform: "darwin" }, calls, opened };
}
test("distinguishes missing paths and open unlinked descriptors without reading logs", () => {
  const f = fixture({ missing: true }), out = inspectHubLogAvailability(f.deps);
  assert.ok(out.files.every(r => r.errorCode === "ENOENT" && r.stage === "PATH_METADATA"));
  assert.equal(out.queriedHubPid, 790);
  assert.equal(out.pidStableDuringProbe, true);
  assert.ok(out.descriptors.every(r => r.unlinkedOpenRegularFile === true && r.linkCount === 0));
  assert.equal(out.logBytesRead, 0); assert.equal(f.opened.length, 0);
  assert.doesNotMatch(JSON.stringify(out), /PRIVATE_SENTINEL|private\.unrelated/);
});
test("permission denial and symlinks do not become missing-path or healthy-file claims", () => {
  const denied = inspectHubLogAvailability(fixture({ denied: true }).deps);
  assert.ok(denied.files.every(r => r.errorCode === "EACCES" && r.pathStatus === "PRESENT"));
  const f = fixture({ symlink: true }), symbolic = inspectHubLogAvailability(f.deps);
  assert.ok(symbolic.files.every(r => r.openStatus === "NON_REGULAR_PATH_NOT_OPENED"));
  assert.equal(f.opened.length, 0);
});
test("missing link-count fields, changed PIDs and failed lsof remain unknown, not zero-link evidence", () => {
  const noCounts = inspectHubLogAvailability(fixture({ noLinkCount: true }).deps);
  assert.ok(noCounts.descriptors.every(r => r.linkCount === null && r.unlinkedOpenRegularFile === null));
  const changed = inspectHubLogAvailability(fixture({ changedPid: true }).deps);
  assert.equal(changed.descriptorProbeStatus, "HUB_PID_CHANGED_OR_UNAVAILABLE");
  assert.equal(changed.descriptors, undefined);
  const failed = inspectHubLogAvailability(fixture({ lsofFailed: true }).deps);
  assert.equal(failed.descriptorProbeStatus, "LSOF_UNAVAILABLE"); assert.equal(failed.descriptors, undefined);
});
test("unsupported hosts stop before metadata access and the exact inline command is self-contained", () => {
  const f = fixture({ missing: true });
  assert.equal(inspectHubLogAvailability({ ...f.deps, platform: "linux" }).status, "LOG_AVAILABILITY_STOPPED");
  assert.equal(f.calls.length, 0);
  const logs = [], command = nativeCommand();
  vm.runInNewContext(command.slice(command.indexOf("\n") + 1, command.lastIndexOf("GP_HUB_LOG_AVAILABILITY")), {
    require: n => n === "node:fs" ? f.deps.fs : n === "node:child_process" ? { spawnSync: f.deps.execute } : require(n),
    process: { platform: "darwin", getuid: () => 501 }, console: { log: s => logs.push(s) },
  }, { timeout: 3000 });
  assert.equal(logs.length, 1);
  assert.equal(JSON.parse(logs[0]).descriptors[0].linkCount, 0);
  assert.doesNotMatch(logs[0], /PRIVATE_SENTINEL/);
});
