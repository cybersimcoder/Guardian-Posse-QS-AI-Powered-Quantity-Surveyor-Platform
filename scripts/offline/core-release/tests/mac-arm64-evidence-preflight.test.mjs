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
import { prepareMacArm64Dependencies, MAC_PREPARATION_CONSENT } from "../mac-arm64-dependency-executor.mjs";
import { trackedPreparationRunner } from "../tracked-preparation-runner.mjs";
import { STORE_IMPORT_CONSENT } from "../offline-dependency-store.mjs";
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

function preparation(t, retained = false) {
  const f = fixture(t, retained);
  f.authorize = () => {
    put(f.options.planFile, macArm64DependencyPlan(f.options.planOptions));
    f.options.planSha256 = digest(f.options.planFile);
    const readbackFile = put(path.join(f.root, "readback.json"), reviewMacArm64Evidence(f.options));
    const approvalFile = put(path.join(f.root, "execution-approval.json"), {
      schema: "gp.mac-arm64-dependency-preparation-approval.v1",
      scope: "SINGLE_FRESH_ISOLATED_DEPENDENCY_INSTALL",
      sourceCommit: f.options.planOptions.bindings.sourceCommit, planSha256: f.options.planSha256,
      readbackSha256: digest(readbackFile), workingDirectory: f.options.planOptions.work,
      networkMode: f.options.planOptions.networkMode,
      nodeExecutionScope: "PINNED_PNPM_VERSION_AND_FROZEN_ISOLATED_INSTALL_ONLY",
      executionAuthorized: true, nativeAdmissionAuthorized: false, releaseReady: false,
    });
    f.execution = { preflightOptions: f.options, readbackFile, readbackSha256: digest(readbackFile),
      approvalFile, approvalSha256: digest(approvalFile), executionConsent: MAC_PREPARATION_CONSENT };
  };
  f.authorize();
  f.work = f.options.planOptions.work;
  f.report = () => value(path.join(f.work, "mac-preparation-receipt.json"));
  f.calls = [];
  f.run = async (cli, args, work, log, timeout) => {
    f.calls.push({ cli, args, work, timeout });
    put(log, "synthetic package manager; no target tools or registry used\n");
    if (args.includes("--version")) return "10.26.1\n";
    put(path.join(work, "source/node_modules/.modules.yaml"), "nodeLinker: isolated\n");
    put(path.join(work, "source/node_modules/.pnpm/lock.yaml"), "synthetic installed metadata\n");
    return "";
  };
  f.adapters = { runtime: () => {}, run: f.run };
  return f;
}

function seededPreparation(t) {
  const f = preparation(t);
  f.storeSource = path.join(f.root, "reviewed-store");
  put(path.join(f.storeSource, "v10/files/aa/fixture"), "synthetic cache content, not a package archive");
  put(path.join(f.storeSource, "v10/index/fixture.json"), { synthetic: true });
  f.sealStore = () => {
    const manifestFile = put(path.join(f.root, "store-manifest.json"), {
      schema: "gp.offline-dependency-store-snapshot.v1", packageManager: "pnpm@10.26.1",
      target: { platform: "darwin", architecture: "arm64" },
      sourceCommit: f.options.planOptions.bindings.sourceCommit,
      rootLockSha256: f.options.planOptions.bindings.rootLockSha256,
      directories: ["v10", "v10/files", "v10/files/aa", "v10/index"],
      ...inventory(f.storeSource),
    });
    const approvalFile = put(path.join(f.root, "store-approval.json"), {
      schema: "gp.offline-dependency-store-import-approval.v1",
      scope: "COPY_PINNED_STORE_INTO_SINGLE_FRESH_PREPARATION",
      source: f.storeSource, workingDirectory: f.work, planSha256: f.options.planSha256,
      readbackSha256: f.execution.readbackSha256,
      preparationApprovalSha256: f.execution.approvalSha256,
      manifestSha256: digest(manifestFile), networkMode: f.options.planOptions.networkMode,
      copyAuthorized: true, nativeAdmissionAuthorized: false, releaseReady: false,
    });
    f.execution.storeImport = { source: f.storeSource, manifestFile,
      manifestSha256: digest(manifestFile), approvalFile, approvalSha256: digest(approvalFile),
      consent: STORE_IMPORT_CONSENT };
  };
  f.sealStore();
  return f;
}

