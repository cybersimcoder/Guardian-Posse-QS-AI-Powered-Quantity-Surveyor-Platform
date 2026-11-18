import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { assembleNativeBundle, main } from "../assemble-native-bundle.mjs";
import { dependencyFileMap } from "../materialize-production-dependencies.mjs";
import { inventoryResources, buildNativeApp } from "../build-native-app.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const git = (root, ...args) => execFileSync("git", ["-C", root, ...args],
  { stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
const identity = { name: git(repo, "log", "-1", "--format=%cn"), email: git(repo, "log", "-1", "--format=%ce") };
const OWNER = "scripts/offline/mac-owner-access.mjs";
const PROTOCOL = "artifacts/api-server/src/lib/macOwnerProtocol.cjs";

function fixture(t) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-bundle-assembly-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "source"), compiled = path.join(root, "compiled");
  const runtime = path.join(root, "runtime"), packages = path.join(root, "packages");
  const output = path.join(root, "new-output"), mapPath = path.join(root, "map.json");
  function put(base, name, bytes, mode = 0o644) {
    const file = path.join(base, name);
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o755 });
    fs.writeFileSync(file, bytes, { mode }); fs.chmodSync(file, mode);
    return file;
  }
  for (const name of [OWNER, PROTOCOL, "scripts/offline/core-release/native-app/GuardianPosseHub.swift"])
    put(source, name, fs.readFileSync(path.join(repo, name)));
  for (const name of ["pnpm-lock.yaml", "pnpm-workspace.yaml", "artifacts/api-server/build.ts",
    "artifacts/api-server/scripts/runtime-import-contract.mjs", "scripts/offline/build-isolated-mac-hub.cjs",
    "scripts/offline/mac-isolated-build-source.cjs",
    "scripts/offline/core-release/materialize-production-dependencies.mjs",
    "scripts/offline/core-release/production-dependency-inputs.mjs"])
    put(source, name, "throw Error('source must not execute');\n");
  put(source, "package.json", '{"packageManager":"pnpm@10.26.1","engines":{"node":">=22.23.4 <23"}}');
  put(source, "artifacts/api-server/package.json", '{"name":"@fixture/api","dependencies":{"alpha":"1"}}');
  put(source, "lib/nucleus-sdk/package.json", '{"name":"@fixture/sdk","type":"module"}');
  for (const name of ["toy", "second"]) {
    put(source, `artifacts/${name}/package.json`,
      JSON.stringify({ name: `@fixture/${name}`, scripts: { build: "touch MUST_NOT_EXIST" } }));
    put(source, `artifacts/${name}/vite.config.ts`, "throw Error('config must not execute');");
    put(compiled, `artifacts/${name}/dist/public/index.html`, "synthetic frontend");
    put(compiled, `artifacts/${name}/dist/public/assets/data.txt`, "asset");
  }
  for (const name of ["artifacts/api-server/dist/index.mjs",
    "artifacts/api-server/dist/chunk-fixture.mjs", "artifacts/api-server/dist/workers/test.mjs",
    "lib/nucleus-sdk/dist/index.js", "lib/nucleus-sdk/dist/nested/data.json"])
    put(compiled, name, "throw Error('payload must not execute');");
  const node = Buffer.alloc(32);
  node.writeUInt32LE(0xfeedfacf, 0); node.writeUInt32LE(0x0100000c, 4); node.writeUInt32LE(2, 12);
  put(runtime, "bin/node", node, 0o755);
  put(runtime, "lib/data.txt", "synthetic runtime library");
  git(source, "init", "-q");
  function commit() {
    git(source, "add", ".");
    git(source, "-c", `user.name=${identity.name}`, "-c", `user.email=${identity.email}`,
      "commit", "-qm", "Synthetic assembly fixture");
    return git(source, "rev-parse", "HEAD");
  }
  const options = { mode: "assemble", source, compiled, runtime, map: mapPath,
    expectedSource: commit(), output };
  const map = { schema: "gp.native-hub-dependency-file-map.v1", sourceCommit: options.expectedSource, files: [] };
  function mapped(name, data, destination = `hub/node_modules/alpha/${name}`) {
    const input = put(packages, name, data);
    const bytes = fs.readFileSync(input);
    const row = { input, path: destination, size: bytes.length, sha256: hash(bytes), mode: 0o644 };
    map.files.push(row); return row;
  }
  mapped("package.json", '{"name":"alpha","version":"1"}');
  mapped("index.js", "throw Error('dependency must not execute');");
  function save() {
    fs.writeFileSync(mapPath, JSON.stringify(map), { mode: 0o600 });
    options.mapSha256 = hash(fs.readFileSync(mapPath));
  }
  save();
  return { root, source, compiled, runtime, packages, output, options, map, put, mapped, save, commit };
}

