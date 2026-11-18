import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { reviewMacArm64Evidence } from "../mac-arm64-evidence-preflight.mjs";
import { macArm64DependencyPlan } from "../mac-arm64-dependency-plan.mjs";
import { hash, inventory } from "../production-dependency-inputs.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { inspectSource } = createRequire(import.meta.url)("../../mac-isolated-build-source.cjs");
const put = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, typeof value === "string" || Buffer.isBuffer(value) ? value :
    JSON.stringify(value) + "\n", { mode: 0o600 });
  return file;
};
const digest = file => hash(fs.readFileSync(file));
const value = file => JSON.parse(fs.readFileSync(file));
const git = (root, ...args) => execFileSync("git", ["-c", "core.hooksPath=/dev/null",
  "-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
function fixture(t, retained = false) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.homedir(), "gp-mac-readback-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "source"), build = path.join(root, "build");
  put(path.join(source, "package.json"), retained ? { private: true } :
    { private: true, packageManager: "pnpm@10.26.1", engines: { node: ">=22.23.4 <23" } });
  put(path.join(source, "pnpm-lock.yaml"), fs.readFileSync(path.resolve(HERE, "../../../../pnpm-lock.yaml")));
  put(path.join(source, "pnpm-workspace.yaml"), "packages:\n - artifacts/*\n - lib/*\n");
  put(path.join(source, "artifacts/api-server/package.json"), { name: "@workspace/api-server" });
  put(path.join(source, "artifacts/api-server/build.ts"), "throw Error('COMPILER_MUST_NOT_RUN');");
  put(path.join(source, "lib/no-importer/package.json"), { name: "@workspace/no-importer" });
  git(source, "init", "-q"); git(source, "add", ".");
  git(source, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "fixture");
  const pin = git(source, "rev-parse", "HEAD"), rows = inspectSource(source, pin, os.homedir()).rows;
  fs.cpSync(source, build, { recursive: true, filter: file => path.basename(file) !== ".git" });
  const records = path.join(root, "records"), receipt = path.join(records, "build-receipt.json");
  const sourceInventoryFile = put(path.join(records, "source-inventory.json"), rows);
  const post = put(path.join(records, "postbuild-source-inventory.json"),
    rows.map(({ path, mode, bytes, sha256 }) => ({ path, mode, bytes, sha256 })));
  const compiled = put(path.join(build, "artifacts/api-server/dist/index.mjs"),
    "throw Error('APPLICATION_MUST_NOT_RUN');");
  const artifacts = put(path.join(records, "build-artifact-inventory.json"), [
    { path: "artifacts/api-server/dist/index.mjs", bytes: fs.statSync(compiled).size, sha256: digest(compiled) },
  ]);
  const pnpmRoot = path.join(root, "pnpm");
  put(path.join(pnpmRoot, "package.json"), { name: "pnpm", version: "10.26.1" });
  const entry = put(path.join(pnpmRoot, "bin/pnpm.cjs"), "throw Error('MANAGER_MUST_NOT_RUN');");
  const pnpmReview = put(path.join(root, "pnpm-review.json"), {
    schema: "gp.pnpm-tool-review.v1", version: "10.26.1", entry: "bin/pnpm.cjs", files: inventory(pnpmRoot).files,
  });
  const nodePolicyFile = put(path.join(root, "node-policy.json"),
    fs.readFileSync(path.resolve(HERE, "../NODE_BUILD_EXECUTION_POLICY.json")));
  const nodeReceipt = put(path.join(root, "node-receipt.json"), {
    schema: "gp.mac-hub.private-build-node-qualification.v1",
    status: "PRIVATE_NODE_AND_STATIC_API_REVIEW_COMPLETED_CLOSURE_REQUIRED",
    phase: "FINISHED", receiptWritten: true, nodeExecuted: true, parserExecuted: true,
    syntheticFixturePassed: true, appleSignature: { strictVerificationPassed: true },
    executionPolicy: value(nodePolicyFile), privateRuntimeFolder: "~/GuardianPosse-Node-build-runtime.fixture",
  });
  put(receipt, { schema: "gp.mac-hub.isolated-build.v1", status: "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED",
    sourceCommit: pin, originalSourceReverification: "PASS", installHooks: "DISABLED",
    platform: "darwin", architecture: "arm64", productionReady: false, artifactCount: 1,
    node: retained ? "26.10.0" : "22.23.4", pnpm: "10.26.1", requiredPnpm: "10.26.1" });
  const workspaceManifestInventoryFile = put(path.join(root, "source-manifests.json"), rows
    .filter(row => row.path === "package.json" || row.path.endsWith("/package.json"))
    .map(({ path, sha256 }) => ({ path, sha256 })).sort((a, b) => a.path < b.path ? -1 : 1));
  const options = {
    planFile: path.join(root, "plan.json"), planSha256: "", planOptions: null,
    source, buildSource: build, buildRecords: records, sourceInventoryFile,
    workspaceManifestInventoryFile, nodePolicyFile, nodeReceipt, pnpmRoot, pnpmReview,
    compatibilityPolicy: path.join(root, "input-policy.json"),
  };
  function seal({ syncReceipt = true, policyPatch = {} } = {}) {
    if (syncReceipt) put(receipt, { ...value(receipt),
      sourceInventorySha256: digest(sourceInventoryFile), postbuildSourceInventorySha256: digest(post),
      artifactInventorySha256: digest(artifacts), pnpmEntrySha256: digest(entry) });
    const bindings = {
      sourceCommit: pin, buildSourceCommit: pin, sourceInventorySha256: digest(sourceInventoryFile),
      rootManifestSha256: digest(path.join(source, "package.json")),
      workspaceConfigurationSha256: digest(path.join(source, "pnpm-workspace.yaml")),
      workspaceManifestInventorySha256: digest(workspaceManifestInventoryFile),
      rootLockSha256: digest(path.join(source, "pnpm-lock.yaml")),
      buildReceiptSha256: digest(receipt), buildArtifactInventorySha256: digest(artifacts),
      postbuildSourceInventorySha256: digest(post), compatibilityPolicySha256: "",
      nodePolicySha256: digest(path.resolve(HERE, "../NODE_BUILD_EXECUTION_POLICY.json")),
      nodeReceiptSha256: digest(nodeReceipt), pnpmToolReviewSha256: digest(pnpmReview),
      pnpmEntrySha256: digest(entry),
    };
    const policy = {
      schema: retained ? "gp.retained-build-dependency-policy.v1" : "gp.source-only.mac-arm64-input-binding-policy.v1",
      sourceCommit: pin, sourceInventorySha256: bindings.sourceInventorySha256,
      buildReceiptSha256: bindings.buildReceiptSha256, buildNode: value(receipt).node,
      preparationNode: "22.23.5", pnpmVersion: "10.26.1", pnpmEntrySha256: bindings.pnpmEntrySha256,
      approval: "NOT_GRANTED", releaseReady: false,
      ...(retained ? { purpose: "PRODUCTION_DEPENDENCY_CANDIDATE_ONLY", nativeCompatibility: "NOT_QUALIFIED",
        sourceFiles: Object.fromEntries(["package.json", "artifacts/api-server/package.json",
          "artifacts/api-server/build.ts", "pnpm-lock.yaml", "pnpm-workspace.yaml"]
          .map(name => [name, digest(path.join(source, name))])) } : { executionAuthorized: false }),
      ...policyPatch,
    };
    put(options.compatibilityPolicy, policy); bindings.compatibilityPolicySha256 = digest(options.compatibilityPolicy);
    options.planOptions = { work: path.join(root, "never-created-work"),
      target: { platform: "darwin", architecture: "arm64" }, networkMode: "OFFLINE_NO_FALLBACK", bindings };
    put(options.planFile, macArm64DependencyPlan(options.planOptions));
    options.planSha256 = digest(options.planFile);
    return options;
  }
  seal();
  return { root, options, receipt, post, artifacts, compiled, entry, seal };
}

test("separate readback binds actual recorded inputs to exact plan bytes without approval", t => {
  const f = fixture(t), before = fs.readFileSync(f.options.planFile);
  const result = reviewMacArm64Evidence(f.options);
  assert.equal(result.status, "DECLARED_INPUTS_READ_BACK_NOT_EXECUTION_AUTHORIZED");
  assert.equal(result.planSha256, hash(before));
  assert.equal(result.sourcePackageManifests, 3, "include the manifest absent from lock importers");
  assert.equal(result.declaredInputReadbackVerified, true);
  for (const flag of ["independentAttestation", "sourceApprovalVerified", "nodeExecutableVerified",
    "nativeHostVerified", "unrecordedSourceFilesReviewed", "unrecordedBuildFilesReviewed", "outputFreshnessVerified",
    "executionAuthorized", "networkAuthorized", "packageManagerExecuted", "payloadExecuted",
    "nativeConsumerCompatible", "releaseReady"]) assert.equal(result[flag], false, flag);
  assert.equal(result.inputApproval, "NOT_GRANTED");
  assert.deepEqual(fs.readFileSync(f.options.planFile), before);
  assert.equal(fs.existsSync(f.options.planOptions.work), false);
  result.bindings.sourceCommit = "f".repeat(40);
  assert.notEqual(result.bindings.sourceCommit, f.options.planOptions.bindings.sourceCommit);
});

test("retained metadata policy readback does not upgrade its ungranted approval", t => {
  const f = fixture(t, true), result = reviewMacArm64Evidence(f.options);
  assert.equal(result.policyBasis, "RETAINED_BUILD_POLICY_READ_BACK_NOT_APPROVAL");
  assert.equal(result.executionAuthorized, false);
  assert.equal(value(f.options.compatibilityPolicy).approval, "NOT_GRANTED");
  f.seal({ policyPatch: { approval: "OPERATOR_APPROVED_DEPENDENCY_PREPARATION_ONLY" } });
  assert.equal(reviewMacArm64Evidence(f.options).executionAuthorized, false);
});

test("closed options refuse missing fields and executor-shaped options", t => {
  const f = fixture(t);
  for (const key of Object.keys(f.options)) {
    const o = { ...f.options }; delete o[key];
    assert.throws(() => reviewMacArm64Evidence(o), /EXACT_MAC_PREFLIGHT_OPTIONS_REQUIRED/);
  }
  assert.throws(() => reviewMacArm64Evidence({ ...f.options, execute: true }), /EXACT_MAC_PREFLIGHT/);
});

test("external plan hash and strict recomputation are independent gates", t => {
  const f = fixture(t);
  assert.throws(() => reviewMacArm64Evidence({ ...f.options, planSha256: "f".repeat(64) }), /INPUT_HASH/);
  put(f.options.planFile, { ...value(f.options.planFile), executionAuthorized: true });
  f.options.planSha256 = digest(f.options.planFile);
  assert.throws(() => reviewMacArm64Evidence(f.options), /MAC_PREPARATION_PLAN_DRIFT/);
});

for (const key of ["sourceInventoryFile", "workspaceManifestInventoryFile", "nodePolicyFile",
  "nodeReceipt", "pnpmReview", "compatibilityPolicy"]) {
  test(`actual bytes, not declared labels, bind ${key}`, t => {
    const f = fixture(t); fs.appendFileSync(f.options[key], "\n");
    assert.throws(() => reviewMacArm64Evidence(f.options), /INPUT_HASH_MISMATCH/);
  });
}

test("resealed forged original inventory still differs from pinned clean Git source", t => {
  const f = fixture(t), rows = value(f.options.sourceInventoryFile);
  rows[0].sha256 = "a".repeat(64); put(f.options.sourceInventoryFile, rows); f.seal();
  assert.throws(() => reviewMacArm64Evidence(f.options), /MAC_ORIGINAL_SOURCE_INVENTORY_MISMATCH/);
});

test("resealed incomplete manifest inventory refuses, including dependency-free packages", t => {
  const f = fixture(t);
  put(f.options.workspaceManifestInventoryFile, value(f.options.workspaceManifestInventoryFile)
    .filter(row => row.path !== "lib/no-importer/package.json")); f.seal();
  assert.throws(() => reviewMacArm64Evidence(f.options), /MAC_SOURCE_MANIFEST_SET_MISMATCH/);
});

test("compiled artifacts are read, not merely counted or trusted by receipt status", t => {
  const f = fixture(t); put(f.compiled, "DIFFERENT_COMPILED_BYTES");
  assert.throws(() => reviewMacArm64Evidence(f.options), /COMPILED_ARTIFACT_CHANGED/);
});

test("build receipt must reference this source and the externally pinned inventories", t => {
  const f = fixture(t); put(f.receipt, { ...value(f.receipt), sourceCommit: "b".repeat(40) });
  f.seal({ syncReceipt: false });
  assert.throws(() => reviewMacArm64Evidence(f.options), /MATCHING_COMPLETED_MAC_BUILD_REQUIRED/);
});

test("tool entry requires reviewed actual bytes as well as matching build metadata", t => {
  const f = fixture(t); put(f.entry, "REPLACED_MANAGER_NEVER_RUN");
  assert.throws(() => reviewMacArm64Evidence(f.options), /PNPM_TOOL_INVENTORY_MISMATCH/);
});

test("build metadata cannot claim a different pnpm entry even with a freshly pinned receipt", t => {
  const f = fixture(t); put(f.receipt, { ...value(f.receipt), pnpmEntrySha256: "c".repeat(64) });
  f.seal({ syncReceipt: false });
  assert.throws(() => reviewMacArm64Evidence(f.options), /MAC_BUILD_TOOL_BINDING_MISMATCH/);
});

test("a re-pinned receipt and policy still require a well-shaped recorded build Node version", t => {
  const f = fixture(t); put(f.receipt, { ...value(f.receipt), node: { version: "22.23.4" } });
  f.seal();
  assert.throws(() => reviewMacArm64Evidence(f.options), /MAC_BUILD_TOOL_BINDING_MISMATCH/);
});

test("a recorded generated-source change cannot authorize different workspace metadata", t => {
  const f = fixture(t), file = path.join(f.options.buildSource, "package.json");
  const beforeSha256 = digest(file); put(file, { ...value(file), changed: true });
  put(f.post, value(f.post).map(row => row.path === "package.json" ?
    { ...row, bytes: fs.statSync(file).size, sha256: digest(file) } : row));
  put(f.receipt, { ...value(f.receipt), generatedSourceChanges: [
    { path: "package.json", beforeSha256, afterSha256: digest(file) },
  ] }); f.seal();
  assert.throws(() => reviewMacArm64Evidence(f.options), /MAC_WORKSPACE_METADATA_MISMATCH/);
});

test("tool drift after the initial readback is detected by the second complete preflight", t => {
  const f = fixture(t), inode = fs.statSync(f.options.nodeReceipt).ino;
  const read = fs.readSync; let reads = 0;
  fs.readSync = (fd, ...args) => {
    const result = read(fd, ...args);
    if (fs.fstatSync(fd).ino === inode && ++reads === 2) put(f.entry, "OBSERVED_TOOL_DRIFT");
    return result;
  };
  try { assert.throws(() => reviewMacArm64Evidence(f.options), /PNPM_TOOL_INVENTORY_MISMATCH/); }
  finally { fs.readSync = read; }
  assert.equal(reads, 2);
});

test("readback-only policy cannot smuggle execution approval or stale build bindings", t => {
  const f = fixture(t);
  for (const policyPatch of [{ executionAuthorized: true }, { approval: "APPROVED" },
    { sourceCommit: "a".repeat(40) }, { buildNode: "99.0.0" }]) {
    f.seal({ policyPatch });
    assert.throws(() => reviewMacArm64Evidence(f.options), /MAC_READBACK_POLICY_MISMATCH/);
  }
});

test("linked evidence and overlapping roots refuse without creating output", t => {
  const f = fixture(t), alias = path.join(f.root, "node-alias.json");
  fs.symlinkSync(f.options.nodeReceipt, alias);
  assert.throws(() => reviewMacArm64Evidence({ ...f.options, nodeReceipt: alias }), /UNSAFE_REGULAR_FILE/);
  assert.throws(() => reviewMacArm64Evidence({ ...f.options, buildSource: f.options.source }),
    /SEPARATE_PREFLIGHT_INPUT_ROOTS/);
  const nested = { ...f.options.planOptions, work: f.options.source };
  put(f.options.planFile, macArm64DependencyPlan(nested));
  assert.throws(() => reviewMacArm64Evidence({ ...f.options, planOptions: nested,
    planSha256: digest(f.options.planFile) }), /SEPARATE_PREFLIGHT_WORK/);
});

test("dirty tracked source refuses with sanitized diagnostics", t => {
  const f = fixture(t);
  put(path.join(f.options.source, "artifacts/api-server/build.ts"), "PRIVATE_DIAGNOSTIC_SENTINEL");
  assert.throws(() => reviewMacArm64Evidence(f.options),
    error => error.message === "MAC_EVIDENCE_PREFLIGHT_REFUSED");
});

test("missing partial-clone objects refuse without launching a remote helper", t => {
  const f = fixture(t), marker = path.join(f.root, "FETCH_MUST_NOT_RUN");
  const helper = put(path.join(f.root, "bin/git-remote-readbackfixture"),
    `#!/bin/sh\nprintf attempted > ${JSON.stringify(marker)}\nexit 1\n`);
  fs.chmodSync(helper, 0o700);
  const blob = git(f.options.source, "rev-parse", "HEAD:lib/no-importer/package.json");
  git(f.options.source, "config", "remote.origin.url", "readbackfixture::fixture");
  git(f.options.source, "config", "remote.origin.promisor", "true");
  git(f.options.source, "config", "remote.origin.partialclonefilter", "blob:none");
  git(f.options.source, "config", "protocol.readbackfixture.allow", "always");
  fs.unlinkSync(path.join(f.options.source, ".git/objects", blob.slice(0, 2), blob.slice(2)));
  const before = process.env.PATH;
  process.env.PATH = path.dirname(helper) + path.delimiter + before;
  try {
    assert.throws(() => reviewMacArm64Evidence(f.options), /MAC_EVIDENCE_PREFLIGHT_REFUSED/);
    assert.equal(fs.existsSync(marker), false, "metadata reads must not lazily fetch missing objects");
  } finally { process.env.PATH = before; }
});

test("fresh process can only launch read-only Git probes, with writes and payload execution denied", t => {
  const f = fixture(t), module = new URL("../mac-arm64-evidence-preflight.mjs", import.meta.url).href;
  const script = `
    import fs from 'node:fs'; import cp from 'node:child_process';
    import net from 'node:net'; import http from 'node:http'; import https from 'node:https';
    import {syncBuiltinESMExports} from 'node:module';
    const refuse=()=>{throw Error('FORBIDDEN_PREFLIGHT_EFFECT')};
    const exec=cp.execFileSync, spawn=cp.spawnSync;
    const allow=(file,args,options)=>{
      if(file!=='git'||options?.env?.GIT_OPTIONAL_LOCKS!=='0'||
        options.env.GIT_NO_LAZY_FETCH!=='1'||options.env.GIT_ALLOW_PROTOCOL!==''||
        !['rev-parse','ls-files','ls-tree'].some(name=>args.includes(name)))refuse();
    };
    cp.execFileSync=(file,args,options)=>{allow(file,args,options);return exec(file,args,options)};
    cp.spawnSync=(file,args,options)=>{allow(file,args,options);return spawn(file,args,options)};
    for(const k of ['spawn','exec','execSync','execFile','fork'])cp[k]=refuse;
    for(const k of ['writeFileSync','writeSync','mkdirSync','rmSync','unlinkSync','renameSync',
      'chmodSync','symlinkSync','copyFileSync','cpSync','truncateSync','ftruncateSync'])fs[k]=refuse;
    for(const k of ['writeFile','mkdir','rm','unlink','rename','chmod','symlink','copyFile','cp'])fs.promises[k]=refuse;
    const open=fs.openSync;
    fs.openSync=(file,flags,...rest)=>{
      if(typeof flags==='number'&&(flags&(fs.constants.O_WRONLY|fs.constants.O_RDWR|
        fs.constants.O_CREAT|fs.constants.O_TRUNC|fs.constants.O_APPEND)))refuse();
      if(typeof flags==='string'&&flags!=='r')refuse();
      return open(file,flags,...rest);
    };
    net.connect=net.createConnection=http.request=http.get=https.request=https.get=globalThis.fetch=refuse;
    syncBuiltinESMExports();
    const {reviewMacArm64Evidence}=await import(${JSON.stringify(module)});
    const r=reviewMacArm64Evidence(${JSON.stringify(f.options)});
    console.log(JSON.stringify({verified:r.declaredInputReadbackVerified,executed:r.packageManagerExecuted}));
  `;
  for (const args of [["--input-type=module", "-e", script], ["--input-type=module"]])
    assert.equal(execFileSync(process.execPath, args, {
      input: script, env: { PATH: process.env.PATH, HOME: os.homedir(), LANG: "C", LC_ALL: "C" },
      encoding: "utf8", timeout: 15000,
    }).trim(), '{"verified":true,"executed":false}');
});
