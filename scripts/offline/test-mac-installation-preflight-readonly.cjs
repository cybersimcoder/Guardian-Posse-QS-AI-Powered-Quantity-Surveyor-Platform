"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const { spawnSync } = require("node:child_process");
const { collect, SOURCE_REFERENCE } = require("./mac-installation-preflight-readonly.cjs");
const { build, render } = require("./render-mac-installation-preflight-readonly.cjs");
const diagnostic = require("./mac-relay-path-diagnostic-readonly.cjs");
function fixture(options = {}) {
  const calls = [], inspected = [], home = "/native/home";
  const io = {
    lstatSync(p) {
      inspected.push(p);
      if (options.missing === p) throw Object.assign(Error("private-error"), { code: "ENOENT" });
      return { uid: 501, mode: p.endsWith(".env.offline") ? 0o600 : 0o700,
        isSymbolicLink: () => options.link === p, isFile: () => p.endsWith(".env.offline"),
        isDirectory: () => !p.endsWith(".env.offline") };
    },
    realpathSync: p => p,
    statfsSync: () => ({ bavail: options.lowSpace ? 1 : 10000000, bsize: 4096 }),
    readFileSync: () => { throw Error("PRIVATE FILE MUST NOT BE READ"); },
  };
  const execute = (file, args, opts) => {
    calls.push({ file, args, opts });
    if (options.throwChild) throw Error("PRIVATE CHILD ERROR");
    if (file === "/usr/bin/git") {
      if (args.includes("--show-toplevel")) return { status: 0, stdout: home + "/GuardianPosseHub" };
      if (args.includes("HEAD")) return { status: 0, stdout: options.head || SOURCE_REFERENCE };
      return { status: 0, stdout: options.dirty ? " M private-file-name" : "" };
    }
    if (file === "/usr/bin/fdesetup") return { status: 0, stdout: options.vault || "FileVault is On." };
    return options.listener || { status: 0, stdout: "p123\nu501\n", stderr: "" };
  };
  return { calls, inspected, io, execute, deps: { fs: io, execute, home,
    host: { platform: "darwin", arch: "arm64", node: "26.10.0", uid: 501 } } };
}
test("native metadata remains NOT_READY, reads no file bodies and invokes no mutating commands", () => {
  const f = fixture(), r = collect(f.deps);
  assert.equal(r.observation, "READ_ONLY_METADATA_COLLECTION_COMPLETED");
  assert.equal(r.status, "NOT_READY"); assert.equal(r.productionReady, false);
  assert.equal(r.completedStageDisposition, "DO_NOT_REBUILD_OR_RESUME");
  assert.equal(r.workingCheckoutMatchesSourceReference, "MATCH");
  for (const c of f.calls) {
    assert.ok(["/usr/bin/git", "/usr/bin/fdesetup", "/usr/sbin/lsof"].includes(c.file));
    assert.equal(c.opts.env.GIT_OPTIONAL_LOCKS, "0");
    assert.equal(c.opts.env.DATABASE_URL, undefined);
    assert.equal(c.opts.timeout, 10000);
    if (c.file === "/usr/bin/git") {
      assert.equal(c.args.includes("status"), false);
      assert.equal(c.args.includes("diff"), false);
    }
  }
  const text = JSON.stringify(r);
  for (const secret of ["/native/home", "private-file-name", "PRIVATE CHILD ERROR", '"p123"'])
    assert.equal(text.includes(secret), false);
});
test("cloud, wrong architecture and root stop before filesystem or subprocess observations", () => {
  for (const patch of [{ platform: "linux" }, { arch: "x64" }, { uid: 0 }]) {
    const f = fixture(), r = collect({ ...f.deps, host: { ...f.deps.host, ...patch } });
    assert.equal(r.observation, "NOT_COMPLETED"); assert.equal(f.calls.length, 0);
    assert.equal(f.inspected.length, 0);
  }
});
test("linked Hub or artifact parent never traverses protected subdirectories", () => {
  for (const parent of ["/native/home/GuardianPosseHub", "/native/home/GuardianPosseHub/artifacts"]) {
    const f = fixture({ link: parent }); collect(f.deps);
    assert.equal(f.inspected.some(p => p.startsWith(parent + "/")), false);
  }
});
test("missing config, low space, FileVault off and child errors remain explicit", () => {
  const r = collect(fixture({ missing: "/native/home/GuardianPosseHub/.env.offline",
    lowSpace: true, vault: "FileVault is Off." }).deps);
  assert.equal(r.checks.offlineConfigPrivateMetadata, "MISSING");
  assert.equal(r.checks.minimum10GiBFree, "BLOCKED");
  assert.equal(r.checks.fileVaultStatus, "BLOCKED");
  const unknown = collect(fixture({ throwChild: true }).deps);
  assert.equal(unknown.checks.exactWorkingCheckoutRoot, "UNKNOWN");
  assert.equal(unknown.checks.fileVaultStatus, "UNKNOWN");
  assert.equal(JSON.stringify(unknown).includes("PRIVATE CHILD ERROR"), false);
});
test("different source is preserved and dirty state is never inferred by executing filters", () => {
  const r = collect(fixture({ head: "a".repeat(40), dirty: true }).deps);
  assert.equal(r.workingCheckoutMatchesSourceReference, "DIFFERENT_PRESERVE");
  assert.equal(r.trackedChanges, "NOT_INSPECTED_WORKTREE_FILTERS_NOT_EXECUTED");
  assert.ok(r.unverifiedGates.some(s => s.includes("loaded application")));
});
test("listener absence, permission failures, malformed or foreign-user evidence are distinct", () => {
  for (const listener of [{ status: 1, stdout: "", stderr: "" },
    { status: 1, stdout: "p123\nu501", stderr: "" },
    { status: 0, stdout: "", stderr: "" },
    { status: 0, stdout: "secret output", stderr: "" },
    { status: 0, stdout: "p1\nu0", stderr: "" },
    { status: 0, stdout: "p1", stderr: "" },
    { status: 0, stdout: "p1\nu501", stderr: "permission denied" }]) {
    const r = collect(fixture({ listener }).deps);
    assert.equal(r.listenerProfiles[8080].status,
      listener.status === 1 && !listener.stdout ? "NONE_OBSERVED" : "UNKNOWN");
  }
});
test("self-contained delivery runs the exact observer once and checksum corruption stops before probes", () => {
  const f = fixture(), messages = [], fakeProcess = { env: { HOME: "/native/home" },
    platform: "darwin", arch: "arm64", versions: { node: "26.10.0" }, getuid: () => 501 };
  const req = name => name === "node:fs" ? f.io : name === "node:child_process"
    ? { spawnSync: f.execute } : require(name);
  const delivered = build();
  vm.runInNewContext(delivered.script, { require: req, process: fakeProcess, Buffer,
    console: { log: s => messages.push(s), error: s => messages.push(s) } });
  assert.equal(messages.length, 1); assert.equal(JSON.parse(messages[0]).status, "NOT_READY");
  assert.equal(fakeProcess.exitCode, 20);
  const count = f.calls.length;
  assert.throws(() => vm.runInNewContext(delivered.script.replace(delivered.digest, "0".repeat(64)),
    { require: req, process: fakeProcess, Buffer }), /checksum mismatch/);
  assert.equal(f.calls.length, count);
  assert.match(render(), /No builds, resume attempts/);
  assert.match(delivered.command, /-u NODE_OPTIONS -u NODE_PATH/);
});
test("real cloud CLI returns only blocked observations and does not invoke native commands", {
  skip: process.platform === "darwin" }, () => {
  const r = spawnSync(process.execPath, [path.join(__dirname, "mac-installation-preflight-readonly.cjs")],
    { encoding: "utf8" });
  assert.equal(r.status, 20);
  const report = JSON.parse(r.stdout);
  assert.equal(report.observation, "NOT_COMPLETED"); assert.equal(report.writesPerformed, false);
});
test("complete pasted heredoc executes through the real shell and Node, without helper files", {
  skip: process.platform === "darwin" }, () => {
  const r = spawnSync("/bin/bash", ["-c", build().command], { encoding: "utf8", timeout: 10000 });
  assert.equal(r.status, 20, r.stderr);
  const report = JSON.parse(r.stdout);
  assert.equal(report.observation, "NOT_COMPLETED");
  assert.equal(report.buildOrResumeInvoked, false);
});
test("native relay-path diagnostic reports only metadata and never crosses an unsafe Hub", () => {
  const f = fixture({ link: "/native/home/GuardianPosseHub" });
  const report = diagnostic.collect(f.deps);
  assert.equal(report.artifactParent.reason, "PARENT_NOT_SAFE");
  assert.equal(f.inspected.some(p => p.endsWith("/artifacts")), false);
  const text = JSON.stringify(report);
  for (const privateValue of ["/native/home", "PRIVATE CHILD ERROR", '"p123"'])
    assert.equal(text.includes(privateValue), false);
  assert.equal(report.listeners[8080].processCount, 1);
  assert.equal(report.listeners[8080].otherOwnerObserved, false);
});
test("relay-path diagnostic distinguishes extra field codes and stderr without returning their bodies", () => {
  const f = fixture({ listener: { status: 0, stdout: "p123\nu501\nf4\n", stderr: "PRIVATE WARNING" } });
  const report = diagnostic.collect(f.deps);
  assert.deepEqual(report.listeners[8080].fieldCodes, ["f", "p", "u"]);
  assert.equal(report.listeners[8080].stderrPresent, true);
  assert.equal(JSON.stringify(report).includes("PRIVATE WARNING"), false);
  const cloud = fixture();
  diagnostic.collect({ ...cloud.deps, host: { ...cloud.deps.host, platform: "linux" } });
  assert.equal(cloud.calls.length, 0);
  assert.equal(cloud.inspected.length, 0);
});