test("assembly accepts the dependency producer file-map contract without granting closure or approval", t => {
  const f = fixture(t);
  const rows = f.map.files.map(row => {
    const relative = `alpha/${path.basename(row.input)}`;
    f.put(f.packages, relative, fs.readFileSync(row.input));
    return { path: relative, size: row.size, sha256: row.sha256, mode: row.mode };
  });
  const map = dependencyFileMap(f.packages, rows, f.options.expectedSource);
  fs.writeFileSync(f.options.map, JSON.stringify(map), { mode: 0o600 });
  const report = assembleNativeBundle({ ...f.options,
    mapSha256: hash(fs.readFileSync(f.options.map)) });
  assert.equal(report.status, "BUNDLE_ASSEMBLED_FOR_REVIEW_NOT_APPROVED");
  assert.ok(report.files.some(row =>
    row.path === "hub/artifacts/api-server/node_modules/alpha/package.json"));
  assert.equal(report.inputApproval, "NOT_GRANTED");
});

test("assembly gathers complete outputs, runtime and explicit dependencies without execution or approval", t => {
  const f = fixture(t);
  const report = assembleNativeBundle(f.options);
  assert.equal(report.status, "BUNDLE_ASSEMBLED_FOR_REVIEW_NOT_APPROVED");
  const files = inventoryResources(path.join(f.output, "resources")).files;
  assert.deepEqual(files, report.files);
  for (const name of ["hub/artifacts/api-server/dist/chunk-fixture.mjs",
    "hub/artifacts/api-server/dist/workers/test.mjs", "hub/lib/nucleus-sdk/dist/nested/data.json",
    "hub/artifacts/toy/dist/public/assets/data.txt", "hub/artifacts/second/dist/public/index.html",
    "hub/node_modules/alpha/index.js", "runtime/lib/data.txt", `hub/${OWNER}`, `hub/${PROTOCOL}`])
    assert.ok(files.some(file => file.path === name), name);
  assert.equal(fs.statSync(f.output).mode & 0o777, 0o700);
  assert.equal(fs.existsSync(path.join(f.source, "MUST_NOT_EXIST")), false);
  for (const key of ["buildPerformed", "payloadExecuted", "signingPerformed", "servicesChanged",
    "installed", "published", "releaseReady"]) assert.equal(report[key], false);
  assert.equal(report.inputApproval, "NOT_GRANTED");
  assert.equal(report.compiledArtifactSourceBinding, "NOT_INDEPENDENTLY_ESTABLISHED");
  assert.deepEqual(report.diagnostics.packageCoverage.declaredPackagesNotMaterialized, []);
  assert.equal(report.dependencyClosure, "EXPLICIT_FILE_MAPPING_NOT_QUALIFIED");
  const review = path.join(f.output, "resource-review-proposal.json");
  assert.throws(() => buildNativeApp({ mode: "plan", source: f.source,
    expectedSource: f.options.expectedSource, input: path.join(f.output, "resources"),
    review, reviewSha256: hash(fs.readFileSync(review)) }), /INVALID_RESOURCE_REVIEW/);
});

test("plan is read-only and does not need or create an output", t => {
  const f = fixture(t), before = fs.readdirSync(f.root);
  const { output, ...options } = f.options;
  const report = assembleNativeBundle({ ...options, mode: "plan" });
  assert.equal(report.status, "ASSEMBLY_PLAN_ONLY_NOT_COPIED");
  assert.deepEqual(fs.readdirSync(f.root), before);
  assert.equal(fs.existsSync(output), false);
  assert.throws(() => assembleNativeBundle({ ...f.options, mode: "plan" }), /PLAN_CANNOT_WRITE/);
});

