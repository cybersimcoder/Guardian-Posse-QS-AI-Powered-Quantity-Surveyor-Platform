"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), crypto = require("node:crypto");
const { nativeBuild, stageAndBuild } = require("./mac-nucleus-native-build.cjs");
const { REPOSITORY, BUILDER, INSPECTOR, TWELVE_REVIEW, TWELVE_PLAN_INPUTS } = require("./mac-nucleus-source-stage.cjs");
const { build, render } = require("./build-mac-nucleus-native-build-command.cjs");
const hash = b => crypto.createHash("sha256").update(b).digest("hex");
function fixture(t, reviewFolder = "GuardianPosseHub-codec-review") {
  const home = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-native-build-test-")), uid = process.getuid() || 1000;
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  function own(p) { if (process.getuid() === 0) fs.chownSync(p, uid, process.getgid()); }
  own(home);
  function write(root, relative, bytes) {
    const p = path.join(root, relative);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    for (let d = path.dirname(p); d.startsWith(home) && d !== home; d = path.dirname(d)) own(d);
    fs.writeFileSync(p, bytes, { mode: 0o600 }); own(p);
  }
  const source = path.join(home, reviewFolder), bytes = Buffer.from("synthetic source\n");
  const manifest = { schema: "gp.mac-nucleus.update-review.v1", cloneUrl: REPOSITORY,
    reviewFolder,
    reviewCommit: "a".repeat(40), reviewTree: "b".repeat(40),
    files: [BUILDER, INSPECTOR].map(p => ({ path: p, mode: "100644", sha256: hash(bytes) })) };
  for (const f of manifest.files) write(source, f.path, bytes);
  if (reviewFolder === TWELVE_REVIEW.folder) {
    Object.assign(manifest, { reviewCommit: TWELVE_REVIEW.commit,
      reviewTree: TWELVE_REVIEW.tree, reviewBranch: TWELVE_REVIEW.branch });
    for (const p of TWELVE_PLAN_INPUTS.filter(p => !manifest.files.some(f => f.path === p))) {
      manifest.files.push({ path: p, mode: "100644", sha256: hash(bytes) });
      write(source, p, bytes);
    }
  }
  const tools = path.join(home, "GuardianPosseHub-governance-stage-pnpm10/private-pnpm-10.26.1");
  const cli = Buffer.from("// synthetic CLI; never executed\n"), pkg = Buffer.from(JSON.stringify({ name: "pnpm", version: "10.26.1" }));
  write(tools, "package/bin/pnpm.cjs", cli); write(tools, "package/package.json", pkg);
  const inventory = Buffer.from(JSON.stringify([["package/bin/pnpm.cjs", hash(cli)], ["package/package.json", hash(pkg)]]));
  write(tools, "inventory.json", inventory);
  write(tools, "receipt.json", JSON.stringify({ status: "PRIVATE_BUILD_MANAGER_PREPARED",
    pnpm: "10.26.1", extractedFiles: 2, inventorySha256: hash(inventory) }));
  const stage = path.join(home, "GuardianPosseHub-isolated-build.fixture"); fs.mkdirSync(stage); own(stage);
  const calls = [], report = { schema: "gp.mac-hub.isolated-build.v1", status: "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED",
    sourceCommit: manifest.reviewCommit, stage, productionReady: false, dependenciesInstalled: true,
    originalSourceReverification: "PASS", artifactCount: 3, artifactInventorySha256: "c".repeat(64),
    failure: "PRIVATE_DIAGNOSTICS_MUST_NOT_BE_SENT", steps: [{ id: "nucleus-sdk-build", status: "PASS", log: "PRIVATE_LOG_PATH" }],
    targets: [{ id: "nucleus-sdk", status: "COMPILED_NOT_ACCEPTED" }] };
  return { manifest, home, host: { platform: "darwin", arch: "arm64", node: 22, uid }, tools, source, stage, report, calls, write,
    inspect: (p, pin, h) => { assert.equal(p, source); assert.equal(pin, manifest.reviewCommit); assert.equal(h, home); },
    invoke: args => { calls.push(args); assert.equal(process.env.GP_SYNTHETIC_BUILD_SECRET, undefined);
      assert.equal(process.env.NODE_OPTIONS, undefined); return report; } };
}
test("uses exact source/private manager, removes inherited application environment and returns only bounded summary", t => {
  const f = fixture(t);
  process.env.GP_SYNTHETIC_BUILD_SECRET = "synthetic-marker"; t.after(() => delete process.env.GP_SYNTHETIC_BUILD_SECRET);
  const result = nativeBuild(f), serialized = JSON.stringify(result);
  assert.equal(result.status, "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED");
  assert.equal(result.productionReady, false); assert.equal(result.servicesRestarted, false);
  assert.equal(process.env.GP_SYNTHETIC_BUILD_SECRET, "synthetic-marker");
  assert.ok(f.calls[0].includes("--build")); assert.ok(f.calls[0].includes(f.manifest.reviewCommit));
  assert.equal(f.calls[0].at(-1), path.join(f.tools, "package/bin/pnpm.cjs"));
  assert.ok(!serialized.includes(f.home)); assert.ok(!serialized.includes("PRIVATE_"));
});
test("wrong host/root, source drift and source symlinks stop before build invocation", t => {
  for (const change of [{ platform: "linux" }, { arch: "x64" }, { uid: 0 }, { node: 20 }]) {
    const f = fixture(t); Object.assign(f.host, change);
    assert.throws(() => nativeBuild(f), /NATIVE_MAC_NODE22_USER_REQUIRED/); assert.equal(f.calls.length, 0);
  }
  const f = fixture(t); f.write(f.source, BUILDER, "changed");
  assert.throws(() => nativeBuild(f), /REVIEW_SOURCE_HASH_MISMATCH/); assert.equal(f.calls.length, 0);
  const g = fixture(t); fs.unlinkSync(path.join(g.source, BUILDER)); fs.symlinkSync("/absent", path.join(g.source, BUILDER));
  assert.throws(() => nativeBuild(g), /UNSAFE_BUILD_INPUT/); assert.equal(g.calls.length, 0);
});
test("missing or changed private pnpm stops without fallback, package-manager execution or source modification", t => {
  const f = fixture(t); fs.rmSync(f.tools, { recursive: true, force: true });
  assert.throws(() => nativeBuild(f), /EXISTING_PRIVATE_PNPM_REQUIRED/); assert.equal(f.calls.length, 0);
  const g = fixture(t); g.write(g.tools, "package/bin/pnpm.cjs", "changed");
  assert.throws(() => nativeBuild(g), /PNPM_INVENTORY_MISMATCH/); assert.equal(g.calls.length, 0);
});
test("failed native builds retain private receipt and omit raw diagnostics", t => {
  const f = fixture(t); f.report.status = "NATIVE_BUILD_FAILED"; f.report.steps[0].status = "FAILED";
  f.write(f.stage, "build-receipt.json", JSON.stringify(f.report));
  f.invoke = () => { throw Object.assign(Error("PRIVATE_ERROR"), { stage: f.stage }); };
  const result = nativeBuild(f);
  assert.equal(result.status, "NATIVE_BUILD_FAILED"); assert.equal(result.steps[0].status, "FAILED");
  assert.ok(!JSON.stringify(result).includes("PRIVATE_"));
  assert.ok(fs.existsSync(path.join(f.stage, "build-receipt.json")));
});
test("working-review destinations and forged READY cannot be accepted as build reports", t => {
  const f = fixture(t); f.report.stage = f.source;
  assert.throws(() => nativeBuild(f), /INVALID_NATIVE_BUILD_REPORT/);
  const g = fixture(t); g.report.productionReady = true;
  assert.throws(() => nativeBuild(g), /INVALID_NATIVE_BUILD_REPORT/);
});
test("self-contained Mac command and HTML retain native acceptance/signature limitations", t => {
  const f = fixture(t), { command } = build(f.manifest);
  const js = command.slice(command.indexOf("\n") + 1, command.lastIndexOf("GP_NUCLEUS_ISOLATED_BUILD"));
  assert.doesNotThrow(() => new Function(js));
  assert.ok(command.includes("--input-type=commonjs")); assert.ok(command.includes("process.exitCode=1"));
  const html = render(f.manifest);
  assert.ok(html.includes("Build only—not live activation")); assert.ok(html.includes("Explicit repository build scripts do run"));
});
test("native build consumes the approved build-fix source, not the old occupied review", t => {
  const f = fixture(t, "GuardianPosseHub-codec-buildfix-review");
  fs.mkdirSync(path.join(f.home, "GuardianPosseHub-codec-review"));
  assert.equal(nativeBuild(f).productionReady, false);
  assert.ok(f.calls[0].includes(f.source));
});
test("combined retry orders verified staging before compilation and stops on every handoff failure", t => {
  const f = fixture(t, "GuardianPosseHub-codec-buildfix-review");
  const calls = [], receipt = { status: "SOURCE_STAGED_PLAN_ONLY", sourceCommit: f.manifest.reviewCommit,
    sourceTree: f.manifest.reviewTree, sourcePlan: "PASS", productionReady: false,
    stagingFolder: "$HOME/" + f.manifest.reviewFolder, selectedSourceHashesVerified: f.manifest.files.length };
  const options = { manifest: f.manifest, home: f.home,
    stage: () => { calls.push("stage"); return receipt; },
    compile: () => { calls.push("build"); return { status: "NATIVE_BUILD_FAILED", productionReady: false }; } };
  const result = stageAndBuild(options);
  assert.deepEqual(calls, ["stage", "build"]); assert.equal(result.status, "NATIVE_BUILD_FAILED");
  assert.equal(result.sourceStaging.selectedSourceHashesVerified, 2);
  for (const changes of [{ status: "STOPPED" }, { sourceCommit: "c".repeat(40) },
    { sourceTree: "d".repeat(40) }, { sourcePlan: "FAIL" }, { productionReady: true },
    { stagingFolder: "$HOME/GuardianPosseHub-codec-review" }, { selectedSourceHashesVerified: 1 }]) {
    calls.length = 0;
    assert.throws(() => stageAndBuild({ ...options, stage: () => ({ ...receipt, ...changes }) }), /INVALID_STAGING_HANDOFF/);
    assert.deepEqual(calls, []);
  }
  assert.throws(() => stageAndBuild({ ...options, stage: () => { throw Error("REVIEW_FOLDER_OCCUPIED"); } }), /REVIEW_FOLDER_OCCUPIED/);
  assert.deepEqual(calls, []);
});
test("combined command binds the new folder, remains self-contained and never silently enables staging", t => {
  const f = fixture(t, "GuardianPosseHub-codec-buildfix-review");
  const { command } = build(f.manifest, { stageFirst: true });
  const js = command.slice(command.indexOf("\n") + 1, command.lastIndexOf("GP_NUCLEUS_ISOLATED_BUILD"));
  assert.doesNotThrow(() => new Function(js));
  assert.ok(command.includes("building.exports.stageAndBuild("));
  assert.ok(command.includes(f.manifest.reviewFolder));
  assert.ok(build(f.manifest).command.includes("building.exports.nativeBuild("));
  const old = fixture(t);
  assert.throws(() => build(old.manifest, { stageFirst: true }), /approved build-fix/);
  assert.ok(render(f.manifest, { stageFirst: true }).includes("does not route live data"));
  if (process.platform !== "darwin") {
    const { spawnSync } = require("node:child_process");
    const r = spawnSync(process.execPath, ["--input-type=commonjs"], { input: js, encoding: "utf8",
      env: { HOME: f.home, PATH: process.env.PATH }, timeout: 10000 });
    assert.equal(r.status, 1);
    const stopped = JSON.parse(r.stdout.trim().split("\n").at(-1));
    assert.equal(stopped.reason, "NATIVE_MAC_NODE22_USER_REQUIRED");
    assert.equal(stopped.productionReady, false);
  }
});
test("twelve-frontend completion requires twelve frontends and fifteen compiled targets", t => {
  const f = fixture(t, TWELVE_REVIEW.folder);
  f.report.frontendCount = 12;
  f.report.targets = Array.from({ length: 15 }, (_, i) => ({ id: `target-${i}`, status: "COMPILED_NOT_ACCEPTED" }));
  assert.equal(nativeBuild(f).frontendCount, 12);
  for (const count of [undefined, 11, 13]) {
    f.report.frontendCount = count;
    assert.throws(() => nativeBuild(f), /INCOMPLETE_TWELVE_FRONTEND_BUILD/);
  }
  f.report.frontendCount = 12;
  f.report.targets[0].status = "FAILED";
  assert.throws(() => nativeBuild(f), /INCOMPLETE_TWELVE_FRONTEND_BUILD/);
  f.report.status = "NATIVE_BUILD_FAILED";
  assert.equal(nativeBuild(f).status, "NATIVE_BUILD_FAILED");
});
test("actual delivered twelve-frontend stdin bundle stages then builds through mocked native effects", t => {
  const f = fixture(t, TWELVE_REVIEW.folder), calls = [], output = [];
  fs.rmSync(f.source, { recursive: true });
  t.mock.method(fs, "statfsSync", () => ({ bavail: 20 * 1024 ** 3, bsize: 1 }));
  f.report.frontendCount = 12;
  f.report.targets = Array.from({ length: 15 }, (_, i) => ({ id: `target-${i}`, status: "COMPILED_NOT_ACCEPTED" }));
  const fakeProcess = { platform: "darwin", arch: "arm64", versions: { node: "22.23.1" },
    getuid: () => f.host.uid, execPath: process.execPath, umask() {},
    env: { HOME: f.home, PATH: process.env.PATH, GP_SYNTHETIC_DELIVERY_SECRET: "do-not-forward" } };
  const spawnSync = (cmd, args) => {
    let stdout = "";
    if (cmd !== "git") {
      calls.push("plan");
      stdout = JSON.stringify({ status: "PLAN_ONLY", sourceCommit: f.manifest.reviewCommit,
        products: Array.from({ length: 12 }, (_, i) => ({
          dir: i ? `synthetic-${i}` : "bfs-recruiter-guide-reference",
          basePath: i ? `/synthetic-${i}/` : "/bfs-recruiter-guide-reference/" })),
        writes: false, packageManagerInvoked: false, productionReady: false });
    } else if (args.includes("ls-remote")) {
      calls.push("preflight");
      stdout = `${TWELVE_REVIEW.commit}\trefs/heads/${TWELVE_REVIEW.branch}\n`;
    } else if (args.includes("init")) fs.mkdirSync(path.join(f.source, ".git"));
    else if (args.includes("checkout")) {
      for (const row of f.manifest.files) f.write(f.source, row.path, Buffer.from("synthetic source\n"));
    } else if (args.includes("rev-parse")) stdout = args.at(-1) === "HEAD" ? TWELVE_REVIEW.commit : TWELVE_REVIEW.tree;
    return { status: 0, stdout: Buffer.from(stdout) };
  };
  const controlledRequire = name => {
    if (name === "node:child_process") return { spawnSync };
    if (name === path.join(f.source, INSPECTOR)) return { inspectSource: f.inspect };
    if (name === path.join(f.source, BUILDER)) return { main: args => {
      calls.push("compile"); assert.ok(args.includes("--build"));
      assert.equal(fakeProcess.env.GP_SYNTHETIC_DELIVERY_SECRET, undefined);
      return f.report;
    } };
    return require(name);
  };
  const { command } = build(f.manifest, { stageFirst: true });
  const js = command.slice(command.indexOf("\n") + 1, command.lastIndexOf("GP_NUCLEUS_ISOLATED_BUILD"));
  require("node:vm").runInNewContext(js, { require: controlledRequire, process: fakeProcess,
    console: { log: s => output.push(s) } }, { timeout: 10000 });
  assert.deepEqual(calls, ["preflight", "plan", "compile"]);
  const result = JSON.parse(output.at(-1));
  assert.equal(result.frontendCount, 12); assert.equal(result.targets.length, 15);
  assert.equal(result.productionReady, false); assert.equal(result.runtimeStart, "NOT_REQUESTED");
  assert.equal(fakeProcess.exitCode, undefined);
  assert.ok(!output.join("\n").includes("do-not-forward"));
});
test("explicit cached-manager build uses staged source, checks cache before and after, and never falls back", t => {
  const f = fixture(t, TWELVE_REVIEW.folder), checks = [];
  f.manifest.managerSelection = "verified-home-corepack-10.26.1";
  f.manifest.cachedManagerInventoryGzipBase64 = "synthetic-reference";
  f.report.frontendCount = 12;
  f.report.targets = Array.from({ length: 15 }, (_, i) => ({ id: `target-${i}`, status: "COMPILED_NOT_ACCEPTED" }));
  const entry = path.join(f.home, ".cache/node/corepack/v1/pnpm/10.26.1/bin/pnpm.cjs");
  f.verifyManager = args => {
    checks.push(args); return { entry, filesVerified: 1068 };
  };
  const result = nativeBuild(f);
  assert.equal(checks.length, 2); assert.equal(checks[0].inventoryGzipBase64, "synthetic-reference");
  assert.equal(f.calls[0].at(-1), entry);
  assert.equal(result.cachedManagerReverification, "PASS");
  assert.equal(result.packageManagerSource, "VERIFIED_HOME_COREPACK_CACHE");
  f.calls.length = 0;
  f.verifyManager = () => { throw Error("CACHED_PNPM_FILE_MISMATCH"); };
  assert.throws(() => nativeBuild(f), /CACHED_PNPM_FILE_MISMATCH/);
  assert.equal(f.calls.length, 0);
  assert.throws(() => build(f.manifest, { stageFirst: true }), /already-staged/);
  const { command } = build(f.manifest);
  assert.ok(command.includes("building.exports.nativeBuild("));
  assert.ok(!command.includes("building.exports.stageAndBuild("));
  assert.ok(render(f.manifest).includes("Do not rerun source staging"));
});
