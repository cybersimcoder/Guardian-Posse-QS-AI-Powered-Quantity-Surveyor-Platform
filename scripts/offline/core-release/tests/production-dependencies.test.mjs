import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { materializeDependencies, main, nodeEvidence, pnpmArguments, childEnvironment,
  runPnpm, deploymentInventory } from "../materialize-production-dependencies.mjs";
import { hash, read, inventory, inspectTool, toolReview, relative } from "../production-dependency-inputs.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const policy = JSON.parse(fs.readFileSync(path.join(HERE, "../NODE_BUILD_EXECUTION_POLICY.json")));
const put = (root, name, value, mode = 0o644) => {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, typeof value === "string" || Buffer.isBuffer(value) ? value :
    JSON.stringify(value, null, 2) + "\n", { mode }); return file;
};
const git = (root, ...args) => execFileSync("git", ["-c", "core.hooksPath=/dev/null",
  "-C", root, ...args], { stdio: ["ignore", "pipe", "pipe"] }).toString().trim();
function fixture(t, realTool, retainedMetadata = false, binMode = 0o755) {
  const root = fs.mkdtempSync(path.join(os.homedir(), "gp-dependency-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "source"), build = path.join(root, "build"), records = path.join(root, "records");
  fs.mkdirSync(source, { mode: 0o700 });
  put(source, "package.json", retainedMetadata ? { private: true } :
    { private: true, packageManager: "pnpm@10.26.1", engines: { node: "22.x" } });
  put(source, "artifacts/api-server/build.ts", "// fixture compiler metadata; never execute\n");
  put(source, "pnpm-workspace.yaml", "packages:\n - 'artifacts/*'\n - 'lib/*'\n");
  put(source, ".gitignore", "node_modules/\n");
  put(source, ".pnpmfile.cjs", "throw Error('PNPMFILE_MUST_NEVER_EXECUTE');");
  put(source, "artifacts/api-server/package.json", { name: "@workspace/api-server", version: "1.0.0",
    dependencies: { "@fixture/lib": "workspace:*" }, devDependencies: { "@fixture/dev": "workspace:*" },
    scripts: { prepack: "exit 91", prepare: "exit 92", postinstall: "exit 93" } });
  put(source, "lib/runtime/package.json", { name: "@fixture/lib", version: "1.0.0",
    exports: "./index.js", files: ["index.js", "data.txt", "LICENSE", "cli.js"],
    bin: { "fixture-tool": "./cli.js" }, scripts: { prepare: "exit 94", postinstall: "exit 95" } });
  put(source, "lib/runtime/index.js", "throw Error('DEPENDENCY_MUST_NEVER_EXECUTE');");
  put(source, "lib/runtime/cli.js", "#!/usr/bin/env node\nthrow Error('BIN_MUST_NEVER_EXECUTE');", binMode);
  put(source, "lib/runtime/data.txt", "REQUIRED_RUNTIME_ASSET");
  put(source, "lib/runtime/LICENSE", "SYNTHETIC_LICENSE_MUST_BE_PRESERVED");
  put(source, "lib/dev/package.json", { name: "@fixture/dev", version: "1.0.0" });
  // Generate a real workspace-only lock without resolving or downloading registry packages.
  if (realTool) execFileSync(process.execPath, [path.join(realTool, "bin/pnpm.cjs"),
    "install", "--lockfile-only", "--offline", "--ignore-scripts", "--config.ignore-pnpmfile=true"],
    { cwd: source, timeout: 60000, stdio: ["ignore", "pipe", "pipe"],
      env: { PATH: "/usr/bin:/bin", HOME: root, CI: "true" } });
  else put(source, "pnpm-lock.yaml", "lockfileVersion: '9.0'\n");
  git(source, "init", "-q"); git(source, "add", ".");
  git(source, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "fixture");
  const pin = git(source, "rev-parse", "HEAD");
  fs.cpSync(source, build, { recursive: true, filter: file => path.basename(file) !== ".git" });
  const sourceRows = git(source, "ls-files", "-z").split("\0").filter(Boolean).map(name => {
    const item = read(path.join(source, name));
    return { path: name, mode: item.mode === 0o755 ? "100755" : "100644",
      bytes: item.bytes.length, sha256: item.sha256 };
  });
  const compiled = put(build, "artifacts/api-server/dist/index.mjs", "throw Error('API_MUST_NEVER_EXECUTE');");
  const artifact = { path: "artifacts/api-server/dist/index.mjs", bytes: fs.statSync(compiled).size,
    sha256: hash(fs.readFileSync(compiled)) };
  const post = put(records, "postbuild-source-inventory.json", sourceRows, 0o600);
  const artifacts = put(records, "build-artifact-inventory.json", [artifact], 0o600);
  const receipt = put(records, "build-receipt.json", {
    schema: "gp.mac-hub.isolated-build.v1", status: "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED",
    sourceCommit: pin, originalSourceReverification: "PASS", installHooks: "DISABLED",
    platform: "darwin", architecture: "arm64", productionReady: false, artifactCount: 1,
    node: "26.10.0", pnpm: "10.26.1", requiredPnpm: "10.26.1",
    pnpmEntrySha256: "b".repeat(64), sourceInventorySha256: hash(Buffer.from(JSON.stringify(sourceRows))),
    postbuildSourceInventorySha256: hash(fs.readFileSync(post)),
    artifactInventorySha256: hash(fs.readFileSync(artifacts)), generatedSourceChanges: [],
  }, 0o600);
  const tool = realTool ?? path.join(root, "pnpm");
  if (!realTool) {
    put(tool, "package.json", { name: "pnpm", version: "10.26.1" });
    put(tool, "bin/pnpm.cjs", "throw Error('FAKE_TOOL_NEVER_RUN');");
  }
  const buildReceipt = JSON.parse(fs.readFileSync(receipt));
  buildReceipt.pnpmEntrySha256 = hash(fs.readFileSync(path.join(tool, "bin/pnpm.cjs")));
  fs.writeFileSync(receipt, JSON.stringify(buildReceipt, null, 2) + "\n");
  const toolFile = put(root, "pnpm-review.json", { schema: "gp.pnpm-tool-review.v1",
    version: "10.26.1", entry: "bin/pnpm.cjs", files: inventory(tool).files }, 0o600);
  const nodeFile = put(root, "node-receipt.json", {
    schema: "gp.mac-hub.private-build-node-qualification.v1",
    status: "PRIVATE_NODE_AND_STATIC_API_REVIEW_COMPLETED_CLOSURE_REQUIRED",
    phase: "FINISHED", receiptWritten: true, nodeExecuted: true, parserExecuted: true,
    syntheticFixturePassed: true, appleSignature: { strictVerificationPassed: true },
    executionPolicy: policy, privateRuntimeFolder: "~/GuardianPosse-Node-build-runtime.fixture",
  }, 0o600);
  const options = { mode: "plan", source, expectedSource: pin, buildSource: build, buildRecords: records,
    buildReceiptSha256: hash(fs.readFileSync(receipt)), pnpmRoot: tool,
    pnpmReview: toolFile, pnpmReviewSha256: hash(fs.readFileSync(toolFile)),
    nodeReceipt: nodeFile, nodeReceiptSha256: hash(fs.readFileSync(nodeFile)) };
  const output = path.join(root, "output");
  const calls = [];
  const run = async (cli, args, work) => {
    calls.push(args);
    if (args.includes("--version")) return "10.26.1\n";
    const dest = path.join(work, "deployment/node_modules");
    put(dest, "alpha/package.json", { name: "alpha", version: "1.0.0" });
    put(dest, "alpha/index.js", "throw Error('MUST_NEVER_EXECUTE');");
    put(dest, "alpha/data.txt", "ASSET"); put(dest, "alpha/LICENSE", "LICENSE");
    put(dest, ".modules.yaml", "installer-only metadata");
    put(dest, ".pnpm/lock.yaml", "installer-only lock");
    return "";
  };
  return { root, source, build, records, tool, receipt, options, output, run, calls };
}
function retainedPolicy(f, approval = "NOT_GRANTED", patch = {}) {
  const receipt = JSON.parse(fs.readFileSync(f.receipt));
  const sourceFiles = Object.fromEntries(["package.json", "artifacts/api-server/package.json",
    "artifacts/api-server/build.ts", "pnpm-lock.yaml", "pnpm-workspace.yaml"]
    .map(name => [name, hash(fs.readFileSync(path.join(f.source, name)))]));
  const file = put(f.root, "compatibility-policy.json", {
    schema: "gp.retained-build-dependency-policy.v1", approval,
    purpose: "PRODUCTION_DEPENDENCY_CANDIDATE_ONLY", sourceCommit: f.options.expectedSource,
    sourceInventorySha256: receipt.sourceInventorySha256,
    buildReceiptSha256: f.options.buildReceiptSha256, buildNode: receipt.node,
    preparationNode: "22.23.5", pnpmVersion: "10.26.1", pnpmEntrySha256: receipt.pnpmEntrySha256,
    sourceFiles, nativeCompatibility: "NOT_QUALIFIED", releaseReady: false, ...patch,
  }, 0o600);
  f.options.compatibilityPolicy = file;
  f.options.compatibilityPolicySha256 = hash(fs.readFileSync(file));
}
const api = (f, extra = {}) => materializeDependencies({ ...f.options, mode: "materialize", output: f.output },
  { runtime() {}, run: f.run, ...extra });

test("retained source still refuses without an explicit compatibility policy", async t => {
  const f = fixture(t, undefined, true);
  await assert.rejects(materializeDependencies(f.options), /PINNED_WORKSPACE_POLICY_REQUIRED/);
});
test("exact retained source proposal permits read-only planning, never materialization", async t => {
  const f = fixture(t, undefined, true);
  retainedPolicy(f);
  const before = fs.readdirSync(f.root);
  const report = await materializeDependencies(f.options, { run() { assert.fail("executed"); } });
  assert.equal(report.workspacePolicy.approvalRequired, true);
  assert.equal(report.workspacePolicy.nativeCompatibility, "NOT_QUALIFIED");
  assert.equal(report.releaseReady, false);
  assert.deepEqual(before, fs.readdirSync(f.root));
  await assert.rejects(api(f), /RETAINED_COMPATIBILITY_SEPARATE_OPERATOR_APPROVAL_REQUIRED/);
  assert.equal(fs.existsSync(f.output), false);
  assert.deepEqual(f.calls, []);
});
test("separately approved retained policy preserves source and never qualifies native runtime", async t => {
  const f = fixture(t, undefined, true);
  retainedPolicy(f, "OPERATOR_APPROVED_DEPENDENCY_PREPARATION_ONLY");
  const original = fs.readFileSync(path.join(f.build, "package.json"));
  const report = await api(f);
  assert.equal(report.workspacePolicy.approvalRequired, false);
  assert.equal(report.workspacePolicy.nativeCompatibility, "NOT_QUALIFIED");
  assert.equal(report.dependencyClosure, "NOT_QUALIFIED");
  assert.equal(report.releaseReady, false);
  assert.deepEqual(fs.readFileSync(path.join(f.build, "package.json")), original);
});
for (const [label, patch, reason] of [
  ["wrong source", { sourceCommit: "c".repeat(40) }, /IDENTITY_MISMATCH/],
  ["wrong receipt", { buildReceiptSha256: "c".repeat(64) }, /IDENTITY_MISMATCH/],
  ["wrong Node", { preparationNode: "26.10.0" }, /IDENTITY_MISMATCH/],
  ["wrong pnpm", { pnpmVersion: "10.27.0" }, /IDENTITY_MISMATCH/],
  ["wrong entry", { pnpmEntrySha256: "d".repeat(64) }, /IDENTITY_MISMATCH/],
  ["missing files", { sourceFiles: {} }, /EXACT_COMPATIBILITY_SOURCE_FILES_REQUIRED/],
  ["forged readiness", { releaseReady: true }, /EXPLICIT_RETAINED_COMPATIBILITY_POLICY_REQUIRED/],
  ["unknown authority", { approval: "APPROVED" }, /EXPLICIT_RETAINED_COMPATIBILITY_POLICY_REQUIRED/],
]) test(`retained compatibility policy refuses ${label}`, async t => {
  const f = fixture(t, undefined, true);
  retainedPolicy(f, "NOT_GRANTED", patch);
  await assert.rejects(materializeDependencies(f.options), reason);
  assert.deepEqual(f.calls, []);
  assert.equal(fs.existsSync(f.output), false);
});
test("retained policy is not an override for source with declared toolchain metadata", async t => {
  const f = fixture(t);
  retainedPolicy(f);
  await assert.rejects(materializeDependencies(f.options), /ONLY_FOR_MISSING_SOURCE_METADATA/);
});
test("retained policy refuses tampered policy bytes even with approval unchanged", async t => {
  const f = fixture(t, undefined, true);
  retainedPolicy(f);
  fs.appendFileSync(f.options.compatibilityPolicy, "\n");
  await assert.rejects(materializeDependencies(f.options), /INPUT_HASH_MISMATCH/);
});
test("retained policy refuses a wrong source-file digest", async t => {
  const f = fixture(t, undefined, true);
  retainedPolicy(f);
  const policy = JSON.parse(fs.readFileSync(f.options.compatibilityPolicy));
  policy.sourceFiles["package.json"] = "e".repeat(64);
  retainedPolicy(f, "NOT_GRANTED", { sourceFiles: policy.sourceFiles });
  await assert.rejects(materializeDependencies(f.options), /COMPATIBILITY_SOURCE_BYTES_MISMATCH/);
});
test("retained policy requires the build pnpm entry to match the reviewed full tool", async t => {
  const f = fixture(t, undefined, true);
  const receipt = JSON.parse(fs.readFileSync(f.receipt));
  receipt.pnpmEntrySha256 = "9".repeat(64);
  fs.writeFileSync(f.receipt, JSON.stringify(receipt));
  f.options.buildReceiptSha256 = hash(fs.readFileSync(f.receipt));
  retainedPolicy(f);
  await assert.rejects(materializeDependencies(f.options), /RETAINED_PNPM_ENTRY_DIFFERS_FROM_REVIEWED_TOOL/);
});
test("retained policy drift during deployment stops and preserves failed output", async t => {
  const f = fixture(t, undefined, true);
  retainedPolicy(f, "OPERATOR_APPROVED_DEPENDENCY_PREPARATION_ONLY");
  const original = f.run;
  await assert.rejects(api(f, { run: async (...args) => {
    const result = await original(...args);
    if (!args[1].includes("--version")) fs.appendFileSync(f.options.compatibilityPolicy, "\n");
    return result;
  } }), /INPUT_HASH_MISMATCH/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(f.output,
    "dependency-bundle-receipt.json"))).status, "DEPENDENCY_BUNDLE_STOPPED_PRESERVE_OUTPUT");
});