test("explicit nested dependency mappings preserve competing package locations", t => {
  const f = fixture(t);
  f.mapped("nested-package.json", '{"name":"alpha","version":"2"}',
    "hub/artifacts/api-server/node_modules/alpha/package.json");
  f.mapped("nested-code.js", "synthetic version two",
    "hub/artifacts/api-server/node_modules/alpha/index.js"); f.save();
  const result = assembleNativeBundle(f.options);
  assert.ok(result.files.some(file => file.path === "hub/node_modules/alpha/package.json"));
  assert.ok(result.files.some(file => file.path === "hub/artifacts/api-server/node_modules/alpha/package.json"));
  const hub = path.join(f.output, "resources/hub");
  assert.equal(createRequire(path.join(hub, "artifacts/api-server/dist/index.mjs")).resolve("alpha"),
    path.join(hub, "artifacts/api-server/node_modules/alpha/index.js"));
  assert.equal(createRequire(path.join(hub, "lib/nucleus-sdk/dist/index.js")).resolve("alpha"),
    path.join(hub, "node_modules/alpha/index.js"));
});

test("missing or mismatched map hash, source and exact input bytes are refused before output", t => {
  const f = fixture(t);
  for (const options of [{ mapSha256: undefined }, { mapSha256: "0".repeat(64) }])
    assert.throws(() => assembleNativeBundle({ ...f.options, ...options }), /MAP_HASH/);
  f.map.sourceCommit = "0".repeat(40); f.save();
  assert.throws(() => assembleNativeBundle(f.options), /INVALID_DEPENDENCY_FILE_MAP/);
  f.map.sourceCommit = f.options.expectedSource; f.map.files[0].sha256 = "0".repeat(64); f.save();
  assert.throws(() => assembleNativeBundle(f.options), /MAPPED_FILE_MISMATCH/);
  assert.equal(fs.existsSync(f.output), false);
});

test("no symlinks are flattened in compiled, runtime, mapped files or parents", t => {
  const f = fixture(t);
  const link = path.join(f.compiled, "artifacts/api-server/dist/link");
  fs.symlinkSync(f.map.files[0].input, link);
  assert.throws(() => assembleNativeBundle(f.options), /ASSEMBLY_LINK_REFUSED/);
  fs.unlinkSync(link);
  const original = f.map.files[0].input;
  const alias = path.join(f.root, "alias"); fs.symlinkSync(f.packages, alias);
  f.map.files[0].input = path.join(alias, "package.json"); f.save();
  assert.throws(() => assembleNativeBundle(f.options), /CANONICAL_FILE_REQUIRED/);
  f.map.files[0].input = original; f.save();
  const node = path.join(f.runtime, "bin/node");
  fs.unlinkSync(node); fs.symlinkSync(original, node);
  assert.throws(() => assembleNativeBundle(f.options), /ASSEMBLY_LINK_REFUSED/);
  assert.equal(fs.existsSync(f.output), false);
});

test("private, escaping, duplicate and case-colliding map destinations are refused", t => {
  const f = fixture(t), original = f.map.files[0].path;
  for (const target of ["hub/node_modules/alpha/../../escape", "hub/node_modules/alpha/.env",
    "hub/node_modules/alpha/private.key", "hub/node_modules/alpha/../x", "/absolute",
    "hub/node_modules/alpha/index.js", "hub/node_modules/ALPHA/package.json"]) {
    f.map.files[0].path = target; f.save();
    assert.throws(() => assembleNativeBundle(f.options),
      /INVALID_DELIVERY_PATH|PRIVATE_RESOURCE_REFUSED|INVALID_MAPPED_FILE|DELIVERY_COLLISION/);
    assert.equal(fs.existsSync(f.output), false);
  }
  f.map.files[0].path = original;
});

test("private input names cannot be relabeled through a map", t => {
  const f = fixture(t);
  f.mapped("private.key", "not actually a secret", "hub/node_modules/alpha/innocent.txt"); f.save();
  assert.throws(() => assembleNativeBundle(f.options), /PRIVATE_RESOURCE_REFUSED/);
  assert.equal(fs.existsSync(f.output), false);
});

