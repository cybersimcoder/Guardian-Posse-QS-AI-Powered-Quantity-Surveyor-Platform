import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { prepareNativeResources, main } from "../prepare-native-resources.mjs";
import { buildNativeApp, inventoryResources } from "../build-native-app.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const git = (root, ...args) => execFileSync("git", ["-C", root, ...args],
  { stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
const identity = { name: git(repo, "log", "-1", "--format=%cn"), email: git(repo, "log", "-1", "--format=%ce") };
const OWNER = "scripts/offline/mac-owner-access.mjs";
const PROTOCOL = "artifacts/api-server/src/lib/macOwnerProtocol.cjs";
const SWIFT = "scripts/offline/core-release/native-app/GuardianPosseHub.swift";
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
function fixture(t) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "gp-resource-fixture-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "source"), input = path.join(root, "candidate");
  const put = (base, name, data, mode = 0o644) => {
    const full = path.join(base, name);
    fs.mkdirSync(path.dirname(full), { recursive: true, mode: 0o755 });
    fs.writeFileSync(full, data, { mode }); fs.chmodSync(full, mode);
  };
  for (const name of [OWNER, PROTOCOL, SWIFT]) put(source, name, fs.readFileSync(path.join(repo, name)));
  put(source, "artifacts/api-server/package.json", JSON.stringify({
    name: "synthetic-api", dependencies: { alpha: "1.0.0", "@fixture/beta": "1.0.0" },
  }));
  put(source, "artifacts/toy/package.json", '{"name":"synthetic-frontend","scripts":{"build":"not executed"}}');
  put(source, "artifacts/toy/vite.config.ts", "// Synthetic discovery fixture\n");
  git(source, "init", "-q"); git(source, "add", ".");
  git(source, "-c", `user.name=${identity.name}`, "-c", `user.email=${identity.email}`,
    "commit", "-qm", "Synthetic resource-source fixture");
  for (const name of [OWNER, PROTOCOL]) put(input, `hub/${name}`, fs.readFileSync(path.join(source, name)));
  for (const name of ["hub/artifacts/api-server/dist/index.mjs", "hub/lib/nucleus-sdk/dist/index.js",
    "hub/artifacts/toy/dist/public/index.html"])
    put(input, name, "throw Error('synthetic payload must never execute');\n");
  const node = Buffer.alloc(32);
  node.writeUInt32LE(0xfeedfacf, 0); node.writeUInt32LE(0x0100000c, 4); node.writeUInt32LE(2, 12);
  put(input, "runtime/bin/node", node, 0o755);
  const options = { mode: "plan", source, input, expectedSource: git(source, "rev-parse", "HEAD") };
  const pkg = (name, deps = {}, extra = {}, base = "hub/node_modules") =>
    put(input, `${base}/${name}/package.json`, JSON.stringify({ name, version: "1.0.0", dependencies: deps, ...extra }));
  return { root, source, input, options, put, pkg, output: path.join(root, "new-stage") };
}

test("plan reads a pinned candidate without writing or executing and does not approve closure", t => {
  const f = fixture(t), before = fs.readdirSync(f.root);
  const report = prepareNativeResources(f.options);
  assert.equal(report.status, "RESOURCE_PLAN_ONLY_NOT_STAGED");
  assert.deepEqual(report.checks.missingRequiredFiles, []);
  assert.deepEqual(report.checks.helperMismatches, []);
  assert.equal(report.checks.minimumEntryCheck, "PASSED_HEADER_AND_ENTRY_CHECKS_ONLY");
  assert.equal(report.checks.packageCoverage.declaredPackagesNotMaterialized.length, 2);
  assert.equal(report.dependencyClosure, "NOT_QUALIFIED");
  for (const key of ["releaseReady", "payloadExecuted", "signingPerformed", "servicesChanged", "installed", "published"])
    assert.equal(report[key], false);
  assert.deepEqual(fs.readdirSync(f.root), before);
});

test("fresh preparation copies exact data and emits an unapproved proposal incompatible with builder review", t => {
  const f = fixture(t), before = inventoryResources(f.input).files;
  const report = prepareNativeResources({ ...f.options, mode: "prepare", output: f.output });
  assert.equal(report.status, "RESOURCES_STAGED_FOR_REVIEW_NOT_APPROVED");
  assert.deepEqual(inventoryResources(path.join(f.output, "resources")).files, before);
  assert.deepEqual(inventoryResources(f.input).files, before);
  assert.equal(fs.statSync(f.output).mode & 0o777, 0o700);
  const review = path.join(f.output, "resource-review-proposal.json"), bytes = fs.readFileSync(review);
  assert.equal(hash(bytes), report.proposalSha256);
  const proposal = JSON.parse(bytes);
  assert.equal(proposal.schema, "gp.native-hub-resource-review-proposal.v1");
  assert.equal(proposal.version, null); assert.deepEqual(proposal.macOSRequirements, []);
  assert.throws(() => buildNativeApp({ ...f.options, input: path.join(f.output, "resources"),
    review, reviewSha256: hash(bytes) }), /INVALID_RESOURCE_REVIEW/);
});

