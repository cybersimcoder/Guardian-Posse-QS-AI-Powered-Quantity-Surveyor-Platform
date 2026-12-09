import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { verifyMacArm64DependencyPlan } from "./mac-arm64-dependency-plan.mjs";
import { inspectDependencyInputs } from "./materialize-production-dependencies.mjs";
import { directory, insist, json, read, within } from "./production-dependency-inputs.mjs";

const KEYS = ["planFile", "planSha256", "planOptions", "source", "buildSource", "buildRecords",
  "sourceInventoryFile", "workspaceManifestInventoryFile", "nodePolicyFile", "nodeReceipt",
  "pnpmRoot", "pnpmReview", "compatibilityPolicy"];
const comparePath = (a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0;

export function reviewMacArm64Evidence(options) {
  try { return review(options); }
  catch (error) {
    throw Error(/^[A-Z0-9_]+$/.test(error.message) ? error.message : "MAC_EVIDENCE_PREFLIGHT_REFUSED");
  }
}

function review(options) {
  insist(options && Object.getPrototypeOf(options) === Object.prototype &&
    isDeepStrictEqual(Object.keys(options).sort(), [...KEYS].sort()), "EXACT_MAC_PREFLIGHT_OPTIONS_REQUIRED");
  const plan = json(options.planFile, options.planSha256).value;
  verifyMacArm64DependencyPlan(plan, options.planOptions);
  const b = plan.bindings;
  const roots = [options.source, options.buildSource, options.buildRecords, options.pnpmRoot].map(directory);
  for (let i = 0; i < roots.length; i++) {
    insist(!within(roots[i], plan.workingDirectory) &&
      !within(options.planOptions.work, roots[i]), "SEPARATE_PREFLIGHT_WORK_REQUIRED");
    for (let j = i + 1; j < roots.length; j++)
      insist(!within(roots[i], roots[j]) && !within(roots[j], roots[i]),
        "SEPARATE_PREFLIGHT_INPUT_ROOTS_REQUIRED");
  }
  const evidence = [
    [options.planFile, options.planSha256],
    [options.sourceInventoryFile, b.sourceInventorySha256],
    [options.workspaceManifestInventoryFile, b.workspaceManifestInventorySha256],
    [options.nodePolicyFile, b.nodePolicySha256],
    [options.nodeReceipt, b.nodeReceiptSha256],
    [options.pnpmReview, b.pnpmToolReviewSha256],
    [options.compatibilityPolicy, b.compatibilityPolicySha256],
    [path.join(options.buildRecords, "build-receipt.json"), b.buildReceiptSha256],
    [path.join(options.buildRecords, "postbuild-source-inventory.json"), b.postbuildSourceInventorySha256],
    [path.join(options.buildRecords, "build-artifact-inventory.json"), b.buildArtifactInventorySha256],
  ];
  for (const [file, pin] of evidence) {
    insist(path.isAbsolute(file ?? "") && !within(options.planOptions.work, file),
      "SEPARATE_ABSOLUTE_EVIDENCE_FILE_REQUIRED");
    json(file, pin);
  }
  const root = JSON.parse(read(path.join(options.source, "package.json"), 2 * 1024 ** 2).bytes);
  const policy = json(options.compatibilityPolicy, b.compatibilityPolicySha256).value;
  const retained = root.packageManager == null && root.engines == null;
  const inputs = {
    mode: "plan", source: options.source, expectedSource: b.sourceCommit,
    buildSource: options.buildSource, buildRecords: options.buildRecords,
    buildReceiptSha256: b.buildReceiptSha256, pnpmRoot: options.pnpmRoot,
    pnpmReview: options.pnpmReview, pnpmReviewSha256: b.pnpmToolReviewSha256,
    nodeReceipt: options.nodeReceipt, nodeReceiptSha256: b.nodeReceiptSha256,
    ...(retained ? { compatibilityPolicy: options.compatibilityPolicy,
      compatibilityPolicySha256: b.compatibilityPolicySha256 } : {}),
  };
  const prepared = inspectDependencyInputs(inputs);
  insist(prepared.apiName === "@workspace/api-server" &&
    prepared.receipt.sourceInventorySha256 === b.sourceInventorySha256 &&
    prepared.receipt.postbuildSourceInventorySha256 === b.postbuildSourceInventorySha256 &&
    prepared.receipt.artifactInventorySha256 === b.buildArtifactInventorySha256 &&
    typeof prepared.receipt.node === "string" && /^\d+\.\d+\.\d+$/.test(prepared.receipt.node) &&
    prepared.receipt.pnpm === "10.26.1" && prepared.receipt.requiredPnpm === "10.26.1" &&
    prepared.receipt.pnpmEntrySha256 === b.pnpmEntrySha256 &&
    prepared.tool.files.find(row => row.path === prepared.tool.entry)?.sha256 === b.pnpmEntrySha256,
  "MAC_BUILD_TOOL_BINDING_MISMATCH");
  insist(isDeepStrictEqual(prepared.node.executionPolicy,
    json(options.nodePolicyFile, b.nodePolicySha256).value), "MAC_NODE_POLICY_RECEIPT_MISMATCH");
  insist(isDeepStrictEqual(json(options.sourceInventoryFile, b.sourceInventorySha256).value,
    prepared.snapshot.rows), "MAC_ORIGINAL_SOURCE_INVENTORY_MISMATCH");
  for (const [name, pin] of [["package.json", b.rootManifestSha256],
    ["pnpm-workspace.yaml", b.workspaceConfigurationSha256], ["pnpm-lock.yaml", b.rootLockSha256]]) {
    insist(read(path.join(options.source, name)).sha256 === pin &&
      read(path.join(options.buildSource, name)).sha256 === pin, "MAC_WORKSPACE_METADATA_MISMATCH");
  }
  const manifests = prepared.snapshot.rows.filter(row =>
    row.path === "package.json" || row.path.endsWith("/package.json"))
    .map(({ path, sha256 }) => ({ path, sha256 })).sort(comparePath);
  insist(isDeepStrictEqual(json(options.workspaceManifestInventoryFile,
    b.workspaceManifestInventorySha256).value, manifests), "MAC_SOURCE_MANIFEST_SET_MISMATCH");
  for (const row of manifests)
    insist(read(path.join(options.buildSource, row.path)).sha256 === row.sha256,
      "MAC_BUILD_MANIFEST_DRIFT");
  if (!retained) {
    insist(isDeepStrictEqual(policy, {
      schema: "gp.source-only.mac-arm64-input-binding-policy.v1",
      sourceCommit: b.sourceCommit, sourceInventorySha256: b.sourceInventorySha256,
      buildReceiptSha256: b.buildReceiptSha256, buildNode: prepared.receipt.node,
      preparationNode: "22.23.5", pnpmVersion: "10.26.1", pnpmEntrySha256: b.pnpmEntrySha256,
      approval: "NOT_GRANTED", executionAuthorized: false, releaseReady: false,
    }), "MAC_READBACK_POLICY_MISMATCH");
  }
  const after = inspectDependencyInputs(inputs);
  insist(isDeepStrictEqual(prepared, after), "MAC_PREFLIGHT_INPUT_DRIFT");
  for (const [file, pin] of evidence) json(file, pin);
  return {
    schema: "gp.source-only.mac-arm64-evidence-readback.v1",
    status: "DECLARED_INPUTS_READ_BACK_NOT_EXECUTION_AUTHORIZED",
    planSha256: options.planSha256, sourceCommit: b.sourceCommit, bindings: { ...b },
    recordedSourceFiles: prepared.snapshot.rows.length,
    recordedBuildFiles: prepared.rows.length, toolFiles: prepared.tool.files.length,
    sourcePackageManifests: manifests.length,
    manifestInventoryBasis: "ALL_COMMITTED_PACKAGE_MANIFESTS_NOT_WORKSPACE_GRAPH_RESOLUTION",
    policyBasis: retained ? "RETAINED_BUILD_POLICY_READ_BACK_NOT_APPROVAL" :
      "SOURCE_ONLY_INPUT_BINDING_POLICY_NOT_APPROVAL",
    declaredInputReadbackVerified: true, independentAttestation: false,
    sourceApprovalVerified: false, nodeExecutableVerified: false, nativeHostVerified: false,
    unrecordedSourceFilesReviewed: false, unrecordedBuildFilesReviewed: false, outputFreshnessVerified: false,
    executionAuthorized: false, networkAuthorized: false, packageManagerExecuted: false,
    payloadExecuted: false, nativeConsumerCompatible: false,
    inputApproval: "NOT_GRANTED", releaseReady: false,
    limitations: [
      "Read-only Git probes and bounded file reads bind current recorded bytes, not independent source or build attestation.",
      "Node policy and receipt readback does not inspect or execute the private Node binary or extend parser/version authority.",
      "No workspace-pattern, dependency, conditional export, asset or ABI closure is established.",
      "Unrecorded build files, work-directory freshness and an actual Mac host remain unchecked.",
      "Observed rechecks assume a trusted idle host; they do not defeat malicious same-user replacement or prove crash durability.",
    ],
  };
}
