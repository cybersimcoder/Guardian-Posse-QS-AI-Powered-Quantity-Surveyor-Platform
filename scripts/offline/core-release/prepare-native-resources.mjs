#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { inventoryResources, requiredResources, inspectResources, readResource } from "./build-native-app.mjs";

const { inspectSource, readInput } = createRequire(import.meta.url)("../mac-isolated-build-source.cjs");
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const insist = (condition, reason) => { if (!condition) throw Error(reason); };
const within = (parent, child) => child === parent || child.startsWith(parent + path.sep);
const OWNER = "scripts/offline/mac-owner-access.mjs";
const PROTOCOL = "artifacts/api-server/src/lib/macOwnerProtocol.cjs";
const validPackage = name => typeof name === "string" && name.length <= 214 &&
  /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i.test(name);

function packageCoverage(snapshot, inspected) {
  const row = snapshot.rows.find(row => row.path === "artifacts/api-server/package.json");
  insist(row && row.bytes <= 2 * 1024 * 1024, "PINNED_API_MANIFEST_REQUIRED");
  const manifest = JSON.parse(readInput(snapshot.source, row));
  const fileSet = new Set(inspected.files.map(file => file.path));
  const queue = [], visited = new Set(), found = [], absent = [];
  function enqueue(pkg, from, inheritedOptional = false) {
    for (const field of ["dependencies", "optionalDependencies"]) {
      const entries = pkg[field] ?? {};
      insist(entries && typeof entries === "object" && !Array.isArray(entries) &&
        Object.keys(entries).length <= 2000, "INVALID_DEPENDENCY_MANIFEST");
      for (const name of Object.keys(entries).sort()) {
        insist(validPackage(name) && typeof entries[name] === "string", "INVALID_DEPENDENCY_NAME");
        if (field === "dependencies" && Object.hasOwn(pkg.optionalDependencies ?? {}, name)) continue;
        queue.push({ name, from, optional: inheritedOptional || field === "optionalDependencies" });
      }
    }
  }
  enqueue(manifest, "hub/artifacts/api-server");
  for (let i = 0; i < queue.length; i++) {
    insist(queue.length <= 20000, "DEPENDENCY_GRAPH_LIMIT");
    const item = queue[i], key = `${item.from}:${item.name}:${item.optional}`;
    if (visited.has(key)) continue;
    visited.add(key);
    let base = item.from, candidate;
    while (within("hub", base)) {
      const name = `${base}/node_modules/${item.name}/package.json`;
      if (fileSet.has(name)) { candidate = name; break; }
      if (base === "hub") break;
      base = path.posix.dirname(base);
    }
    if (!candidate) { absent.push(item); continue; }
    const packageRoot = path.posix.dirname(candidate);
    const seen = `${candidate}:${item.optional}`;
    found.push({ ...item, manifest: candidate });
    if (visited.has(seen)) continue;
    visited.add(seen);
    const bytes = readResource(path.join(inspected.root, candidate), 2 * 1024 * 1024).bytes;
    const pkg = JSON.parse(bytes);
    insist(pkg.name === item.name && typeof pkg.version === "string" && pkg.version.length <= 128,
      "PACKAGE_MANIFEST_IDENTITY_REQUIRED");
    enqueue(pkg, packageRoot, item.optional);
  }
  return {
    basis: "CONSERVATIVE_MANIFEST_PRESENCE_NOT_IMPORT_OR_VERSION_RESOLUTION",
    declaredPackagesNotMaterialized: absent,
    materializedPackageManifests: found,
    limitations: [
      "Bundled packages may be absent without being runtime dependencies.",
      "Package manifests do not establish entry points, exports, peer dependencies, semver, dynamic imports or data assets.",
      "Native ABI, linked libraries, runtime provenance and target macOS compatibility require separate review.",
    ],
  };
}

function qualification(snapshot, inspected) {
  const missingRequiredFiles = requiredResources(snapshot.source)
    .filter(name => !inspected.files.some(file => file.path === name && file.size > 0));
  const helperMismatches = [];
  for (const name of [OWNER, PROTOCOL]) {
    const source = snapshot.rows.find(row => row.path === name && row.mode === "100644");
    insist(source, "PINNED_OWNER_SOURCE_REQUIRED");
    const input = inspected.files.find(file => file.path === `hub/${name}`);
    if (!input || input.sha256 !== hash(readInput(snapshot.source, source))) helperMismatches.push(name);
  }
  let minimumEntryCheck = "MISSING_REQUIRED_FILES";
  if (!missingRequiredFiles.length) {
    try { inspectResources(inspected.root, snapshot.source); minimumEntryCheck = "PASSED_HEADER_AND_ENTRY_CHECKS_ONLY"; }
    catch (error) {
      if (error.message !== "ARM64_MAC_NODE_REQUIRED") throw error;
      minimumEntryCheck = "FAILED_MINIMUM_ENTRY_OR_ARM64_NODE_CHECK";
    }
  }
  return { missingRequiredFiles, helperMismatches, minimumEntryCheck,
    packageCoverage: packageCoverage(snapshot, inspected) };
}

