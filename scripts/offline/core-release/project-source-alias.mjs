import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createRequire } from "node:module";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import { reviewFrozenWorkspace, reviewSourceAliasProjectionInput } from "./frozen-workspace-assembly.mjs";
import { hash, insist, relative, within, directory, json, copyRows, LIMIT } from "./production-dependency-inputs.mjs";

const { inspectSource } = createRequire(import.meta.url)("../mac-isolated-build-source.cjs");
const ALIAS = "artifacts/guardian-qs/public/kojie-tools";
const TARGET = "artifacts/kojie-tools/public/";
const BUILT = "artifacts/guardian-qs/dist/public/kojie-tools/";
const KEYS = ["source", "expectedSource", "inputRoot", "inputReviewFile", "inputReviewSha256",
  "buildRecords", "buildReceiptSha256"];
export const PROJECTION_CONSENT = "EXPLICIT_FRESH_SOURCE_ALIAS_PROJECTION";

function check(options) {
  insist(options && KEYS.every(key => typeof options[key] === "string") &&
    /^[a-f0-9]{40}$/.test(options.expectedSource), "PINNED_PROJECTION_INPUTS_REQUIRED");
  const snapshot = inspectSource(options.source, options.expectedSource, os.homedir());
  const input = directory(options.inputRoot), records = directory(options.buildRecords);
  const roots = [snapshot.source, input, records];
  insist(roots.every((a, i) => roots.slice(i + 1).every(b => !within(a, b) && !within(b, a))),
    "SEPARATE_PROJECTION_INPUTS_REQUIRED");
  insist(path.isAbsolute(options.inputReviewFile) &&
    !within(input, options.inputReviewFile), "EXTERNAL_PROJECTION_REVIEW_REQUIRED");
  const reviewed = json(options.inputReviewFile, options.inputReviewSha256).value;
  const lock = snapshot.rows.find(row => row.path === "pnpm-lock.yaml");
  insist(lock && reviewed?.schema === "gp.source-only.alias-projection-input.v1" &&
    reviewed.expectedRootLockSha256 === lock.sha256, "SOURCE_BOUND_PROJECTION_REVIEW_REQUIRED");
  const current = reviewSourceAliasProjectionInput({ inputRoot: input, expectedRootLockSha256: lock.sha256 });
  insist(isDeepStrictEqual(current, reviewed), "PROJECTION_INPUT_REVIEW_MISMATCH");
  const alias = snapshot.rows.find(row => row.path === ALIAS);
  insist(alias?.mode === "120000" && alias.sha256 === current.omittedSourceAlias.sha256,
    "PINNED_SOURCE_ALIAS_REQUIRED");
  const receipt = json(path.join(records, "build-receipt.json"), options.buildReceiptSha256).value;
  insist(receipt?.schema === "gp.mac-hub.isolated-build.v1" &&
    receipt.status === "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED" &&
    receipt.sourceCommit === snapshot.pin && receipt.originalSourceReverification === "PASS" &&
    receipt.installHooks === "DISABLED" && receipt.platform === "darwin" &&
    receipt.architecture === "arm64" && receipt.productionReady === false,
  "MATCHING_RETAINED_BUILD_DECLARATION_REQUIRED");
  const artifacts = json(path.join(records, "build-artifact-inventory.json"), receipt.artifactInventorySha256).value;
  insist(Array.isArray(artifacts) && artifacts.length > 0 && artifacts.length <= LIMIT.entries &&
    artifacts.length === receipt.artifactCount, "COMPLETE_RETAINED_ARTIFACT_INVENTORY_REQUIRED");
  const files = new Map(current.files.map(row => [row.path, row])), built = new Map();
  const artifactPaths = new Set();
  for (const row of artifacts) {
    insist(row && Object.keys(row).sort().join(",") === "bytes,path,sha256" &&
      Number.isSafeInteger(row.bytes) && row.bytes >= 0 && /^[a-f0-9]{64}$/.test(row.sha256),
    "INVALID_RETAINED_ARTIFACT_ROW");
    relative(row.path);
    insist(!artifactPaths.has(row.path), "DUPLICATE_RETAINED_ARTIFACT");
    artifactPaths.add(row.path);
    const file = files.get(row.path);
    insist(file && file.size === row.bytes && file.sha256 === row.sha256, "RETAINED_ARTIFACT_BYTES_DIFFER");
    if (row.path.startsWith(BUILT)) built.set(row.path.slice(BUILT.length), row);
  }
  const assets = snapshot.rows.filter(row => row.path.startsWith(TARGET));
  insist(assets.length > 0 && assets.length <= LIMIT.entries && assets.every(row => row.mode === "100644"),
    "PINNED_REGULAR_PUBLIC_ASSETS_REQUIRED");
  const names = new Set(assets.map(row => row.path.slice(TARGET.length)));
  insist(built.size === assets.length &&
    current.files.filter(row => row.path.startsWith(BUILT)).length === assets.length &&
    current.files.filter(row => row.path.startsWith(TARGET)).length === assets.length &&
    [...built.keys()].every(name => names.has(name)), "EXACT_PUBLIC_ASSET_SET_REQUIRED");
  insist(!current.links.some(row => row.path.startsWith(BUILT) || row.path.startsWith(TARGET)),
    "PUBLIC_ASSET_LINK_REFUSED");
  for (const asset of assets) {
    const name = asset.path.slice(TARGET.length), a = files.get(asset.path), b = files.get(BUILT + name);
    insist(a && b && a.mode === 0o644 && b.mode === 0o644 &&
      a.sha256 === asset.sha256 && b.sha256 === asset.sha256 &&
      a.size === asset.bytes && b.size === asset.bytes, "PINNED_PUBLIC_ASSET_BYTES_DIFFER");
  }
  inspectSource(snapshot.source, snapshot.pin, os.homedir());
  const projected = { ...current };
  delete projected.omittedSourceAlias;
  const expected = { ...projected, schema: "gp.frozen-workspace.assembly-review.v1", excludedInstallerMetadata: [] };
  return { input, snapshot, current, expected, assets, receipt, omittedSourceAlias: current.omittedSourceAlias };
}