test("offline import copies exact independent bytes before dispatch without upgrading readiness", async t => {
  const f = seededPreparation(t), before = inventory(f.storeSource);
  const result = await prepareMacArm64Dependencies(f.execution, { ...f.adapters,
    run: async (...args) => {
      assert.deepEqual(inventory(path.join(f.work, "store")), before);
      assert.notEqual(fs.statSync(path.join(f.storeSource, before.files[0].path)).ino,
        fs.statSync(path.join(f.work, "store", before.files[0].path)).ino);
      return f.run(...args);
    } });
  assert.deepEqual(inventory(f.storeSource), before);
  assert.equal(result.offlineStoreImport.status, "PINNED_STORE_COPIED_NOT_CACHE_COMPLETENESS");
  for (const key of ["authenticated", "cacheCompletenessVerified", "nativeAdmissionAuthorized", "releaseReady"])
    assert.equal(result.offlineStoreImport[key], false);
  assert.equal(result.releaseReady, false);
  assert(f.calls[1].args.includes("--offline"));
});

test("offline import needs distinct consent and closed import options before creating work", async t => {
  for (const patch of [{ consent: "YES" }, { extra: true }]) {
    const f = seededPreparation(t);
    Object.assign(f.execution.storeImport, patch);
    await assert.rejects(prepareMacArm64Dependencies(f.execution, f.adapters), /OFFLINE_STORE/);
    assert.equal(fs.existsSync(f.work), false);
  }
});

test("offline manifest binds every file, directory, byte, mode, source, lock, target and manager", async t => {
  for (const patch of [
    { files: [] }, { directories: [] }, { bytes: 0 }, { sourceCommit: "a".repeat(40) },
    { rootLockSha256: "b".repeat(64) }, { target: { platform: "linux", architecture: "arm64" } },
    { packageManager: "pnpm@11.0.0" }, { extra: true },
  ]) {
    const f = seededPreparation(t), s = f.execution.storeImport;
    put(s.manifestFile, { ...value(s.manifestFile), ...patch });
    s.manifestSha256 = digest(s.manifestFile);
    await assert.rejects(prepareMacArm64Dependencies(f.execution, f.adapters), /MANIFEST_MISMATCH/);
    assert.equal(fs.existsSync(f.work), false);
  }
});

test("store approval cannot be reused for another attempt or grant native admission", async t => {
  for (const patch of [
    { workingDirectory: "/other" }, { planSha256: "a".repeat(64) },
    { readbackSha256: "b".repeat(64) }, { preparationApprovalSha256: "c".repeat(64) },
    { manifestSha256: "d".repeat(64) }, { source: "/other" },
    { nativeAdmissionAuthorized: true }, { releaseReady: true }, { extra: true },
  ]) {
    const f = seededPreparation(t), s = f.execution.storeImport;
    put(s.approvalFile, { ...value(s.approvalFile), ...patch });
    s.approvalSha256 = digest(s.approvalFile);
    await assert.rejects(prepareMacArm64Dependencies(f.execution, f.adapters), /STORE_APPROVAL_REQUIRED/);
    assert.equal(fs.existsSync(f.work), false);
  }
});

test("offline store import refuses registry plans even with resealed instructions", async t => {
  const f = seededPreparation(t);
  f.options.planOptions.networkMode = "EXPLICIT_REGISTRY_ACQUISITION";
  f.authorize(); f.sealStore();
  await assert.rejects(prepareMacArm64Dependencies(f.execution, f.adapters), /REQUIRES_OFFLINE_PLAN/);
  assert.equal(fs.existsSync(f.work), false);
});

