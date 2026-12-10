"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { execFileSync } = require("node:child_process");
const { inspectSource, stageSource, products } = require("./mac-isolated-build-source.cjs");
const { build, childEnvironment, createBuildTemporaryDirectory, outputInventory, main } = require("./build-isolated-mac-hub.cjs");
function fixture(t, extra = {}) {
  const testParent = process.platform === "darwin" ? fs.realpathSync("/tmp") : os.tmpdir();
  const root = fs.mkdtempSync(path.join(testParent, "gp-isolated-build-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const home = path.join(root, "home"), source = path.join(root, "checkout");
  fs.mkdirSync(home); fs.mkdirSync(source);
  const files = { "pnpm-lock.yaml": "lockfileVersion: '9.0'\n", "package.json": "{}",
    "artifacts/api-server/package.json": JSON.stringify({ name: "@workspace/api-server" }),
    "lib/nucleus-sdk/package.json": JSON.stringify({ name: "@guardian-posse/nucleus-sdk",
      bin: { "nucleus-field": "dist/bin/nucleus-field.js" } }),
    "artifacts/guardian-qs/package.json": JSON.stringify({ name: "@workspace/guardian-qs", scripts: { build: "vite build" } }),
    "artifacts/guardian-qs/vite.config.ts": "// fixture\n",
    "artifacts/kojie-talent-scout/package.json": JSON.stringify({ name: "@workspace/kojie-talent-scout", scripts: { build: "vite build" } }),
    "artifacts/kojie-talent-scout/vite.config.ts": "// fixture\n",
    "artifacts/guardian-qs/public/product-catalog.json": "{}\n",
    ...extra };
  for (const [p, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(source, p)), { recursive: true });
    fs.writeFileSync(path.join(source, p), content);
  }
  const git = (...args) => execFileSync("git", ["-C", source, ...args],
    { stdio: ["ignore", "pipe", "pipe"], env: { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "Fixture", GIT_AUTHOR_EMAIL: "fixture@example.invalid",
      GIT_COMMITTER_NAME: "Fixture", GIT_COMMITTER_EMAIL: "fixture@example.invalid" } }).toString().trim();
  git("init", "-q"); git("add", "."); git("commit", "-qm", "Synthetic source");
  const pin = git("rev-parse", "HEAD");
  return { root, home, source, pin, git, snapshot: () => inspectSource(source, pin, home) };
}
function syntheticRunner(calls, failure, mutate) {
  return (_command, args, options) => {
    calls.push({ args, step: options.step, env: options.env, cwd: options.cwd });
    fs.writeFileSync(options.log, "Synthetic compiler result; not a native build\n");
    if (failure === options.step) throw Error("Synthetic compiler failure");
    function emit(p) {
      const target = path.join(options.cwd, p);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, "synthetic compiled bytes\n");
    }
    if (options.step === "pnpm-version") return "10.26.1\n";
    if (options.step === "nucleus-sdk-build") {
      emit("lib/nucleus-sdk/dist/index.js");
      emit("lib/nucleus-sdk/dist/bin/nucleus-field.js");
      fs.mkdirSync(path.join(options.cwd, "artifacts/api-server/node_modules/.bin"),
        { recursive: true, mode: 0o700 });
    }
    if (options.step === "api-server-build") emit("artifacts/api-server/dist/index.mjs");
    if (options.step === "guardian-qs-build") emit("artifacts/guardian-qs/dist/public/index.html");
    if (options.step === "kojie-talent-scout-build") emit("artifacts/kojie-talent-scout/dist/public/index.html");
    if (options.step === "governance-monitor-build") emit("isolated-governance-monitor/hub-governance-monitor.mjs");
    if (mutate) mutate(options);
    return "";
  };
}
test("excluded tracked history stays in the checkout but not either staged custody inventory", t => {
  const excluded = {
    ".agents/memory/private-history.md": "synthetic historical metadata\n",
    "retained/source/old.md": "synthetic retained copy\n",
    "testbed/nucleus-harness/out/history.jsonl": "synthetic historical record\n",
  };
  const f = fixture(t, excluded), snapshot = f.snapshot();
  const result = build({ snapshot, home: f.home, pnpm: process.execPath, run: syntheticRunner([]) });
  assert.equal(result.status, "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED");
  assert.equal(result.originalSourceReverification, "PASS");
  const before = JSON.parse(fs.readFileSync(path.join(result.stage, "source-inventory.json")));
  const after = JSON.parse(fs.readFileSync(path.join(result.stage, "postbuild-source-inventory.json")));
  for (const [name, bytes] of Object.entries(excluded)) {
    assert.ok(snapshot.rows.some(row => row.path === name));
    assert.equal(fs.existsSync(path.join(result.stage, "source", name)), false);
    assert.equal(before.some(row => row.path === name), false);
    assert.equal(after.some(row => row.path === name), false);
    assert.equal(fs.readFileSync(path.join(f.source, name), "utf8"), bytes);
  }
});

