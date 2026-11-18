// Source-only replacement plan. Not integrated into the native producer or a CLI.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { insist } from "./production-dependency-inputs.mjs";

export function rejectUnsafeLockedDeployment(args) {
  insist(Array.isArray(args) && args.every(v => typeof v === "string"),
    "EXPLICIT_PACKAGE_MANAGER_ARGUMENTS_REQUIRED");
  // pnpm 10.26.1 legacy deploy resets frozenLockfile/preferFrozenLockfile;
  // with hoisted linking it additionally disables useLockfile.
  insist(!args.some(v => v === "deploy" || v === "--legacy" ||
    /^--(?:config\.)?force-legacy-deploy(?:=|$)/.test(v)),
  "LEGACY_DEPLOY_DOES_NOT_ENFORCE_FROZEN_SELECTION");
}

export function lockedWorkspacePlan(options) {
  insist(options && Object.keys(options).every(k => ["work", "apiName", "fetch"].includes(k)),
    "UNSUPPORTED_LOCKED_WORKSPACE_OPTION");
  const { work, apiName, fetch = false } = options;
  insist(typeof work === "string" && path.isAbsolute(work) && path.normalize(work) === work &&
    !/[\x00-\x1f\x7f]/.test(work) && work !== path.parse(work).root,
  "EXPLICIT_PRIVATE_WORKSPACE_REQUIRED");
  insist(/^@workspace\/[a-z0-9._-]+$/.test(apiName ?? "") && typeof fetch === "boolean",
    "EXPLICIT_LOCKED_WORKSPACE_SCOPE_REQUIRED");
  const args = [
    "--config.ignore-scripts=true", "--config.ignore-pnpmfile=true",
    "--config.manage-package-manager-versions=false", "--config.frozen-lockfile=true",
    "--config.node-linker=hoisted", "--config.extend-node-path=false",
    "--config.prefer-symlinked-executables=false", "--config.package-import-method=copy",
    "--config.registry=https://registry.npmjs.org/", "--config.use-store-server=false",
    `--config.store-dir=${path.join(work, "store")}`, `--config.cache-dir=${path.join(work, "cache")}`,
    `--config.state-dir=${path.join(work, "state")}`,
    `--filter=${apiName}...`, "install", "--prod", "--frozen-lockfile", ...(fetch ? [] : ["--offline"]),
  ];
  rejectUnsafeLockedDeployment(args);
  return {
    schema: "gp.source-only.locked-workspace-plan.v1",
    status: "SOURCE_ONLY_FROZEN_WORKSPACE_PLAN_NOT_EXECUTED",
    args, workingDirectory: path.join(work, "source"),
    layout: "COMPLETE_WORKSPACE_NOT_PORTABLE_DEPLOYMENT_NODE_MODULES",
    filterIsMinimalHoistedClosureProof: false,
    originalSourceRequiresPrivateVerifiedCopy: true,
    sourceBuildToolNodeAndPolicyGatesRequired: true,
    payloadAndRuntimeClosureQualified: false,
    productionIntegrationEnabled: false, executionAuthorized: false,
    preparationBlocker: "LOCKED_WORKSPACE_ASSEMBLY_REVIEW_REQUIRED",
    packageManagerExecuted: false, releaseReady: false,
  };
}

export function verifyLockedWorkspacePlan(plan, options) {
  rejectUnsafeLockedDeployment(plan?.args);
  const expected = lockedWorkspacePlan(options);
  insist(JSON.stringify(plan) === JSON.stringify(expected), "LOCKED_WORKSPACE_PLAN_DRIFT");
  return expected;
}

export function isolatedWorkspacePlan(options) {
  insist(options && Object.keys(options).every(k => ["work", "apiName"].includes(k)),
    "UNSUPPORTED_ISOLATED_WORKSPACE_OPTION");
  const original = lockedWorkspacePlan({ ...options, fetch: false });
  const args = original.args.flatMap(arg => {
    if (arg === "--config.node-linker=hoisted")
      return ["--config.node-linker=isolated", "--config.hoist=false"];
    if (arg.startsWith("--filter=")) return arg.replace("--filter=", "--filter-prod=");
    return arg;
  });
  return { ...original, schema: "gp.source-only.isolated-workspace-plan.v1",
    status: "SOURCE_ONLY_ISOLATED_WORKSPACE_PLAN_NOT_EXECUTED", args,
    layout: "ISOLATED_WORKSPACE_NOT_NATIVE_RESOURCE_INPUT",
    preparationBlocker: "ISOLATED_LAYOUT_CONTENT_AND_NATIVE_REVIEW_REQUIRED" };
}

export function verifyIsolatedWorkspacePlan(plan, options) {
  rejectUnsafeLockedDeployment(plan?.args);
  const expected = isolatedWorkspacePlan(options);
  insist(JSON.stringify(plan) === JSON.stringify(expected), "ISOLATED_WORKSPACE_PLAN_DRIFT");
  return expected;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  console.error("SOURCE_ONLY_LOCKED_WORKSPACE_NO_NATIVE_EXECUTION");
  process.exitCode = 1;
}