test("offline store refuses unlisted files and empty directories instead of silently narrowing a snapshot", async t => {
  for (const kind of ["file", "directory"]) {
    const f = seededPreparation(t), extra = path.join(f.storeSource, "v10/files/extra");
    if (kind === "file") put(extra, "unlisted"); else fs.mkdirSync(extra);
    await assert.rejects(prepareMacArm64Dependencies(f.execution, f.adapters), /MANIFEST_MISMATCH/);
    assert.equal(f.calls.length, 0);
  }
});

test("offline store refuses links, hardlinks, unsafe names and unsafe permissions", async t => {
  for (const kind of ["link", "directory-link", "hardlink", "name", "mode", "case"]) {
    const f = seededPreparation(t), file = path.join(f.storeSource, "v10/files/aa/fixture");
    if (kind === "link") { fs.unlinkSync(file); fs.symlinkSync(f.compiled, file); }
    if (kind === "directory-link") fs.symlinkSync(f.options.source, path.join(f.storeSource, "v10/index/outside"));
    if (kind === "hardlink") fs.linkSync(file, path.join(f.root, "retained-link"));
    if (kind === "name") put(path.join(f.storeSource, "bad\\name"), "unsafe");
    if (kind === "mode") fs.chmodSync(file, 0o666);
    if (kind === "case") put(path.join(f.storeSource, "v10/files/aa/FIXTURE"), "collision");
    await assert.rejects(prepareMacArm64Dependencies(f.execution, f.adapters));
    assert.equal(fs.existsSync(f.work), false);
  }
});

test("offline store refuses empty snapshots, special files and oversize input before output", async t => {
  for (const kind of ["empty", "fifo", "large"]) {
    const f = seededPreparation(t);
    if (kind === "empty") fs.rmSync(path.join(f.storeSource, "v10"), { recursive: true });
    if (kind === "fifo") execFileSync("mkfifo", [path.join(f.storeSource, "v10/files/pipe")]);
    if (kind === "large") fs.truncateSync(path.join(f.storeSource, "v10/files/aa/fixture"), 32 * 1024 ** 2 + 1);
    await assert.rejects(prepareMacArm64Dependencies(f.execution, f.adapters), /OFFLINE_STORE/);
    assert.equal(fs.existsSync(f.work), false);
  }
});

test("offline store aggregate byte limit refuses sparse input before allocating its contents", async t => {
  const f = seededPreparation(t);
  for (let i = 0; i < 9; i++) {
    const file = put(path.join(f.storeSource, "v10/files", `large-${i}`), "");
    fs.truncateSync(file, 32 * 1024 ** 2);
  }
  await assert.rejects(prepareMacArm64Dependencies(f.execution, f.adapters), /OFFLINE_STORE_BYTE_LIMIT/);
  assert.equal(fs.existsSync(f.work), false);
});

test("offline store entry limit refuses before content reads using synthetic metadata", async t => {
  const f = seededPreparation(t), readdir = fs.readdirSync, lstat = fs.lstatSync;
  const files = path.join(f.storeSource, "v10/files");
  fs.readdirSync = (...args) => args[0] === files ?
    Array.from({ length: 20001 }, (_, i) => `leaf-${i}`) : readdir(...args);
  fs.lstatSync = (...args) => String(args[0]).startsWith(files + "/leaf-") ?
    { isSymbolicLink: () => false, isDirectory: () => false, isFile: () => true, nlink: 1, size: 0 } :
    lstat(...args);
  try {
    await assert.rejects(prepareMacArm64Dependencies(f.execution, f.adapters), /OFFLINE_STORE_ENTRY_LIMIT/);
  } finally { fs.readdirSync = readdir; fs.lstatSync = lstat; }
  assert.equal(fs.existsSync(f.work), false);
});

test("offline store and evidence cannot overlap the fresh workspace", async t => {
  for (const kind of ["ancestor", "descendant", "manifest", "approval"]) {
    const f = seededPreparation(t), s = f.execution.storeImport;
    if (kind === "ancestor") s.source = f.root;
    if (kind === "descendant") { s.source = path.join(f.work, "nested"); fs.mkdirSync(s.source, { recursive: true }); }
    if (kind === "manifest") s.manifestFile = path.join(f.storeSource, "manifest.json");
    if (kind === "approval") s.approvalFile = path.join(f.work, "approval.json");
    await assert.rejects(prepareMacArm64Dependencies(f.execution, f.adapters), /OVERLAP|EXTERNAL_OFFLINE/);
    assert.equal(f.calls.length, 0);
  }
});