function report(options, checked) {
  return {
    schema: "gp.source-only.alias-projection.v1",
    status: "SOURCE_ALIAS_PROJECTION_PLAN_NOT_COPIED",
    sourceCommit: checked.snapshot.pin, inputReviewSha256: options.inputReviewSha256,
    buildReceiptSha256: options.buildReceiptSha256,
    artifactInventorySha256: checked.receipt.artifactInventorySha256,
    omittedSourceAlias: checked.omittedSourceAlias, matchedPublicAssetCount: checked.assets.length,
    assetBinding: "EXACT_SOURCE_INPUT_AND_RETAINED_ARTIFACT_BYTES_NOT_BUILD_ATTESTATION",
    rootLockSha256: checked.current.expectedRootLockSha256,
    sourceBuildBindingVerified: false, frozenInstallExecutionVerified: false,
    selectedDependencyGraphVerified: false, nativeProductionIntegrationEnabled: false,
    inputApproval: "NOT_GRANTED", copyAttempted: false, copyCompleted: false, payloadExecuted: false,
    packageManagerExecuted: false, signingPerformed: false, servicesChanged: false,
    installed: false, published: false, releaseReady: false,
  };
}

function sanitized(error) {
  return /^[A-Z0-9_]+$/.test(error.message) ? error.message :
    error.code === "EEXIST" ? "PROJECTION_OUTPUT_OCCUPIED" : "SOURCE_ALIAS_PROJECTION_REFUSED";
}

export function planSourceAliasProjection(options) {
  try {
    insist(options && Object.keys(options).every(key => KEYS.includes(key)), "READ_ONLY_PROJECTION_OPTIONS_REQUIRED");
    return report(options, check(options));
  } catch (error) { throw Error(sanitized(error)); }
}

export function projectSourceAlias(options, { beforeReverify = () => {} } = {}) {
  try { return project({ ...options }, beforeReverify); }
  catch (error) { throw Error(sanitized(error)); }
}