function canonicalParent(output) {
  const parent = path.dirname(output), stat = fs.lstatSync(parent);
  insist(stat.isDirectory() && !stat.isSymbolicLink() && fs.realpathSync(parent) === parent &&
    stat.uid === process.getuid() && !(stat.mode & 0o7022), "PRIVATE_CANONICAL_OUTPUT_PARENT_REQUIRED");
}

export function prepareNativeResources(options) {
  insist(["plan", "prepare"].includes(options.mode), "EXPLICIT_RESOURCE_MODE_REQUIRED");
  insist(typeof options.source === "string" && typeof options.input === "string" &&
    /^[a-f0-9]{40}$/.test(options.expectedSource ?? ""), "PINNED_SOURCE_AND_INPUT_REQUIRED");
  insist(options.mode !== "plan" || !options.output, "PLAN_CANNOT_WRITE_OUTPUT");
  const snapshot = inspectSource(options.source, options.expectedSource, os.homedir());
  const inspected = inventoryResources(options.input);
  insist(!within(snapshot.source, inspected.root) && !within(inspected.root, snapshot.source),
    "SEPARATE_RESOURCE_CANDIDATE_REQUIRED");
  const checks = qualification(snapshot, inspected);
  const proposal = {
    schema: "gp.native-hub-resource-review-proposal.v1",
    sourceCommit: snapshot.pin, version: null, macOSRequirements: [], files: inspected.files,
  };
  const proposalBytes = Buffer.from(JSON.stringify(proposal, null, 2) + "\n");
  insist(proposalBytes.length <= 32 * 1024 * 1024, "RESOURCE_PROPOSAL_LIMIT");
  const report = {
    schema: "gp.native-hub-resource-preparation.v1",
    status: "RESOURCE_PLAN_ONLY_NOT_STAGED",
    sourceCommit: snapshot.pin, fileCount: inspected.files.length, bytes: inspected.bytes,
    proposalSha256: hash(proposalBytes), checks,
    dependencyClosure: "NOT_QUALIFIED", compiledArtifactSourceBinding: "NOT_ESTABLISHED",
    inputApproval: "NOT_GRANTED", nativeCompatibility: "NOT_TESTED",
    payloadExecuted: false, signingPerformed: false, servicesChanged: false,
    installed: false, published: false, releaseReady: false,
  };
  if (options.mode === "plan") return report;
  insist(typeof options.output === "string", "NEW_PRIVATE_OUTPUT_REQUIRED");
  const output = path.resolve(options.output);
  insist(![snapshot.source, inspected.root].some(input => within(input, output) || within(output, input)),
    "SEPARATE_RESOURCE_OUTPUT_REQUIRED");
  canonicalParent(output);
  fs.mkdirSync(output, { mode: 0o700 });
  const receipt = path.join(output, "resource-preparation.json");
  const record = () => fs.writeFileSync(receipt, JSON.stringify(report, null, 2) + "\n", { mode: 0o600 });
  report.status = "RESOURCE_PREPARATION_STARTED_NOT_APPROVED"; record();
  try {
    const resources = path.join(output, "resources");
    for (const file of inspected.files) {
      const current = readResource(path.join(inspected.root, file.path));
      insist(hash(current.bytes) === file.sha256 && current.mode === file.mode, "RESOURCE_CHANGED_BEFORE_COPY");
      const target = path.join(resources, file.path);
      fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o755 });
      fs.writeFileSync(target, current.bytes, { flag: "wx", mode: file.mode });
      fs.chmodSync(target, file.mode);
    }
    for (const root of [inspected.root, resources])
      insist(JSON.stringify(inventoryResources(root).files) === JSON.stringify(inspected.files),
        "RESOURCE_DRIFT_DURING_PREPARATION");
    insist(JSON.stringify(qualification(snapshot, inspected)) === JSON.stringify(checks),
      "RESOURCE_DIAGNOSTICS_CHANGED");
    inspectSource(snapshot.source, snapshot.pin, os.homedir());
    fs.writeFileSync(path.join(output, "resource-review-proposal.json"), proposalBytes, { flag: "wx", mode: 0o600 });
    report.status = "RESOURCES_STAGED_FOR_REVIEW_NOT_APPROVED"; record();
    return report;
  } catch (error) {
    report.status = "RESOURCE_PREPARATION_STOPPED_PRESERVE_OUTPUT"; record(); throw error;
  }
}

export function main(args) {
  const options = {}, flags = { "--source": "source", "--input": "input",
    "--expected-source": "expectedSource", "--output": "output" };
  for (let i = 0; i < args.length; i++) {
    if (["--plan", "--prepare"].includes(args[i])) {
      insist(!options.mode, "DUPLICATE_MODE"); options.mode = args[i].slice(2);
    } else {
      const key = Object.hasOwn(flags, args[i]) && flags[args[i]];
      insist(key && !options[key] && args[i + 1] && !args[i + 1].startsWith("--"), "INVALID_ARGUMENT");
      options[key] = args[++i];
    }
  }
  return prepareNativeResources(options);
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try { console.log(JSON.stringify(main(process.argv.slice(2)), null, 2)); }
  catch {
    console.error("RESOURCE_PREPARATION_REFUSED: preserve inputs and any new output; review source, file safety and candidate requirements.");
    process.exitCode = 1;
  }
}
