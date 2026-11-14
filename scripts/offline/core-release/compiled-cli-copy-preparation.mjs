#!/usr/bin/env node
// A new, separately reviewed producer: never changes the historical producer.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { materializeDependencies, nodeEvidence, verifyRuntime, runPnpm } from "./materialize-production-dependencies.mjs";
import { copyRows, directory, hash, insist, json, read, relative, within } from "./production-dependency-inputs.mjs";

const APPROVED = "OPERATOR_APPROVED_EXACT_COMPILED_CLI_COPY_MODE";
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const exactKeys = (value, keys) => value && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).sort().join("\0") === keys.sort().join("\0");
const FLAGS = {
  "--source": "source", "--expected-source": "expectedSource", "--build-source": "buildSource",
  "--build-records": "buildRecords", "--build-receipt-sha256": "buildReceiptSha256",
  "--pnpm-root": "pnpmRoot", "--pnpm-review": "pnpmReview", "--pnpm-review-sha256": "pnpmReviewSha256",
  "--node-receipt": "nodeReceipt", "--node-receipt-sha256": "nodeReceiptSha256", "--output": "output",
  "--compatibility-policy": "compatibilityPolicy", "--compatibility-policy-sha256": "compatibilityPolicySha256",
  "--copy-mode-policy": "copyModePolicy", "--copy-mode-policy-sha256": "copyModePolicySha256",
  "--stopped-receipt": "stoppedReceipt",
};

function baselineOptions(options) {
  const { copyModePolicy, copyModePolicySha256, stoppedReceipt, ...base } = options;
  return base;
}

function verifyRows(root, rows) {
  for (const row of rows) {
    const file = path.join(root, row.path);
    if (row.link !== undefined) {
      directory(path.dirname(file));
      insist(fs.lstatSync(file).isSymbolicLink() && fs.readlinkSync(file) === row.link &&
        hash(Buffer.from(row.link)) === row.sha256, "COPY_MODE_SOURCE_LINK_DRIFT");
    } else {
      const item = read(file);
      insist(item.sha256 === row.sha256 && item.bytes.length === row.size && item.mode === row.mode,
        "COPY_MODE_SOURCE_DRIFT");
    }
  }
}

