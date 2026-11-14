#!/usr/bin/env node
// Produce a dependency candidate with pinned pnpm, not a signed/approved release.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import { hash, insist, within, relative, directory, read, json, inventory,
  copyRows, toolReview, inspectTool } from "./production-dependency-inputs.mjs";
import { workspacePolicy } from "./retained-build-compatibility.mjs";

const { inspectSource, readInput } = createRequire(import.meta.url)("../mac-isolated-build-source.cjs");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const NODE_POLICY = JSON.parse(fs.readFileSync(path.join(HERE, "NODE_BUILD_EXECUTION_POLICY.json")));
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const API = "artifacts/api-server";
const flags = {
  "--source": "source", "--expected-source": "expectedSource", "--build-source": "buildSource",
  "--build-records": "buildRecords", "--build-receipt-sha256": "buildReceiptSha256",
  "--pnpm-root": "pnpmRoot", "--pnpm-review": "pnpmReview", "--pnpm-review-sha256": "pnpmReviewSha256",
  "--node-receipt": "nodeReceipt", "--node-receipt-sha256": "nodeReceiptSha256", "--output": "output",
  "--compatibility-policy": "compatibilityPolicy",
  "--compatibility-policy-sha256": "compatibilityPolicySha256",
};

function buildInputs(options) {
  const snapshot = inspectSource(options.source, options.expectedSource, os.homedir());
  const source = directory(options.buildSource), records = directory(options.buildRecords);
  insist(!within(snapshot.source, source) && !within(source, snapshot.source), "SEPARATE_BUILD_REQUIRED");
  const receipt = json(path.join(records, "build-receipt.json"), options.buildReceiptSha256).value;
  insist(receipt.schema === "gp.mac-hub.isolated-build.v1" &&
    receipt.status === "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED" &&
    receipt.sourceCommit === snapshot.pin && receipt.originalSourceReverification === "PASS" &&
    receipt.installHooks === "DISABLED" && receipt.platform === "darwin" &&
    receipt.architecture === "arm64" && receipt.productionReady === false, "MATCHING_COMPLETED_MAC_BUILD_REQUIRED");
  const post = json(path.join(records, "postbuild-source-inventory.json"),
    receipt.postbuildSourceInventorySha256).value;
  const artifacts = json(path.join(records, "build-artifact-inventory.json"),
    receipt.artifactInventorySha256).value;
  insist(Array.isArray(post) && post.length === snapshot.rows.length &&
    Array.isArray(artifacts) && artifacts.length === receipt.artifactCount &&
    artifacts.length <= 100000, "COMPLETE_BUILD_INVENTORIES_REQUIRED");
  const byPath = new Map(post.map(row => [relative(row.path), row]));
  insist(byPath.size === post.length, "DUPLICATE_BUILD_SOURCE_ROW");
  const changes = new Map((receipt.generatedSourceChanges ?? []).map(row => [row.path, row]));
  const rows = [];
  for (const original of snapshot.rows) {
    const row = byPath.get(original.path);
    insist(row && row.mode === original.mode && /^[a-f0-9]{64}$/.test(row.sha256) &&
      Number.isSafeInteger(row.bytes) && row.bytes >= 0, "BUILD_SOURCE_ROW_MISMATCH");
    if (row.sha256 !== original.sha256) {
      const change = changes.get(row.path);
      insist(change?.beforeSha256 === original.sha256 && change.afterSha256 === row.sha256,
        "UNRECORDED_BUILD_SOURCE_CHANGE");
    }
    if (row.mode === "120000") {
      // The maintained source inspector admits only its one known public link.
      const target = path.join(source, row.path);
      insist(fs.lstatSync(target).isSymbolicLink() &&
        hash(Buffer.from(fs.readlinkSync(target))) === row.sha256, "BUILD_SOURCE_LINK_CHANGED");
      readInput(snapshot.source, original);
      rows.push({ path: row.path, link: fs.readlinkSync(target), sha256: row.sha256 });
    } else {
      const item = read(path.join(source, row.path));
      insist(item.sha256 === row.sha256 && item.bytes.length === row.bytes &&
        item.mode === (row.mode === "100755" ? 0o755 : 0o644), "BUILD_SOURCE_BYTES_CHANGED");
      if (row.path.endsWith(".npmrc"))
        insist(!/(?:_auth|password|username|certfile|keyfile)\s*=|https?:\/\/[^/\s]+@/i.test(item.bytes),
          "CREDENTIAL_PACKAGE_CONFIGURATION_REFUSED");
      rows.push({ path: row.path, size: row.bytes, sha256: row.sha256, mode: item.mode });
    }
  }
  const seen = new Set(rows.map(row => row.path));
  for (const row of artifacts) {
    relative(row.path);
    insist(!seen.has(row.path), "ARTIFACT_SOURCE_COLLISION"); seen.add(row.path);
    const item = read(path.join(source, row.path));
    insist(item.sha256 === row.sha256 && item.bytes.length === row.bytes, "COMPILED_ARTIFACT_CHANGED");
    rows.push({ path: row.path, size: row.bytes, sha256: row.sha256, mode: item.mode });
  }
  insist(rows.length <= 100000 && rows.reduce((sum, row) => sum + (row.size ?? 0), 0) <= 2 * 1024 ** 3,
    "BUILD_SNAPSHOT_LIMIT");
  const api = JSON.parse(read(path.join(source, API, "package.json"), 2 * 1024 ** 2).bytes);
  const root = JSON.parse(read(path.join(source, "package.json"), 2 * 1024 ** 2).bytes);
  insist(/^@workspace\/[a-z0-9._-]+$/.test(api.name ?? ""), "PINNED_WORKSPACE_POLICY_REQUIRED");
  const policy = workspacePolicy({ options, snapshot, source, receipt, root,
    preparationNode: NODE_POLICY.release.slice(1) });
  insist(rows.some(row => row.path === `${API}/dist/index.mjs`), "COMPILED_API_ENTRY_REQUIRED");
  return { snapshot, source, records, rows, receipt, policy, apiName: api.name };
}

