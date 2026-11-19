import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { reviewMacArm64Evidence } from "./mac-arm64-evidence-preflight.mjs";
import { inspectDependencyInputs, verifyRuntime } from "./materialize-production-dependencies.mjs";
import { trackedPreparationRunner } from "./tracked-preparation-runner.mjs";
import { copyOfflineStore, reviewOfflineStore, verifyCopiedOfflineStore } from "./offline-dependency-store.mjs";
import { copyRows, directory, hash, insist, inventory, json, read, within } from "./production-dependency-inputs.mjs";

export const MAC_PREPARATION_CONSENT = "EXPLICIT_SINGLE_FRESH_MAC_ARM64_DEPENDENCY_PREPARATION";
const reason = error => /^[A-Z0-9_]+$/.test(error.message) ? error.message : "MAC_PREPARATION_REFUSED";

export async function prepareMacArm64Dependencies(options, {
  runtime = verifyRuntime, run = trackedPreparationRunner().run,
} = {}) {
  try { return await prepare(options, runtime, run); }
  catch (error) { throw Error(reason(error)); }
}

async function prepare(options, runtime, run) {
  insist(options && Object.getPrototypeOf(options) === Object.prototype &&
    ["approvalFile,approvalSha256,executionConsent,preflightOptions,readbackFile,readbackSha256",
      "approvalFile,approvalSha256,executionConsent,preflightOptions,readbackFile,readbackSha256,storeImport"]
      .includes(Object.keys(options).sort().join(",")),
  "EXACT_MAC_PREPARATION_OPTIONS_REQUIRED");
  insist(options.executionConsent === MAC_PREPARATION_CONSENT, "SEPARATE_MAC_PREPARATION_CONSENT_REQUIRED");
  const p = options.preflightOptions;
  const checked = reviewMacArm64Evidence(p);
  const plan = json(p.planFile, p.planSha256).value;
  const work = p.planOptions.work;
  for (const file of [options.readbackFile, options.approvalFile])
    insist(path.isAbsolute(file ?? "") && !within(work, file), "EXTERNAL_PREPARATION_EVIDENCE_REQUIRED");
  insist(isDeepStrictEqual(json(options.readbackFile, options.readbackSha256).value, checked),
    "EXACT_MAC_READBACK_REQUIRED");
  const approved = {
    schema: "gp.mac-arm64-dependency-preparation-approval.v1",
    scope: "SINGLE_FRESH_ISOLATED_DEPENDENCY_INSTALL",
    sourceCommit: plan.bindings.sourceCommit, planSha256: p.planSha256,
    readbackSha256: options.readbackSha256, workingDirectory: work, networkMode: plan.networkMode,
    nodeExecutionScope: "PINNED_PNPM_VERSION_AND_FROZEN_ISOLATED_INSTALL_ONLY",
    executionAuthorized: true, nativeAdmissionAuthorized: false, releaseReady: false,
  };
  insist(isDeepStrictEqual(json(options.approvalFile, options.approvalSha256).value, approved),
    "EXACT_MAC_PREPARATION_APPROVAL_REQUIRED");
  const retained = checked.policyBasis === "RETAINED_BUILD_POLICY_READ_BACK_NOT_APPROVAL";
  const inputs = {
    mode: "plan", source: p.source, expectedSource: plan.bindings.sourceCommit,
    buildSource: p.buildSource, buildRecords: p.buildRecords,
    buildReceiptSha256: plan.bindings.buildReceiptSha256, pnpmRoot: p.pnpmRoot,
    pnpmReview: p.pnpmReview, pnpmReviewSha256: plan.bindings.pnpmToolReviewSha256,
    nodeReceipt: p.nodeReceipt, nodeReceiptSha256: plan.bindings.nodeReceiptSha256,
    ...(retained ? { compatibilityPolicy: p.compatibilityPolicy,
      compatibilityPolicySha256: plan.bindings.compatibilityPolicySha256 } : {}),
  };
  const prepared = inspectDependencyInputs(inputs);
  const storeBinding = { work, networkMode: plan.networkMode, sourceCommit: plan.bindings.sourceCommit,
    rootLockSha256: plan.bindings.rootLockSha256, planSha256: p.planSha256,
    readbackSha256: options.readbackSha256, approvalSha256: options.approvalSha256 };
  const store = Object.hasOwn(options, "storeImport") ?
    reviewOfflineStore(options.storeImport, storeBinding) : null;
  const recheck = () => {
    insist(isDeepStrictEqual(reviewMacArm64Evidence(p), checked) &&
      isDeepStrictEqual(json(options.readbackFile, options.readbackSha256).value, checked) &&
      isDeepStrictEqual(json(options.approvalFile, options.approvalSha256).value, approved),
    "MAC_PREPARATION_INPUT_DRIFT");
    if (store) insist(isDeepStrictEqual(reviewOfflineStore(options.storeImport, storeBinding), store),
      "OFFLINE_STORE_INPUT_DRIFT");
    runtime(prepared);
  };
  recheck();
  const parent = directory(path.dirname(work));
  insist(fs.statSync(parent).uid === process.getuid() && !(fs.statSync(parent).mode & 0o077),
    "PRIVATE_OWNED_PREPARATION_PARENT_REQUIRED");
  fs.mkdirSync(work, { mode: 0o700 });
  const workIdentity = fs.lstatSync(work);
  const receipt = path.join(work, "mac-preparation-receipt.json");
  const fd = fs.openSync(receipt, fs.constants.O_CREAT | fs.constants.O_EXCL |
    fs.constants.O_WRONLY | fs.constants.O_NOFOLLOW, 0o600);
  const report = {
    schema: "gp.mac-arm64-dependency-preparation.v1", status: "STARTED_PRESERVE_OUTPUT",
    phase: "COPY_REVIEWED_INPUTS", sourceCommit: plan.bindings.sourceCommit,
    planSha256: p.planSha256, readbackSha256: options.readbackSha256,
    approvalSha256: options.approvalSha256, networkMode: plan.networkMode,
    packageManagerExecutionAttempted: false, packageManagerCompleted: false,
    installHooks: "DISABLED", versionTimeoutMs: 30000, installTimeoutMs: 600000,
    outputLimitBytesPerInvocation: 1024 * 1024,
    sourceInputsModified: false, payloadExecuted: false, nativeConsumerCompatible: false,
    dependencyClosureVerified: false, contentPolicyApplied: false,
    independentAttestation: false, customerPayloadProduced: false, inputApproval: "NOT_GRANTED",
    servicesChanged: false, signingPerformed: false, installed: false, published: false,
    releaseReady: false,
    limitations: [
      "External operator instruction hashes are not signatures or independent approval attestation.",
      "Private configuration and bounded child processes are not OS filesystem, disk or network confinement.",
      "Without a separately pinned import the fresh offline store is unseeded; imported bytes do not prove cache completeness.",
      "Recorded inputs are rechecked; unrecorded build files and malicious same-user replacement are not qualified.",
      "Parent process death or power loss can interrupt cleanup and receipt writing; preserve and independently inspect the stage.",
      "Installed metadata is not dependency, content, asset, native ABI, native resource or release acceptance.",
    ],
  };
  const record = () => {
    const dir = fs.lstatSync(work), current = fs.lstatSync(receipt), opened = fs.fstatSync(fd);
    insist(dir.isDirectory() && !dir.isSymbolicLink() && dir.ino === workIdentity.ino &&
      dir.dev === workIdentity.dev && dir.uid === process.getuid() && !(dir.mode & 0o077) &&
      current.isFile() && !current.isSymbolicLink() && current.ino === opened.ino &&
      current.dev === opened.dev && current.nlink === 1 && opened.nlink === 1 &&
      current.uid === process.getuid() && !(current.mode & 0o077), "MAC_PREPARATION_RECEIPT_REPLACED");
    const bytes = Buffer.from(JSON.stringify(report, null, 2) + "\n");
    insist(fs.writeSync(fd, bytes, 0, bytes.length, 0) === bytes.length,
      "MAC_PREPARATION_RECEIPT_SHORT_WRITE");
    fs.ftruncateSync(fd, bytes.length);
    fs.fsyncSync(fd);
  };
  try {
    record();
    for (const name of ["source", "tool", "home", "tmp", "cache", "config", "data", "state", "store"])
      fs.mkdirSync(path.join(work, name), { mode: 0o700 });
    fs.writeFileSync(path.join(work, "empty.npmrc"), "", { flag: "wx", mode: 0o600 });
    copyRows(prepared.source, path.join(work, "source"), prepared.rows.filter(row => !row.link));
    for (const row of prepared.rows.filter(row => row.link)) {
      const target = path.join(work, "source", row.path);
      fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
      fs.symlinkSync(row.link, target);
    }
    copyRows(p.pnpmRoot, path.join(work, "tool"), prepared.tool.files);
    if (store) {
      report.phase = "COPY_PINNED_OFFLINE_STORE";
      record();
      report.offlineStoreImport = copyOfflineStore(options.storeImport, storeBinding, path.join(work, "store"));
      record();
    }
    const staged = () => {
      recheck();
      insist(isDeepStrictEqual(inventory(path.join(work, "tool")).files, prepared.tool.files),
        "MAC_STAGED_TOOL_DRIFT");
      for (const row of prepared.rows) {
        const file = path.join(work, "source", row.path);
        if (row.link) insist(fs.lstatSync(file).isSymbolicLink() &&
          hash(Buffer.from(fs.readlinkSync(file))) === row.sha256, "MAC_STAGED_SOURCE_DRIFT");
        else {
          const item = read(file);
          insist(item.sha256 === row.sha256 && item.bytes.length === row.size && item.mode === row.mode,
            "MAC_STAGED_SOURCE_DRIFT");
        }
      }
    };
    const cli = path.join(work, "tool", prepared.tool.entry);
    staged();
    if (store) verifyCopiedOfflineStore(path.join(work, "store"), store);
    report.phase = "PNPM_VERSION";
    report.packageManagerExecutionAttempted = true;
    record();
    insist((await run(cli, ["--config.ignore-pnpmfile=true",
      "--config.manage-package-manager-versions=false", "--version"], work,
    path.join(work, "pnpm-version.log"), 30000)).trim() === "10.26.1", "PNPM_VERSION_MISMATCH");
    staged();
    if (store) verifyCopiedOfflineStore(path.join(work, "store"), store);
    report.phase = "FROZEN_ISOLATED_PRODUCTION_INSTALL";
    record();
    await run(cli, plan.args, work, path.join(work, "pnpm-install.log"), 600000);
    report.packageManagerCompleted = true;
    staged();
    const metadata = ["node_modules/.modules.yaml", "node_modules/.pnpm/lock.yaml"].map(name => {
      const item = read(path.join(work, "source", name), 16 * 1024 ** 2);
      if (name.endsWith(".modules.yaml"))
        insist(/^nodeLinker: isolated$/m.test(item.bytes.toString("utf8")), "ISOLATED_INSTALL_METADATA_REQUIRED");
      return { path: name, size: item.bytes.length, sha256: item.sha256 };
    });
    report.installedMetadata = metadata;
    report.status = "MAC_DEPENDENCIES_PREPARED_REVIEW_REQUIRED";
    report.phase = "FINISHED";
    record();
    return report;
  } catch (error) {
    report.status = "STOPPED_PRESERVE_OUTPUT";
    report.reason = reason(error);
    try { record(); }
    catch { throw Error("MAC_PREPARATION_RECEIPT_FAILED_PRESERVE_OUTPUT"); }
    throw error;
  } finally { fs.closeSync(fd); }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  console.error("SOURCE_ONLY_MAC_PREPARATION_NO_OPERATOR_CLI");
  process.exitCode = 1;
}
