#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { sha256File } from "./lib/file-digest.mjs";

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
if (args.some((arg) => !["--check", "--shared-runtime-only"].includes(arg)) ||
    new Set(args).size !== args.length) {
  throw new Error("Only --check and --shared-runtime-only are supported.");
}
const sharedRuntimeOnly = args.includes("--shared-runtime-only");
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
  if (!fs.lstatSync(directory).isDirectory() || fs.lstatSync(directory).isSymbolicLink()) {
    throw new Error(`Required runtime directory is unsafe: ${relativeDirectory}`);
  }
  const found = [];
  const visit = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isSymbolicLink() || (!entry.isDirectory() && !entry.isFile())) {
        throw new Error(`Unsafe runtime artifact: ${path.relative(root, full)}`);
      }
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
const customerWebFiles = sharedRuntimeOnly ? filesBelow("artifacts/guardian-qs/dist/public") : [];
const sdkFiles = filesBelow("lib/nucleus-sdk/dist").filter((file) => sharedRuntimeOnly || file.endsWith(".js"));

if (!apiFiles.includes("artifacts/api-server/dist/index.mjs")) {
  throw new Error("The API bootstrap is missing; build @workspace/api-server first.");
}
if (!webFiles.includes("artifacts/ai-governance-evidence/dist/public/index.html")) {
  throw new Error("The AI Governance Evidence entrypoint is missing; build it first.");
}
if (sharedRuntimeOnly && !customerWebFiles.includes("artifacts/guardian-qs/dist/public/index.html")) {
  throw new Error("The customer/legal frontend entrypoint is missing; build Guardian QS first.");
}
if (!sdkFiles.includes("lib/nucleus-sdk/dist/index.js")) {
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
  ...[...webFiles, ...customerWebFiles].map((file) => ({
    kind: file.endsWith("/index.html") ? "web-entrypoint" : "web-bundle",
    path: file,
    sha256: sha256(path.join(root, file)),
    signature: { status: "unsigned" },
  })),
].sort((a, b) => a.path.localeCompare(b.path));

// A Hub source build delivers the shared runtime, not every separately published
// desktop/Linux/Windows archive in the catalogue. Full release-media validation
// remains the default and must still fail when any declared media is absent.
for (const component of sharedRuntimeOnly ? [] : manifest.components) {
  for (const artifact of component.deliveryIntegrity.artifacts) {
    const absolute = path.resolve(root, artifact.path);
    if (!absolute.startsWith(`${root}${path.sep}`) || !fs.existsSync(absolute) ||
        !fs.lstatSync(absolute).isFile() || fs.lstatSync(absolute).isSymbolicLink()) {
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
  ...(sharedRuntimeOnly ? {
    validationProfile: "shared-runtime-source-build",
    separateMediaVerification: "NOT_PERFORMED",
    separatelyDeclaredComponentIds: manifest.components
      .filter((component) => component.deliveryIntegrity.artifacts.length > 0)
      .map((component) => component.id),
    signingVerified: false,
    activationVerified: false,
    productionReady: false,
  } : {}),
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
if (args.includes("--check")) {
  if (!fs.existsSync(integrityPath) || fs.readFileSync(integrityPath, "utf8") !== integrityBytes) {
    throw new Error("Sovereign shared-runtime integrity inventory is stale; run pnpm sovereign:integrity.");
  }
  if (manifest.sharedRuntimeDeliveryIntegritySha256 !== integrityHash) {
    throw new Error("Sovereign manifest trust root is stale; run pnpm sovereign:integrity.");
  }
  console.log(`Verified ${artifacts.length} delivered files and the manifest trust root.`);
} else {
  fs.writeFileSync(integrityPath, integrityBytes);
  manifest.sharedRuntimeDeliveryIntegritySha256 = integrityHash;
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Recorded ${artifacts.length} delivered files and updated the manifest trust root.`);
}
if (sharedRuntimeOnly) {
  console.log("Shared-runtime source scope only: separate desktop/native media, signatures and activation NOT VERIFIED; not production acceptance.");
}