async function review(options) {
  insist(["plan", "materialize"].includes(options.mode) &&
    Object.keys(options).every(k => ["mode", "fetch", ...Object.values(FLAGS)].includes(k)),
    "EXPLICIT_COPY_MODE_PREPARATION_REQUIRED");
  insist(options.mode !== "plan" || (!options.fetch && !options.output), "PLAN_IS_READ_ONLY");
  const policy = json(options.copyModePolicy, options.copyModePolicySha256).value;
  insist(exactKeys(policy, ["schema", "approval", "executionAuthorized", "purpose", "sourceCommit",
    "buildReceiptSha256", "stoppedDependencyReceiptSha256", "declaredBin", "rule", "requirements",
    "notAuthorized", "producerSupport", "nativeCompatibility", "releaseReady"]) &&
    policy.schema === "gp.dependency-compiled-cli-copy-mode-policy.v1" &&
    ["NOT_GRANTED", APPROVED].includes(policy.approval) && policy.executionAuthorized === false &&
    policy.purpose === "EXACT_COMPILED_CLI_MODE_IN_FUTURE_PRIVATE_COPY_ONLY" &&
    ["PROPOSED_NOT_IMPLEMENTED", "IMPLEMENTED_NOT_NATIVE_QUALIFIED"].includes(policy.producerSupport) &&
    policy.nativeCompatibility === "NOT_QUALIFIED" && policy.releaseReady === false &&
    Array.isArray(policy.requirements) && policy.requirements.every(s => typeof s === "string") &&
    Array.isArray(policy.notAuthorized) && policy.notAuthorized.every(s => typeof s === "string"),
    "EXACT_COPY_MODE_POLICY_REQUIRED");
  insist(policy.sourceCommit === options.expectedSource && /^[a-f0-9]{40}$/.test(policy.sourceCommit) &&
    policy.buildReceiptSha256 === options.buildReceiptSha256, "COPY_MODE_POLICY_IDENTITY_MISMATCH");
  const { rule, declaredBin: bin } = policy;
  insist(exactKeys(rule, ["path", "kind", "bytes", "sha256", "retainedExecutableObserved",
    "futurePrivateCopyMode", "historicalCompiledModeAttested"]) &&
    rule.kind === "regular_file" && Number.isSafeInteger(rule.bytes) && rule.bytes > 0 &&
    rule.bytes <= 512 * 1024 ** 2 && /^[a-f0-9]{64}$/.test(rule.sha256 ?? "") &&
    rule.retainedExecutableObserved === false && rule.futurePrivateCopyMode === "0755" &&
    rule.historicalCompiledModeAttested === false, "EXACT_COMPILED_COPY_MODE_RULE_REQUIRED");
  relative(rule.path);
  insist(exactKeys(bin, ["manifest", "manifestSha256", "command", "target"]) &&
    /^[a-f0-9]{64}$/.test(bin.manifestSha256 ?? "") &&
    /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(bin.command ?? "") &&
    relative(bin.manifest).endsWith("/package.json") &&
    path.posix.join(path.posix.dirname(bin.manifest), relative(bin.target)) === rule.path,
    "EXACT_DECLARED_BIN_REQUIRED");
  const stopped = json(options.stoppedReceipt, policy.stoppedDependencyReceiptSha256).value;
  insist(stopped.schema === "gp.production-dependency-bundle.v1" &&
    stopped.status === "DEPENDENCY_BUNDLE_STOPPED_PRESERVE_OUTPUT" &&
    stopped.phase === "PRODUCTION_DEPLOYMENT" && stopped.reason === "STAGED_SOURCE_DRIFT" &&
    stopped.pnpmExecutionAttempted === true && stopped.payloadExecuted === false &&
    stopped.releaseReady === false && stopped.sourceCommit === policy.sourceCommit &&
    stopped.buildReceiptSha256 === policy.buildReceiptSha256, "EXACT_STOPPED_ATTEMPT_REQUIRED");
  const { output, fetch, ...base } = baselineOptions(options);
  // Reuse every unchanged source, build, tool, runtime-receipt and compatibility gate.
  const originalPlan = await materializeDependencies({ ...base, mode: "plan" });
  const receipt = json(path.join(options.buildRecords, "build-receipt.json"), options.buildReceiptSha256).value;
  const post = json(path.join(options.buildRecords, "postbuild-source-inventory.json"),
    receipt.postbuildSourceInventorySha256).value;
  const artifacts = json(path.join(options.buildRecords, "build-artifact-inventory.json"),
    receipt.artifactInventorySha256).value;
  insist(!post.some(row => row.path === rule.path) &&
    artifacts.filter(row => row.path === rule.path && row.sha256 === rule.sha256 &&
      row.bytes === rule.bytes).length === 1, "EXACT_COMPILED_ARTIFACT_REQUIRED");
  const manifestRow = post.find(row => row.path === bin.manifest);
  insist(manifestRow?.sha256 === bin.manifestSha256 &&
    read(path.join(options.source, bin.manifest)).sha256 === bin.manifestSha256,
    "COPY_MODE_MANIFEST_SOURCE_MISMATCH");
  const manifest = json(path.join(options.buildSource, bin.manifest), bin.manifestSha256).value;
  insist(manifest.bin && typeof manifest.bin === "object" &&
    manifest.bin[bin.command] === bin.target, "DECLARED_COMPILED_BIN_MISMATCH");
  const rows = post.map(row => row.mode === "120000" ?
    { path: row.path, link: fs.readlinkSync(path.join(options.buildSource, row.path)), sha256: row.sha256 } :
    { path: row.path, size: row.bytes, sha256: row.sha256, mode: row.mode === "100755" ? 0o755 : 0o644 });
  for (const row of artifacts) rows.push({ path: row.path, size: row.bytes, sha256: row.sha256,
    mode: read(path.join(options.buildSource, row.path)).mode });
  verifyRows(options.buildSource, rows);
  insist(rows.find(row => row.path === rule.path)?.mode === 0o644,
    "RETAINED_COMPILED_EXECUTABLE_STATE_MISMATCH");
  const expected = rows.map(row => row.path === rule.path ? { ...row, mode: 0o755 } : { ...row });
  return { policy, rows, expected, originalPlan };
}

