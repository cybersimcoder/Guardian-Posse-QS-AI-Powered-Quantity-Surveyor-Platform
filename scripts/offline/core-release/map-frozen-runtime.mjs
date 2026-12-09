#!/usr/bin/env node
import path from "node:path";
import os from "node:os";
import { createRequire } from "node:module";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import { reviewFrozenWorkspace } from "./frozen-workspace-assembly.mjs";
import { insist, relative, within, directory, read, json, inventory, LIMIT } from "./production-dependency-inputs.mjs";

const { inspectSource, products } = createRequire(import.meta.url)("../mac-isolated-build-source.cjs");
const OWNER = "scripts/offline/mac-owner-access.mjs";
const PROTOCOL = "artifacts/api-server/src/lib/macOwnerProtocol.cjs";
const SELECTION = "gp.source-only.frozen-runtime-selection.v1";
const RUNTIME = "gp.source-only.runtime-input-inventory.v1";
const FLAGS = {
  "--source": "source", "--expected-source": "expectedSource",
  "--workspace": "workspaceRoot", "--workspace-review": "workspaceReviewFile",
  "--workspace-review-sha256": "workspaceReviewSha256", "--runtime": "runtimeRoot",
  "--runtime-review": "runtimeReviewFile", "--runtime-review-sha256": "runtimeReviewSha256",
  "--selection": "selectionFile", "--selection-sha256": "selectionSha256",
};

function paths(value) {
  insist(Array.isArray(value) && value.length <= LIMIT.entries, "BOUNDED_EXACT_SELECTION_REQUIRED");
  const result = new Set();
  for (const name of value) {
    relative(name);
    insist(!result.has(name), "DUPLICATE_SELECTED_PATH");
    result.add(name);
  }
  return result;
}

function deliveryPath(name) {
  relative(name);
  insist(!name.split("/").some(part =>
    /^(?:\.env(?:\..*)?|\.git|\.nucleus|\.guardian-posse|\.guardianposse|\.gp-nucleus|\.lsoa|\.spiderclaw|node_modules-cache|uploads|logs|credentials|\.ssh|\.aws|\.gnupg)$/i.test(part) ||
    part.endsWith(".app")) && !/\.(?:key|pem|p12|pfx|keychain(?:-db)?|sqlite(?:3)?|db)$/i.test(name),
  "PRIVATE_DELIVERY_PATH_REFUSED");
  return name;
}