export function nodeEvidence(file, pin) {
  const value = json(file, pin).value;
  insist(value.schema === "gp.mac-hub.private-build-node-qualification.v1" &&
    value.status === "PRIVATE_NODE_AND_STATIC_API_REVIEW_COMPLETED_CLOSURE_REQUIRED" &&
    value.phase === "FINISHED" && value.receiptWritten === true && value.nodeExecuted === true &&
    value.syntheticFixturePassed === true && value.appleSignature?.strictVerificationPassed === true &&
    value.parserExecuted === true &&
    isDeepStrictEqual(value.executionPolicy, NODE_POLICY), "SUCCESSFUL_APPROVED_NODE_RECEIPT_REQUIRED");
  insist(/^~\/GuardianPosse-Node-build-runtime\.[a-z0-9_]+$/.test(value.privateRuntimeFolder ?? ""),
    "PRIVATE_NODE_FOLDER_REQUIRED");
  return value;
}

function preflight(options) {
  insist(["plan", "materialize"].includes(options.mode) &&
    Object.keys(options).every(key => ["mode", "fetch", ...Object.values(flags)].includes(key)),
    "EXPLICIT_DEPENDENCY_MODE_REQUIRED");
  insist(options.mode !== "plan" || (!options.output && !options.fetch), "PLAN_IS_READ_ONLY");
  const build = buildInputs(options);
  const tool = toolReview(directory(options.pnpmRoot), options.pnpmReview, options.pnpmReviewSha256);
  if (build.policy.basis === "EXACT_RETAINED_SOURCE_EXTERNAL_POLICY")
    insist(tool.files.find(row => row.path === tool.entry)?.sha256 === build.policy.pnpmEntrySha256,
      "RETAINED_PNPM_ENTRY_DIFFERS_FROM_REVIEWED_TOOL");
  const node = nodeEvidence(options.nodeReceipt, options.nodeReceiptSha256);
  return { ...build, tool, node };
}

export function pnpmArguments(work, apiName, fetch) {
  return [
    "--config.ignore-scripts=true", "--config.ignore-pnpmfile=true",
    "--config.manage-package-manager-versions=false", "--config.frozen-lockfile=true",
    "--config.node-linker=hoisted", "--config.extend-node-path=false",
    "--config.prefer-symlinked-executables=false",
    "--config.registry=https://registry.npmjs.org/", "--config.use-store-server=false",
    `--config.store-dir=${path.join(work, "store")}`, `--config.cache-dir=${path.join(work, "cache")}`,
    `--config.state-dir=${path.join(work, "state")}`,
    `--filter=${apiName}`, "deploy", "--legacy", "--prod", ...(fetch ? [] : ["--offline"]),
    path.join(work, "deployment"),
  ];
}