test("missing minimum entries, substituted helper and wrong Node are visible without declaring readiness", t => {
  const f = fixture(t);
  fs.unlinkSync(path.join(f.input, "hub/artifacts/api-server/dist/index.mjs"));
  // Keep the incomplete directory nonempty so its missing entry can be diagnosed.
  f.put(f.input, "hub/artifacts/api-server/dist/chunk-fixture.mjs", "not a main entry");
  f.put(f.input, `hub/${OWNER}`, "not the maintained helper");
  let report = prepareNativeResources(f.options);
  assert.deepEqual(report.checks.missingRequiredFiles, ["hub/artifacts/api-server/dist/index.mjs"]);
  assert.deepEqual(report.checks.helperMismatches, [OWNER]);
  assert.equal(report.releaseReady, false);
  f.put(f.input, "hub/artifacts/api-server/dist/index.mjs", "synthetic entry");
  f.put(f.input, "runtime/bin/node", "#!/bin/sh\nexit 0\n", 0o755);
  report = prepareNativeResources(f.options);
  assert.equal(report.checks.minimumEntryCheck, "FAILED_MINIMUM_ENTRY_OR_ARM64_NODE_CHECK");
});

test("manifest presence follows hoisted and nested dependencies while retaining optional gaps and cycles", t => {
  const f = fixture(t);
  f.pkg("alpha", { gamma: "1.0.0", alpha: "1.0.0" }, { optionalDependencies: { optional: "1.0.0" } });
  f.pkg("@fixture/beta", { absent: "1.0.0" }, {}, "hub/artifacts/api-server/node_modules");
  f.pkg("gamma", {}, {}, "hub/node_modules/alpha/node_modules");
  const coverage = prepareNativeResources(f.options).checks.packageCoverage;
  assert.ok(coverage.materializedPackageManifests.some(row =>
    row.manifest === "hub/node_modules/alpha/node_modules/gamma/package.json"));
  assert.ok(coverage.declaredPackagesNotMaterialized.some(row => row.name === "absent" && !row.optional));
  assert.ok(coverage.declaredPackagesNotMaterialized.some(row => row.name === "optional" && row.optional));
  assert.equal(coverage.declaredPackagesNotMaterialized.length, 2);
});

test("all manifest entries present still does not prove runtime dependency completeness", t => {
  const f = fixture(t); f.pkg("alpha"); f.pkg("@fixture/beta");
  const report = prepareNativeResources(f.options);
  assert.deepEqual(report.checks.packageCoverage.declaredPackagesNotMaterialized, []);
  assert.equal(report.dependencyClosure, "NOT_QUALIFIED");
  assert.equal(report.compiledArtifactSourceBinding, "NOT_ESTABLISHED");
  assert.equal(report.nativeCompatibility, "NOT_TESTED");
  assert.equal(report.inputApproval, "NOT_GRANTED");
});

test("unsafe or mismatched package declarations are refused without creating output", t => {
  const f = fixture(t);
  f.pkg("alpha", { "../escape": "1" });
  assert.throws(() => prepareNativeResources({ ...f.options, mode: "prepare", output: f.output }), /INVALID_DEPENDENCY_NAME/);
  assert.equal(fs.existsSync(f.output), false);
  f.put(f.input, "hub/node_modules/alpha/package.json", '{"name":"wrong","version":"1"}');
  assert.throws(() => prepareNativeResources(f.options), /PACKAGE_MANIFEST_IDENTITY/);
});

test("source pin drift and dirty source are refused before staging", t => {
  const f = fixture(t);
  assert.throws(() => prepareNativeResources({ ...f.options, expectedSource: "0".repeat(40) }), /pin differs/);
  fs.appendFileSync(path.join(f.source, OWNER), "\n// changed");
  assert.throws(() => prepareNativeResources(f.options), /source bytes differ from pinned Git/);
});

