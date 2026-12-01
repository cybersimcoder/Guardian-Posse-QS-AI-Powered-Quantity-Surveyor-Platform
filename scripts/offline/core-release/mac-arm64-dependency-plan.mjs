import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { isolatedWorkspacePlan } from "./locked-workspace-plan.mjs";
import { insist } from "./production-dependency-inputs.mjs";

const LOCK = "9a23ef705ee942d63bf431322432ca5175e096c6eb00e80145133e665b2c69cf";
const NODE_POLICY = "e2c8edb637b0296ec4c89b59b50949a8699b3e4f9774fd81faa8202aa6e6c226";
const BINDINGS = [
  "sourceCommit", "buildSourceCommit", "sourceInventorySha256", "rootManifestSha256",
  "workspaceConfigurationSha256", "workspaceManifestInventorySha256", "rootLockSha256",
  "buildReceiptSha256", "buildArtifactInventorySha256", "postbuildSourceInventorySha256",
  "compatibilityPolicySha256", "nodePolicySha256", "nodeReceiptSha256",
  "pnpmToolReviewSha256", "pnpmEntrySha256",
];
function closed(value, keys, reason) {
  insist(value && Object.getPrototypeOf(value) === Object.prototype &&
    isDeepStrictEqual(Object.keys(value).sort(), [...keys].sort()), reason);
}

export function macArm64DependencyPlan(options) {
  closed(options, ["work", "target", "networkMode", "bindings"], "MAC_OPTIONS_REQUIRED");
  const { work, target, networkMode, bindings } = options;
  closed(target, ["platform", "architecture"], "MAC_TARGET_REQUIRED");
  insist(target.platform === "darwin" && target.architecture === "arm64", "MAC_TARGET_REQUIRED");
  insist(["OFFLINE_NO_FALLBACK", "EXPLICIT_REGISTRY_ACQUISITION"].includes(networkMode),
    "EXPLICIT_MAC_NETWORK_MODE_REQUIRED");
  closed(bindings, BINDINGS, "MAC_BINDINGS_REQUIRED");
  for (const name of BINDINGS)
    insist(typeof bindings[name] === "string" &&
      (name.endsWith("Commit") ? /^[a-f0-9]{40}$/ : /^[a-f0-9]{64}$/).test(bindings[name]),
    "MAC_BINDING_PIN_REQUIRED");
  insist(bindings.sourceCommit === bindings.buildSourceCommit, "MAC_SOURCE_BUILD_MISMATCH");
  insist(bindings.rootLockSha256 === LOCK, "MAC_LOCK_POLICY_DRIFT");
  insist(bindings.nodePolicySha256 === NODE_POLICY, "MAC_NODE_POLICY_DRIFT");
  const isolated = isolatedWorkspacePlan({ work, apiName: "@workspace/api-server" });
  const args = isolated.args.filter(arg => networkMode === "OFFLINE_NO_FALLBACK" || arg !== "--offline");
  args.push("--os=darwin", "--cpu=arm64");
  return {
    schema: "gp.source-only.mac-arm64-dependency-preparation-plan.v1",
    status: "MAC_ARM64_PREPARATION_PLAN_NOT_EXECUTED",
    target: { platform: "darwin", architecture: "arm64" }, bindings: { ...bindings },
    bindingBasis: "DECLARED_EXTERNAL_HASH_REFERENCES_NOT_READ_OR_ATTESTED",
    packageManager: "pnpm@10.26.1", workingDirectory: isolated.workingDirectory, args, networkMode,
    childEnvironment: {
      HOME: path.join(work, "home"), TMPDIR: path.join(work, "tmp"), CI: "true",
      LANG: "C", LC_ALL: "C", TZ: "UTC", PNPM_HOME: path.join(work, "home"),
      XDG_CACHE_HOME: path.join(work, "cache"), XDG_CONFIG_HOME: path.join(work, "config"),
      XDG_DATA_HOME: path.join(work, "data"), XDG_STATE_HOME: path.join(work, "state"),
      NPM_CONFIG_USERCONFIG: path.join(work, "empty.npmrc"),
      NPM_CONFIG_GLOBALCONFIG: path.join(work, "empty.npmrc"),
      npm_config_ignore_pnpmfile: "true", npm_config_ignore_scripts: "true",
      npm_config_prefer_symlinked_executables: "false", npm_config_extend_node_path: "false",
    },
    requiredHost: {
      platform: "darwin", architecture: "arm64", nonRoot: true, nodeVersion: "22.23.5",
      nodeMemberSha256: "ff9365ccf73e95b7ac69867418124973addde63043650c0db96bd6a722c53cd8",
      toolPathBinding: "APPROVED_ABSOLUTE_NODE_PNPM_PAIR_REQUIRED_NOT_SUPPLIED",
    },
    nativePackages: [
      { name: "@img/sharp-darwin-arm64", version: "0.35.5",
        integrity: "sha512-QRUlFQ0WxvdWyqqG/WtI3iupfD5rBzmCHXSdPsY91sAtVtTo7Q4cb6zOccZ3gqEqkr0f1As1ehLqmEpDsRf+lg==" },
      { name: "@img/sharp-libvips-darwin-arm64", version: "1.3.4",
        integrity: "sha512-5R89nBYiRdUlSWJxPhO+GVtaXzXSxKnRu/xqMn3KTA3L9EB9Oy/P+Nn2f2vlhPuUdy/Zusb2DarbyTpGCfEDuw==" },
    ],
    executionAuthorized: false, networkAuthorized: false, packageManagerExecuted: false,
    payloadExecuted: false, nativeHostVerified: false, inputsVerified: false,
    outputFreshnessVerified: false, nativeConsumerCompatible: false,
    productionIntegrationEnabled: false, inputApproval: "NOT_GRANTED", releaseReady: false,
    nextGate: "SEPARATE_MAC_EXECUTOR_SOURCE_REVIEW_AND_OPERATOR_APPROVAL",
    limitations: [
      "Declared hashes are not evidence contents, signatures, source approval or matching completed build proof.",
      "The Node policy's version/parser scope does not authorize builds or payload execution.",
      "Target flags select package metadata; no actual host, Node binary, tool or fresh private directory is checked.",
      "The environment is a template, not a sandbox or complete PATH; no executable or executor is provided.",
      "Acquisition is proposed, not permitted; offline misses must not fall back to the network.",
      "Native package records do not prove archives, selected graph, Mach-O ABI, loader paths or runtime assets.",
      "Existing hoisted producer, isolated copy/content policies and native consumer refusals remain unchanged.",
    ],
  };
}

export function verifyMacArm64DependencyPlan(plan, options) {
  const expected = macArm64DependencyPlan(options);
  insist(isDeepStrictEqual(plan, expected), "MAC_PREPARATION_PLAN_DRIFT");
  return expected;
}