test("plan is read-only and never starts a package manager or creates output", async t => {
  const f = fixture(t), before = fs.readdirSync(f.root);
  const report = await materializeDependencies(f.options, { run: () => assert.fail("executed") });
  assert.equal(report.status, "DEPENDENCY_PLAN_NOT_EXECUTED");
  assert.deepEqual(fs.readdirSync(f.root), before);
  assert.equal(report.dependencyClosure, "NOT_QUALIFIED");
  assert.equal(report.releaseReady, false);
});
test("native gate refuses Linux before output or package execution", async t => {
  if (process.platform !== "linux") return t.skip("Linux refusal fixture");
  const f = fixture(t);
  await assert.rejects(materializeDependencies({ ...f.options, mode: "materialize", output: f.output }),
    /QUALIFIED_ARM64_MAC_REQUIRED/);
  assert.equal(fs.existsSync(f.output), false);
});
test("fresh staging copies reviewed tool and compiled source, preserves inputs and records unqualified proposal", async t => {
  const f = fixture(t), source = inventory(f.build), tools = inventory(f.tool);
  const report = await api(f);
  assert.equal(report.status, "PRODUCTION_DEPENDENCIES_STAGED_NOT_QUALIFIED");
  assert.deepEqual(inventory(f.build), source); assert.deepEqual(inventory(f.tool), tools);
  assert.equal(f.calls.length, 2);
  assert.ok(f.calls[1].includes("--offline"));
  const deps = path.join(f.output, "dependencies/node_modules");
  assert.equal(fs.readFileSync(path.join(deps, "alpha/data.txt"), "utf8"), "ASSET");
  assert.equal(fs.readFileSync(path.join(deps, "alpha/LICENSE"), "utf8"), "LICENSE");
  assert.equal(fs.existsSync(path.join(deps, ".modules.yaml")), false);
  assert.equal(fs.existsSync(path.join(deps, ".pnpm")), false);
  const proposalFile = path.join(f.output, "dependency-review-proposal.json");
  assert.equal(hash(fs.readFileSync(proposalFile)), report.proposalSha256);
  const proposal = JSON.parse(fs.readFileSync(proposalFile));
  assert.equal(proposal.schema, "gp.production-dependency-review-proposal.v1");
  assert.equal(proposal.excludedInstallerMetadata.length, 2);
  const mapBytes = fs.readFileSync(path.join(f.output, "dependency-file-map.json"));
  assert.equal(hash(mapBytes), report.dependencyFileMapSha256);
  const fileMap = JSON.parse(mapBytes);
  assert.equal(fileMap.schema, "gp.native-hub-dependency-file-map.v1");
  assert.equal(fileMap.sourceCommit, f.options.expectedSource);
  assert.equal(fileMap.files.length, proposal.files.length);
  for (const row of fileMap.files) {
    assert.deepEqual(Object.keys(row).sort(), ["input", "mode", "path", "sha256", "size"]);
    assert.equal(hash(fs.readFileSync(row.input)), row.sha256);
    assert.ok(row.path.startsWith("hub/artifacts/api-server/node_modules/"));
  }
  for (const flag of ["releaseReady", "payloadExecuted", "installed", "servicesChanged", "published", "signingPerformed"])
    assert.equal(report[flag], false);
  assert.equal(fs.statSync(f.output).mode & 0o777, 0o700);
  assert.equal(fs.statSync(path.join(f.output, "dependency-bundle-receipt.json")).mode & 0o777, 0o600);
});
test("preexisting output is never overwritten or reused", async t => {
  const f = fixture(t); fs.mkdirSync(f.output); put(f.output, "marker", "KEEP");
  await assert.rejects(api(f), /EEXIST/);
  assert.deepEqual(fs.readdirSync(f.output), ["marker"]); assert.equal(f.calls.length, 0);
});
test("stopped deployment is retained with failure receipt, no automatic retry", async t => {
  const f = fixture(t);
  await assert.rejects(api(f, { run: async (cli, args) => {
    if (args.includes("--version")) return "10.26.1\n";
    throw Error("PNPM_DEPLOYMENT_FAILED");
  } }), /PNPM_DEPLOYMENT_FAILED/);
  const receipt = JSON.parse(fs.readFileSync(path.join(f.output, "dependency-bundle-receipt.json")));
  assert.equal(receipt.status, "DEPENDENCY_BUNDLE_STOPPED_PRESERVE_OUTPUT");
  assert.equal(receipt.reason, "PNPM_DEPLOYMENT_FAILED");
  assert.ok(fs.existsSync(path.join(f.output, "work/source/pnpm-lock.yaml")));
});
for (const kind of ["artifact", "source", "receipt", "tool"]) test(`${kind} drift refuses staging`, async t => {
  const f = fixture(t);
  const file = { artifact: path.join(f.build, "artifacts/api-server/dist/index.mjs"),
    source: path.join(f.build, "package.json"), receipt: f.receipt,
    tool: path.join(f.tool, "bin/pnpm.cjs") }[kind];
  fs.appendFileSync(file, "CHANGED");
  await assert.rejects(api(f));
  assert.equal(fs.existsSync(f.output), false); assert.equal(f.calls.length, 0);
});
test("lockfile mutation by deployment is stopped before a candidate is emitted", async t => {
  const f = fixture(t);
  await assert.rejects(api(f, { run: async (...args) => {
    const value = await f.run(...args);
    if (!args[1].includes("--version")) fs.appendFileSync(path.join(args[2], "source/pnpm-lock.yaml"), "MUTATED");
    return value;
  } }), /FROZEN_LOCKFILE_CHANGED/);
  assert.equal(fs.existsSync(path.join(f.output, "dependency-review-proposal.json")), false);
});
test("original compiled build mutation during deployment is detected, not silently recopied", async t => {
  const f = fixture(t);
  await assert.rejects(api(f, { run: async (...args) => {
    const value = await f.run(...args);
    if (!args[1].includes("--version")) fs.appendFileSync(path.join(f.build, "lib/runtime/data.txt"), "DRIFT");
    return value;
  } }), /BUILD_SOURCE_BYTES_CHANGED/);
});
test("deployment symlinks and unexpected pnpm virtual stores are refused without flattening", async t => {
  for (const symlink of [true, false]) {
    const f = fixture(t);
    await assert.rejects(api(f, { run: async (...args) => {
      const value = await f.run(...args);
      if (!args[1].includes("--version")) {
        const dir = path.join(args[2], "deployment/node_modules");
        if (symlink) fs.symlinkSync("/etc", path.join(dir, "escape"));
        else put(dir, ".pnpm/unexpected/code.js", "code");
      } return value;
    } }), symlink ? /TREE_LINK_REFUSED/ : /UNEXPECTED_VIRTUAL_STORE_LAYOUT/);
  }
});
test("absolute build-stage paths in pnpm bin shims are not delivered", t => {
  const f = fixture(t), root = path.join(f.root, "deployed");
  put(root, ".bin/tool", `#!/bin/sh\nNODE_PATH=${f.root}/work/source/node_modules`, 0o755);
  assert.throws(() => deploymentInventory(root, f.root), /NON_RELOCATABLE_EXECUTABLE_SHIM/);
});
test("public pnpm inspection is a proposal, never an accepted review", t => {
  const f = fixture(t), proposal = inspectTool(f.tool), file = put(f.root, "proposal.json", proposal);
  assert.equal(proposal.inputApproval, "NOT_GRANTED");
  assert.throws(() => toolReview(f.tool, file, hash(fs.readFileSync(file))), /PNPM_TOOL_REVIEW_REQUIRED/);
});
test("changed Node policy is refused even when its filename and version look valid", t => {
  const f = fixture(t), value = JSON.parse(fs.readFileSync(f.options.nodeReceipt));
  value.executionPolicy.independentAppleTeamReference = "FAKE_APPROVAL";
  const file = put(f.root, "changed-node.json", value);
  assert.throws(() => nodeEvidence(file, hash(fs.readFileSync(file))), /SUCCESSFUL_APPROVED_NODE_RECEIPT_REQUIRED/);
});
test("no inherited credentials, preload, proxy or npm settings reach pnpm", t => {
  const previous = process.env.NODE_OPTIONS;
  process.env.NODE_OPTIONS = "--require=PRIVATE_PRELOAD";
  try {
    const env = childEnvironment("/private/new-stage");
    for (const key of ["NODE_OPTIONS", "DYLD_INSERT_LIBRARIES", "NODE_PATH", "ADMIN_KEY", "HTTPS_PROXY"])
      assert.equal(env[key], undefined);
    assert.equal(env.HOME, "/private/new-stage/home");
    assert.equal(env.npm_config_ignore_pnpmfile, "true");
    assert.equal(env.npm_config_ignore_scripts, "true");
    assert.equal(env.npm_config_prefer_symlinked_executables, "false");
  } finally { if (previous === undefined) delete process.env.NODE_OPTIONS; else process.env.NODE_OPTIONS = previous; }
});
test("argv pins production-only hoisted deployment, disables hooks and manager changes, no implicit network fallback", () => {
  const args = pnpmArguments("/private/stage", "@workspace/api-server", false);
  for (const flag of ["--config.ignore-scripts=true", "--config.ignore-pnpmfile=true",
    "--config.manage-package-manager-versions=false", "--config.frozen-lockfile=true",
    "--config.node-linker=hoisted", "--config.extend-node-path=false",
    "--config.prefer-symlinked-executables=false", "--legacy", "--prod", "--offline"])
    assert.ok(args.includes(flag), flag);
  assert.equal(pnpmArguments("/private/stage", "@workspace/api-server", true).includes("--offline"), false);
});
test("CLI refuses unknown actions, duplicate flags and network authority in a read-only plan", async () => {
  for (const args of [["--install"], ["--materialize", "--materialize"], ["--fetch", "--fetch"],
    ["--source", "/a", "--source", "/b"], ["--plan", "--fetch"]])
    await assert.rejects(main(args));
});
test("inventory refuses private names, key content, traversal, special files and case collisions", t => {
  const f = fixture(t);
  for (const [index, name, bytes] of [
    [1, ".env", "SECRET"], [2, "key.txt", ["-----BEGIN ", "PRIVATE KEY-----"].join("")],
  ]) {
    const dir = path.join(f.root, `unsafe-${index}`); put(dir, name, bytes);
    assert.throws(() => inventory(dir), /PRIVATE_/);
  }
  const collision = path.join(f.root, "collision"); put(collision, "FILE", "one"); put(collision, "file", "two");
  assert.throws(() => inventory(collision), /TREE_NAME_COLLISION/);
  for (const name of ["../escape", "/absolute", "a//b", "a\\b", "a/./b"])
    assert.throws(() => relative(name));
});

