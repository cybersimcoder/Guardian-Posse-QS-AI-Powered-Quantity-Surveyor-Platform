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
test("candidate context replaces historical reference and stage without claiming installed identity", () => {
  const f = fixture(), candidateContext = { sourceCommit: "c".repeat(40),
    stageFolder: "GuardianPosseHub-isolated-build.Fixture1" };
  const r = collect({ ...f.deps, candidateContext });
  assert.equal(r.sourceReference, candidateContext.sourceCommit);
  assert.equal(r.workingCheckoutMatchesSourceReference, "DIFFERENT_PRESERVE");
  assert.equal(r.preservedLocations[candidateContext.stageFolder], "OBSERVED");
  assert.equal(Object.hasOwn(r.preservedLocations, "GuardianPosseHub-isolated-build.P9N64Y"), false);
  assert.match(r.sourceReferenceMeaning, /NOT_INSTALLED_RUNTIME_OR_LIVE_MASTER/);
  assert.equal(r.databaseRecovery, "NOT_QUERIED_OR_ACCEPTED_BY_THIS_CHECK");
  assert.match(r.listenerScope, /NOT_ALL_APPLICATION_PORTS/);
});
test("invalid candidate context refuses before filesystem and OS observations", () => {
  for (const candidateContext of [null, {}, { sourceCommit: "c".repeat(40), stageFolder: "../other" }]) {
    const f = fixture();
    assert.throws(() => collect({ ...f.deps, candidateContext }), /INVALID_PREFLIGHT_CANDIDATE_CONTEXT/);
    assert.equal(f.calls.length, 0); assert.equal(f.inspected.length, 0);
  }
  assert.throws(() => build({ candidateBinding: { sourceCommit: "c".repeat(40),
    stageFolder: "GuardianPosseHub-isolated-build.Fixture1" } }), /INVALID_INSTALLATION_PREFLIGHT_BINDING/);
});
function candidateFixture(t) {
  const crypto = require("node:crypto"), sha = b => crypto.createHash("sha256").update(b).digest("hex");
  const home = fs.realpathSync(fs.mkdtempSync(path.join(require("node:os").tmpdir(), "gp-preflight-fixture-")));
  const uid = process.getuid() || 501, stageFolder = "GuardianPosseHub-isolated-build.Fixture1";
  const stage = path.join(home, stageFolder), source = path.join(stage, "source");
  fs.mkdirSync(source, { recursive: true, mode: 0o700 });
  fs.mkdirSync(path.join(home, "GuardianPosseHub"), { mode: 0o700 });
  fs.writeFileSync(path.join(home, "GuardianPosseHub", ".env.offline"), "PRIVATE_CONFIGURATION_SENTINEL", { mode: 0o600 });
  const timestampPreimages = [
    { path: "artifacts/guardianposse-grid/src/data/oscalExport.generated.json", json: '{"generatedAt":"2026-10-25T02:41:43Z"}\n' },
    { path: "artifacts/guardianposse-grid/src/data/whitepaperSource.generated.json", json: '{"generatedAt":"2026-10-25T02:41:44Z"}\n' },
  ];
  const inventory = Buffer.from(JSON.stringify(timestampPreimages.map(p => ({
    path: p.path, mode: "100644", bytes: Buffer.byteLength(p.json), sha256: sha(p.json),
  }))));
  const artifacts = Buffer.from(JSON.stringify([{ path: "lib/nucleus-sdk/dist/index.js", bytes: 1, sha256: "0".repeat(64) }]));
  const binding = { sourceCommit: "c".repeat(40), stageFolder, artifactInventorySha256: sha(artifacts),
    artifactCount: 1, stepCount: 1, targetCount: 1, sourceInventorySha256: sha(inventory),
    postbuildSourceInventorySha256: sha(inventory), timestampPreimages };
  const receipt = Buffer.from(JSON.stringify({ schema: "gp.mac-hub.isolated-build.v1", stage,
    sourceCommit: binding.sourceCommit, status: "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED",
    productionReady: false, originalSourceReverification: "PASS",
    artifactCount: 1, artifactInventorySha256: binding.artifactInventorySha256,
    sourceInventorySha256: sha(inventory), postbuildSourceInventorySha256: sha(inventory),
    steps: [{ status: "PASS" }], targets: [{ id: "nucleus-sdk", status: "COMPILED_NOT_ACCEPTED" }],
    generatedSourceChanges: [] }));
  binding.receiptSha256 = sha(receipt);
  const metadata = new Map([["build-receipt.json", receipt], ["build-artifact-inventory.json", artifacts],
    ["source-inventory.json", inventory], ["postbuild-source-inventory.json", inventory]]);
  for (const [name, bytes] of metadata) fs.writeFileSync(path.join(stage, name), bytes, { mode: 0o600 });
  if (process.getuid() === 0) for (const p of [home, stage, source, path.join(home, "GuardianPosseHub"),
    path.join(home, "GuardianPosseHub", ".env.offline"), ...[...metadata.keys()].map(n => path.join(stage, n))])
    fs.chownSync(p, uid, process.getgid());
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  return { home, stage, uid, binding, metadata };
}
function runCandidate(f, script = build({ candidateBinding: f.binding }).script) {
  const messages = [], calls = [], opened = new Set();
  const forbidden = new Set(["readFileSync", "readdirSync", "opendirSync", "readlinkSync",
    "writeFileSync", "writeSync", "appendFileSync", "mkdirSync", "renameSync", "unlinkSync",
    "rmSync", "chmodSync", "chownSync", "symlinkSync", "truncateSync"]);
  const io = new Proxy(fs, { get(target, key) {
    if (forbidden.has(key)) return () => { throw Error("UNEXPECTED_PRIVATE_READ_OR_WRITE"); };
    if (key === "openSync") return (p, flags, ...rest) => {
      assert.equal(path.dirname(p), f.stage);
      assert.ok(f.metadata.has(path.basename(p)));
      assert.equal(flags & (fs.constants.O_WRONLY | fs.constants.O_RDWR |
        fs.constants.O_CREAT | fs.constants.O_TRUNC), 0);
      opened.add(path.basename(p)); return fs.openSync(p, flags, ...rest);
    };
    return target[key];
  } });
  const execute = (file, args, options) => {
    calls.push({ file, args, options });
    assert.ok(["/usr/bin/git", "/usr/bin/fdesetup", "/usr/sbin/lsof"].includes(file));
    assert.equal(options.env.DATABASE_URL, undefined);
    if (file === "/usr/bin/git") return { status: 0,
      stdout: args.includes("--show-toplevel") ? path.join(f.home, "GuardianPosseHub") : SOURCE_REFERENCE };
    if (file === "/usr/bin/fdesetup") return { status: 0, stdout: "FileVault is On." };
    return { status: 1, stdout: "", stderr: "" };
  };
  const process = { env: { HOME: f.home }, platform: "darwin", arch: "arm64",
    versions: { node: "22.23.1" }, getuid: () => f.uid };
  vm.runInNewContext(script, { Buffer, process,
    require: name => name === "node:fs" ? io : name === "node:child_process" ? { spawnSync: execute } : require(name),
    console: { log: s => messages.push(s), error: s => messages.push(s) },
  }, { timeout: 10000 });
  assert.equal(messages.length, 1);
  return { report: JSON.parse(messages[0]), process, calls, opened };
}
test("bound self-contained preflight reads only four metadata files, preserves all bytes and starts only OS observations", t => {
  const f = candidateFixture(t), r = runCandidate(f);
  assert.equal(r.report.status, "NOT_READY"); assert.equal(r.process.exitCode, 20);
  assert.equal(r.report.sourceReference, f.binding.sourceCommit);
  assert.equal(r.report.candidateMetadata.status, "POSTBUILD_METADATA_BINDINGS_CAPTURED");
  assert.equal(r.report.candidateMetadata.receiptSha256, f.binding.receiptSha256);
  assert.equal(r.report.candidateMetadata.sourcePayloadsRehashed, false);
  assert.equal(r.report.candidateMetadata.outputPayloadsRehashed, false);
  assert.equal(r.report.candidatePayloadAudit, "PREVIOUS_OPERATOR_RETURNED_COMPLETENESS_NOT_REPEATED");
  assert.equal(r.report.applicationConfigurationBodiesRead, false);
  assert.equal(r.report.databaseQueries, false); assert.equal(r.report.writesPerformed, false);
  assert.equal(r.calls.length, 5);
  assert.deepEqual([...r.opened].sort(), [...f.metadata.keys()].sort());
  for (const [name, bytes] of f.metadata) assert.ok(fs.readFileSync(path.join(f.stage, name)).equals(bytes));
  assert.equal(fs.readFileSync(path.join(f.home, "GuardianPosseHub", ".env.offline"), "utf8"),
    "PRIVATE_CONFIGURATION_SENTINEL");
  assert.equal(JSON.stringify(r.report).includes(f.home), false);
  assert.equal(JSON.stringify(r.report).includes("PRIVATE_CONFIGURATION_SENTINEL"), false);
  const html = render({ candidateBinding: f.binding });
  assert.ok(html.includes(f.binding.sourceCommit)); assert.ok(html.includes(f.binding.stageFolder));
  assert.equal(html.includes("GuardianPosseHub-isolated-build.P9N64Y"), false);
  assert.ok(html.includes("not all twelve frontend ports"));
});
test("changed receipt or dependency checksum refuses before OS observations", t => {
  const f = candidateFixture(t);
  const helper = require("node:crypto").createHash("sha256")
    .update(fs.readFileSync(path.join(__dirname, "mac-generated-timestamp-guard.cjs"))).digest("hex");
  const changedDelivery = build({ candidateBinding: f.binding }).script.replace(helper, "0".repeat(64));
  const damaged = runCandidate(f, changedDelivery);
  assert.equal(damaged.report.status, "STOPPED"); assert.equal(damaged.calls.length, 0);
  fs.appendFileSync(path.join(f.stage, "build-receipt.json"), "\n");
  const changed = runCandidate(f);
  assert.equal(changed.report.reason, "BUILD_RECEIPT_HASH_MISMATCH");
  assert.equal(changed.process.exitCode, 21); assert.equal(changed.calls.length, 0);
});
test("bound pasted command refuses the real unsupported host before native probes", {
  skip: process.platform === "darwin" }, t => {
  const f = candidateFixture(t), delivered = build({ candidateBinding: f.binding });
  const r = spawnSync("/bin/bash", ["-c", delivered.command], { encoding: "utf8", timeout: 10000 });
  assert.equal(r.status, 21); assert.equal(r.stderr, "");
  assert.equal(r.stdout.trim().split("\n").length, 1);
  assert.equal(JSON.parse(r.stdout).reason, "NATIVE_MAC_NODE22_USER_REQUIRED");
});