test("offline store source drift after version leaves a stopped stage with no install dispatch", async t => {
  const f = seededPreparation(t);
  await assert.rejects(prepareMacArm64Dependencies(f.execution, { ...f.adapters, run: async (...args) => {
    const result = await f.run(...args);
    put(path.join(f.storeSource, "v10/files/aa/fixture"), "changed");
    return result;
  } }), /MANIFEST_MISMATCH/);
  assert.equal(f.calls.length, 1);
  assert.equal(f.report().status, "STOPPED_PRESERVE_OUTPUT");
});

test("offline store staged drift after version refuses before install rather than merging caches", async t => {
  const f = seededPreparation(t);
  await assert.rejects(prepareMacArm64Dependencies(f.execution, { ...f.adapters, run: async (...args) => {
    const result = await f.run(...args);
    put(path.join(f.work, "store", "v10/files/unexpected"), "changed");
    return result;
  } }), /OUTPUT_DRIFT/);
  assert.equal(f.calls.length, 1);
  assert.equal(f.report().packageManagerCompleted, false);
});

test("offline cache miss remains a preserved failure, never retries or falls back to a network plan", async t => {
  const f = seededPreparation(t);
  await assert.rejects(prepareMacArm64Dependencies(f.execution, { ...f.adapters, run: async (...args) => {
    if (args[1].includes("--version")) return f.run(...args);
    f.calls.push({ args: args[1] });
    throw Error("PNPM_DEPLOYMENT_FAILED");
  } }), /PNPM_DEPLOYMENT_FAILED/);
  assert.equal(f.calls.length, 2);
  assert(f.calls[1].args.includes("--offline"));
  assert.equal(f.report().status, "STOPPED_PRESERVE_OUTPUT");
  assert.equal(fs.existsSync(path.join(f.work, "store/v10/files/aa/fixture")), true);
});

test("synthetic child reads imported bytes through the existing private store path without running pnpm", async t => {
  const f = seededPreparation(t);
  put(f.entry, `
const fs = require("node:fs");
if (process.argv.includes("--version")) console.log("10.26.1");
else {
  if (!process.argv.includes("--offline")) throw Error("OFFLINE_REQUIRED");
  const content = fs.readFileSync("../store/v10/files/aa/fixture", "utf8");
  if (content !== "synthetic cache content, not a package archive") throw Error("STORE_NOT_IMPORTED");
  fs.mkdirSync("node_modules/.pnpm", { recursive: true });
  fs.writeFileSync("node_modules/.modules.yaml", "nodeLinker: isolated\\n");
  fs.writeFileSync("node_modules/.pnpm/lock.yaml", "synthetic metadata\\n");
}
`);
  put(f.options.pnpmReview, { ...value(f.options.pnpmReview), files: inventory(f.options.pnpmRoot).files });
  f.seal(); f.authorize(); f.sealStore();
  const report = await prepareMacArm64Dependencies(f.execution,
    { runtime: () => {}, run: trackedPreparationRunner().run });
  assert.equal(report.packageManagerCompleted, true);
  assert.equal(report.offlineStoreImport.cacheCompletenessVerified, false);
  assert.equal(report.releaseReady, false);
});

