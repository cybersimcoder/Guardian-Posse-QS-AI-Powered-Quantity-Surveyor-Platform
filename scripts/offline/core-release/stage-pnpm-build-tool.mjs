#!/usr/bin/env node
// Copy an independently reviewed tool input. Never execute pnpm or application code.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { insist, within, relative, directory, read, json, copyRows, toolReview } from "./production-dependency-inputs.mjs";
import { verifyRuntime } from "./materialize-production-dependencies.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { REFERENCE } = createRequire(import.meta.url)("../verify-cached-pnpm.cjs");

export function verifyBuildNode() {
  const relative = path.relative(os.homedir(), path.dirname(process.execPath));
  insist(/^GuardianPosse-Node-build-runtime\.[a-z0-9_]+$/.test(relative), "APPROVED_PRIVATE_NODE_REQUIRED");
  verifyRuntime({ node: { privateRuntimeFolder: `~/${relative}` } });
}

function cacheMembership(root, rows) {
  directory(root);
  const names = new Set(rows.map(row => row.path)), dirs = new Set([""]);
  for (const name of names) {
    const parts = name.split("/");
    for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join("/"));
  }
  const seen = new Set(); let count = 0, marker = false;
  function walk(relative) {
    insist(++count <= 100000, "CACHE_ENTRY_LIMIT");
    const file = path.join(root, relative), st = fs.lstatSync(file);
    insist(st.uid === process.getuid() && !st.isSymbolicLink() &&
      !(st.mode & 0o7022), "UNSAFE_CACHED_TOOL_INPUT");
    if (st.isDirectory()) {
      directory(file); insist(dirs.has(relative), "UNEXPECTED_CACHED_DIRECTORY");
      for (const name of fs.readdirSync(file).sort()) walk(relative ? `${relative}/${name}` : name);
    } else if (relative === ".corepack") {
      insist(st.isFile() && st.size <= 65536, "UNSAFE_COREPACK_METADATA");
      marker = true; // Inspect only type/owner/size. Never read or copy this metadata.
    } else {
      insist(st.isFile() && names.has(relative), "UNEXPECTED_CACHED_FILE");
      seen.add(relative);
    }
  }
  walk("");
  insist(seen.size === names.size, "CACHED_VENDOR_FILE_MISSING");
  for (const row of rows) {
    const item = read(path.join(root, row.path));
    insist(item.sha256 === row.sha256 && item.bytes.length === row.size &&
      item.mode === row.mode, "CACHED_VENDOR_BYTES_CHANGED");
  }
  return marker;
}

export function stagePnpmBuildTool(options, { reference = REFERENCE, runtime = verifyBuildNode } = {}) {
  insist(options && ["plan", "stage"].includes(options.mode) &&
    Object.keys(options).every(k => ["mode", "input", "review", "reviewSha256", "output"].includes(k)),
    "EXPLICIT_TOOL_INPUT_MODE_REQUIRED");
  insist(options.mode !== "plan" || !options.output, "PLAN_IS_READ_ONLY");
  const root = directory(options.input);
  const review = json(options.review, options.reviewSha256).value;
  insist(review.schema === "gp.pnpm-tool-review.v1" && review.version === "10.26.1" &&
    review.entry === "bin/pnpm.cjs" && review.basis?.archiveSha256 === reference.archiveSha256 &&
    review.basis?.verification === "EXACT_PREVIOUSLY_PINNED_ARCHIVE" &&
    Array.isArray(review.files) && review.files.length === reference.files &&
    new Set(review.files.map(row => row.path)).size === reference.files &&
    review.files.some(row => row.path === "bin/pnpm.cjs"), "INDEPENDENT_PINNED_VENDOR_REVIEW_REQUIRED");
  for (const row of review.files) {
    relative(row.path);
    insist(Number.isSafeInteger(row.size) && row.size >= 0 && row.size <= 24 * 1024 ** 2 &&
      /^[a-f0-9]{64}$/.test(row.sha256) && [0o644, 0o755].includes(row.mode), "INVALID_VENDOR_FILE_ROW");
  }
  const marker = cacheMembership(root, review.files);
  const report = {
    schema: "gp.mac-hub.pnpm-build-input.v1", status: "TOOL_INPUT_PLAN_NOT_COPIED",
    archiveSha256: reference.archiveSha256, reviewSha256: options.reviewSha256,
    files: review.files.length, excludedCorepackMetadata: marker,
    toolExecuted: false, nodeSignatureProbeRepeated: false, applicationExecuted: false,
    nativeCompatibility: "NOT_ESTABLISHED", installed: false, servicesChanged: false,
    releaseReady: false,
  };
  if (options.mode === "plan") return report;
  runtime();
  insist(path.isAbsolute(options.output ?? ""), "NEW_PRIVATE_OUTPUT_REQUIRED");
  const output = path.resolve(options.output), parent = directory(path.dirname(output));
  insist(fs.statSync(parent).uid === process.getuid(), "OWNED_OUTPUT_PARENT_REQUIRED");
  for (const input of [root, path.resolve(HERE, "../../.."), path.dirname(process.execPath)])
    insist(!within(input, output) && !within(output, input), "SEPARATE_TOOL_OUTPUT_REQUIRED");
  insist(!within(output, options.review), "SEPARATE_TOOL_OUTPUT_REQUIRED");
  fs.mkdirSync(output, { mode: 0o700 });
  try {
    copyRows(root, output, review.files);
    toolReview(output, options.review, options.reviewSha256);
    cacheMembership(root, review.files);
    runtime();
    report.status = "REVIEWED_VENDOR_TOOL_STAGED_NOT_NATIVE_QUALIFIED";
    return report;
  } catch (error) {
    // Keep partial output; a retry must choose a different destination.
    throw error;
  }
}

export function main(args) {
  const options = {}, flags = { "--input": "input", "--review": "review",
    "--review-sha256": "reviewSha256", "--output": "output" };
  for (let i = 0; i < args.length; i++) {
    if (["--plan", "--stage"].includes(args[i])) {
      insist(!options.mode, "DUPLICATE_MODE"); options.mode = args[i].slice(2);
    } else {
      const key = Object.hasOwn(flags, args[i]) && flags[args[i]];
      insist(key && !Object.hasOwn(options, key) && args[i + 1] &&
        !args[i + 1].startsWith("--"), "INVALID_ARGUMENT");
      options[key] = args[++i];
    }
  }
  return stagePnpmBuildTool(options);
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try { console.log(JSON.stringify(main(process.argv.slice(2)), null, 2)); }
  catch {
    console.error("PNPM_INPUT_REFUSED: preserve cache and any new output; no tool was executed.");
    process.exitCode = 1;
  }
}
