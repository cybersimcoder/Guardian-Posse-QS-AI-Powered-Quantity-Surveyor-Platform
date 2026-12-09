import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { planNativeBundle, main } from "../plan-native-bundle.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const git = (root, ...args) => execFileSync("git", ["-C", root, ...args],
  { stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
const identity = { name: git(repo, "log", "-1", "--format=%cn"), email: git(repo, "log", "-1", "--format=%ce") };
const OWNER = "scripts/offline/mac-owner-access.mjs";
const PROTOCOL = "artifacts/api-server/src/lib/macOwnerProtocol.cjs";
function fixture(t) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-bundle-plan-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "source"), candidate = path.join(root, "candidate");
  function put(base, name, bytes, mode = 0o644) {
    const file = path.join(base, name);
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o755 });
    fs.writeFileSync(file, bytes, { mode }); fs.chmodSync(file, mode);
  }
  for (const name of [OWNER, PROTOCOL]) put(source, name, fs.readFileSync(path.join(repo, name)));
  for (const name of ["pnpm-lock.yaml", "pnpm-workspace.yaml", "artifacts/api-server/build.ts",
    "artifacts/api-server/scripts/runtime-import-contract.mjs", "scripts/offline/build-isolated-mac-hub.cjs",
    "scripts/offline/mac-isolated-build-source.cjs",
    "scripts/offline/core-release/materialize-production-dependencies.mjs",
    "scripts/offline/core-release/production-dependency-inputs.mjs"])
    put(source, name, "throw Error('synthetic source must never execute');\n");
  put(source, "package.json", JSON.stringify({ packageManager: "pnpm@10.26.1", engines: { node: ">=22.23.4 <23" } }));
  put(source, "artifacts/api-server/package.json", JSON.stringify({
    name: "@fixture/api", dependencies: { alpha: "1.0.0" }, optionalDependencies: { optional: "1.0.0" },
  }));
  put(source, "artifacts/toy/package.json", JSON.stringify({
    name: "@fixture/toy", scripts: { build: "touch MUST_NOT_EXIST" },
  }));
  put(source, "artifacts/toy/vite.config.ts", "throw Error('do not import config');\n");
  git(source, "init", "-q");
  function commit() {
    git(source, "add", ".");
    git(source, "-c", `user.name=${identity.name}`, "-c", `user.email=${identity.email}`,
      "commit", "-qm", "Synthetic bundle-plan fixture");
    return git(source, "rev-parse", "HEAD");
  }
  const options = { mode: "plan", source, expectedSource: commit() };
  function resources() {
    for (const name of [OWNER, PROTOCOL])
      put(candidate, `hub/${name}`, fs.readFileSync(path.join(source, name)));
    for (const name of ["hub/artifacts/api-server/dist/index.mjs",
      "hub/lib/nucleus-sdk/dist/index.js", "hub/artifacts/toy/dist/public/index.html"])
      put(candidate, name, "throw Error('payload must never execute');\n");
    const node = Buffer.alloc(32);
    node.writeUInt32LE(0xfeedfacf, 0); node.writeUInt32LE(0x0100000c, 4); node.writeUInt32LE(2, 12);
    put(candidate, "runtime/bin/node", node, 0o755);
  }
  return { root, source, candidate, options, put, commit, resources };
}

test("source-only planning enumerates pinned build inputs without producing a bundle", t => {
  const f = fixture(t), before = fs.readdirSync(f.root);
  const report = planNativeBundle(f.options);
  assert.equal(report.sourceCommit, f.options.expectedSource);
  assert.equal(report.status, "ASSEMBLY_PLAN_ONLY_NOT_EXECUTABLE_OR_APPROVED");
  assert.equal(report.resourceDiagnostics, null);
  assert.ok(report.blockers.includes("MATERIALIZED_RESOURCE_CANDIDATE_NOT_SUPPLIED"));
  assert.equal(report.steps[1].implementation, "scripts/offline/core-release/materialize-production-dependencies.mjs");
  assert.equal(report.steps[2].implementation, "scripts/offline/core-release/assemble-native-bundle.mjs");
  assert.ok(report.blockers.includes("TARGET_BUILD_RUNTIME_AND_DEPENDENCY_FILE_MAP_NOT_SUPPLIED"));
  assert.ok(report.buildInputHashes.every(row => /^[a-f0-9]{64}$/.test(row.sha256)));
  assert.deepEqual(fs.readdirSync(f.root), before);
  assert.equal(git(f.source, "status", "--porcelain"), "");
  assert.equal(fs.existsSync(path.join(f.source, "MUST_NOT_EXIST")), false);
  for (const key of ["buildPerformed", "payloadExecuted", "filesCopied", "signingPerformed",
    "servicesChanged", "installed", "published", "releaseReady"]) assert.equal(report[key], false);
});

test("every discovered frontend and complete API/SDK trees are planned", t => {
  const f = fixture(t);
  f.put(f.source, "artifacts/extra/package.json", '{"name":"@fixture/extra","scripts":{"build":"do not run"}}');
  f.put(f.source, "artifacts/extra/vite.config.ts", "synthetic");
  f.options.expectedSource = f.commit();
  const groups = planNativeBundle(f.options).deliveryGroups;
  assert.ok(groups.some(row => row.destination === "hub/artifacts/extra/dist/public"));
  assert.ok(groups.some(row => row.destination === "hub/artifacts/toy/dist/public"));
  assert.match(groups.find(row => row.destination === "hub/artifacts/api-server/dist").scope, /SPLIT_CHUNKS/);
  assert.ok(groups.some(row => row.destination === "hub/lib/nucleus-sdk/dist"));
});