test("offline store copy short writes and flush failures stop before manager dispatch and preserve evidence", async t => {
  for (const failure of ["short", "flush"]) {
    const f = seededPreparation(t), open = fs.openSync, write = fs.writeSync, sync = fs.fsyncSync;
    const storeFds = new Set();
    fs.openSync = (...args) => {
      const fd = open(...args);
      if (String(args[0]).startsWith(path.join(f.work, "store") + "/") &&
        (args[1] & fs.constants.O_WRONLY)) storeFds.add(fd);
      return fd;
    };
    fs.writeSync = (fd, ...args) => failure === "short" && storeFds.has(fd) ? 0 : write(fd, ...args);
    fs.fsyncSync = fd => {
      if (failure === "flush" && storeFds.has(fd)) throw Error("synthetic private filesystem detail");
      return sync(fd);
    };
    try {
      await assert.rejects(prepareMacArm64Dependencies(f.execution, f.adapters),
        /OFFLINE_STORE_SHORT_WRITE|MAC_PREPARATION_REFUSED/);
    } finally { fs.openSync = open; fs.writeSync = write; fs.fsyncSync = sync; }
    assert.equal(f.calls.length, 0);
    assert.equal(f.report().status, "STOPPED_PRESERVE_OUTPUT");
    assert.equal(f.report().phase, "COPY_PINNED_OFFLINE_STORE");
    assert.equal(fs.existsSync(path.join(f.work, "store/v10/files/aa/fixture")), true);
  }
});

test("executor requires separate consent and exact external approval before creating work", async t => {
  for (const patch of [{ executionConsent: "YES" }, { extra: true }]) {
    const f = preparation(t);
    await assert.rejects(prepareMacArm64Dependencies({ ...f.execution, ...patch }, f.adapters),
      /CONSENT_REQUIRED|OPTIONS_REQUIRED/);
    assert.equal(fs.existsSync(f.work), false);
  }
  const f = preparation(t);
  put(f.execution.approvalFile, { ...value(f.execution.approvalFile), nativeAdmissionAuthorized: true });
  f.execution.approvalSha256 = digest(f.execution.approvalFile);
  await assert.rejects(prepareMacArm64Dependencies(f.execution, f.adapters), /APPROVAL_REQUIRED/);
  assert.equal(fs.existsSync(f.work), false);
});

test("executor rejects forged resealed readback rather than treating its booleans as approval", async t => {
  const f = preparation(t);
  put(f.execution.readbackFile, { ...value(f.execution.readbackFile), nativeHostVerified: true });
  f.execution.readbackSha256 = digest(f.execution.readbackFile);
  await assert.rejects(prepareMacArm64Dependencies(f.execution, f.adapters), /EXACT_MAC_READBACK_REQUIRED/);
  assert.equal(fs.existsSync(f.work), false);
});

test("default executor refuses the unqualified fixture runtime before writing or launching", async t => {
  const f = preparation(t);
  await assert.rejects(prepareMacArm64Dependencies(f.execution), /QUALIFIED_ARM64_MAC_REQUIRED|APPROVED_PRIVATE_NODE/);
  assert.equal(fs.existsSync(f.work), false);
});

test("executor creates only a fresh review workspace with fixed isolated frozen arguments", async t => {
  for (const retained of [false, true]) {
    const f = preparation(t, retained), before = fs.readFileSync(f.options.planFile);
    const result = await prepareMacArm64Dependencies(f.execution, f.adapters);
    assert.equal(result.status, "MAC_DEPENDENCIES_PREPARED_REVIEW_REQUIRED");
    assert.equal(result.packageManagerCompleted, true);
    assert.equal(f.calls.length, 2);
    assert.deepEqual(f.calls[1].args, macArm64DependencyPlan(f.options.planOptions).args);
    assert(f.calls[1].args.includes("--offline"));
    assert(f.calls[1].args.includes("--config.ignore-scripts=true"));
    assert(f.calls[1].args.includes("--config.ignore-pnpmfile=true"));
    assert(f.calls[1].args.includes("--os=darwin"));
    assert(f.calls[1].args.includes("--cpu=arm64"));
    assert.equal(f.calls[0].timeout, 30000);
    assert.equal(f.calls[1].timeout, 600000);
    assert.equal(fs.statSync(f.work).mode & 0o777, 0o700);
    assert.equal(fs.statSync(path.join(f.work, "mac-preparation-receipt.json")).mode & 0o777, 0o600);
    assert.deepEqual(fs.readFileSync(f.options.planFile), before);
    for (const flag of ["nativeConsumerCompatible", "dependencyClosureVerified", "contentPolicyApplied",
      "payloadExecuted", "customerPayloadProduced", "releaseReady", "servicesChanged", "installed",
      "published", "signingPerformed", "independentAttestation"]) assert.equal(result[flag], false, flag);
    assert.equal(result.inputApproval, "NOT_GRANTED");
    await assert.rejects(prepareMacArm64Dependencies(f.execution, f.adapters));
    assert.equal(f.calls.length, 2, "an occupied stage never dispatches again");
    assert.equal(f.report().status, "MAC_DEPENDENCIES_PREPARED_REVIEW_REQUIRED");
  }
});