function map(options) {
  insist(options?.mode === "plan" && Object.keys(options).every(key =>
    ["mode", ...Object.values(FLAGS)].includes(key)), "READ_ONLY_MAP_OPTIONS_REQUIRED");
  insist(/^[a-f0-9]{40}$/.test(options.expectedSource ?? ""), "PINNED_SOURCE_REQUIRED");
  const source = inspectSource(options.source, options.expectedSource, os.homedir());
  const workspace = directory(options.workspaceRoot), runtime = directory(options.runtimeRoot);
  const roots = [source.source, workspace, runtime];
  insist(roots.every((a, index) => roots.slice(index + 1).every(b => !within(a, b) && !within(b, a))),
    "SEPARATE_MAPPING_INPUTS_REQUIRED");
  for (const file of [options.workspaceReviewFile, options.runtimeReviewFile, options.selectionFile])
    insist(typeof file === "string" && path.isAbsolute(file) &&
      ![workspace, runtime].some(root => within(root, file)), "EXTERNAL_MAPPING_REVIEWS_REQUIRED");
  const reviewed = json(options.workspaceReviewFile, options.workspaceReviewSha256).value;
  const runtimeReview = json(options.runtimeReviewFile, options.runtimeReviewSha256).value;
  const selection = json(options.selectionFile, options.selectionSha256).value;
  const workspaceNow = () => reviewFrozenWorkspace({
    inputRoot: workspace, expectedRootLockSha256: reviewed.expectedRootLockSha256,
  });
  insist(isDeepStrictEqual(workspaceNow(), reviewed), "WORKSPACE_REVIEW_MISMATCH");
  insist(runtimeReview && Object.keys(runtimeReview).sort().join(",") === "files,schema" &&
    runtimeReview.schema === RUNTIME && isDeepStrictEqual(inventory(runtime).files, runtimeReview.files),
  "RUNTIME_REVIEW_MISMATCH");
  insist(selection && Object.keys(selection).sort().join(",") ===
    "runtimeFiles,schema,sourceCommit,workspaceFiles,workspaceLinks" &&
    selection.schema === SELECTION && selection.sourceCommit === source.pin,
  "EXACT_SOURCE_SELECTION_REQUIRED");
  const selected = paths(selection.workspaceFiles), selectedLinks = paths(selection.workspaceLinks);
  const selectedRuntime = paths(selection.runtimeFiles);
  const files = new Map(reviewed.files.map(row => [row.path, row]));
  const links = new Map(reviewed.links.map(row => [row.path, row]));
  const runtimeFiles = new Map(runtimeReview.files.map(row => [row.path, row]));
  insist([...selected].every(name => files.has(name)) && [...selectedLinks].every(name => links.has(name)) &&
    [...selectedRuntime].every(name => runtimeFiles.has(name)), "UNREVIEWED_SELECTED_INPUT");
  const trees = ["artifacts/api-server/dist", "lib/nucleus-sdk/dist",
    ...products(source.source).map(product => product.output)];
  const required = ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml",
    "artifacts/api-server/package.json", "lib/nucleus-sdk/package.json", OWNER, PROTOCOL,
    "artifacts/api-server/dist/index.mjs", "artifacts/api-server/dist/aiEscapeSimulationWorker.mjs",
    "lib/nucleus-sdk/dist/index.js", ...trees.slice(2).map(tree => `${tree}/index.html`)];
  insist(required.every(name => selected.has(name) && files.get(name)?.size > 0),
    "REQUIRED_WORKSPACE_RESOURCE_MISSING");
  for (const row of reviewed.files)
    if (row.path.split("/").includes("node_modules") ||
        trees.some(tree => row.path.startsWith(tree + "/")))
      insist(selected.has(row.path), "INCOMPLETE_COMPILED_OR_DEPENDENCY_TREE");
  insist(reviewed.links.every(link => selectedLinks.has(link.path)), "REQUIRED_WORKSPACE_LINK_MISSING");
  for (const link of reviewed.links) {
    const manifest = path.posix.join(path.posix.dirname(link.path), link.target, "package.json");
    insist(selected.has(manifest) && files.get(manifest)?.sha256 === link.targetManifestSha256,
      "MAPPED_WORKSPACE_LINK_TARGET_MISSING");
  }
  const sourceRows = new Map(source.rows.map(row => [row.path, row]));
  for (const name of selected) {
    const pinned = sourceRows.get(name);
    if (pinned) insist(files.get(name).sha256 === pinned.sha256 &&
      files.get(name).size === pinned.bytes && files.get(name).mode ===
      (pinned.mode === "100755" ? 0o755 : 0o644), "MAPPED_SOURCE_BYTES_DIFFER");
  }
  insist(["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", OWNER, PROTOCOL,
    "artifacts/api-server/package.json", "lib/nucleus-sdk/package.json"]
    .every(name => sourceRows.has(name)), "PINNED_MAPPING_METADATA_REQUIRED");
  insist(["bin/node", "LICENSE"].every(name => selectedRuntime.has(name) && runtimeFiles.get(name)?.size > 0),
    "REQUIRED_RUNTIME_RESOURCE_MISSING");
  const node = read(path.join(runtime, "bin/node")).bytes;
  insist(runtimeFiles.get("bin/node").mode === 0o755 && node.length >= 32 &&
    node.readUInt32LE(0) === 0xfeedfacf && node.readUInt32LE(4) === 0x0100000c &&
    node.readUInt32LE(12) === 2, "ARM64_NODE_HEADER_REQUIRED");
  const mappedFiles = [
    ...[...selected].map(name => ({ origin: "workspace", input: name, ...files.get(name), path: deliveryPath(`hub/${name}`) })),
    ...[...selectedRuntime].map(name => ({ origin: "runtime", input: name, ...runtimeFiles.get(name), path: deliveryPath(`runtime/${name}`) })),
  ].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  insist(mappedFiles.length + selectedLinks.size <= LIMIT.entries &&
    mappedFiles.reduce((sum, row) => sum + row.size, 0) <= LIMIT.total, "MAPPING_RESOURCE_LIMIT");
  const mappedLinks = [...selectedLinks].sort().map(name => ({
    ...links.get(name), path: deliveryPath(`hub/${name}`),
  }));
  insist(isDeepStrictEqual(workspaceNow(), reviewed) &&
    isDeepStrictEqual(inventory(runtime).files, runtimeReview.files), "MAPPING_INPUT_DRIFT");
  for (const [file, pin, value] of [
    [options.workspaceReviewFile, options.workspaceReviewSha256, reviewed],
    [options.runtimeReviewFile, options.runtimeReviewSha256, runtimeReview],
    [options.selectionFile, options.selectionSha256, selection],
  ]) insist(isDeepStrictEqual(json(file, pin).value, value), "MAPPING_REVIEW_DRIFT");
  inspectSource(source.source, source.pin, os.homedir());
  const report = {
    schema: "gp.source-only.frozen-runtime-map.v1",
    status: "EXACT_RUNTIME_MAP_PROPOSAL_NOT_ASSEMBLED_OR_APPROVED",
    sourceCommit: source.pin, workspaceReviewSha256: options.workspaceReviewSha256,
    runtimeReviewSha256: options.runtimeReviewSha256, selectionSha256: options.selectionSha256,
    files: mappedFiles, links: mappedLinks, completeCompiledTrees: trees.map(tree => `hub/${tree}`),
    excludedInstallerMetadata: reviewed.excludedInstallerMetadata,
    unselectedWorkspaceFileCount: reviewed.files.length - selected.size,
    unselectedRuntimeFileCount: runtimeReview.files.length - selectedRuntime.size,
    nodeHeaderCheck: "THIN_ARM64_MACH_O_HEADER_ONLY_NOT_PROVENANCE_OR_ABI",
    blockers: ["LINK_AWARE_NATIVE_RESOURCE_CONSUMER_NOT_QUALIFIED",
      "FROZEN_INSTALL_AND_COMPILED_SOURCE_BINDING_NOT_ATTESTED",
      "SELECTED_IMPORT_EXPORT_PEER_DATA_AND_NATIVE_CLOSURE_NOT_QUALIFIED",
      "INDEPENDENT_CONTENT_AND_RESOURCE_APPROVAL_NOT_GRANTED",
      "TARGET_SIGNING_NOTARIZATION_AND_INSTALLED_ACCEPTANCE_NOT_PERFORMED"],
    sourceBuildBindingVerified: false, frozenInstallExecutionVerified: false,
    selectedDependencyGraphVerified: false, nativeProductionIntegrationEnabled: false,
    inputApproval: "NOT_GRANTED", filesCopied: false, payloadExecuted: false,
    packageManagerExecuted: false, signingPerformed: false, servicesChanged: false,
    installed: false, published: false, releaseReady: false,
  };
  insist(Buffer.byteLength(JSON.stringify(report)) <= 32 * 1024 * 1024, "MAPPING_REPORT_LIMIT");
  return report;
}

export function mapFrozenRuntime(options) {
  try { return map(options); }
  catch (error) { throw Error(/^[A-Z0-9_]+$/.test(error.message) ? error.message : "RUNTIME_MAPPING_REFUSED"); }
}

export function main(args) {
  const options = {};
  for (let index = 0; index < args.length; index++) {
    if (args[index] === "--plan") {
      insist(!options.mode, "DUPLICATE_MODE"); options.mode = "plan";
    } else {
      const key = Object.hasOwn(FLAGS, args[index]) && FLAGS[args[index]];
      insist(key && !Object.hasOwn(options, key) && args[index + 1] &&
        !args[index + 1].startsWith("--"), "INVALID_ARGUMENT");
      options[key] = args[++index];
    }
  }
  return mapFrozenRuntime(options);
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try { console.log(JSON.stringify(main(process.argv.slice(2)), null, 2)); }
  catch {
    console.error("RUNTIME_MAPPING_REFUSED: preserve inputs; review source, inventories and exact selection.");
    process.exitCode = 1;
  }
}