function normalizeFreshCopy(root, rule) {
  const file = path.join(root, rule.path), before = read(file), st = fs.lstatSync(file);
  insist(before.sha256 === rule.sha256 && before.bytes.length === rule.bytes && before.mode === 0o644 &&
    st.uid === process.getuid() && st.nlink === 1 && (st.mode & 0o7777) === 0o644,
    "FRESH_PRIVATE_COMPILED_COPY_REQUIRED");
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const opened = fs.fstatSync(fd);
    const descriptorHash = () => {
      const bytes = Buffer.alloc(rule.bytes);
      for (let offset = 0; offset < bytes.length;) {
        const count = fs.readSync(fd, bytes, offset, bytes.length - offset, offset);
        insist(count > 0, "COMPILED_COPY_TRUNCATED");
        offset += count;
      }
      return hash(bytes);
    };
    insist(opened.dev === st.dev && opened.ino === st.ino && opened.nlink === 1 &&
      opened.size === rule.bytes && descriptorHash() === rule.sha256, "COMPILED_COPY_IDENTITY_CHANGED");
    fs.fchmodSync(fd, 0o755);
    const after = read(file), current = fs.lstatSync(file), held = fs.fstatSync(fd);
    insist([current, held].every(s => s.dev === st.dev && s.ino === st.ino && s.nlink === 1 &&
      (s.mode & 0o7777) === 0o755) && after.sha256 === rule.sha256 &&
      after.bytes.length === rule.bytes && after.mode === 0o755 &&
      descriptorHash() === rule.sha256, "COMPILED_COPY_NORMALIZATION_DRIFT");
  } finally { fs.closeSync(fd); }
}