test("excluded original files still participate in complete checkout reverification", t => {
  const name = ".agents/memory/private-history.md";
  const f = fixture(t, { [name]: "synthetic original\n" }), snapshot = f.snapshot();
  assert.throws(() => build({ snapshot, home: f.home, pnpm: process.execPath,
    run: syntheticRunner([], undefined, options => {
      if (options.step === "governance-monitor-build")
        fs.writeFileSync(path.join(f.source, name), "synthetic unauthorized edit\n");
    }) }), /source bytes differ from pinned Git/);
});

test("current OSCAL metadata accepts only timestamp drift and preserves the pinned original", t => {
  const names = ["artifacts/guardianposse-grid/src/data/oscalExport.generated.json"];
  const originals = {
    [names[0]]: JSON.stringify({ generatedAt: "2026-10-01T21:01:24Z", familyCount: 14, bytes: 56688 }, null, 2) + "\n",
  };
  const f = fixture(t, originals), snapshot = f.snapshot();
  const result = build({ snapshot, home: f.home, pnpm: process.execPath,
    run: syntheticRunner([], undefined, options => {
    if (options.step !== "governance-monitor-build") return;
    for (const name of names) {
      fs.writeFileSync(path.join(options.cwd, name),
        originals[name].replace(/2026-10-01T21:01:2[45]Z/, "2026-10-06T21:56:34Z"));
    }
  }) });
  assert.equal(result.status, "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED");
  assert.equal(result.generatedSourceChanges.length, 1);
  for (const r of result.generatedSourceChanges) {
    assert.equal(r.validation, "TIMESTAMP_ONLY_EXACT_PINNED_PREIMAGE");
    assert.equal(r.beforeSha256, snapshot.rows.find(row => row.path === r.path).sha256);
    assert.notEqual(r.beforeSha256, r.afterSha256);
    assert.equal(fs.readFileSync(path.join(f.source, r.path), "utf8"), originals[r.path]);
  }
  assert.match(result.postbuildSourceInventorySha256, /^[a-f0-9]{64}$/);
  assert.match(result.artifactInventorySha256, /^[a-f0-9]{64}$/);
  assert.equal(result.productionReady, false);
});
test("generated stable-field edits and lookalike generated filenames still stop the builder", t => {
  for (const name of ["artifacts/guardianposse-grid/src/data/oscalExport.generated.json",
    "artifacts/guardianposse-grid/src/data/whitepaperSource.generated.json",
    "artifacts/guardianposse-grid/src/data/other.generated.json"]) {
    const before = JSON.stringify({ generatedAt: "2026-10-01T21:01:24Z", sourceHash: "a".repeat(64) }, null, 2) + "\n";
    const f = fixture(t, { [name]: before });
    let caught;
    try {
      build({ snapshot: f.snapshot(), home: f.home, pnpm: process.execPath,
        run: syntheticRunner([], undefined, options => {
        if (options.step === "governance-monitor-build")
          fs.writeFileSync(path.join(options.cwd, name), before.replace("a".repeat(64), "b".repeat(64)));
      }) });
    } catch (e) { caught = e; }
    assert.match(caught.message, /unexpected staged source mutation/);
    const receipt = JSON.parse(fs.readFileSync(path.join(caught.stage, "build-receipt.json")));
    assert.equal(receipt.status, "NATIVE_BUILD_FAILED"); assert.equal(receipt.productionReady, false);
    assert.equal(receipt.artifactInventorySha256, undefined);
    assert.equal(fs.readFileSync(path.join(f.source, name), "utf8"), before);
  }
});
test("exact pin, clean source and Mac case collisions are enforced", t => {
  const f = fixture(t);
  assert.throws(() => inspectSource(f.source, "0".repeat(40), f.home), /pin differs/);
  fs.writeFileSync(path.join(f.source, "untracked"), "x");
  assert.throws(f.snapshot, /not clean/);
  fs.unlinkSync(path.join(f.source, "untracked"));
  // Materialize identical bytes so the fixture is also clean on case-insensitive
  // APFS. Add both names explicitly to Git's index rather than assuming the
  // filesystem can create two distinct files.
  fs.writeFileSync(path.join(f.source, "Case"), "a");
  fs.writeFileSync(path.join(f.source, "case"), "a");
  f.git("-c", "core.ignorecase=false", "add", "--", "Case");
  const blob = f.git("rev-parse", ":Case");
  f.git("update-index", "--add", "--cacheinfo", "100644", blob, "case");
  f.git("commit", "-qm", "Synthetic collision");
  const names = f.git("ls-tree", "--name-only", "HEAD").split("\n");
  assert.ok(names.includes("Case") && names.includes("case"));
  assert.throws(() => inspectSource(f.source, f.git("rev-parse", "HEAD"), f.home), /collision/);
});
test("hidden index flags and working Hub destinations are refused", t => {
  const f = fixture(t);
  f.git("update-index", "--assume-unchanged", "package.json");
  assert.throws(f.snapshot, /hidden index/);
  const live = path.join(f.home, "GuardianPosseHub"); fs.mkdirSync(live);
  assert.throws(() => inspectSource(live, f.pin, f.home), /working Hub/);
});
test("read-only source inspection preserves index bytes and does not invoke configured filters", t => {
  const f = fixture(t);
  const marker = path.join(f.root, "filter-must-not-run");
  f.git("config", "filter.probe.clean", `touch '${marker}'; cat`);
  fs.writeFileSync(path.join(f.source, ".git/info/attributes"), "package.json filter=probe\n");
  const index = path.join(f.source, ".git/index");
  const before = fs.readFileSync(index), metadata = fs.statSync(index);
  assert.equal(f.snapshot().pin, f.pin);
  assert.deepEqual(fs.readFileSync(index), before);
  assert.equal(fs.statSync(index).mtimeMs, metadata.mtimeMs);
  assert.equal(fs.existsSync(marker), false);
});
test("staged and unstaged source changes are refused without git status", t => {
  const f = fixture(t);
  fs.appendFileSync(path.join(f.source, "package.json"), "\n");
  assert.throws(f.snapshot, /differ/);
  f.git("add", "package.json");
  assert.throws(f.snapshot, /not clean/);
});
test("source drift during copying retains a private failed stage and never installs", t => {
  const f = fixture(t), snapshot = f.snapshot();
  fs.writeFileSync(path.join(f.source, "package.json"), '{"drift":true}');
  let caught;
  try { stageSource(snapshot, f.home); } catch (e) { caught = e; }
  assert.match(caught.message, /source bytes differ/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(caught.stage, "staging-failed.json"))).status,
    "SOURCE_STAGING_FAILED");
  assert.equal(fs.existsSync(path.join(caught.stage, "pnpm-store")), false);
});
for (const filename of [".env.offline", "private.pem", ".ssh/id_ed25519", "cache.tsbuildinfo"]) {
  test("refuses tracked state/key/cache input: " + filename, t => {
    const f = fixture(t, { [filename]: "synthetic forbidden bytes\n" });
    assert.throws(f.snapshot, /tracked credential/);
  });
}
test("ignored runtime state is not read or copied, templates remain available", t => {
  const f = fixture(t, { ".gitignore": ".env.offline\n", ".env.example": "EXAMPLE=true\n" });
  fs.writeFileSync(path.join(f.source, ".env.offline"), "synthetic private state");
  const result = stageSource(f.snapshot(), f.home);
  assert.equal(fs.existsSync(path.join(result.source, ".env.offline")), false);
  assert.equal(fs.existsSync(path.join(result.source, ".env.example")), true);
  assert.equal(fs.statSync(result.stage).mode & 0o777, 0o700);
  assert.equal(fs.statSync(path.join(result.stage, "source-inventory.json")).mode & 0o777, 0o600);
});
test("credential-bearing npm config and arbitrary links are rejected", t => {
  const f = fixture(t, { ".npmrc": "//registry.example.invalid/:_authToken=synthetic\n" });
  assert.throws(f.snapshot, /credential-bearing npm/);
  fs.unlinkSync(path.join(f.source, ".npmrc"));
  fs.symlinkSync("/tmp", path.join(f.source, "escape"));
  f.git("add", "."); f.git("commit", "-qm", "Synthetic link");
  assert.throws(() => inspectSource(f.source, f.git("rev-parse", "HEAD"), f.home), /unapproved source link/);
});
test("the one approved internal public alias is copied without escaping stage", t => {
  const f = fixture(t, { "artifacts/kojie-tools/public/fixture.txt": "fixture",
    "artifacts/kojie-tools/package.json": JSON.stringify({ name: "@workspace/kojie-tools", scripts: { build: "vite build" } }),
    "artifacts/kojie-tools/vite.config.ts": "// fixture" });
  fs.symlinkSync("../../kojie-tools/public", path.join(f.source, "artifacts/guardian-qs/public/kojie-tools"));
  f.git("add", "."); f.git("commit", "-qm", "Synthetic approved alias");
  const result = stageSource(inspectSource(f.source, f.git("rev-parse", "HEAD"), f.home), f.home);
  assert.ok(fs.realpathSync(path.join(result.source, "artifacts/guardian-qs/public/kojie-tools")).startsWith(result.source + "/"));
});
test("child environment has private HOME/cache, no credentials, and no inherited app configuration", () => {
  const e = childEnvironment("/synthetic/stage", { PATH: "/bin", HOME: "/live/home",
    DATABASE_URL: "synthetic", SSH_AUTH_SOCK: "synthetic", ADMIN_KEY: "synthetic",
    VITE_CLERK_PUBLISHABLE_KEY: "synthetic", NODE_OPTIONS: "synthetic", BASE_PATH: "/wrong/",
    COREPACK_HOME: "/explicit/tool/cache" });
  for (const k of ["DATABASE_URL", "SSH_AUTH_SOCK", "ADMIN_KEY", "NODE_OPTIONS"])
    assert.equal(k in e, false);
  assert.equal(e.VITE_CLERK_PUBLISHABLE_KEY, "");
  assert.equal(e.VITE_GP_AUTH_MODE, "local");
  assert.equal(e.VITE_GP_LOCAL_OPERATOR_ACCESS, "loopback");
  assert.equal(e.HOME, "/synthetic/stage/build-home");
  assert.equal(e.LC_ALL, "C"); assert.equal(e.LANG, "C");
  assert.equal(e.COREPACK_HOME, "/explicit/tool/cache"); assert.equal(e.COREPACK_ENABLE_NETWORK, "0");
});
test("full synthetic run compiles every discovered product with canonical base paths; never READY", t => {
  const f = fixture(t), calls = [], r = build({ snapshot: f.snapshot(), home: f.home,
    pnpm: process.execPath, run: syntheticRunner(calls) });
  assert.equal(r.status, "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED");
  assert.equal(r.frontendCount, 2); assert.equal(r.targets.length, 5);
  assert.equal(r.productionReady, false); assert.equal(r.applicationStart, "NOT_RUN");
  assert.equal(r.originalSourceReverification, "PASS");
  assert.ok(calls.find(c => c.step === "frozen-dependency-install").args.includes("--ignore-scripts"));
  assert.ok(calls.find(c => c.step === "frozen-dependency-install").args.includes("--frozen-lockfile"));
  for (const flag of ["--network-concurrency=4", "--fetch-retries=3", "--fetch-timeout=180000"])
    assert.ok(calls.find(c => c.step === "frozen-dependency-install").args.includes(flag));
  assert.equal(r.nucleusCliLauncher.status, "STAGED_LAUNCHER_CREATED_NOT_EXECUTED");
  assert.equal(r.nucleusCliLauncher.cliExecution, "NOT_RUN");
  const inventory = JSON.parse(fs.readFileSync(path.join(r.stage, "build-artifact-inventory.json")));
  assert.ok(inventory.some(a => a.path === "artifacts/api-server/node_modules/.bin/nucleus-field"));
  assert.equal(calls.find(c => c.step === "kojie-talent-scout-build").env.BASE_PATH, "/talent-scout/");
  assert.ok(calls.every(c => c.cwd === path.join(r.stage, "source")));
  assert.ok(calls.every(c => c.env.PATH.startsWith(path.join(r.stage, "build-tools") + path.delimiter)));
  assert.equal(path.dirname(r.buildTemporaryDirectory), fs.realpathSync(f.home));
  assert.equal(fs.statSync(r.buildTemporaryDirectory).mode & 0o777, 0o700);
  assert.equal(r.temporaryDirectoryPolicy, "PRIVATE_SHORT_SIBLING_RETAINED");
  assert.ok(calls.every(c => c.env.TMPDIR === r.buildTemporaryDirectory));
  assert.ok(Buffer.byteLength(path.join(r.buildTemporaryDirectory, "tsx-4294967295/2147483647.pipe")) < 104);
  assert.ok(fs.readFileSync(path.join(r.stage, "build-tools/pnpm"), "utf8").includes(process.execPath));
  assert.equal(fs.statSync(path.join(r.stage, "build-tools/pnpm")).mode & 0o777, 0o700);
  assert.equal(f.git("status", "--porcelain"), "");
  assert.ok(fs.existsSync(path.join(r.stage, "build-artifact-inventory.json")));
});
test("real tsx runs with a short private TMPDIR despite a long stage path", t => {
  const f = fixture(t), temporary = createBuildTemporaryDirectory(f.home);
  const stage = path.join(f.home, "GuardianPosseHub-isolated-build." + "x".repeat(50));
  assert.ok(Buffer.byteLength(path.join(stage, "build-tmp/tsx-501/31950.pipe")) >= 104);
  const probe = path.join(f.root, "socket-probe.ts");
  fs.writeFileSync(probe, 'const value: string = "TSX_SHORT_TMP_OK"; console.log(value);\n');
  const env = { ...childEnvironment(stage), TMPDIR: temporary };
  const output = execFileSync(process.execPath, [require.resolve("tsx/cli"), "--no-cache", probe], {
    cwd: f.root, env, encoding: "utf8", timeout: 30000,
    stdio: ["ignore", "pipe", "pipe"],
  });
  assert.equal(output.trim(), "TSX_SHORT_TMP_OK");
});
test("temporary allocation refuses long UTF-8 parents without creating a sibling", t => {
  const f = fixture(t), home = path.join(f.home, "é".repeat(35));
  fs.mkdirSync(home, { mode: 0o700 });
  assert.throws(() => createBuildTemporaryDirectory(home), /too long/);
  assert.deepEqual(fs.readdirSync(home), []);
});
test("temporary allocation rejects linked and group-writable parents", t => {
  const f = fixture(t), alias = path.join(f.root, "linked-home");
  fs.symlinkSync(f.home, alias);
  assert.throws(() => createBuildTemporaryDirectory(alias), /invalid operator directory/);
  fs.chmodSync(f.home, 0o770);
  assert.throws(() => createBuildTemporaryDirectory(f.home), /writable build temporary parent/);
  assert.deepEqual(fs.readdirSync(f.home), []);
});
test("a temporary-path refusal retains a failure receipt before any package execution", t => {
  const f = fixture(t), home = path.join(f.home, "long-parent-".repeat(8)), calls = [];
  fs.mkdirSync(home, { mode: 0o700 });
  let caught;
  try { build({ snapshot: f.snapshot(), home, pnpm: process.execPath, run: syntheticRunner(calls) }); }
  catch (error) { caught = error; }
  assert.match(caught.message, /too long/);
  assert.equal(calls.length, 0);
  const receipt = JSON.parse(fs.readFileSync(path.join(caught.stage, "build-receipt.json")));
  assert.equal(receipt.status, "NATIVE_BUILD_FAILED");
  assert.equal(receipt.dependenciesInstalled, undefined);
  assert.equal(receipt.productionReady, false);
  assert.equal(f.git("status", "--porcelain"), "");
});
test("private short compiler temporary sibling is recorded, not inherited, and retained", t => {
  const f = fixture(t), calls = [];
  const r = build({ snapshot: f.snapshot(), home: f.home, pnpm: process.execPath, run: syntheticRunner(calls) });
  assert.equal(path.dirname(r.buildTemporaryDirectory), fs.realpathSync(f.home));
  assert.equal(fs.statSync(r.buildTemporaryDirectory).mode & 0o777, 0o700);
  assert.equal(r.temporaryDirectoryPolicy, "PRIVATE_SHORT_SIBLING_RETAINED");
  assert.ok(calls.every(c => c.env.TMPDIR === r.buildTemporaryDirectory));
  const socket = path.join(r.buildTemporaryDirectory, "tsx-4294967295/2147483647.pipe");
  assert.ok(Buffer.byteLength(socket, "utf8") < 104);
  const receipt = JSON.parse(fs.readFileSync(path.join(r.stage, "build-receipt.json")));
  assert.equal(receipt.buildTemporaryDirectory, r.buildTemporaryDirectory);
});
test("long UTF-8 and linked temporary parents refuse without allocating a sibling", t => {
  const f = fixture(t), long = path.join(f.home, "é".repeat(50));
  fs.mkdirSync(long, { mode: 0o700 });
  const before = fs.readdirSync(long);
  assert.throws(() => createBuildTemporaryDirectory(long), /too long/);
  assert.deepEqual(fs.readdirSync(long), before);
  const link = path.join(f.root, "linked-home"); fs.symlinkSync(f.home, link);
  assert.throws(() => createBuildTemporaryDirectory(link), /operator directory/);
  fs.chmodSync(f.home, 0o777);
  assert.throws(() => createBuildTemporaryDirectory(f.home), /writable/);
  fs.chmodSync(f.home, 0o700);
});
function fullFrontendFixture(t) {
  // Exercise retained multi-frontend source independently of today's delivery mode.
  const apps = ["guardian-qs", ...require("../jacob/module-ids.json")].map(dir => ({
    dir, name: `@workspace/${dir}`, basePath: dir === "guardian-qs" ? "/" :
      dir === "kojie-talent-scout" ? "/talent-scout/" : `/${dir}/`,
    output: `artifacts/${dir}/dist/public`,
  }));
  const extra = Object.fromEntries(apps.flatMap(app => [
    [`artifacts/${app.dir}/package.json`, JSON.stringify({ name: app.name, scripts: { build: "vite build" } })],
    [`artifacts/${app.dir}/vite.config.ts`, "// synthetic twelve-frontend fixture\n"],
  ]));
  return { ...fixture(t, extra), apps };
}
function fullFrontendRunner(apps, calls, failure) {
  return syntheticRunner(calls, failure, options => {
    const app = apps.find(row => options.step === `${row.dir}-build`);
    if (!app) return;
    const output = path.join(options.cwd, app.output, "index.html");
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, "<!doctype html><title>Synthetic fixture, not a Mac build</title>");
  });
}
test("all active frontend identities compile in a synthetic fresh stage", t => {
  const f = fullFrontendFixture(t), calls = [];
  const result = build({ snapshot: f.snapshot(), home: f.home, pnpm: process.execPath,
    run: fullFrontendRunner(f.apps, calls) });
  assert.equal(result.frontendCount, f.apps.length);
  assert.equal(result.targets.length, f.apps.length + 3);
  assert.equal(result.status, "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED");
  for (const app of f.apps) {
    const step = calls.filter(row => row.step === `${app.dir}-build`);
    assert.equal(step.length, 1, app.dir); assert.equal(step[0].env.BASE_PATH, app.basePath);
    assert.equal(result.targets.find(row => row.id === app.dir).status, "COMPILED_NOT_ACCEPTED");
  }
  assert.equal(result.productionReady, false); assert.equal(result.applicationStart, "NOT_RUN");
});
test("a failed required frontend cannot be reported as a completed full Hub build", t => {
  const f = fullFrontendFixture(t), calls = [];
  const result = build({ snapshot: f.snapshot(), home: f.home, pnpm: process.execPath,
    run: fullFrontendRunner(f.apps, calls, "forward-plan-engine-build") });
  assert.equal(result.status, "NATIVE_BUILD_FAILED");
  assert.equal(result.targets.find(row => row.id === "forward-plan-engine").status, "FAILED");
  assert.equal(result.productionReady, false); assert.equal(result.applicationStart, "NOT_RUN");
});
test("wrong pnpm stops before dependency installation and retains failure receipt", t => {
  const f = fixture(t), calls = [];
  assert.throws(() => build({ snapshot: f.snapshot(), home: f.home, pnpm: process.execPath,
    run: (...a) => { calls.push(a); return "9.0.0\n"; } }), /required pnpm/);
  assert.equal(calls.length, 1);
  const stage = fs.readdirSync(f.home).find(n => n.startsWith("GuardianPosseHub-isolated-build."));
  assert.equal(JSON.parse(fs.readFileSync(path.join(f.home, stage, "build-receipt.json"))).status, "NATIVE_BUILD_FAILED");
});
test("a failed product is reported, not skipped or hidden by later successful builds", t => {
  const f = fixture(t), calls = [], r = build({ snapshot: f.snapshot(), home: f.home, pnpm: process.execPath,
    run: syntheticRunner(calls, "guardian-qs-typecheck") });
  assert.equal(r.status, "NATIVE_BUILD_FAILED");
  assert.equal(r.targets.find(x => x.id === "guardian-qs").status, "FAILED");
  assert.equal(calls.some(c => c.step === "guardian-qs-build"), false);
  assert.equal(calls.some(c => c.step === "kojie-talent-scout-build"), true);
});
test("frozen lockfile and unexpected source mutations fail closed", t => {
  const f = fixture(t), calls = [];
  assert.throws(() => build({ snapshot: f.snapshot(), home: f.home, pnpm: process.execPath,
    run: syntheticRunner(calls, null, o => {
      if (o.step === "frozen-dependency-install") fs.appendFileSync(path.join(o.cwd, "pnpm-lock.yaml"), "changed");
    }) }), /lockfile changed/);
  assert.equal(calls.some(c => c.step === "shared-library-types"), false);
});
test("legitimate generated catalogue changes are inventoried; unapproved source changes stop", t => {
  const f = fixture(t);
  const r = build({ snapshot: f.snapshot(), home: f.home, pnpm: process.execPath,
    run: syntheticRunner([], null, o => {
      if (o.step === "guardian-qs-build")
        fs.writeFileSync(path.join(o.cwd, "artifacts/guardian-qs/public/product-catalog.json"), '{"generated":true}\n');
    }) });
  assert.equal(r.generatedSourceChanges.length, 1);
  assert.throws(() => build({ snapshot: f.snapshot(), home: f.home, pnpm: process.execPath,
    run: syntheticRunner([], null, o => {
      if (o.step === "governance-monitor-build") fs.writeFileSync(path.join(o.cwd, "package.json"), '{"mutated":true}');
    }) }), /unexpected staged source mutation/);
});
test("linked outputs and unsupported product builds are explicit blockers", t => {
  const f = fixture(t), output = path.join(f.root, "bad-output");
  fs.symlinkSync(f.source, output); assert.throws(() => outputInventory(f.source, output), /linked build output/);
  fs.unlinkSync(path.join(f.source, "artifacts/guardian-qs/vite.config.ts"));
  assert.throws(() => products(f.source), /unsupported product/);
});
test("CLI never implicitly builds and plan mode writes no stage or invokes pnpm", t => {
  const f = fixture(t);
  assert.throws(() => main(["--source", f.source]), /select --plan/);
  assert.throws(() => main(["--plan", "--build"]), /plan OR build/);
  assert.throws(() => main(["--plan", "--unknown"]), /invalid/);
  const before = fs.readdirSync(f.home);
  const old = process.env.HOME;
  try {
    process.env.HOME = f.home;
    const r = main(["--plan", "--source", f.source, "--expected-commit", f.pin]);
    assert.equal(r.status, "PLAN_ONLY"); assert.equal(r.writes, false);
    assert.deepEqual(fs.readdirSync(f.home), before);
    if (process.platform !== "darwin") {
      assert.throws(() => main(["--build", "--source", f.source, "--expected-commit", f.pin,
        "--pnpm", process.execPath]), /build on the Mac/);
      assert.deepEqual(fs.readdirSync(f.home), before);
    }
  } finally { process.env.HOME = old; }
});
