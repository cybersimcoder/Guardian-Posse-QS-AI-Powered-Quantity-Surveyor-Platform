#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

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
const artifact = component?.deliveryIntegrity?.artifacts?.find(
  (entry) => entry.platform === platform && entry.architecture === architecture,
);
if (!artifact) throw new Error(`No LSOA manifest artifact exists for ${platform}/${architecture}`);
if (path.normalize(artifact.path) !== path.normalize(path.relative(process.cwd(), filePath))) {
  throw new Error(`Manifest path ${artifact.path} does not match built file ${path.relative(process.cwd(), filePath)}`);
}
if (!fs.existsSync(filePath)) throw new Error(`Built archive is missing: ${filePath}`);
const actual = crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
if (actual !== artifact.sha256) {
  throw new Error(`SHA-256 mismatch for ${platform}/${architecture}: expected ${artifact.sha256}, got ${actual}`);
}
console.log(`SHA-256 verified for ${platform}/${architecture}: ${actual}`);