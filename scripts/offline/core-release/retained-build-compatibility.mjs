// Exact-source alternative to missing historical package-manager metadata.
// A pinned proposal is plan-only; approval is separate operator custody input.
import path from "node:path";
import { insist, json, read } from "./production-dependency-inputs.mjs";

export const COMPATIBILITY_FILES = [
  "package.json", "artifacts/api-server/package.json", "artifacts/api-server/build.ts",
  "pnpm-lock.yaml", "pnpm-workspace.yaml",
];

export function workspacePolicy({ options, snapshot, source, receipt, root, preparationNode }) {
  if (!options.compatibilityPolicy && !options.compatibilityPolicySha256) {
    insist(root.packageManager === "pnpm@10.26.1" && root.engines?.node === ">=22.23.4 <23",
      "PINNED_WORKSPACE_POLICY_REQUIRED");
    return { basis: "SOURCE_DECLARED_NODE_AND_PNPM", approvalRequired: false };
  }
  insist(options.compatibilityPolicy && options.compatibilityPolicySha256,
    "COMPLETE_COMPATIBILITY_POLICY_INPUT_REQUIRED");
  const policy = json(options.compatibilityPolicy, options.compatibilityPolicySha256).value;
  const keys = ["schema", "approval", "purpose", "sourceCommit", "sourceInventorySha256",
    "buildReceiptSha256", "buildNode", "preparationNode", "pnpmVersion", "pnpmEntrySha256",
    "sourceFiles", "nativeCompatibility", "releaseReady"].sort();
  insist(Object.keys(policy).sort().join("\0") === keys.join("\0") &&
    policy.schema === "gp.retained-build-dependency-policy.v1" &&
    ["NOT_GRANTED", "OPERATOR_APPROVED_DEPENDENCY_PREPARATION_ONLY"].includes(policy.approval) &&
    policy.purpose === "PRODUCTION_DEPENDENCY_CANDIDATE_ONLY" &&
    policy.nativeCompatibility === "NOT_QUALIFIED" && policy.releaseReady === false,
    "EXPLICIT_RETAINED_COMPATIBILITY_POLICY_REQUIRED");
  insist(policy.sourceCommit === snapshot.pin &&
    policy.buildReceiptSha256 === options.buildReceiptSha256 &&
    policy.sourceInventorySha256 === receipt.sourceInventorySha256 &&
    /^[a-f0-9]{64}$/.test(policy.sourceInventorySha256 ?? "") &&
    policy.buildNode === receipt.node && /^\d+\.\d+\.\d+$/.test(policy.buildNode ?? "") &&
    policy.preparationNode === preparationNode &&
    policy.pnpmVersion === "10.26.1" &&
    receipt.pnpm === policy.pnpmVersion && receipt.requiredPnpm === policy.pnpmVersion &&
    /^[a-f0-9]{64}$/.test(policy.pnpmEntrySha256 ?? "") &&
    policy.pnpmEntrySha256 === receipt.pnpmEntrySha256,
    "RETAINED_COMPATIBILITY_IDENTITY_MISMATCH");
  insist(root.packageManager == null && root.engines == null,
    "RETAINED_POLICY_ONLY_FOR_MISSING_SOURCE_METADATA");
  insist(policy.sourceFiles && typeof policy.sourceFiles === "object" &&
    Object.keys(policy.sourceFiles).sort().join("\0") === [...COMPATIBILITY_FILES].sort().join("\0"),
    "EXACT_COMPATIBILITY_SOURCE_FILES_REQUIRED");
  for (const name of COMPATIBILITY_FILES) {
    const pin = policy.sourceFiles[name], original = snapshot.rows.find(row => row.path === name);
    insist(/^[a-f0-9]{64}$/.test(pin ?? "") && original?.sha256 === pin &&
      read(path.join(source, name)).sha256 === pin, "COMPATIBILITY_SOURCE_BYTES_MISMATCH");
  }
  const approvalRequired = policy.approval === "NOT_GRANTED";
  insist(options.mode === "plan" || !approvalRequired,
    "RETAINED_COMPATIBILITY_SEPARATE_OPERATOR_APPROVAL_REQUIRED");
  return {
    basis: "EXACT_RETAINED_SOURCE_EXTERNAL_POLICY", approvalRequired,
    policySha256: options.compatibilityPolicySha256,
    pnpmEntrySha256: policy.pnpmEntrySha256,
    buildNode: receipt.node, preparationNode, nativeCompatibility: "NOT_QUALIFIED",
    authority: "OPERATOR_SUPPLIED_HASH_BOUND_DOCUMENT_NOT_INDEPENDENT_ATTESTATION",
  };
}
