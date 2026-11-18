#!/usr/bin/env node
import path from "node:path";
import os from "node:os";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { prepareNativeResources } from "./prepare-native-resources.mjs";

const { inspectSource, readInput, products } = createRequire(import.meta.url)("../mac-isolated-build-source.cjs");
const insist = (condition, reason) => { if (!condition) throw Error(reason); };
const packageName = name => typeof name === "string" && name.length <= 214 &&
  /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i.test(name);
const API = "artifacts/api-server";
const OWNER = "scripts/offline/mac-owner-access.mjs";
const PROTOCOL = `${API}/src/lib/macOwnerProtocol.cjs`;

export function planNativeBundle(options) {
  insist(options.mode === "plan" && Object.keys(options).every(key =>
    ["mode", "source", "expectedSource", "input"].includes(key)), "PLAN_ONLY_ARGUMENTS_REQUIRED");
  insist(typeof options.source === "string" &&
    /^[a-f0-9]{40}$/.test(options.expectedSource ?? ""), "PINNED_SOURCE_REQUIRED");
  insist(options.input === undefined || typeof options.input === "string", "INVALID_RESOURCE_INPUT");
  const snapshot = inspectSource(options.source, options.expectedSource, os.homedir());
  function row(name) {
    const found = snapshot.rows.find(item => item.path === name);
    insist(found && found.mode === "100644", "PINNED_BUILD_INPUT_REQUIRED");
    return found;
  }
  function manifest(name) {
    const item = row(name);
    insist(item.bytes <= 2 * 1024 * 1024, "MANIFEST_LIMIT");
    const value = JSON.parse(readInput(snapshot.source, item));
    insist(value && typeof value === "object" && !Array.isArray(value), "INVALID_MANIFEST");
    return value;
  }
  const root = manifest("package.json"), api = manifest(`${API}/package.json`);
  insist(root.packageManager === "pnpm@10.26.1" && root.engines?.node === ">=22.23.4 <23",
    "REVIEW_CHANGED_TOOLCHAIN_POLICY");
  const frontends = products(snapshot.source);
  const buildInputs = ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml",
    `${API}/package.json`, `${API}/build.ts`, `${API}/scripts/runtime-import-contract.mjs`,
    "scripts/offline/build-isolated-mac-hub.cjs", "scripts/offline/mac-isolated-build-source.cjs",
    OWNER, PROTOCOL, "scripts/offline/core-release/materialize-production-dependencies.mjs",
    "scripts/offline/core-release/production-dependency-inputs.mjs"];
  for (const frontend of frontends) {
    row(`artifacts/${frontend.dir}/package.json`);
    row(`artifacts/${frontend.dir}/vite.config.ts`);
    insist(packageName(frontend.name), "INVALID_FRONTEND_PACKAGE");
  }
  const declaredDependencies = [];
  for (const field of ["dependencies", "optionalDependencies"]) {
    const values = api[field] ?? {};
    insist(values && typeof values === "object" && !Array.isArray(values) &&
      Object.keys(values).length <= 2000, "INVALID_DEPENDENCY_MANIFEST");
    for (const name of Object.keys(values).sort()) {
      insist(packageName(name) && typeof values[name] === "string" && values[name].length <= 1024,
        "INVALID_DEPENDENCY_DECLARATION");
      if (field === "dependencies" && Object.hasOwn(api.optionalDependencies ?? {}, name)) continue;
      declaredDependencies.push({ name, optional: field === "optionalDependencies",
        assessment: "DECLARED_ONLY_BUNDLING_AND_RUNTIME_RESOLUTION_UNDETERMINED" });
    }
  }
  const resourceDiagnostics = options.input === undefined ? null : prepareNativeResources({
    mode: "plan", source: snapshot.source, expectedSource: snapshot.pin, input: options.input,
  });
  inspectSource(snapshot.source, snapshot.pin, os.homedir());
  return {
    schema: "gp.native-hub-bundle-assembly-plan.v1",
    status: "ASSEMBLY_PLAN_ONLY_NOT_EXECUTABLE_OR_APPROVED",
    sourceCommit: snapshot.pin,
    buildInputHashes: buildInputs.map(name => ({ path: name, sha256: row(name).sha256 })),
    target: { platform: "darwin", architecture: "arm64", nodePolicy: root.engines.node,
      pnpm: "10.26.1", selectedNodeProvenance: "NOT_SUPPLIED",
      nativeLibrariesAndMinimumMacOS: "NOT_REVIEWED" },
    steps: [
      { id: "isolated-source-build", implementation: "scripts/offline/build-isolated-mac-hub.cjs",
        authorization: "SEPARATE_MAC_EXECUTION_APPROVAL_REQUIRED",
        requirements: ["new private stage", "qualified scoped toolchain", "frozen hook-disabled install",
          "shared declarations and SDK", "API and every discovered frontend", "retained build/source inventories"] },
      { id: "materialize-production-dependencies",
        implementation: "scripts/offline/core-release/materialize-production-dependencies.mjs",
        output: "dependencies/node_modules",
        requirements: ["matching completed Mac build and externally bound records",
          "reviewed complete pnpm 10.26.1 tool and approved private Node",
          "fresh hoisted deployment without dereferencing original store links",
          "disabled hooks before manager startup", "explicit registry-fetch authority or offline stop",
          "separate runtime/import/data/native closure qualification"] },
      { id: "materialize-runtime", implementation: "scripts/offline/core-release/assemble-native-bundle.mjs",
        authorization: "SEPARATE_ASSEMBLY_EXECUTION_APPROVAL_REQUIRED",
        requirements: ["explicit hash-pinned dependency file mapping and separate compiled/runtime inputs",
          "preserve production package resolution without flattening arbitrary links",
          "include transitive code, native libraries and data assets", "record source-to-output provenance"] },
      { id: "inspect-resources", implementation: "scripts/offline/core-release/prepare-native-resources.mjs",
        requirements: ["read-only plan first", "independent closure and secret-content review",
          "separate native resource approval; proposal is not approval"] },
    ],
    deliveryGroups: [
      { destination: `hub/${API}/dist`, scope: "COMPLETE_TREE_INCLUDING_SPLIT_CHUNKS_WORKERS_AND_ASSETS" },
      { destination: "hub/lib/nucleus-sdk/dist", scope: "COMPLETE_TREE" },
      ...frontends.map(frontend => ({ destination: `hub/${frontend.output}`, scope: "COMPLETE_TREE",
        package: frontend.name, basePath: frontend.basePath })),
      ...[OWNER, PROTOCOL].map(name => ({ destination: `hub/${name}`, scope: "EXACT_PINNED_FILE",
        sha256: row(name).sha256 })),
      { destination: "runtime/bin/node", scope: "EXTERNALLY_VERIFIED_MAC_ARM64_RUNTIME_AND_REVIEWED_CLOSURE" },
      { destination: `hub/${API}/node_modules`, scope: "SEPARATELY_QUALIFIED_PRODUCTION_DEPENDENCY_CANDIDATE" },
      { destination: "hub", scope: "OTHER_RUNTIME_DATA_LAYOUT_NOT_YET_REVIEWED" },
    ],
    declaredDependencies,
    dependencyAssessment: "MANIFEST_DECLARATIONS_NOT_STATIC_OR_DYNAMIC_IMPORT_RESOLUTION",
    resourceDiagnostics,
    blockers: [
      ...(resourceDiagnostics === null ? ["MATERIALIZED_RESOURCE_CANDIDATE_NOT_SUPPLIED"] : []),
      "TARGET_BUILD_RUNTIME_AND_DEPENDENCY_FILE_MAP_NOT_SUPPLIED",
      "COMPILED_SOURCE_BINDING_NOT_INDEPENDENTLY_ESTABLISHED",
      "TARGET_NODE_PROVENANCE_AND_NATIVE_ABI_NOT_QUALIFIED",
      "TRANSITIVE_IMPORT_EXPORT_PEER_AND_DATA_CLOSURE_NOT_QUALIFIED",
      "SECRET_CONTENT_REVIEW_NOT_PERFORMED",
      "INDEPENDENT_RESOURCE_APPROVAL_NOT_GRANTED",
    ],
    limitations: [
      "Build steps are descriptive, not commands or permission to execute them.",
      "Declared packages may be bundled; absent declarations are not proof of missing runtime imports.",
      "Even zero candidate diagnostic gaps cannot establish closure, native compatibility or approval.",
      "This app path opens an already enrolled Hub; it does not install, supervise or initialize the backend.",
    ],
    buildPerformed: false, payloadExecuted: false, filesCopied: false,
    inputApproval: "NOT_GRANTED", dependencyClosure: "NOT_QUALIFIED",
    signingPerformed: false, servicesChanged: false, installed: false, published: false, releaseReady: false,
  };
}

export function main(args) {
  const options = {}, flags = { "--source": "source", "--expected-source": "expectedSource", "--input": "input" };
  for (let index = 0; index < args.length; index++) {
    if (args[index] === "--plan") {
      insist(!options.mode, "DUPLICATE_MODE"); options.mode = "plan";
    } else {
      const key = Object.hasOwn(flags, args[index]) && flags[args[index]];
      insist(key && !Object.hasOwn(options, key) && args[index + 1] &&
        !args[index + 1].startsWith("--"), "INVALID_ARGUMENT");
      options[key] = args[++index];
    }
  }
  return planNativeBundle(options);
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try { console.log(JSON.stringify(main(process.argv.slice(2)), null, 2)); }
  catch {
    console.error("BUNDLE_PLAN_REFUSED: preserve inputs; review the pinned checkout, manifests and optional candidate.");
    process.exitCode = 1;
  }
}
