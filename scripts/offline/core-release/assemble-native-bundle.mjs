#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { inspectResources, requiredResources, readResource } from "./build-native-app.mjs";
import { prepareNativeResources } from "./prepare-native-resources.mjs";
import { planNativeBundle } from "./plan-native-bundle.mjs";

const { inspectSource, readInput, products } = createRequire(import.meta.url)("../mac-isolated-build-source.cjs");
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const insist = (value, reason) => { if (!value) throw Error(reason); };
const within = (a, b) => b === a || b.startsWith(a + path.sep);
const OWNER = "scripts/offline/mac-owner-access.mjs";
const PROTOCOL = "artifacts/api-server/src/lib/macOwnerProtocol.cjs";

function directory(value) {
  insist(typeof value === "string", "CANONICAL_DIRECTORY_REQUIRED");
  const root = path.resolve(value), stat = fs.lstatSync(root);
  insist(stat.isDirectory() && !stat.isSymbolicLink() && fs.realpathSync(root) === root &&
    stat.uid === process.getuid() && !(stat.mode & 0o7022), "CANONICAL_DIRECTORY_REQUIRED");
  return root;
}

function readFile(file, limit) {
  insist(path.isAbsolute(file) && path.resolve(file) === file &&
    fs.realpathSync(file) === file, "CANONICAL_FILE_REQUIRED");
  directory(path.dirname(file));
  destination(`hub/${file.slice(1)}`);
  return readResource(file, limit);
}