export function childEnvironment(work) {
  return {
    PATH: path.dirname(process.execPath) + ":/usr/bin:/bin:/usr/sbin:/sbin",
    HOME: path.join(work, "home"), TMPDIR: path.join(work, "tmp"), CI: "true",
    LANG: "C", LC_ALL: "C", TZ: "UTC", PNPM_HOME: path.join(work, "home"),
    XDG_CACHE_HOME: path.join(work, "cache"), XDG_CONFIG_HOME: path.join(work, "config"),
    XDG_DATA_HOME: path.join(work, "data"), XDG_STATE_HOME: path.join(work, "state"),
    NPM_CONFIG_USERCONFIG: path.join(work, "empty.npmrc"),
    NPM_CONFIG_GLOBALCONFIG: path.join(work, "empty.npmrc"),
    // pnpm can load project hooks during early startup, before command config flags.
    npm_config_ignore_pnpmfile: "true", npm_config_ignore_scripts: "true",
    npm_config_prefer_symlinked_executables: "false", npm_config_extend_node_path: "false",
  };
}

export async function runPnpm(cli, args, work, log, timeout = 600000) {
  const child = spawn(process.execPath,
    ["--no-addons", "--disable-proto=throw", "--no-global-search-paths", cli, ...args],
    { cwd: path.join(work, "source"), env: childEnvironment(work),
      detached: true, stdio: ["ignore", "pipe", "pipe"] });
  const chunks = []; let bytes = 0, reason, closed = false;
  const kill = () => { if (child.pid) { try { process.kill(-child.pid, "SIGKILL"); }
    catch (e) { if (e.code !== "ESRCH") reason = "PNPM_TERMINATION_UNKNOWN"; } } };
  let deadline, termination;
  try {
    const code = await new Promise((resolve, reject) => {
      const stop = why => {
        reason ??= why; kill();
        termination ??= setTimeout(() => reject(Error("PNPM_TERMINATION_UNKNOWN")), 5000);
      };
      deadline = setTimeout(() => stop("PNPM_TIMEOUT"), timeout);
      for (const stream of [child.stdout, child.stderr]) stream.on("data", data => {
        bytes += data.length;
        if (bytes > 1024 * 1024) stop("PNPM_OUTPUT_LIMIT");
        else chunks.push(data);
      });
      child.on("error", () => stop("PNPM_SPAWN_FAILED"));
      child.on("close", code => { closed = true; resolve(code); });
    });
    insist(!reason && code === 0, reason ?? "PNPM_DEPLOYMENT_FAILED");
    return Buffer.concat(chunks).toString("utf8");
  } finally {
    clearTimeout(deadline); clearTimeout(termination); kill();
    fs.writeFileSync(log, Buffer.concat(chunks), { flag: "wx", mode: 0o600 });
    insist(closed, "PNPM_TERMINATION_UNKNOWN");
  }
}

// Metadata is retained outside the payload, never renamed into a dependency.
export function deploymentInventory(root, work) {
  const inspected = inventory(root);
  const metadata = new Set([".modules.yaml", ".pnpm/lock.yaml"]);
  for (const row of inspected.files) {
    insist(!row.path.startsWith(".pnpm/") || metadata.has(row.path), "UNEXPECTED_VIRTUAL_STORE_LAYOUT");
    // Do not deliver pnpm shims with hard-coded paths back into the build stage.
    if (row.path.startsWith(".bin/"))
      insist(!read(path.join(root, row.path), 1024 * 1024).bytes.includes(Buffer.from(work)),
        "NON_RELOCATABLE_EXECUTABLE_SHIM");
  }
  return { ...inspected, metadata: inspected.files.filter(f => metadata.has(f.path)),
    files: inspected.files.filter(f => !metadata.has(f.path)) };
}

export function verifyRuntime(prepared) {
  insist(process.platform === "darwin" && process.arch === "arm64" && process.getuid() !== 0 &&
    process.versions.node === NODE_POLICY.release.slice(1), "QUALIFIED_ARM64_MAC_REQUIRED");
  const expectedNode = path.join(os.homedir(), prepared.node.privateRuntimeFolder.slice(2), "node");
  insist(process.execPath === expectedNode && read(expectedNode).sha256 === NODE_POLICY.memberSha256,
    "APPROVED_PRIVATE_NODE_EXECUTABLE_REQUIRED");
}

// This is assembly input data, not an approval or a resource-review document.
export function dependencyFileMap(root, files, sourceCommit) {
  return { schema: "gp.native-hub-dependency-file-map.v1", sourceCommit,
    files: files.map(row => ({ input: path.join(root, row.path),
      path: `hub/${API}/node_modules/${row.path}`, size: row.size,
      sha256: row.sha256, mode: row.mode })) };
}