let realTool;
try {
  const entry = fs.realpathSync(execFileSync("which", ["pnpm"], { encoding: "utf8" }).trim());
  const root = path.dirname(path.dirname(entry));
  if (JSON.parse(fs.readFileSync(path.join(root, "package.json"))).version === "10.26.1") realTool = root;
} catch {}
test("actual pnpm offline deploy retains workspace assets/licenses and bins, omits dev deps, executes no hooks or package code",
  { skip: !realTool, timeout: 120000 }, async t => {
    const f = fixture(t, realTool);
    const before = inventory(f.build);
    const result = await api(f, { run: async (...args) => {
      try { return await runPnpm(...args); }
      catch (error) {
        if (fs.existsSync(args[3])) t.diagnostic(fs.readFileSync(args[3], "utf8").slice(-4000));
        throw error;
      }
    } });
    assert.equal(result.status, "PRODUCTION_DEPENDENCIES_STAGED_NOT_QUALIFIED");
    assert.deepEqual(inventory(f.build), before);
    const payload = path.join(f.output, "dependencies/node_modules");
    assert.equal(fs.readFileSync(path.join(payload, "@fixture/lib/data.txt"), "utf8"), "REQUIRED_RUNTIME_ASSET");
    assert.equal(fs.readFileSync(path.join(payload, "@fixture/lib/LICENSE"), "utf8"), "SYNTHETIC_LICENSE_MUST_BE_PRESERVED");
    assert.equal(fs.existsSync(path.join(payload, "@fixture/dev")), false);
    assert.ok(inventory(payload).files.some(row => row.path.endsWith("cli.js")));
    assert.equal(result.releaseReady, false);
  });