function destination(name) {
  insist(typeof name === "string" && name.length < 1024 && !/[\\\x00-\x1f\x7f]/.test(name) &&
    name.split("/").length <= 64 && name.split("/").every(p => p && p !== "." && p !== "..") &&
    /^(hub|runtime)\//.test(name), "INVALID_DELIVERY_PATH");
  insist(!name.split("/").some(p =>
    /^(?:\.env(?:\..*)?|\.git|\.nucleus|\.guardian-posse|\.guardianposse|\.gp-nucleus|\.lsoa|\.spiderclaw|node_modules-cache|uploads|logs|credentials|\.ssh|\.aws|\.gnupg)$/i.test(p) ||
    p.endsWith(".app")) && !/\.(?:key|pem|p12|pfx|keychain(?:-db)?|sqlite(?:3)?|db)$/i.test(name),
  "PRIVATE_RESOURCE_REFUSED");
}

export function assembleNativeBundle(options) {
  insist(options && Object.keys(options).every(key => ["mode", "source", "expectedSource",
    "compiled", "runtime", "map", "mapSha256", "output"].includes(key)) &&
    ["plan", "assemble"].includes(options.mode), "EXPLICIT_ASSEMBLY_MODE_REQUIRED");
  insist(options.mode !== "plan" || options.output === undefined, "PLAN_CANNOT_WRITE");
  insist(/^[a-f0-9]{64}$/.test(options.mapSha256 ?? ""), "EXTERNAL_MAP_HASH_REQUIRED");
  const plan = planNativeBundle({ mode: "plan", source: options.source, expectedSource: options.expectedSource });
  const snapshot = inspectSource(options.source, plan.sourceCommit, os.homedir());
  const compiled = directory(options.compiled), runtime = directory(options.runtime);
  insist(![compiled, runtime].some(root => within(snapshot.source, root) || within(root, snapshot.source)) &&
    !within(compiled, runtime) && !within(runtime, compiled), "SEPARATE_ASSEMBLY_INPUTS_REQUIRED");
  const mapPath = path.resolve(options.map);
  const mapBytes = readFile(mapPath, 32 * 1024 * 1024).bytes;
  insist(hash(mapBytes) === options.mapSha256, "DEPENDENCY_MAP_HASH_MISMATCH");
  const map = JSON.parse(mapBytes);
  insist(map && Object.keys(map).sort().join(",") === "files,schema,sourceCommit" &&
    map.schema === "gp.native-hub-dependency-file-map.v1" && map.sourceCommit === snapshot.pin &&
    Array.isArray(map.files) && map.files.length <= 100000, "INVALID_DEPENDENCY_FILE_MAP");
  const entries = [], names = new Map(), directories = [];
  let total = 0, walked = 0;
  function add(input, name, expected) {
    destination(name);
    insist(entries.length < 100000, "ASSEMBLY_FILE_LIMIT");
    const current = readFile(input), row = {
      path: name, size: current.bytes.length, sha256: hash(current.bytes), mode: current.mode,
    };
    if (expected) insist(row.size === expected.size && row.sha256 === expected.sha256 &&
      row.mode === expected.mode, "MAPPED_FILE_MISMATCH");
    total += row.size;
    insist(total <= 2 * 1024 ** 3, "ASSEMBLY_BYTE_LIMIT");
    const parts = name.split("/");
    for (let i = 1; i <= parts.length; i++) {
      const prefix = parts.slice(0, i).join("/"), key = prefix.normalize("NFC").toLowerCase();
      const existing = names.get(key), file = i === parts.length;
      insist(!existing || (!file && !existing.file && existing.path === prefix),
        "DELIVERY_COLLISION");
      names.set(key, { path: prefix, file });
    }
    entries.push({ input, row });
  }
  function tree(root, relative, target) {
    insist(++walked <= 100000 && relative.split("/").length <= 64, "ASSEMBLY_TREE_LIMIT");
    const full = path.join(root, relative);
    const stat = fs.lstatSync(full);
    insist(!stat.isSymbolicLink(), "ASSEMBLY_LINK_REFUSED");
    if (stat.isDirectory()) {
      directory(full);
      const children = fs.readdirSync(full).sort();
      insist(children.length > 0, "EMPTY_ASSEMBLY_TREE");
      directories.push({ path: full, children });
      for (const child of children) tree(root, `${relative}/${child}`, `${target}/${child}`);
    } else add(full, target);
  }
  const outputs = ["artifacts/api-server/dist", "lib/nucleus-sdk/dist",
    ...products(snapshot.source).map(product => product.output)];
  for (const output of outputs) tree(compiled, output, `hub/${output}`);
  tree(runtime, "bin", "runtime/bin");
  for (const child of fs.readdirSync(runtime).sort().filter(name => name !== "bin"))
    tree(runtime, child, `runtime/${child}`);
  directories.push({ path: runtime, children: fs.readdirSync(runtime).sort() });
  const node = readFile(path.join(runtime, "bin/node"));
  insist(node.mode === 0o755 && node.bytes.length >= 32 &&
    node.bytes.readUInt32LE(0) === 0xfeedfacf && node.bytes.readUInt32LE(4) === 0x0100000c &&
    node.bytes.readUInt32LE(12) === 2, "ARM64_MAC_NODE_REQUIRED");
  for (const name of [OWNER, PROTOCOL, "artifacts/api-server/package.json", "lib/nucleus-sdk/package.json"]) {
    const row = snapshot.rows.find(row => row.path === name && row.mode === "100644");
    insist(row, "PINNED_ASSEMBLY_SOURCE_REQUIRED");
    readInput(snapshot.source, row);
    add(path.join(snapshot.source, name), `hub/${name}`);
  }
  for (const item of map.files) {
    insist(item && Object.keys(item).sort().join(",") === "input,mode,path,sha256,size" &&
      typeof item.input === "string" && typeof item.path === "string" &&
      /^hub\/(?:[^/]+\/)*node_modules\//.test(item.path) &&
      /^[a-f0-9]{64}$/.test(item.sha256) && Number.isSafeInteger(item.size) && item.size >= 0 &&
      [0o644, 0o755].includes(item.mode), "INVALID_MAPPED_FILE");
    insist(!within(snapshot.source, path.resolve(item.input)), "DEPENDENCIES_MUST_BE_SEPARATE_FROM_SOURCE");
    add(item.input, item.path, item);
  }
  entries.sort((a, b) => a.row.path < b.row.path ? -1 : a.row.path > b.row.path ? 1 : 0);
  const files = entries.map(entry => entry.row);
  insist(requiredResources(snapshot.source).every(name => files.some(file => file.path === name && file.size > 0)),
    "REQUIRED_ASSEMBLY_OUTPUT_MISSING");
  const report = {
    schema: "gp.native-hub-bundle-assembly.v1", status: "ASSEMBLY_PLAN_ONLY_NOT_COPIED",
    sourceCommit: snapshot.pin, dependencyMapSha256: options.mapSha256,
    files, bytes: total, compiledArtifactSourceBinding: "NOT_INDEPENDENTLY_ESTABLISHED",
    dependencyClosure: "EXPLICIT_FILE_MAPPING_NOT_QUALIFIED", inputApproval: "NOT_GRANTED",
    nativeCompatibility: "NOT_TESTED", secretContentReview: "NOT_PERFORMED",
    copiedFileCount: 0, buildPerformed: false, payloadExecuted: false, signingPerformed: false,
    servicesChanged: false, installed: false, published: false, releaseReady: false,
  };
  function recheck() {
    insist(hash(readFile(mapPath, 32 * 1024 * 1024).bytes) === options.mapSha256, "DEPENDENCY_MAP_DRIFT");
    for (const dir of directories) {
      directory(dir.path);
      insist(JSON.stringify(fs.readdirSync(dir.path).sort()) === JSON.stringify(dir.children),
        "ASSEMBLY_TREE_DRIFT");
    }
    for (const { input, row } of entries) {
      const current = readFile(input);
      insist(current.bytes.length === row.size && hash(current.bytes) === row.sha256 &&
        current.mode === row.mode, "ASSEMBLY_INPUT_DRIFT");
    }
    inspectSource(snapshot.source, snapshot.pin, os.homedir());
  }
  recheck();
  if (options.mode === "plan") return report;
  insist(typeof options.output === "string", "FRESH_ASSEMBLY_OUTPUT_REQUIRED");
  const output = path.resolve(options.output);
  const inputs = [snapshot.source, compiled, runtime, mapPath, ...entries.map(entry => entry.input)];
  insist(!inputs.some(input => within(input, output) || within(output, input)), "SEPARATE_ASSEMBLY_OUTPUT_REQUIRED");
  directory(path.dirname(output));
  fs.mkdirSync(output, { mode: 0o700 });
  const receipt = path.join(output, "bundle-assembly.json");
  const record = () => fs.writeFileSync(receipt, JSON.stringify(report, null, 2) + "\n", { mode: 0o600 });
  report.status = "ASSEMBLY_STARTED_NOT_APPROVED"; record();
  try {
    const resources = path.join(output, "resources");
    for (const { input, row } of entries) {
      const current = readFile(input);
      insist(current.bytes.length === row.size && hash(current.bytes) === row.sha256 &&
        current.mode === row.mode, "ASSEMBLY_INPUT_DRIFT");
      const target = path.join(resources, row.path);
      fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o755 });
      fs.writeFileSync(target, current.bytes, { flag: "wx", mode: row.mode });
      fs.chmodSync(target, row.mode);
      report.copiedFileCount++;
    }
    insist(JSON.stringify(inspectResources(resources, snapshot.source).files) === JSON.stringify(files),
      "ASSEMBLY_OUTPUT_DRIFT");
    report.diagnostics = prepareNativeResources({ mode: "plan", source: snapshot.source,
      expectedSource: snapshot.pin, input: resources }).checks;
    recheck();
    const proposal = { schema: "gp.native-hub-resource-review-proposal.v1",
      sourceCommit: snapshot.pin, version: null, macOSRequirements: [], files };
    fs.writeFileSync(path.join(output, "resource-review-proposal.json"),
      JSON.stringify(proposal, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    report.status = "BUNDLE_ASSEMBLED_FOR_REVIEW_NOT_APPROVED"; record();
    return report;
  } catch (error) {
    report.status = "ASSEMBLY_STOPPED_PRESERVE_OUTPUT"; record(); throw error;
  }
}

export function main(args) {
  const options = {}, flags = { "--source": "source", "--expected-source": "expectedSource",
    "--compiled": "compiled", "--runtime": "runtime", "--map": "map",
    "--map-sha256": "mapSha256", "--output": "output" };
  for (let i = 0; i < args.length; i++) {
    if (["--plan", "--assemble"].includes(args[i])) {
      insist(!options.mode, "DUPLICATE_MODE"); options.mode = args[i].slice(2);
    } else {
      const key = Object.hasOwn(flags, args[i]) && flags[args[i]];
      insist(key && !Object.hasOwn(options, key) && args[i + 1] &&
        !args[i + 1].startsWith("--"), "INVALID_ARGUMENT");
      options[key] = args[++i];
    }
  }
  return assembleNativeBundle(options);
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try { console.log(JSON.stringify(main(process.argv.slice(2)), null, 2)); }
  catch {
    console.error("BUNDLE_ASSEMBLY_REFUSED: preserve all inputs and any new output; review mapping, source and file safety.");
    process.exitCode = 1;
  }
}