function project(options, beforeReverify) {
  insist(options && Object.keys(options).every(key => [...KEYS, "output", "executionConsent"].includes(key)) &&
    options.executionConsent === PROJECTION_CONSENT, "SEPARATE_SOURCE_PROJECTION_CONSENT_REQUIRED");
  const checked = check(options);
  insist(typeof options.output === "string" && path.isAbsolute(options.output), "FRESH_PROJECTION_OUTPUT_REQUIRED");
  const output = path.resolve(options.output);
  insist([checked.input, checked.snapshot.source, options.buildRecords].every(root =>
    !within(root, output) && !within(output, root)) &&
    !within(output, options.inputReviewFile), "SEPARATE_PROJECTION_OUTPUT_REQUIRED");
  const parent = directory(path.dirname(output));
  insist(fs.statSync(parent).uid === process.getuid(), "OWNED_PROJECTION_PARENT_REQUIRED");
  fs.mkdirSync(output, { mode: 0o700 });
  const receiptFile = path.join(output, "projection-receipt.json");
  const result = { ...report(options, checked), status: "SOURCE_ALIAS_PROJECTION_STARTED_PRESERVE_OUTPUT" };
  const fd = fs.openSync(receiptFile, fs.constants.O_WRONLY | fs.constants.O_CREAT |
    fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
  const record = () => {
    const a = fs.fstatSync(fd), b = fs.lstatSync(receiptFile);
    insist(b.isFile() && a.ino === b.ino && a.dev === b.dev && a.nlink === 1 &&
      b.uid === process.getuid() && (b.mode & 0o777) === 0o600, "PROJECTION_RECEIPT_REPLACED");
    const bytes = Buffer.from(JSON.stringify(result, null, 2) + "\n");
    insist(fs.writeSync(fd, bytes, 0, bytes.length, 0) === bytes.length, "PROJECTION_RECEIPT_SHORT_WRITE");
    fs.ftruncateSync(fd, bytes.length); fs.fsyncSync(fd);
  };
  try {
    record();
    const workspace = path.join(output, "workspace");
    fs.mkdirSync(workspace, { mode: 0o700 });
    for (const dir of checked.current.directories)
      fs.mkdirSync(path.join(workspace, relative(dir)), { recursive: true, mode: 0o700 });
    result.copyAttempted = true;
    copyRows(checked.input, workspace, checked.current.files);
    for (const link of checked.current.links) fs.symlinkSync(link.target, path.join(workspace, link.path));
    result.copyCompleted = true;
    beforeReverify();
    const again = check(options);
    insist(isDeepStrictEqual(again.current, checked.current) && isDeepStrictEqual(again.expected, checked.expected),
      "PROJECTION_SOURCE_DRIFT");
    const delivered = reviewFrozenWorkspace({ inputRoot: workspace,
      expectedRootLockSha256: checked.current.expectedRootLockSha256 });
    insist(isDeepStrictEqual(delivered, checked.expected), "PROJECTED_WORKSPACE_DIFFERS");
    const reviewBytes = Buffer.from(JSON.stringify(delivered, null, 2) + "\n");
    const transformation = {
      schema: "gp.source-only.source-alias-transformation.v1",
      sourceCommit: checked.snapshot.pin, inputReviewSha256: options.inputReviewSha256,
      buildReceiptSha256: options.buildReceiptSha256,
      artifactInventorySha256: checked.receipt.artifactInventorySha256,
      outputReviewSha256: hash(reviewBytes), omittedSourceAlias: checked.omittedSourceAlias,
      matchedPublicAssets: checked.assets.map(row => ({
        source: row.path, built: BUILT + row.path.slice(TARGET.length), bytes: row.bytes, sha256: row.sha256,
      })),
      excludedInstallerMetadata: checked.current.excludedInstallerMetadata,
      preservedWorkspaceLinks: delivered.links,
      originalInputReverification: "PASS", strictOutputReview: "PASS",
      qualification: "SOURCE_BYTE_PROJECTION_NOT_NATIVE_OR_CUSTOMER_RELEASE_APPROVAL",
      releaseReady: false,
    };
    const bytes = Buffer.from(JSON.stringify(transformation, null, 2) + "\n");
    insist(bytes.length <= 32 * 1024 ** 2 && reviewBytes.length <= 32 * 1024 ** 2, "PROJECTION_RECORD_LIMIT");
    fs.writeFileSync(path.join(output, "workspace-review.json"), reviewBytes, { flag: "wx", mode: 0o600 });
    fs.writeFileSync(path.join(output, "alias-transformation.json"), bytes, { flag: "wx", mode: 0o600 });
    result.outputReviewSha256 = hash(reviewBytes);
    result.transformationSha256 = hash(bytes);
    result.status = "SOURCE_ALIAS_PROJECTED_STRICT_REVIEW_PASSED_NOT_QUALIFIED";
    record();
    return result;
  } catch (error) {
    result.status = "SOURCE_ALIAS_PROJECTION_STOPPED_PRESERVE_OUTPUT";
    result.reason = sanitized(error);
    try { record(); } catch { throw Error("PROJECTION_RECEIPT_WRITE_FAILED_PRESERVE_OUTPUT"); }
    throw Error(result.reason);
  } finally { fs.closeSync(fd); }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  console.error("SOURCE_ONLY_ALIAS_PROJECTION_NO_NATIVE_CLI");
  process.exitCode = 1;
}