test("registry acquisition needs its own matching plan, readback and instruction", async t => {
  const f = preparation(t);
  f.options.planOptions.networkMode = "EXPLICIT_REGISTRY_ACQUISITION";
  f.authorize();
  put(f.execution.approvalFile, { ...value(f.execution.approvalFile), networkMode: "OFFLINE_NO_FALLBACK" });
  f.execution.approvalSha256 = digest(f.execution.approvalFile);
  await assert.rejects(prepareMacArm64Dependencies(f.execution, f.adapters), /APPROVAL_REQUIRED/);
  assert.equal(fs.existsSync(f.work), false);
  f.authorize();
  await prepareMacArm64Dependencies(f.execution, f.adapters);
  assert.equal(f.calls[1].args.includes("--offline"), false);
});

test("manager refusal, timeout, overflow and cancellation preserve explicit terminal failure", async t => {
  for (const code of ["PNPM_DEPLOYMENT_FAILED", "PNPM_TIMEOUT", "PNPM_OUTPUT_LIMIT",
    "PREPARATION_ABORTED", "PNPM_TERMINATION_UNKNOWN"]) {
    const f = preparation(t);
    const run = async (...args) => {
      if (!args[1].includes("--version")) throw Error(code);
      return f.run(...args);
    };
    await assert.rejects(prepareMacArm64Dependencies(f.execution, { ...f.adapters, run }), new RegExp(code));
    assert.equal(f.report().status, "STOPPED_PRESERVE_OUTPUT");
    assert.equal(f.report().reason, code);
    assert.equal(f.report().phase, "FROZEN_ISOLATED_PRODUCTION_INSTALL");
    assert.equal(f.report().packageManagerCompleted, false);
    assert.equal(fs.existsSync(path.join(f.work, "source/package.json")), true);
    assert.equal(f.calls.length, 1, "no fallback or automatic retry");
  }
});

test("executor sanitizes unexpected failures and preserves the staged copy", async t => {
  const f = preparation(t);
  await assert.rejects(prepareMacArm64Dependencies(f.execution, {
    ...f.adapters, run: async () => { throw Error("sensitive path and private detail"); },
  }), /^Error: MAC_PREPARATION_REFUSED$/);
  assert.equal(f.report().reason, "MAC_PREPARATION_REFUSED");
  assert.equal(JSON.stringify(f.report()).includes("sensitive"), false);
});

test("wrong manager version cannot progress to installation", async t => {
  const f = preparation(t);
  await assert.rejects(prepareMacArm64Dependencies(f.execution, {
    ...f.adapters, run: async () => "11.0.0\n",
  }), /PNPM_VERSION_MISMATCH/);
  assert.equal(f.report().phase, "PNPM_VERSION");
  assert.equal(f.report().packageManagerCompleted, false);
});

test("runtime is rechecked before each stage and cannot be inferred from readback", async t => {
  const f = preparation(t);
  let checks = 0;
  await assert.rejects(prepareMacArm64Dependencies(f.execution, {
    ...f.adapters, runtime: () => { if (++checks === 3) throw Error("RUNTIME_DRIFT"); },
  }), /RUNTIME_DRIFT/);
  assert.equal(f.calls.length, 1);
  assert.equal(f.report().status, "STOPPED_PRESERVE_OUTPUT");
});

test("staged source and tool drift after version refuse before install", async t => {
  for (const target of ["source/package.json", "tool/bin/pnpm.cjs"]) {
    const f = preparation(t);
    await assert.rejects(prepareMacArm64Dependencies(f.execution, {
      ...f.adapters, run: async (...args) => {
        const result = await f.run(...args);
        put(path.join(f.work, target), "changed");
        return result;
      },
    }), /MAC_STAGED_(?:TOOL|SOURCE)_DRIFT/);
    assert.equal(f.calls.length, 1);
  }
});

