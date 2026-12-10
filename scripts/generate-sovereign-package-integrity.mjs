#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { sha256File } from "./lib/file-digest.mjs";

const root = path.resolve(import.meta.dirname, "..");
const manifestPath = path.join(root, "artifacts/api-server/src/data/sovereign-package-manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const integrityPath = path.resolve(root, manifest.sharedRuntimeDeliveryIntegrityPath);

function sha256(file) {
  return sha256File(file);
}

function filesBelow(relativeDirectory) {
  const directory = path.join(root, relativeDirectory);
  if (!fs.existsSync(directory)) {
    throw new Error(`Required release directory is missing: ${relativeDirectory}`);
  }
  const found = [];
  const visit = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) visit(full);
      else if (entry.isFile() && !entry.name.endsWith(".map")) {
        found.push(path.relative(root, full).split(path.sep).join("/"));
      }
    }
  };
  visit(directory);
  return found.sort();
}

// These delivery snapshots contain this inventory's own digest. Including them
// would create a self-hash cycle; the outer publisher-signed archive binds them.
const distManifest = "artifacts/api-server/dist/data/sovereign-package-manifest.json";
const distIntegrity = "artifacts/api-server/dist/data/sovereign-package-shared-runtime-integrity.json";
const apiFiles = filesBelow("artifacts/api-server/dist").filter(file => file !== distManifest && file !== distIntegrity);
const webFiles = filesBelow("artifacts/ai-governance-evidence/dist/public");
const sdkFiles = filesBelow("lib/nucleus-sdk/dist").filter((file) => file.endsWith(".js"));
for (const delivery of ["artifacts/api-server/dist", "artifacts/ai-governance-evidence/dist/public",
  "lib/nucleus-sdk/dist"]) {
  execFileSync("python3", [path.join(root, "scripts/release-content-gate.py"), path.join(root, delivery)],
    { stdio: "inherit" });
}

if (!apiFiles.includes("artifacts/api-server/dist/index.mjs")) {
  throw new Error("The API bootstrap is missing; build @workspace/api-server first.");
}
if (!webFiles.includes("artifacts/ai-governance-evidence/dist/public/index.html")) {
  throw new Error("The AI Governance Evidence entrypoint is missing; build it first.");
}
if (!sdkFiles.length) {
  throw new Error("The governed codec SDK build is missing.");
}

const artifacts = [
  ...apiFiles.map((file) => ({
    kind: file.endsWith("/index.mjs")
      ? "api-bootstrap"
      : path.basename(file).startsWith("evidenceHubEngine-")
        ? "evidence-runtime"
        : "api-runtime",
    path: file,
    sha256: sha256(path.join(root, file)),
    signature: { status: "unsigned" },
  })),
  ...sdkFiles.map((file) => ({
    kind: file.endsWith("/index.js") ? "sdk-runtime" : "codec-runtime",
    path: file,
    sha256: sha256(path.join(root, file)),
    signature: { status: "unsigned" },
  })),
  ...webFiles.map((file) => ({
    kind: file.endsWith("/index.html") ? "web-entrypoint" : "web-bundle",
    path: file,
    sha256: sha256(path.join(root, file)),
    signature: { status: "unsigned" },
  })),
].sort((a, b) => a.path.localeCompare(b.path));

for (const component of manifest.components) {
  for (const artifact of component.deliveryIntegrity.artifacts) {
    const absolute = path.resolve(root, artifact.path);
    if (!absolute.startsWith(`${root}${path.sep}`) || !fs.existsSync(absolute)) {
      throw new Error(`Manifest component ${component.id} declares a missing or unsafe artifact: ${artifact.path}`);
    }
    const actual = sha256(absolute);
    if (actual !== artifact.sha256) {
      throw new Error(`Manifest component ${component.id} has a stale artifact hash: ${artifact.path}`);
    }
  }
}

const integrity = {
  integrityScope: "delivered-artifact",
  componentIds: [
    "verigate",
    "nucleus-codebooks",
    "ai-governance-govrnd",
    "evidence-tracking",
    "regulatory-intelligence",
    "audit-siem-export",
    "spiderclaw",
  ],
  artifacts,
};

const integrityBytes = `${JSON.stringify(integrity, null, 2)}\n`;
const integrityHash = crypto.createHash("sha256").update(integrityBytes).digest("hex");
const manifestBytes = `${JSON.stringify({ ...manifest, sharedRuntimeDeliveryIntegritySha256: integrityHash }, null, 2)}\n`;
const snapshots = [[distManifest, manifestBytes], [distIntegrity, integrityBytes]];
if (process.argv.includes("--check")) {
  if (!fs.existsSync(integrityPath) || fs.readFileSync(integrityPath, "utf8") !== integrityBytes) {
    throw new Error("Sovereign shared-runtime integrity inventory is stale; run pnpm sovereign:integrity.");
  }
  if (manifest.sharedRuntimeDeliveryIntegritySha256 !== integrityHash) {
    throw new Error("Sovereign manifest trust root is stale; run pnpm sovereign:integrity.");
  }
  for (const [file, bytes] of snapshots) {
    const absolute = path.join(root, file);
    if (!fs.existsSync(absolute) || fs.readFileSync(absolute, "utf8") !== bytes) {
      throw new Error(`Compiled Sovereign delivery snapshot is stale: ${file}; run pnpm sovereign:integrity.`);
    }
  }
  console.log(`Verified ${artifacts.length} delivered files and the manifest trust root.`);
} else {
  fs.writeFileSync(integrityPath, integrityBytes);
  fs.writeFileSync(manifestPath, manifestBytes);
  // The API build copies these before the final inventory can be calculated.
  // Refresh both copies so the compiled API can run without the source tree.
  for (const [file, bytes] of snapshots) {
    const absolute = path.join(root, file);
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    fs.writeFileSync(absolute, bytes);
  }
  console.log(`Recorded ${artifacts.length} delivered files and updated the manifest trust root.`);
}