test("actual pnpm preserves a copied non-executable workspace bin without running it",
  { skip: !realTool, timeout: 120000 }, async t => {
    const f = fixture(t, realTool, false, 0o644);
    const original = read(path.join(f.build, "lib/runtime/cli.js"));
    const result = await api(f, { run: runPnpm });
    const changed = read(path.join(f.output, "work/source/lib/runtime/cli.js"));
    assert.equal(changed.sha256, original.sha256);
    assert.equal(original.mode, 0o644);
    assert.equal(changed.mode, 0o644);
    assert.equal(read(path.join(f.build, "lib/runtime/cli.js")).mode, 0o644);
    assert.equal(result.status, "PRODUCTION_DEPENDENCIES_STAGED_NOT_QUALIFIED");
  });

test("actual package-manager timeout terminates its private process group and retains a bounded private log",
  { timeout: 10000 }, async t => {
    const f = fixture(t), work = path.join(f.root, "runner");
    for (const dir of ["source", "home", "tmp"]) fs.mkdirSync(path.join(work, dir), { recursive: true, mode: 0o700 });
    const script = put(f.root, "hang.cjs", "setInterval(()=>{},1000);");
    const log = path.join(f.root, "timeout.log");
    await assert.rejects(runPnpm(script, [], work, log, 100), /PNPM_TIMEOUT/);
    assert.equal(fs.statSync(log).mode & 0o777, 0o600);
  });
