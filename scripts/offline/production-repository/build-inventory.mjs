#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
const roots = ["artifacts/api-server/dist", "artifacts/guardian-qs/dist",
  "artifacts/ai-governance-evidence/dist", "lib/nucleus-sdk/dist"];
const entries = ["artifacts/api-server/dist/index.mjs",
  "artifacts/guardian-qs/dist/public/index.html",
  "artifacts/ai-governance-evidence/dist/public/index.html",
  "lib/nucleus-sdk/dist/index.js"];
export function buildInventory(directory, commit = null) {
  const root = fs.realpathSync(directory);
  if (commit !== null && !/^[a-f0-9]{40}$/.test(commit)) throw Error("INVALID_SOURCE_COMMIT");
  const source = JSON.parse(fs.readFileSync(path.join(root, "source-manifest.json")));
  if (!/^[a-f0-9]{64}$/.test(source.inventorySha256) || source.gates?.productionReady !== false) {
    throw Error("INVALID_SOURCE_BINDING");
  }
  const files = [];
  function walk(relative) {
    const absolute = path.join(root, relative);
    const stat = fs.lstatSync(absolute);
    if (stat.isSymbolicLink() || fs.realpathSync(absolute) !== absolute) throw Error("UNSAFE_BUILD_PATH");
    if (stat.isDirectory()) for (const name of fs.readdirSync(absolute).sort()) walk(`${relative}/${name}`);
    else if (stat.isFile()) {
      const bytes = fs.readFileSync(absolute);
      files.push({ path: relative, bytes: bytes.length,
        sha256: crypto.createHash("sha256").update(bytes).digest("hex") });
    } else throw Error("UNSAFE_BUILD_PATH");
  }
  roots.forEach(walk);
  for (const entry of entries) if (!files.some(f => f.path === entry)) throw Error(`MISSING_BUILD_ENTRY:${entry}`);
  return {
    schema: "gp.sovereign.source-build-inventory.v1",
    status: "SOURCE_BUILD_CANDIDATE_NOT_INSTALLER",
    sourceCommit: commit, sourceInventorySha256: source.inventorySha256,
    platform: process.platform, architecture: process.arch, nodeVersion: process.version,
    files, releaseMediaQualified: false, releaseSignaturesVerified: false,
    nativeHardwareVerified: false, productionReady: false,
  };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 4) throw Error("Usage: node build-inventory.mjs SOURCE_ROOT NEW_OUTPUT");
  const inventory = buildInventory(process.argv[2], process.env.GITHUB_SHA || null);
  fs.writeFileSync(process.argv[3], `${JSON.stringify(inventory, null, 2)}\n`, { flag: "wx" });
  console.log(`Inventoried ${inventory.files.length} source-build files; installer/release acceptance remains NOT_READY.`);
}