test("occupied, overlapping and linked output paths are preserved", t => {
  const f = fixture(t);
  fs.mkdirSync(f.output); fs.writeFileSync(path.join(f.output, "keep"), "preserve");
  assert.throws(() => assembleNativeBundle(f.options), /EEXIST/);
  assert.equal(fs.readFileSync(path.join(f.output, "keep"), "utf8"), "preserve");
  for (const output of [f.root, path.join(f.source, "new"), path.join(f.compiled, "new"),
    path.join(f.runtime, "new"), path.join(f.packages, "new-parent/new")])
    assert.throws(() => assembleNativeBundle({ ...f.options, output }));
  fs.symlinkSync(f.root, path.join(f.root, "linked"));
  assert.throws(() => assembleNativeBundle({ ...f.options,
    output: path.join(f.root, "linked/new") }), /CANONICAL_DIRECTORY_REQUIRED/);
});

test("source changes, wrong Node architecture and incomplete builds stop before copying", t => {
  const f = fixture(t);
  assert.throws(() => assembleNativeBundle({ ...f.options, expectedSource: "0".repeat(40) }), /pin differs/);
  fs.appendFileSync(path.join(f.source, OWNER), "\nchanged");
  assert.throws(() => assembleNativeBundle(f.options), /source bytes differ from pinned Git/);
  git(f.source, "checkout", "--", OWNER);
  f.put(f.runtime, "bin/node", "not ARM64", 0o755);
  assert.throws(() => assembleNativeBundle(f.options), /ARM64_MAC_NODE_REQUIRED/);
  fs.rmSync(path.join(f.compiled, "artifacts/second/dist"), { recursive: true });
  assert.throws(() => assembleNativeBundle(f.options));
  assert.equal(fs.existsSync(f.output), false);
});

test("new compiled files during copying invalidate assembly and retain a stopped receipt", t => {
  const f = fixture(t), write = fs.writeFileSync;
  let changed = false;
  t.mock.method(fs, "writeFileSync", (file, ...args) => {
    const result = write(file, ...args);
    if (!changed && String(file).startsWith(`${f.output}/resources/`)) {
      changed = true; f.put(f.compiled, "artifacts/api-server/dist/new.mjs", "observed drift");
    }
    return result;
  });
  assert.throws(() => assembleNativeBundle(f.options), /ASSEMBLY_TREE_DRIFT/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(f.output, "bundle-assembly.json"))).status,
    "ASSEMBLY_STOPPED_PRESERVE_OUTPUT");
  assert.equal(fs.existsSync(path.join(f.output, "resource-review-proposal.json")), false);
});

test("mapped input mutation and write failure preserve failed stages without approval", t => {
  const f = fixture(t), write = fs.writeFileSync;
  let changed = false;
  t.mock.method(fs, "writeFileSync", (file, ...args) => {
    const result = write(file, ...args);
    if (!changed && String(file).startsWith(`${f.output}/resources/`)) {
      changed = true; write(f.map.files[0].input, "changed");
    }
    return result;
  });
  assert.throws(() => assembleNativeBundle(f.options), /ASSEMBLY_INPUT_DRIFT/);
  const report = JSON.parse(fs.readFileSync(path.join(f.output, "bundle-assembly.json")));
  assert.equal(report.releaseReady, false); assert.equal(report.inputApproval, "NOT_GRANTED");
});

test("disk write failure cannot produce a success or approval receipt", t => {
  const f = fixture(t), write = fs.writeFileSync;
  t.mock.method(fs, "writeFileSync", (file, ...args) => {
    if (String(file).startsWith(`${f.output}/resources/`)) throw Error("synthetic write failure");
    return write(file, ...args);
  });
  assert.throws(() => assembleNativeBundle(f.options), /synthetic write failure/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(f.output, "bundle-assembly.json"))).status,
    "ASSEMBLY_STOPPED_PRESERVE_OUTPUT");
});

test("unsupported execution, signing and approval options cannot be enabled", () => {
  assert.throws(() => main(["--plan", "--assemble"]), /DUPLICATE_MODE/);
  for (const flag of ["--build", "--sign", "--approve", "--install"])
    assert.throws(() => main(["--plan", flag, "sensitive"]), /INVALID_ARGUMENT/);
  const result = spawnSync(process.execPath, [path.join(repo,
    "scripts/offline/core-release/assemble-native-bundle.mjs"), "--sign", "SYNTHETIC_PRIVATE_VALUE"],
  { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.doesNotMatch(result.stdout + result.stderr, /SYNTHETIC_PRIVATE_VALUE/);
});
