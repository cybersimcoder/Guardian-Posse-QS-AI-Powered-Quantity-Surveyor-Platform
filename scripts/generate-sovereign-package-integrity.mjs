#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const manifestPath = path.join(root, "artifacts/api-server/src/data/sovereign-package-manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const integrityPath = path.resolve(root, manifest.sharedRuntimeDeliveryIntegrityPath);

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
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

const apiFiles = filesBelow("artifacts/api-server/dist");
const webFiles = filesBelow("artifacts/ai-governance-evidence/dist/public");
const sdkFiles = filesBelow("lib/nucleus-sdk/dist").filter((file) => file.endsWith(".js"));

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

const integrity = {
  integrityScope: "delivered-artifact",
  componentIds: [
    "calculator-runtime",
    "verigate",
    "nucleus-codebooks",
    "ai-governance-govrnd",
    "evidence-tracking",
    "regulatory-intelligence",
    "audit-siem-export",
    "quadradisic-governor",
    "spiderclaw",
  ],
  artifacts,
};

fs.writeFileSync(integrityPath, `${JSON.stringify(integrity, null, 2)}\n`);
manifest.sharedRuntimeDeliveryIntegritySha256 = sha256(integrityPath);
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Recorded ${artifacts.length} delivered files and updated the manifest trust root.`);