test("original compiled input and approval drift refuse after installation without erasing output", async t => {
  for (const target of ["compiled", "approval"]) {
    const f = preparation(t);
    await assert.rejects(prepareMacArm64Dependencies(f.execution, {
      ...f.adapters, run: async (...args) => {
        const result = await f.run(...args);
        if (!args[1].includes("--version"))
          put(target === "compiled" ? f.compiled : f.execution.approvalFile, "changed");
        return result;
      },
    }), /COMPILED_ARTIFACT_CHANGED|INPUT_HASH_MISMATCH/);
    assert.equal(f.report().status, "STOPPED_PRESERVE_OUTPUT");
    assert.equal(f.report().packageManagerCompleted, true, "completed child is distinct from accepted output");
  }
});

test("missing or hoisted metadata cannot be reported as an isolated preparation", async t => {
  for (const missing of [false, true]) {
    const f = preparation(t);
    await assert.rejects(prepareMacArm64Dependencies(f.execution, {
      ...f.adapters, run: async (...args) => {
        const result = await f.run(...args);
        if (!args[1].includes("--version")) {
          const file = path.join(f.work, "source/node_modules/.modules.yaml");
          if (missing) fs.unlinkSync(file);
          else put(file, "nodeLinker: hoisted\n");
        }
        return result;
      },
    }), /ISOLATED_INSTALL_METADATA_REQUIRED|MAC_PREPARATION_REFUSED/);
    assert.equal(f.report().status, "STOPPED_PRESERVE_OUTPUT");
  }
});

test("receipt replacement and hardlinks fail without rewriting the replacement", async t => {
  for (const hardlink of [false, true]) {
    const f = preparation(t), receipt = path.join(f.work, "mac-preparation-receipt.json");
    await assert.rejects(prepareMacArm64Dependencies(f.execution, {
      ...f.adapters, run: async (...args) => {
        const result = await f.run(...args);
        if (hardlink) fs.linkSync(receipt, path.join(f.root, "receipt-alias"));
        else { fs.renameSync(receipt, path.join(f.root, "original-receipt")); put(receipt, "foreign"); }
        return result;
      },
    }), /MAC_PREPARATION_RECEIPT_FAILED_PRESERVE_OUTPUT/);
    if (!hardlink) assert.equal(fs.readFileSync(receipt, "utf8"), "foreign");
  }
});

