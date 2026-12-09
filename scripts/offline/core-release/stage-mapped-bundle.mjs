import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import { mapFrozenRuntime } from "./map-frozen-runtime.mjs";
import { hash, insist, relative, within, directory, read, json, copyRows, LIMIT } from "./production-dependency-inputs.mjs";

export const STAGING_CONSENT = "EXPLICIT_FRESH_SOURCE_ONLY_MAPPED_BUNDLE";
const INPUTS = ["source", "expectedSource", "workspaceRoot", "workspaceReviewFile",
  "workspaceReviewSha256", "runtimeRoot", "runtimeReviewFile", "runtimeReviewSha256",
  "selectionFile", "selectionSha256"];
const row = ({ path: name, size, sha256, mode }) => ({ path: name, size, sha256, mode });
const sanitized = error => /^[A-Z0-9_]+$/.test(error.message) ? error.message :
  error.code === "EEXIST" ? "MAPPED_OUTPUT_OCCUPIED" : "MAPPED_STAGING_REFUSED";

function verify(resources, mapped) {
  const files = new Map(mapped.files.map(item => [item.path, item]));
  const links = new Map(mapped.links.map(item => [item.path, item]));
  const dirs = new Set();
  for (const name of [...files.keys(), ...links.keys()]) {
    const parts = relative(name).split("/");
    for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join("/"));
  }
  const seen = new Set();
  let count = 0;
  function walk(parent, prefix = "") {
    directory(parent);
    for (const name of fs.readdirSync(parent).sort()) {
      const rel = relative(prefix + name), full = path.join(resources, rel);
      insist(++count <= LIMIT.entries * 64, "MAPPED_OUTPUT_ENTRY_LIMIT");
      const stat = fs.lstatSync(full);
      insist(stat.uid === process.getuid(), "MAPPED_OUTPUT_OWNER_CHANGED");
      seen.add(rel);
      if (dirs.has(rel)) {
        insist(stat.isDirectory() && !stat.isSymbolicLink(), "MAPPED_OUTPUT_DIRECTORY_CHANGED");
        walk(full, rel + "/");
      } else if (files.has(rel)) {
        const item = read(full), expected = files.get(rel);
        insist(item.sha256 === expected.sha256 && item.bytes.length === expected.size &&
          stat.nlink === 1 && (stat.mode & 0o777) === expected.mode, "MAPPED_OUTPUT_FILE_CHANGED");
      } else if (links.has(rel)) {
        const expected = links.get(rel);
        insist(stat.isSymbolicLink() && fs.readlinkSync(full) === expected.target &&
          hash(Buffer.from(expected.target)) === expected.sha256, "MAPPED_OUTPUT_LINK_CHANGED");
        const target = path.resolve(path.dirname(full), expected.target);
        insist(within(path.join(resources, "hub"), target), "MAPPED_OUTPUT_LINK_ESCAPE");
        directory(target);
        const manifest = read(path.join(target, "package.json"), 2 * 1024 ** 2);
        insist(manifest.sha256 === expected.targetManifestSha256 &&
          JSON.parse(manifest.bytes).name === expected.packageName, "MAPPED_OUTPUT_PACKAGE_CHANGED");
      } else throw Error("UNMAPPED_OUTPUT_ENTRY");
    }
  }
  walk(resources);
  insist([...dirs, ...files.keys(), ...links.keys()].every(name => seen.has(name)),
    "MAPPED_OUTPUT_ENTRY_MISSING");
}

export function stageMappedBundle(options, { beforeReverify = () => {} } = {}) {
  try { return stage({ ...options }, beforeReverify); }
  catch (error) { throw Error(sanitized(error)); }
}