// Runtime/run injections are source-fixture dependencies, never CLI bypass flags.
export async function prepareCompiledCliCopy(options, { runtime = verifyRuntime, run = runPnpm } = {}) {
  const prepared = await review(options), { policy, rows, expected } = prepared;
  const report = {
    schema: "gp.production-dependency-compiled-cli-copy.v1",
    status: "COMPILED_CLI_COPY_PLAN_NOT_EXECUTED", policyGrantsExecution: false,
    approvalRequired: policy.approval !== APPROVED, copyModePolicySha256: options.copyModePolicySha256,
    sourceCommit: policy.sourceCommit, buildReceiptSha256: policy.buildReceiptSha256,
    modePreparationModuleSha256: read(fileURLToPath(import.meta.url)).sha256,
    stoppedDependencyReceiptSha256: policy.stoppedDependencyReceiptSha256,
    compiledModeBasis: "CURRENT_RETAINED_FILE_NOT_HISTORICAL_MODE_ATTESTATION",
    originalPlan: prepared.originalPlan, transformations: [],
    originalRetainedInputsReverification: "NOT_COMPLETED",
    packageManagerExecutionAttempted: false, applicationExecuted: false, signingPerformed: false,
    servicesChanged: false, installed: false, published: false,
    nativeCompatibility: "NOT_QUALIFIED", releaseReady: false,
  };
  if (options.mode === "plan") return report;
  insist(policy.approval === APPROVED, "SEPARATE_EXACT_COPY_MODE_POLICY_APPROVAL_REQUIRED");
  const node = nodeEvidence(options.nodeReceipt, options.nodeReceiptSha256);
  runtime({ node });
  insist(typeof options.output === "string" && path.isAbsolute(options.output), "NEW_OUTPUT_REQUIRED");
  const output = path.resolve(options.output);
  directory(path.dirname(output));
  insist(fs.statSync(path.dirname(output)).uid === process.getuid(), "OWNED_OUTPUT_PARENT_REQUIRED");
  const nodeRoot = path.join(os.homedir(), node.privateRuntimeFolder.slice(2));
  for (const input of [options.source, options.buildSource, options.buildRecords, options.pnpmRoot,
    nodeRoot, path.dirname(options.stoppedReceipt)])
    insist(!within(input, output) && !within(output, input), "SEPARATE_OUTPUT_REQUIRED");
  for (const file of [options.copyModePolicy, options.nodeReceipt, options.pnpmReview,
    options.compatibilityPolicy].filter(Boolean))
    insist(!within(output, file), "SEPARATE_OUTPUT_REQUIRED");
  fs.mkdirSync(output, { mode: 0o700 }); // New claim. Never reuse either consumed attempt.
  const receiptFile = path.join(output, "copy-mode-preparation-receipt.json");
  const record = () => fs.writeFileSync(receiptFile, JSON.stringify(report, null, 2) + "\n", { mode: 0o600 });
  report.status = "COMPILED_CLI_COPY_PREPARATION_STARTED";
  record();
  try {
    const normalized = path.join(output, "normalized-build-source");
    fs.mkdirSync(normalized, { mode: 0o700 });
    copyRows(options.buildSource, normalized, rows.filter(row => row.link === undefined));
    for (const row of rows.filter(row => row.link !== undefined)) {
      const file = path.join(normalized, row.path);
      fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
      fs.symlinkSync(row.link, file);
    }
    verifyRows(normalized, rows);
    normalizeFreshCopy(normalized, policy.rule);
    verifyRows(normalized, expected);
    verifyRows(options.buildSource, rows);
    const inputInventory = JSON.stringify({ schema: "gp.compiled-cli-copy-input-inventory.v1", rows }) + "\n";
    fs.writeFileSync(path.join(output, "copy-input-inventory.json"), inputInventory, { flag: "wx", mode: 0o600 });
    const transition = {
      schema: "gp.compiled-cli-copy-transformation.v1", sourceCommit: policy.sourceCommit,
      buildReceiptSha256: policy.buildReceiptSha256, copyModePolicySha256: options.copyModePolicySha256,
      inputInventorySha256: hash(Buffer.from(inputInventory)),
      normalizedInventorySha256: hash(Buffer.from(JSON.stringify(expected))),
      path: policy.rule.path, sha256: policy.rule.sha256, bytes: policy.rule.bytes,
      fromCurrentRetainedCopyMode: "0644", toPrivateCopyMode: "0755",
      historicalCompiledModeAttested: false, appliedTo: "FRESH_PRIVATE_COPY_ONLY",
    };
    const transitionBytes = JSON.stringify(transition, null, 2) + "\n";
    fs.writeFileSync(path.join(output, "compiled-cli-copy-transformation.json"), transitionBytes,
      { flag: "wx", mode: 0o600 });
    report.transformations = [transition];
    report.copyTransformationSha256 = hash(Buffer.from(transitionBytes));
    report.status = "COMPILED_CLI_NORMALIZED_COPY_VERIFIED_NOT_QUALIFIED";
    record();
    runtime({ node });
    const downstreamOutput = path.join(output, "dependency-candidate");
    report.packageManagerExecutionAttempted = null;
    record();
    const downstream = await materializeDependencies({ ...baselineOptions(options),
      buildSource: normalized, output: downstreamOutput }, { runtime, run });
    report.dependencyReceipt = downstream;
    report.packageManagerExecutionAttempted = downstream.pnpmExecutionAttempted;
    const after = await review(options);
    insist(same(after.rows, rows) && same(after.policy, policy), "ORIGINAL_COPY_MODE_INPUT_DRIFT");
    report.originalRetainedInputsReverification = "PASS";
    report.status = "MODE_AWARE_DEPENDENCY_CANDIDATE_NOT_QUALIFIED";
    record();
    return report;
  } catch (error) {
    report.status = "COMPILED_CLI_COPY_STOPPED_PRESERVE_OUTPUT";
    report.reason = /^[A-Z0-9_]+$/.test(error.message) ? error.message : "COMPILED_CLI_COPY_PREPARATION_FAILED";
    try {
      const downstream = JSON.parse(read(path.join(output, "dependency-candidate/dependency-bundle-receipt.json")).bytes);
      report.dependencyReceipt = downstream;
      report.packageManagerExecutionAttempted = downstream.pnpmExecutionAttempted ?? false;
    } catch {}
    try {
      const after = await review(options);
      report.originalRetainedInputsReverification = same(after.rows, rows) && same(after.policy, policy) ?
        "PASS" : "FAILED";
    } catch { report.originalRetainedInputsReverification = "FAILED_OR_NOT_VERIFIABLE"; }
    record();
    throw error;
  }
}

export async function main(args, dependencies) {
  const options = {};
  for (let i = 0; i < args.length; i++) {
    if (["--plan", "--materialize"].includes(args[i])) {
      insist(!options.mode, "DUPLICATE_MODE"); options.mode = args[i].slice(2);
    } else if (args[i] === "--fetch") {
      insist(!options.fetch, "DUPLICATE_NETWORK_AUTHORITY"); options.fetch = true;
    } else {
      const key = Object.hasOwn(FLAGS, args[i]) && FLAGS[args[i]];
      insist(key && !Object.hasOwn(options, key) && args[i + 1] &&
        !args[i + 1].startsWith("--"), "INVALID_ARGUMENT");
      options[key] = args[++i];
    }
  }
  return prepareCompiledCliCopy(options, dependencies);
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try { console.log(JSON.stringify(await main(process.argv.slice(2)), null, 2)); }
  catch {
    console.error("COMPILED_CLI_COPY_REFUSED: preserve original inputs and all attempt output; review the private receipt.");
    process.exitCode = 1;
  }
}