test("dependency declarations remain advisory including optional overrides", t => {
  const f = fixture(t);
  f.put(f.source, "artifacts/api-server/package.json", JSON.stringify({
    name: "@fixture/api", dependencies: { alpha: "1", duplicate: "1" }, optionalDependencies: { duplicate: "2" },
  }));
  f.options.expectedSource = f.commit();
  const report = planNativeBundle(f.options);
  assert.equal(report.declaredDependencies.length, 2);
  assert.equal(report.declaredDependencies.find(row => row.name === "duplicate").optional, true);
  assert.equal(report.dependencyClosure, "NOT_QUALIFIED");
  assert.match(report.dependencyAssessment, /NOT_STATIC_OR_DYNAMIC/);
});

test("optional candidate diagnostics do not grant approval even with no manifest gaps", t => {
  const f = fixture(t); f.resources();
  for (const name of ["alpha", "optional"])
    f.put(f.candidate, `hub/node_modules/${name}/package.json`, JSON.stringify({ name, version: "1" }));
  const before = fs.readdirSync(f.root);
  const report = planNativeBundle({ ...f.options, input: f.candidate });
  assert.deepEqual(report.resourceDiagnostics.checks.packageCoverage.declaredPackagesNotMaterialized, []);
  assert.equal(report.inputApproval, "NOT_GRANTED");
  assert.equal(report.releaseReady, false);
  assert.ok(report.blockers.includes("TRANSITIVE_IMPORT_EXPORT_PEER_AND_DATA_CLOSURE_NOT_QUALIFIED"));
  assert.deepEqual(fs.readdirSync(f.root), before);
});

test("optional unsafe candidate links are refused and not flattened", t => {
  const f = fixture(t); f.resources();
  fs.symlinkSync(path.join(f.candidate, "runtime/bin/node"), path.join(f.candidate, "hub/link"));
  assert.throws(() => planNativeBundle({ ...f.options, input: f.candidate }), /RESOURCE_LINK_REFUSED/);
});

test("pin mismatch, dirty source and hidden index flags are refused", t => {
  const f = fixture(t);
  assert.throws(() => planNativeBundle({ ...f.options, expectedSource: "0".repeat(40) }), /pin differs/);
  git(f.source, "update-index", "--assume-unchanged", OWNER);
  assert.throws(() => planNativeBundle(f.options), /hidden index flags/);
  git(f.source, "update-index", "--no-assume-unchanged", OWNER);
  fs.appendFileSync(path.join(f.source, OWNER), "\nchanged");
  assert.throws(() => planNativeBundle(f.options), /source bytes differ from pinned Git/);
});

test("changed toolchain policy requires review instead of accepting an arbitrary version", t => {
  const f = fixture(t);
  f.put(f.source, "package.json", '{"packageManager":"pnpm@99.0.0","engines":{"node":"22.x"}}');
  f.options.expectedSource = f.commit();
  assert.throws(() => planNativeBundle(f.options), /REVIEW_CHANGED_TOOLCHAIN_POLICY/);
});

test("missing tracked build inputs are refused", t => {
  const f = fixture(t);
  fs.unlinkSync(path.join(f.source, "artifacts/api-server/build.ts"));
  f.options.expectedSource = f.commit();
  assert.throws(() => planNativeBundle(f.options), /PINNED_BUILD_INPUT_REQUIRED/);
});

test("malformed or unsafe dependency declarations are refused", t => {
  const f = fixture(t);
  for (const dependencies of [{ "../escape": "1" }, { valid: {} }, []]) {
    f.put(f.source, "artifacts/api-server/package.json", JSON.stringify({ name: "@fixture/api", dependencies }));
    f.options.expectedSource = f.commit();
    assert.throws(() => planNativeBundle(f.options), /INVALID_DEPENDENCY/);
  }
});

test("programmatic and CLI modes cannot enable writes or execution", t => {
  const f = fixture(t);
  for (const options of [{ mode: "build" }, { output: path.join(f.root, "new") }, { approve: true }])
    assert.throws(() => planNativeBundle({ ...f.options, ...options }), /PLAN_ONLY_ARGUMENTS/);
  assert.throws(() => main(["--plan", "--plan"]), /DUPLICATE_MODE/);
  for (const flag of ["--build", "--output", "--prepare", "--sign", "--approve"])
    assert.throws(() => main(["--plan", flag, "synthetic"]), /INVALID_ARGUMENT/);
  assert.equal(fs.existsSync(path.join(f.root, "new")), false);
});

test("CLI errors do not echo supplied argument values", () => {
  const result = spawnSync(process.execPath, [path.join(repo,
    "scripts/offline/core-release/plan-native-bundle.mjs"), "--sign", "SYNTHETIC_PRIVATE_VALUE"],
  { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.doesNotMatch(result.stdout + result.stderr, /SYNTHETIC_PRIVATE_VALUE/);
});
