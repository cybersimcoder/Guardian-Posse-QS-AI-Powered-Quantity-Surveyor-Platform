#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { sha256File } from "../../../scripts/lib/file-digest.mjs";

const args = new Map();
for (let index = 2; index < process.argv.length; index += 1) {
  const key = process.argv[index];
  if (key.startsWith("--")) args.set(key.slice(2), process.argv[++index]);
}
const manifestPath = path.resolve(args.get("manifest") ?? "artifacts/api-server/src/data/sovereign-package-manifest.json");
const filePath = path.resolve(args.get("file") ?? "");
const platform = args.get("platform");
const architecture = args.get("architecture");
if (!filePath || !platform || !architecture) {
  throw new Error("Usage: verify-release-hash.mjs --platform <platform> --architecture <arch> --file <archive> [--manifest <path>]");
}
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const component = manifest.components.find((entry) => entry.id === "lsoa");
const relativeFile = path.normalize(path.relative(process.cwd(), filePath));
const candidates = component?.deliveryIntegrity?.artifacts?.filter(
  (entry) => entry.platform === platform && entry.architecture === architecture,
) ?? [];
const artifact = candidates.find((entry) => path.normalize(entry.path) === relativeFile) ?? candidates[0];
if (!artifact) throw new Error(`No LSOA manifest artifact exists for ${platform}/${architecture}`);
if (path.normalize(artifact.path) !== path.normalize(path.relative(process.cwd(), filePath))) {
  throw new Error(`Manifest path ${artifact.path} does not match built file ${path.relative(process.cwd(), filePath)}`);
}
if (!fs.existsSync(filePath)) throw new Error(`Built archive is missing: ${filePath}`);
const actual = sha256File(filePath);
if (actual !== artifact.sha256) {
  throw new Error(`SHA-256 mismatch for ${platform}/${architecture}: expected ${artifact.sha256}, got ${actual}`);
}
console.log(`SHA-256 verified for ${platform}/${architecture}: ${actual}`);