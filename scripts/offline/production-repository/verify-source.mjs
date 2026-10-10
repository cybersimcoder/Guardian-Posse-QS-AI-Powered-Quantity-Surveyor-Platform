#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const digest = bytes => crypto.createHash("sha256").update(bytes).digest("hex");

/** Checks the downloaded source inventory, not signatures or native readiness. */
export function verifySource(directory) {
  const root = fs.realpathSync(directory);
  const manifestPath = path.join(root, "source-manifest.json");
  if (!fs.lstatSync(manifestPath).isFile() || fs.lstatSync(manifestPath).isSymbolicLink()) {
    throw Error("UNSAFE_MANIFEST");
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (manifest.schema !== "gp.sovereign.production-source.v1" ||
      manifest.status !== "SOURCE_CANDIDATE_NOT_PRODUCTION_QUALIFIED" ||
      manifest.gates?.productionReady !== false ||
      !Array.isArray(manifest.files) || manifest.files.length === 0 ||
      digest(Buffer.from(JSON.stringify(manifest.files))) !== manifest.inventorySha256) {
    throw Error("INVALID_SOURCE_INVENTORY");
  }
  const seen = new Set();
  let bytes = 0;
  for (const entry of manifest.files) {
    if (typeof entry.path !== "string" || entry.path.startsWith("/") ||
        entry.path.includes("\\") || entry.path.split("/").some(p => !p || p === "." || p === "..") ||
        entry.path === "source-manifest.json" || seen.has(entry.path) ||
        !["100644", "100755"].includes(entry.mode) ||
        !Number.isSafeInteger(entry.bytes) || entry.bytes < 0 ||
        !/^[a-f0-9]{64}$/.test(entry.sha256)) throw Error("UNSAFE_INVENTORY_ENTRY");
    seen.add(entry.path);
    const file = path.join(root, entry.path);
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || fs.realpathSync(file) !== file) {
      throw Error(`UNSAFE_SOURCE_FILE:${entry.path}`);
    }
    const content = fs.readFileSync(file);
    if (content.length !== entry.bytes || digest(content) !== entry.sha256 ||
        ((stat.mode & 0o111) !== 0) !== (entry.mode === "100755")) {
      throw Error(`SOURCE_BYTES_OR_MODE_MISMATCH:${entry.path}`);
    }
    bytes += content.length;
  }
  return {
    schema: "gp.sovereign.source-verification.v1",
    status: "SOURCE_INVENTORY_VERIFIED_NOT_RELEASE_ACCEPTANCE",
    files: seen.size, bytes, inventorySha256: manifest.inventorySha256,
    releaseSignatureVerified: false, nativeHardwareVerified: false, productionReady: false,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw Error("Usage: node verify-source.mjs SOURCE_DIRECTORY");
  process.stdout.write(`${JSON.stringify(verifySource(process.argv[2]), null, 2)}\n`);
}