test("links and private installed identity paths are not flattened or copied", t => {
  const f = fixture(t);
  fs.symlinkSync(path.join(f.input, "runtime/bin/node"), path.join(f.input, "hub/link"));
  assert.throws(() => prepareNativeResources(f.options), /LINK_REFUSED/);
  fs.unlinkSync(path.join(f.input, "hub/link"));
  f.put(f.input, "hub/.nucleus/identity.json", '{"fixture":true}');
  assert.throws(() => prepareNativeResources(f.options), /PRIVATE_RESOURCE_REFUSED/);
});

test("writable files and linked candidate parents remain unsafe", t => {
  const f = fixture(t);
  fs.chmodSync(path.join(f.input, "runtime/bin/node"), 0o775);
  assert.throws(() => prepareNativeResources(f.options), /UNSAFE_INPUT_FILE/);
  fs.chmodSync(path.join(f.input, "runtime/bin/node"), 0o755);
  fs.symlinkSync(f.root, path.join(f.root, "alias"));
  assert.throws(() => prepareNativeResources({ ...f.options, input: path.join(f.root, "alias/candidate") }),
    /CANONICAL_DIRECTORY/);
});

test("occupied, linked and overlapping destinations are refused without overwriting anything", t => {
  const f = fixture(t);
  fs.mkdirSync(f.output); fs.writeFileSync(path.join(f.output, "keep"), "preserve");
  assert.throws(() => prepareNativeResources({ ...f.options, mode: "prepare", output: f.output }), /EEXIST/);
  assert.equal(fs.readFileSync(path.join(f.output, "keep"), "utf8"), "preserve");
  for (const output of [f.root, path.join(f.input, "new"), path.join(f.source, "new")])
    assert.throws(() => prepareNativeResources({ ...f.options, mode: "prepare", output }), /SEPARATE_RESOURCE_OUTPUT/);
  fs.symlinkSync(f.root, path.join(f.root, "linked"));
  assert.throws(() => prepareNativeResources({ ...f.options, mode: "prepare",
    output: path.join(f.root, "linked/new") }), /CANONICAL_OUTPUT_PARENT/);
});

test("CLI refuses write ambiguity and unsupported modes without echoing supplied data", () => {
  assert.throws(() => main(["--plan", "--prepare"]), /DUPLICATE_MODE/);
  assert.throws(() => main(["--approve", "fixture"]), /INVALID_ARGUMENT/);
  const result = spawnSync(process.execPath, [path.join(repo,
    "scripts/offline/core-release/prepare-native-resources.mjs"), "--sign", "SYNTHETIC_SENSITIVE_ARGUMENT"],
  { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.doesNotMatch(result.stdout + result.stderr, /SYNTHETIC_SENSITIVE_ARGUMENT/);
});

test("plan cannot be given an output destination", t => {
  const f = fixture(t);
  assert.throws(() => prepareNativeResources({ ...f.options, output: f.output }), /PLAN_CANNOT_WRITE/);
  assert.equal(fs.existsSync(f.output), false);
});

test("observed input drift stops preparation and preserves the new private stage", t => {
  const f = fixture(t), write = fs.writeFileSync;
  let changed = false;
  t.mock.method(fs, "writeFileSync", (file, ...args) => {
    const result = write(file, ...args);
    if (!changed && String(file).includes(`${f.output}/resources/`)) {
      changed = true;
      write(path.join(f.input, "hub/new-unreviewed-file.txt"), "synthetic observed drift");
    }
    return result;
  });
  assert.throws(() => prepareNativeResources({ ...f.options, mode: "prepare", output: f.output }),
    /RESOURCE_DRIFT/);
  const report = JSON.parse(fs.readFileSync(path.join(f.output, "resource-preparation.json")));
  assert.equal(report.status, "RESOURCE_PREPARATION_STOPPED_PRESERVE_OUTPUT");
  assert.equal(report.releaseReady, false);
  assert.equal(fs.existsSync(path.join(f.output, "resource-review-proposal.json")), false);
});

test("write failure retains a stopped receipt instead of deleting or declaring the stage ready", t => {
  const f = fixture(t), write = fs.writeFileSync;
  t.mock.method(fs, "writeFileSync", (file, ...args) => {
    if (String(file).includes(`${f.output}/resources/`)) throw Error("synthetic disk failure");
    return write(file, ...args);
  });
  assert.throws(() => prepareNativeResources({ ...f.options, mode: "prepare", output: f.output }),
    /synthetic disk failure/);
  const report = JSON.parse(fs.readFileSync(path.join(f.output, "resource-preparation.json")));
  assert.equal(report.status, "RESOURCE_PREPARATION_STOPPED_PRESERVE_OUTPUT");
  assert.equal(report.inputApproval, "NOT_GRANTED");
});