test("actual bounded runner executes only a synthetic manager, not the compiled canary", async t => {
  const f = preparation(t);
  put(f.entry, `
    const fs=require('node:fs'),path=require('node:path');
    if(process.env.SECRET_CANARY||process.env.NODE_OPTIONS||process.env.NODE_PATH)process.exit(9);
    if(process.argv.includes('--version'))console.log('10.26.1');
    else{
      if(process.env.npm_config_ignore_pnpmfile!=='true'||process.env.npm_config_ignore_scripts!=='true')process.exit(8);
      fs.mkdirSync('node_modules/.pnpm',{recursive:true,mode:0o700});
      fs.writeFileSync('node_modules/.modules.yaml','nodeLinker: isolated\\n',{mode:0o600});
      fs.copyFileSync('pnpm-lock.yaml','node_modules/.pnpm/lock.yaml');
    }
  `);
  put(f.options.pnpmReview, { schema: "gp.pnpm-tool-review.v1", version: "10.26.1",
    entry: "bin/pnpm.cjs", files: inventory(f.options.pnpmRoot).files });
  f.seal(); f.authorize();
  const previous = Object.fromEntries(["SECRET_CANARY", "NODE_OPTIONS", "NODE_PATH"]
    .map(name => [name, process.env[name]]));
  process.env.SECRET_CANARY = "must-not-reach-child";
  process.env.NODE_OPTIONS = "--import=must-not-reach-child";
  process.env.NODE_PATH = "/must-not-reach-child";
  t.after(() => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  const result = await prepareMacArm64Dependencies(f.execution,
    { runtime: () => {}, run: trackedPreparationRunner().run });
  assert.equal(result.packageManagerCompleted, true);
  assert.match(fs.readFileSync(path.join(f.work, "source/artifacts/api-server/dist/index.mjs"), "utf8"),
    /APPLICATION_MUST_NOT_RUN/);
  assert.equal(result.payloadExecuted, false);
});

test("actual synthetic manager timeout retains the failed private stage", async t => {
  const f = preparation(t);
  put(f.entry, "setInterval(()=>{},1000);");
  put(f.options.pnpmReview, { schema: "gp.pnpm-tool-review.v1", version: "10.26.1",
    entry: "bin/pnpm.cjs", files: inventory(f.options.pnpmRoot).files });
  f.seal(); f.authorize();
  const runner = trackedPreparationRunner();
  await assert.rejects(prepareMacArm64Dependencies(f.execution, {
    runtime: () => {}, run: (...args) => args[1].includes("--version") ?
      f.run(...args) : runner.run(...args.slice(0, 4), 50),
  }), /PNPM_TIMEOUT/);
  assert.equal(f.report().reason, "PNPM_TIMEOUT");
  assert.equal(fs.existsSync(path.join(f.work, "pnpm-install.log")), true);
});

test("actual synthetic manager output overflow is bounded and recorded as failure", async t => {
  const f = preparation(t);
  put(f.entry, "process.stdout.write('x'.repeat(2*1024*1024));setInterval(()=>{},1000);");
  put(f.options.pnpmReview, { schema: "gp.pnpm-tool-review.v1", version: "10.26.1",
    entry: "bin/pnpm.cjs", files: inventory(f.options.pnpmRoot).files });
  f.seal(); f.authorize();
  const runner = trackedPreparationRunner();
  await assert.rejects(prepareMacArm64Dependencies(f.execution, {
    runtime: () => {}, run: (...args) => args[1].includes("--version") ?
      f.run(...args) : runner.run(...args.slice(0, 4), 5000),
  }), /PNPM_OUTPUT_LIMIT/);
  assert.equal(f.report().reason, "PNPM_OUTPUT_LIMIT");
  assert(fs.statSync(path.join(f.work, "pnpm-install.log")).size <= 1024 * 1024);
});

test("staging I/O failure preserves the start and sanitized failure record", async t => {
  const f = preparation(t), write = fs.writeFileSync;
  t.mock.method(fs, "writeFileSync", (file, ...args) => {
    if (file === path.join(f.work, "source/package.json")) throw Error("synthetic disk failure");
    return write(file, ...args);
  });
  await assert.rejects(prepareMacArm64Dependencies(f.execution, f.adapters), /MAC_PREPARATION_REFUSED/);
  assert.equal(f.report().phase, "COPY_REVIEWED_INPUTS");
  assert.equal(f.report().status, "STOPPED_PRESERVE_OUTPUT");
  assert.equal(f.calls.length, 0);
});

test("short receipt writes and flush failures never produce a success verdict", async t => {
  for (const operation of ["writeSync", "fsyncSync"]) {
    const f = preparation(t), original = fs[operation];
    const hook = t.mock.method(fs, operation, (...args) => {
      if (operation === "fsyncSync") throw Error("synthetic flush failure");
      return original(...args) - 1;
    });
    await assert.rejects(prepareMacArm64Dependencies(f.execution, f.adapters),
      /MAC_PREPARATION_RECEIPT_FAILED_PRESERVE_OUTPUT/);
    hook.mock.restore();
    assert.equal(fs.existsSync(f.work), true);
    assert.equal(f.calls.length, 0);
  }
});

test("occupied symlink output is never followed or modified", async t => {
  const f = preparation(t), target = path.join(f.root, "occupied");
  fs.mkdirSync(target, { mode: 0o700 });
  fs.symlinkSync(target, f.work);
  await assert.rejects(prepareMacArm64Dependencies(f.execution, f.adapters));
  assert.deepEqual(fs.readdirSync(target), []);
  assert.equal(f.calls.length, 0);
});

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
