// Generic source-fixture assembly engine. No native integration or execution authority.
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import { hash, insist, relative, within, directory, read, json, copyRows, LIMIT } from "./production-dependency-inputs.mjs";
import { CUSTOMER_RUNTIME_BUILD_TOOLS } from "../hub-prebuilt-preflight.mjs";

export const ASSEMBLY_CONSENT = "EXPLICIT_SINGLE_FRESH_WORKSPACE_ASSEMBLY";
export const ISOLATED_ASSEMBLY_CONSENT = "EXPLICIT_SINGLE_FRESH_ISOLATED_WORKSPACE_ASSEMBLY";
const SCHEMA = "gp.frozen-workspace.assembly-review.v1";
const ISOLATED_SCHEMA = "gp.source-only.isolated-workspace.assembly-review.v1";
const privateHeader = /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/;
const installerMetadata = rel => /(?:^|\/)node_modules\/(?:\.modules\.yaml|\.pnpm-workspace-state-v1\.json)$/.test(rel);
const validPin = s => /^[a-f0-9]{64}$/.test(s ?? "");
const SOURCE_ALIAS = "artifacts/guardian-qs/public/kojie-tools";
const SOURCE_ALIAS_TARGET = "../../kojie-tools/public";

function scan(root, expectedRootLockSha256, sourceAliasProjection = false, isolated = false,
  delivered = false) {
  directory(root);
  insist(validPin(expectedRootLockSha256), "EXTERNAL_ROOT_LOCK_HASH_REQUIRED");
  const files = [], directories = [], links = [], excludedInstallerMetadata = [], names = new Set();
  const policyFindings = [];
  let bytes = 0, entries = 0, omittedSourceAlias;
  function walk(parent, prefix = "") {
    for (const name of fs.readdirSync(parent).sort()) {
      const rel = relative(prefix + name), file = path.join(root, rel);
      insist(++entries <= LIMIT.entries, "TREE_ENTRY_LIMIT");
      const folded = rel.normalize("NFC").toLowerCase();
      insist(!names.has(folded), "TREE_NAME_COLLISION"); names.add(folded);
      insist(!rel.split("/").some(p => /^(?:\.git|\.ssh|\.aws|\.gnupg|\.env(?:\..*)?)$/i.test(p)) &&
        !/\.(?:p12|pfx|keychain(?:-db)?)$/i.test(rel), "PRIVATE_TREE_INPUT_REFUSED");
      const st = fs.lstatSync(file);
      if (sourceAliasProjection && rel === SOURCE_ALIAS) {
        insist(st.isSymbolicLink() && [0, process.getuid()].includes(st.uid) &&
          fs.readlinkSync(file) === SOURCE_ALIAS_TARGET, "EXACT_SOURCE_ALIAS_REQUIRED");
        directory(path.join(root, "artifacts/kojie-tools/public"));
        const after = fs.lstatSync(file);
        insist(after.isSymbolicLink() && after.ino === st.ino && after.dev === st.dev &&
          after.mtimeMs === st.mtimeMs && after.ctimeMs === st.ctimeMs &&
          fs.readlinkSync(file) === SOURCE_ALIAS_TARGET, "SOURCE_ALIAS_CHANGED");
        omittedSourceAlias = { path: rel, target: SOURCE_ALIAS_TARGET,
          sha256: hash(Buffer.from(SOURCE_ALIAS_TARGET)) };
        continue;
      }
      if (st.isSymbolicLink()) {
        insist([0, process.getuid()].includes(st.uid), "UNSAFE_WORKSPACE_LINK_OWNER");
        const match = /(?:^|\/)node_modules\/((?:@[a-z0-9._-]+\/)?[a-z0-9._-]+)$/.exec(rel);
        insist(match, "ONLY_WORKSPACE_PACKAGE_DIRECTORY_LINKS_ALLOWED");
        const target = fs.readlinkSync(file);
        insist(target.length > 0 && target.length < 1024 && !path.isAbsolute(target) &&
          !/[\\\x00-\x1f\x7f]/.test(target), "UNSAFE_WORKSPACE_LINK_TEXT");
        const resolved = path.resolve(path.dirname(file), target);
        insist(target === path.relative(path.dirname(file), resolved), "NON_CANONICAL_WORKSPACE_LINK_TARGET");
        const resolvedRelative = path.relative(root, resolved);
        const workspace = !resolvedRelative.split(path.sep).includes("node_modules");
        const sourceIsStore = rel.split("/").includes(".pnpm");
        const store = /^node_modules\/\.pnpm\/([^/]+)\/node_modules\/((?:@[^/]+\/)?[^/]+)$/.exec(resolvedRelative);
        insist(within(root, resolved) && resolved !== root &&
          (workspace && (!isolated || !sourceIsStore) ||
            (isolated && store && store[2] === match[1])),
        "WORKSPACE_LINK_ESCAPE_OR_STORE_TARGET");
        directory(resolved); // No intermediate links, missing targets, cycles or linked ancestors.
        const manifest = read(path.join(resolved, "package.json"), 2 * 1024 ** 2);
        bytes += manifest.bytes.length; insist(bytes <= LIMIT.total, "TREE_BYTE_LIMIT");
        let pkg;
        try { pkg = JSON.parse(manifest.bytes); } catch { throw Error("WORKSPACE_LINK_MANIFEST_INVALID"); }
        insist(pkg.name === match[1], "WORKSPACE_LINK_PACKAGE_IDENTITY_MISMATCH");
        if (isolated && store) {
          insist(typeof pkg.version === "string" && /^[0-9]+\.[0-9]+\.[0-9]+(?:[-+][a-zA-Z0-9.+-]+)?$/.test(pkg.version),
            "STORE_PACKAGE_VERSION_REQUIRED");
          const snapshot = `${pkg.name.replace("/", "+")}@${pkg.version}`;
          insist(store[1] === snapshot || store[1].startsWith(snapshot + "_"), "STORE_SNAPSHOT_IDENTITY_MISMATCH");
        }
        const after = fs.lstatSync(file);
        insist(after.isSymbolicLink() && after.ino === st.ino && after.dev === st.dev &&
          after.mtimeMs === st.mtimeMs && after.ctimeMs === st.ctimeMs &&
          fs.readlinkSync(file) === target, "WORKSPACE_LINK_CHANGED");
        links.push({ path: rel, target, sha256: hash(Buffer.from(target)),
          packageName: match[1], targetManifestSha256: manifest.sha256,
          ...(isolated ? { kind: store ? "VIRTUAL_STORE_PACKAGE" : "WORKSPACE_PACKAGE" } : {}) });
      } else if (st.isDirectory()) {
        directory(file); directories.push(rel); walk(file, rel + "/");
      } else {
        const item = read(file);
        bytes += item.bytes.length; insist(bytes <= LIMIT.total, "TREE_BYTE_LIMIT");
        if (isolated) {
          insist(st.nlink === 1, "ISOLATED_FILE_HARDLINK_REFUSED");
          if (privateHeader.test(item.bytes.toString("latin1")))
            policyFindings.push({ path: rel, sha256: item.sha256, reason: "PRIVATE_KEY_MARKER_REVIEW_REQUIRED" });
          if (rel.split("/").includes("node_modules") && name === "package.json") {
            insist(item.bytes.length <= 2 * 1024 ** 2, "RUNTIME_MANIFEST_LIMIT");
            let pkg;
            try { pkg = JSON.parse(item.bytes); } catch { throw Error("RUNTIME_MANIFEST_INVALID"); }
            if (CUSTOMER_RUNTIME_BUILD_TOOLS.includes(pkg.name))
              policyFindings.push({ path: rel, sha256: item.sha256, reason: "BUILD_TOOL_IN_CUSTOMER_RUNTIME" });
          }
        } else insist(!privateHeader.test(item.bytes.toString("latin1")), "PRIVATE_KEY_CONTENT_REFUSED");
        if (/(?:^|\/)(?:\.npmrc|pnpm-lock\.yaml|lock\.yaml|\.modules\.yaml|\.pnpm-workspace-state-v1\.json)$/.test(rel))
          insist(!/(?:_auth(?:token)?|password|username|certfile|keyfile)["']?\s*[:=]|https?:\/\/[^/\s]+@/i.test(item.bytes),
            "CREDENTIAL_PACKAGE_METADATA_REFUSED");
        const row = { path: rel, size: item.bytes.length, sha256: item.sha256, mode: item.mode };
        if (installerMetadata(rel)) excludedInstallerMetadata.push(row);
        else {
          insist(!item.bytes.includes(Buffer.from(root)), "ABSOLUTE_INPUT_PATH_IN_PAYLOAD");
          files.push(row);
        }
      }
    }
  }
  walk(root);
  insist(files.find(row => row.path === "pnpm-lock.yaml")?.sha256 === expectedRootLockSha256,
    "ROOT_LOCK_BINDING_MISMATCH");
  const paths = new Set(files.map(row => row.path));
  insist(paths.has("package.json") && paths.has("pnpm-workspace.yaml") &&
    paths.has("node_modules/.pnpm/lock.yaml"), "COMPLETE_FROZEN_WORKSPACE_METADATA_REQUIRED");
  if (isolated) {
    const metadataFile = path.join(root, "node_modules/.modules.yaml");
    if (!delivered) {
      insist(/^nodeLinker: isolated$/m.test(read(metadataFile, 2 * 1024 ** 2).bytes.toString("utf8")),
        "ISOLATED_LINKER_METADATA_REQUIRED");
    }
    insist(!files.some(row => /^node_modules\/(?!\.pnpm\/)/.test(row.path) &&
      row.path.endsWith("/package.json")), "ISOLATED_LINKER_METADATA_REQUIRED");
  }
  insist(links.every(link => paths.has(
    path.relative(root, path.resolve(path.dirname(path.join(root, link.path)), link.target, "package.json")))),
  "WORKSPACE_LINK_MANIFEST_NOT_IN_INVENTORY");
  if (sourceAliasProjection) insist(omittedSourceAlias, "EXACT_SOURCE_ALIAS_REQUIRED");
  return { files, directories, links, excludedInstallerMetadata,
    ...(isolated ? { policyFindings } : {}),
    ...(sourceAliasProjection ? { omittedSourceAlias } : {}) };
}

function reviewOptions(options) {
  insist(options && Object.keys(options).every(k => ["inputRoot", "expectedRootLockSha256"].includes(k)),
    "UNSUPPORTED_WORKSPACE_REVIEW_OPTION");
  const root = directory(options.inputRoot);
  return { root, tree: scan(root, options.expectedRootLockSha256) };
}

export function reviewFrozenWorkspace(options) {
  try { return review(options); }
  catch (error) { throw Error(/^[A-Z0-9_]+$/.test(error.message) ? error.message : "WORKSPACE_REVIEW_FAILED"); }
}

export function inspectIsolatedWorkspace(options) {
  try {
    insist(options && Object.keys(options).every(k => ["inputRoot", "expectedRootLockSha256"].includes(k)),
      "UNSUPPORTED_ISOLATED_WORKSPACE_REVIEW_OPTION");
    const tree = scan(directory(options.inputRoot), options.expectedRootLockSha256, false, true);
    return { ...reviewResult(options, tree), schema: ISOLATED_SCHEMA,
      status: tree.policyFindings.length ? "BLOCKED_CONTENT_OR_TOOLING_REVIEW_REQUIRED" :
        "ISOLATED_COPY_INPUTS_PRESENT_NOT_QUALIFIED",
      inspectionOnly: true, contentClassificationVerified: false, nativeConsumerCompatible: false };
  } catch (error) {
    throw Error(/^[A-Z0-9_]+$/.test(error.message) ? error.message : "ISOLATED_WORKSPACE_INSPECTION_FAILED");
  }
}

export function reviewIsolatedWorkspace(options) {
  const result = inspectIsolatedWorkspace(options);
  insist(result.policyFindings.length === 0, "ISOLATED_CONTENT_OR_TOOLING_REVIEW_REQUIRED");
  return result;
}

export function reviewSourceAliasProjectionInput(options) {
  try {
    insist(options && Object.keys(options).every(k => ["inputRoot", "expectedRootLockSha256"].includes(k)),
      "UNSUPPORTED_PROJECTION_REVIEW_OPTION");
    return { ...reviewResult(options, scan(directory(options.inputRoot), options.expectedRootLockSha256, true)),
      schema: "gp.source-only.alias-projection-input.v1" };
  } catch (error) {
    throw Error(/^[A-Z0-9_]+$/.test(error.message) ? error.message : "ALIAS_PROJECTION_REVIEW_FAILED");
  }
}

function review(options) {
  const { tree } = reviewOptions(options);
  return reviewResult(options, tree);
}

function reviewResult(options, tree) {
  return {
    schema: SCHEMA, expectedRootLockSha256: options.expectedRootLockSha256, ...tree,
    evidenceBasis: "CURRENT_EXACT_BYTE_INVENTORY_NOT_INSTALL_EXECUTION_OR_AUTHORIZATION",
    sourceBuildBindingVerified: false, frozenInstallExecutionVerified: false,
    selectedDependencyGraphVerified: false, contentExceptionPolicyApplied: false,
    nativeProductionIntegrationEnabled: false, releaseReady: false,
  };
}

export function assembleFrozenWorkspace(options, callbacks) {
  try { return assemble({ ...options }, callbacks); }
  catch (error) {
    throw Error(/^[A-Z0-9_]+$/.test(error.message) ? error.message :
      error.code === "EEXIST" ? "WORKSPACE_ASSEMBLY_OUTPUT_OCCUPIED" : "WORKSPACE_ASSEMBLY_REFUSED");
  }
}

export function assembleIsolatedWorkspace(options, callbacks) {
  try { return assemble({ ...options }, callbacks, true); }
  catch (error) {
    throw Error(/^[A-Z0-9_]+$/.test(error.message) ? error.message :
      error.code === "EEXIST" ? "WORKSPACE_ASSEMBLY_OUTPUT_OCCUPIED" : "ISOLATED_WORKSPACE_ASSEMBLY_REFUSED");
  }
}

function assemble(options, { beforeReverify = () => {} } = {}, isolated = false) {
  insist(options && Object.keys(options).every(k =>
    ["inputRoot", "inventoryFile", "inventorySha256", "output", "executionConsent"].includes(k)),
  "UNSUPPORTED_WORKSPACE_ASSEMBLY_OPTION");
  insist(options.executionConsent === (isolated ? ISOLATED_ASSEMBLY_CONSENT : ASSEMBLY_CONSENT),
    "SEPARATE_FRESH_ASSEMBLY_CONSENT_REQUIRED");
  const reviewer = isolated ? reviewIsolatedWorkspace : reviewFrozenWorkspace;
  const input = directory(options.inputRoot);
  insist(path.isAbsolute(options.inventoryFile ?? "") && !within(input, path.resolve(options.inventoryFile)),
    "EXTERNAL_WORKSPACE_INVENTORY_REQUIRED");
  const reviewed = json(options.inventoryFile, options.inventorySha256).value;
  insist(reviewed.schema === (isolated ? ISOLATED_SCHEMA : SCHEMA) && isDeepStrictEqual(reviewer({
    inputRoot: input, expectedRootLockSha256: reviewed.expectedRootLockSha256 }), reviewed),
  "WORKSPACE_INPUT_INVENTORY_MISMATCH");
  insist(typeof options.output === "string" && path.isAbsolute(options.output), "FRESH_WORKSPACE_OUTPUT_REQUIRED");
  const output = path.resolve(options.output);
  insist(!within(input, output) && !within(output, input) &&
    !within(output, path.resolve(options.inventoryFile)), "SEPARATE_WORKSPACE_OUTPUT_REQUIRED");
  const parent = directory(path.dirname(output));
  insist(fs.statSync(parent).uid === process.getuid(), "OWNED_ASSEMBLY_PARENT_REQUIRED");
  fs.mkdirSync(output, { mode: 0o700 }); // Exclusive; never resume, rename, delete or overwrite.
  const receiptFile = path.join(output, "assembly-receipt.json");
  const report = {
    schema: isolated ? "gp.source-only.isolated-workspace-assembly.v1" : "gp.source-only.frozen-workspace-assembly.v1",
    status: "WORKSPACE_ASSEMBLY_STARTED_PRESERVE_OUTPUT",
    inputInventorySha256: options.inventorySha256,
    rootLockSha256: reviewed.expectedRootLockSha256,
    sourceBuildBindingVerified: false, frozenInstallExecutionVerified: false,
    selectedDependencyGraphVerified: false, nativeProductionIntegrationEnabled: false,
    packageManagerExecuted: false, payloadExecuted: false, servicesChanged: false,
    signingPerformed: false, releaseReady: false,
  };
  const fd = fs.openSync(receiptFile, fs.constants.O_WRONLY | fs.constants.O_CREAT |
    fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
  const record = () => {
    const a = fs.fstatSync(fd), b = fs.lstatSync(receiptFile);
    insist(b.isFile() && a.ino === b.ino && a.dev === b.dev && a.nlink === 1 &&
      b.uid === process.getuid(), "ASSEMBLY_RECEIPT_REPLACED");
    const bytes = Buffer.from(JSON.stringify(report, null, 2) + "\n");
    fs.writeSync(fd, bytes, 0, bytes.length, 0); fs.ftruncateSync(fd, bytes.length); fs.fsyncSync(fd);
  };
  try {
    record();
    const workspace = path.join(output, "workspace");
    fs.mkdirSync(workspace, { mode: 0o700 });
    for (const dir of reviewed.directories) fs.mkdirSync(path.join(workspace, relative(dir)), { recursive: true, mode: 0o700 });
    copyRows(input, workspace, reviewed.files);
    for (const link of reviewed.links) fs.symlinkSync(link.target, path.join(workspace, link.path));
    beforeReverify();
    insist(isDeepStrictEqual(json(options.inventoryFile, options.inventorySha256).value, reviewed),
      "WORKSPACE_REVIEW_CHANGED");
    insist(isDeepStrictEqual(reviewer({
      inputRoot: input, expectedRootLockSha256: reviewed.expectedRootLockSha256 }), reviewed),
    "WORKSPACE_SOURCE_CHANGED");
    const delivered = scan(workspace, reviewed.expectedRootLockSha256, false, isolated, true);
    insist(isDeepStrictEqual(delivered, { files: reviewed.files, directories: reviewed.directories,
      links: reviewed.links, excludedInstallerMetadata: [],
      ...(isolated ? { policyFindings: [] } : {}) }), "ASSEMBLED_WORKSPACE_MISMATCH");
    const transformation = {
      schema: isolated ? "gp.source-only.exact-isolated-workspace-copy.v1" : "gp.exact-frozen-workspace-copy.v1",
      inputInventorySha256: options.inventorySha256,
      outputInventorySha256: hash(Buffer.from(JSON.stringify(delivered))),
      rootLockSha256: reviewed.expectedRootLockSha256,
      preservedWorkspaceLinks: delivered.links,
      excludedInstallerMetadata: reviewed.excludedInstallerMetadata,
      fileModes: "NORMALIZED_0644_OR_0755_NOT_HISTORICAL_MODE_ATTESTATION",
      originalInputReverification: "PASS",
      qualification: "EXACT_COPY_NOT_NATIVE_ASSEMBLY_OR_DEPENDENCY_GRAPH_ACCEPTANCE",
    };
    const bytes = Buffer.from(JSON.stringify(transformation, null, 2) + "\n");
    fs.writeFileSync(path.join(output, "workspace-transformation.json"), bytes, { flag: "wx", mode: 0o600 });
    report.transformationSha256 = hash(bytes);
    report.outputInventorySha256 = transformation.outputInventorySha256;
    report.status = isolated ? "SOURCE_ISOLATED_WORKSPACE_COPY_VERIFIED_NOT_QUALIFIED" :
      "SOURCE_WORKSPACE_COPY_VERIFIED_NOT_QUALIFIED";
    record();
    return report;
  } catch (error) {
    report.status = "WORKSPACE_ASSEMBLY_STOPPED_PRESERVE_OUTPUT";
    report.reason = /^[A-Z0-9_]+$/.test(error.message) ? error.message : "WORKSPACE_ASSEMBLY_FAILED";
    try { record(); } catch { throw Error("ASSEMBLY_RECEIPT_WRITE_FAILED_PRESERVE_OUTPUT"); }
    throw Error(report.reason);
  } finally { fs.closeSync(fd); }
}

export function assembleReviewedMacWorkspace() {
  throw Error("NATIVE_WORKSPACE_ASSEMBLY_INTEGRATION_NOT_REVIEWED");
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  console.error("SOURCE_ONLY_WORKSPACE_ASSEMBLY_NO_NATIVE_CLI");
  process.exitCode = 1;
}