// The second argument is dependency injection for source fixtures, never CLI options.
export async function materializeDependencies(options, { runtime = verifyRuntime, run = runPnpm } = {}) {
  const prepared = preflight(options);
  const report = {
    schema: "gp.production-dependency-bundle.v1", status: "DEPENDENCY_PLAN_NOT_EXECUTED",
    sourceCommit: prepared.snapshot.pin, buildReceiptSha256: options.buildReceiptSha256,
    workspacePolicy: prepared.policy,
    producerModules: ["materialize-production-dependencies.mjs", "production-dependency-inputs.mjs",
      "retained-build-compatibility.mjs"]
      .map(name => ({ path: name, sha256: read(path.join(HERE, name)).sha256 })),
    pnpmToolReviewSha256: options.pnpmReviewSha256, nodeReceiptSha256: options.nodeReceiptSha256,
    apiPackage: prepared.apiName, pnpm: "10.26.1", layout: "PNPM_HOISTED_REGULAR_FILES",
    networkMode: options.fetch ? "EXPLICIT_REGISTRY_DOWNLOADS" : "OFFLINE_NO_FALLBACK",
    compiledSourceBinding: "PINNED_OPERATOR_BUILD_RECORDS_NOT_INDEPENDENT_ATTESTATION",
    dependencyClosure: "NOT_QUALIFIED", nativeCompatibility: "NOT_TESTED",
    payloadExecuted: false, installHooks: "DISABLED", inputApproval: "NOT_GRANTED",
    sourceInputsModified: false, servicesChanged: false, signingPerformed: false,
    installed: false, published: false, releaseReady: false,
    limitations: [
      "A successful pnpm deployment is not a complete static/dynamic import, native ABI or data-asset proof.",
      "Hoisted deployment is new candidate layout; do not claim identical pnpm-store module identity semantics.",
      "All package-manager hooks stay disabled; packages needing generated assets require explicit review.",
      "Only production dependencies are produced, not the full Hub resources, Node license or signed app.",
      "Operator/tool review hashes are not signatures or independent toolchain attestation.",
      "Private environment and process bounds are not an OS filesystem or network sandbox.",
    ],
  };
  if (options.mode === "plan") return report;
  runtime(prepared);
  insist(typeof options.output === "string" && path.isAbsolute(options.output), "NEW_OUTPUT_REQUIRED");
  const output = path.resolve(options.output);
  directory(path.dirname(output));
  insist(fs.statSync(path.dirname(output)).uid === process.getuid(), "OWNED_OUTPUT_PARENT_REQUIRED");
  for (const input of [prepared.snapshot.source, prepared.source, prepared.records, options.pnpmRoot,
    path.join(os.homedir(), prepared.node.privateRuntimeFolder.slice(2))])
    insist(!within(input, output) && !within(output, input), "SEPARATE_OUTPUT_REQUIRED");
  for (const file of [options.nodeReceipt, options.pnpmReview, options.compatibilityPolicy].filter(Boolean))
    insist(!within(output, file), "SEPARATE_OUTPUT_REQUIRED");
  fs.mkdirSync(output, { mode: 0o700 }); // Exclusive; never reuse or remove an earlier attempt.
  const receipt = path.join(output, "dependency-bundle-receipt.json");
  const record = () => fs.writeFileSync(receipt, JSON.stringify(report, null, 2) + "\n", { mode: 0o600 });
  report.status = "DEPENDENCY_BUNDLE_STARTED"; record();
  try {
    const work = path.join(output, "work");
    for (const name of ["", "source", "tool", "home", "tmp", "cache", "config", "data", "state", "store"])
      fs.mkdirSync(path.join(work, name), { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(work, "empty.npmrc"), "", { flag: "wx", mode: 0o600 });
    copyRows(prepared.source, path.join(work, "source"), prepared.rows.filter(row => !row.link));
    for (const row of prepared.rows.filter(row => row.link)) {
      const target = path.join(work, "source", row.path);
      fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
      fs.symlinkSync(row.link, target);
    }
    copyRows(options.pnpmRoot, path.join(work, "tool"), prepared.tool.files);
    const lock = path.join(work, "source", "pnpm-lock.yaml"), lockPin = read(lock).sha256;
    const cli = path.join(work, "tool", prepared.tool.entry);
    report.phase = "PNPM_VERSION"; report.pnpmExecutionAttempted = true; record();
    runtime(prepared);
    insist((await run(cli, ["--config.ignore-pnpmfile=true",
      "--config.manage-package-manager-versions=false", "--version"], work,
      path.join(output, "pnpm-version.log"))).trim() === "10.26.1", "PNPM_VERSION_MISMATCH");
    report.phase = "PRODUCTION_DEPLOYMENT"; record();
    runtime(prepared);
    await run(cli, pnpmArguments(work, prepared.apiName, options.fetch), work,
      path.join(output, "pnpm-deployment.log"));
    insist(read(lock).sha256 === lockPin, "FROZEN_LOCKFILE_CHANGED");
    for (const row of prepared.rows) {
      const file = path.join(work, "source", row.path);
      if (row.link) insist(fs.lstatSync(file).isSymbolicLink() &&
        hash(Buffer.from(fs.readlinkSync(file))) === row.sha256, "STAGED_SOURCE_DRIFT");
      else {
        const item = read(file);
        insist(item.sha256 === row.sha256 && item.mode === row.mode, "STAGED_SOURCE_DRIFT");
      }
    }
    const deployed = path.join(work, "deployment", "node_modules");
    const candidate = deploymentInventory(deployed, work);
    const target = path.join(output, "dependencies", "node_modules");
    fs.mkdirSync(target, { recursive: true, mode: 0o700 });
    copyRows(deployed, target, candidate.files);
    insist(equal(inventory(target).files, candidate.files), "DEPENDENCY_OUTPUT_DRIFT");
    insist(equal(inventory(path.join(work, "tool")).files, prepared.tool.files), "STAGED_TOOL_DRIFT");
    const after = preflight(options);
    insist(equal(after.rows, prepared.rows), "RETAINED_BUILD_DRIFT");
    insist(equal(after.policy, prepared.policy), "RETAINED_COMPATIBILITY_POLICY_DRIFT");
    insist(equal(deploymentInventory(deployed, work).files, candidate.files), "DEPLOYMENT_DRIFT");
    runtime(prepared);
    const proposal = {
      schema: "gp.production-dependency-review-proposal.v1", sourceCommit: prepared.snapshot.pin,
      files: candidate.files, excludedInstallerMetadata: candidate.metadata,
      inputApproval: "NOT_GRANTED", dependencyClosure: "NOT_QUALIFIED",
    };
    const bytes = Buffer.from(JSON.stringify(proposal, null, 2) + "\n");
    fs.writeFileSync(path.join(output, "dependency-review-proposal.json"), bytes, { flag: "wx", mode: 0o600 });
    const mapBytes = Buffer.from(JSON.stringify(
      dependencyFileMap(target, candidate.files, prepared.snapshot.pin), null, 2) + "\n");
    fs.writeFileSync(path.join(output, "dependency-file-map.json"), mapBytes, { flag: "wx", mode: 0o600 });
    report.dependencyFileMapSha256 = hash(mapBytes);
    report.status = "PRODUCTION_DEPENDENCIES_STAGED_NOT_QUALIFIED";
    report.phase = "FINISHED"; report.fileCount = candidate.files.length;
    report.packageManifestCount = candidate.files.filter(row =>
      row.path.endsWith("/package.json")).length;
    report.resourcePolicyFindings = candidate.files.filter(row =>
      /\.(?:pem|key|sqlite3?|db)$/i.test(row.path)).map(row => ({
      path: row.path, sha256: row.sha256, status: "SEPARATE_NATIVE_RESOURCE_REVIEW_REQUIRED",
    }));
    report.proposalSha256 = hash(bytes); record();
    return report;
  } catch (error) {
    report.status = "DEPENDENCY_BUNDLE_STOPPED_PRESERVE_OUTPUT";
    report.reason = /^[A-Z0-9_]+$/.test(error.message) ? error.message : "DEPENDENCY_BUNDLE_FAILED";
    record(); throw error;
  }
}

export async function main(args) {
  if (args.length === 2 && args[0] === "--inspect-pnpm") return inspectTool(args[1]);
  const options = {};
  for (let i = 0; i < args.length; i++) {
    if (["--plan", "--materialize"].includes(args[i])) {
      insist(!options.mode, "DUPLICATE_MODE"); options.mode = args[i].slice(2);
    } else if (args[i] === "--fetch") {
      insist(!options.fetch, "DUPLICATE_NETWORK_AUTHORITY"); options.fetch = true;
    } else {
      const key = Object.hasOwn(flags, args[i]) && flags[args[i]];
      insist(key && !Object.hasOwn(options, key) && args[i + 1] &&
        !args[i + 1].startsWith("--"), "INVALID_ARGUMENT");
      options[key] = args[++i];
    }
  }
  return materializeDependencies(options);
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try { console.log(JSON.stringify(await main(process.argv.slice(2)), null, 2)); }
  catch {
    console.error("DEPENDENCY_BUNDLE_REFUSED: preserve inputs and any new output; review the private receipt.");
    process.exitCode = 1;
  }
}