function stage(options, beforeReverify) {
  insist(options && Object.keys(options).every(key =>
    [...INPUTS, "mapFile", "mapSha256", "output", "executionConsent"].includes(key)) &&
    INPUTS.every(key => typeof options[key] === "string") &&
    options.executionConsent === STAGING_CONSENT, "SEPARATE_MAPPED_STAGING_CONSENT_REQUIRED");
  const mapping = Object.fromEntries(INPUTS.map(key => [key, options[key]]));
  const mapped = json(options.mapFile, options.mapSha256).value;
  const recheck = () => {
    insist(isDeepStrictEqual(json(options.mapFile, options.mapSha256).value, mapped),
      "MAPPED_REVIEW_CHANGED");
    insist(isDeepStrictEqual(mapFrozenRuntime({ mode: "plan", ...mapping }), mapped),
      "PINNED_MAP_DIFFERS_FROM_CURRENT_INPUTS");
  };
  recheck();
  insist(typeof options.output === "string" && path.isAbsolute(options.output) &&
    path.resolve(options.output) === options.output, "CANONICAL_FRESH_MAPPED_OUTPUT_REQUIRED");
  const output = options.output;
  const roots = [mapping.source, mapping.workspaceRoot, mapping.runtimeRoot].map(directory);
  const reviews = [options.mapFile, mapping.workspaceReviewFile, mapping.runtimeReviewFile, mapping.selectionFile];
  insist(path.isAbsolute(options.mapFile) && roots.every(root => !within(root, options.mapFile)),
    "EXTERNAL_MAPPED_REVIEW_REQUIRED");
  insist([...roots, ...reviews].every(input => !within(input, output) && !within(output, input)),
    "SEPARATE_MAPPED_OUTPUT_REQUIRED");
  const parent = directory(path.dirname(output));
  insist(fs.statSync(parent).uid === process.getuid(), "OWNED_MAPPED_OUTPUT_PARENT_REQUIRED");
  fs.mkdirSync(output, { mode: 0o700 });
  const outputIdentity = fs.lstatSync(output);
  const receipt = path.join(output, "staging-receipt.json");
  const result = {
    schema: "gp.source-only.mapped-bundle-staging.v1",
    status: "MAPPED_STAGING_STARTED_PRESERVE_OUTPUT", sourceCommit: mapped.sourceCommit,
    mapSha256: options.mapSha256, workspaceReviewSha256: mapped.workspaceReviewSha256,
    runtimeReviewSha256: mapped.runtimeReviewSha256, selectionSha256: mapped.selectionSha256,
    copiedFileCount: 0, copiedLinkCount: 0, originalInputReverification: "NOT_COMPLETED",
    deliveredInventoryVerification: "NOT_COMPLETED", blockers: mapped.blockers,
    sourceBuildBindingVerified: false, frozenInstallExecutionVerified: false,
    selectedDependencyGraphVerified: false, nativeProductionIntegrationEnabled: false,
    inputApproval: "NOT_GRANTED", payloadExecuted: false, packageManagerExecuted: false,
    buildPerformed: false, signingPerformed: false, servicesChanged: false,
    installed: false, published: false, releaseReady: false,
  };
  const fd = fs.openSync(receipt, fs.constants.O_WRONLY | fs.constants.O_CREAT |
    fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
  const record = () => {
    const root = fs.lstatSync(output);
    insist(root.isDirectory() && root.ino === outputIdentity.ino && root.dev === outputIdentity.dev &&
      root.uid === process.getuid() && (root.mode & 0o777) === 0o700 &&
      fs.realpathSync(output) === output, "MAPPED_OUTPUT_ROOT_REPLACED");
    const a = fs.fstatSync(fd), b = fs.lstatSync(receipt);
    insist(b.isFile() && a.ino === b.ino && a.dev === b.dev && a.nlink === 1 &&
      b.uid === process.getuid() && (b.mode & 0o777) === 0o600, "MAPPED_RECEIPT_REPLACED");
    const bytes = Buffer.from(JSON.stringify(result, null, 2) + "\n");
    insist(fs.writeSync(fd, bytes, 0, bytes.length, 0) === bytes.length, "MAPPED_RECEIPT_SHORT_WRITE");
    fs.ftruncateSync(fd, bytes.length); fs.fsyncSync(fd);
  };
  try {
    record();
    const resources = path.join(output, "resources");
    fs.mkdirSync(resources, { mode: 0o700 });
    for (const [origin, root] of [["workspace", mapping.workspaceRoot], ["runtime", mapping.runtimeRoot]]) {
      const target = path.join(resources, origin === "workspace" ? "hub" : "runtime");
      fs.mkdirSync(target, { mode: 0o700 });
      const rows = mapped.files.filter(item => item.origin === origin).map(item => ({ ...row(item), path: item.input }));
      for (const item of rows) {
        copyRows(root, target, [item]);
        result.copiedFileCount++;
      }
    }
    for (const link of mapped.links) {
      const target = path.join(resources, link.path);
      fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
      fs.symlinkSync(link.target, target); result.copiedLinkCount++;
    }
    beforeReverify();
    recheck();
    verify(resources, mapped);
    insist(isDeepStrictEqual(fs.readdirSync(output).sort(), ["resources", "staging-receipt.json"]),
      "UNEXPECTED_MAPPED_STAGING_RECORD");
    const candidate = {
      schema: "gp.source-only.mapped-bundle-candidate.v1", sourceCommit: mapped.sourceCommit,
      mapSha256: options.mapSha256, files: mapped.files.map(row), links: mapped.links,
      qualification: "EXACT_SOURCE_ONLY_COPY_NOT_NATIVE_RESOURCE_APPROVAL",
      nativeProductionIntegrationEnabled: false, inputApproval: "NOT_GRANTED", releaseReady: false,
    };
    const bytes = Buffer.from(JSON.stringify(candidate, null, 2) + "\n");
    insist(bytes.length <= 32 * 1024 ** 2, "MAPPED_CANDIDATE_RECORD_LIMIT");
    const candidateFile = path.join(output, "candidate-inventory.json");
    fs.writeFileSync(candidateFile, bytes, { flag: "wx", mode: 0o600 });
    insist(read(candidateFile).sha256 === hash(bytes) && fs.lstatSync(candidateFile).nlink === 1 &&
      (fs.lstatSync(candidateFile).mode & 0o777) === 0o600, "MAPPED_CANDIDATE_RECORD_CHANGED");
    result.candidateInventorySha256 = hash(bytes);
    result.originalInputReverification = "PASS";
    result.deliveredInventoryVerification = "PASS";
    result.status = "MAPPED_BUNDLE_STAGED_VERIFIED_NOT_QUALIFIED";
    record();
    return result;
  } catch (error) {
    result.status = "MAPPED_STAGING_STOPPED_PRESERVE_OUTPUT";
    result.originalInputReverification = "NOT_COMPLETED";
    result.deliveredInventoryVerification = "NOT_COMPLETED";
    result.reason = sanitized(error);
    try { record(); } catch { throw Error("MAPPED_RECEIPT_WRITE_FAILED_PRESERVE_OUTPUT"); }
    throw Error(result.reason);
  } finally { fs.closeSync(fd); }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  console.error("SOURCE_ONLY_MAPPED_STAGING_NO_NATIVE_CLI");
  process.exitCode = 1;
}
