#!/usr/bin/env node
// Non-installing candidate audit. Never reads accounts, Keychain, .env or owner state.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
const root = path.resolve(import.meta.dirname, "../..");
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const required = [
  "scripts/offline/mac-owner-access.mjs", "scripts/offline/start.sh",
  "scripts/offline/macos-app/main.js", "scripts/offline/macos-app/owner-window.cjs",
  "scripts/offline/macos-app/owner-access-error.html",
  "scripts/offline/macos-app/electron-builder.json", "scripts/offline/build-macos-app.sh",
  "artifacts/api-server/src/lib/macOwnerProtocol.cjs", "artifacts/api-server/src/lib/macOwnerAccess.ts",
  "artifacts/api-server/src/routes/mac-owner-auth.ts",
  "artifacts/guardian-qs/scripts/build-production.mjs",
  "lib/api-client-react/src/local-operator.ts", "lib/api-client-react/src/local-operator-gate.ts",
  "docs/offline-edition/TRUSTED-MAC-OWNER-ACCESS.md",
];
function inventory(relative) {
  const file = path.join(root, relative), stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink()) throw Error(`Not a regular delivered file: ${relative}`);
  return { path: relative, bytes: stat.size, sha256: hash(fs.readFileSync(file)) };
}
function below(relative) {
  const files = [];
  for (const entry of fs.readdirSync(path.join(root, relative), { withFileTypes: true })) {
    const next = `${relative}/${entry.name}`;
    if (entry.isSymbolicLink()) throw Error(`Unreviewed build symlink: ${next}`);
    if (entry.isDirectory()) files.push(...below(next));
    else if (entry.isFile() && !entry.name.endsWith(".map")) files.push(next);
  }
  return files;
}
const webRoot = "artifacts/guardian-qs/dist/public";
const metadata = JSON.parse(fs.readFileSync(path.join(root, webRoot, "owner-access-build.json"), "utf8"));
if (metadata.schema !== "gp.owner-access.frontend-build.v1" || metadata.nodeEnv !== "production" ||
    metadata.profile !== "native-loopback" || metadata.flags.authMode !== "local" ||
    metadata.flags.localOperatorAccess !== "loopback" || metadata.nativeAcceptance !== "NOT_VERIFIED")
  throw Error("A successful hosted build is not an owner-enabled native frontend.");
const allowedInputs = ["scripts/build-production.mjs", "package.json", "vite.config.ts",
  "../../lib/api-client-react/src/local-operator.ts", "../../lib/api-client-react/src/local-operator-gate.ts"];
if (!Array.isArray(metadata.source) || metadata.source.length !== allowedInputs.length ||
    new Set(metadata.source.map(s => s.path)).size !== allowedInputs.length)
  throw Error("Frontend input inventory must contain exactly the reviewed build inputs.");
for (const source of metadata.source) {
  if (!allowedInputs.includes(source.path) || !/^[a-f0-9]{64}$/.test(source.sha256))
    throw Error("Unreviewed frontend input path or digest.");
  const actual = fs.readFileSync(path.resolve(root, "artifacts/guardian-qs", source.path));
  if (hash(actual) !== source.sha256) throw Error("Frontend input changed after the recorded build.");
}
const shell = JSON.parse(fs.readFileSync(path.join(root, "scripts/offline/macos-app/electron-builder.json"), "utf8"));
for (const file of ["owner-window.cjs", "owner-access-error.html"])
  if (!shell.files.includes(file)) throw Error(`Desktop packaging omits ${file}`);
const apiFiles = below("artifacts/api-server/dist");
const apiRuntime = apiFiles.filter(f => f.endsWith(".mjs")).map(f => fs.readFileSync(path.join(root, f), "utf8")).join("\n");
if (!apiFiles.includes("artifacts/api-server/dist/index.mjs") ||
    !apiRuntime.includes("mac_owner_handoff_refused") || !apiRuntime.includes("mac_owner_account_changed"))
  throw Error("Built API does not include the owner handoff and revocation gates.");
const webFiles = below(webRoot);
const html = fs.readFileSync(path.join(root, webRoot, "index.html"), "utf8");
for (const match of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g))
  if (!fs.existsSync(path.join(root, webRoot, match[1]))) throw Error(`Missing frontend entry asset: ${match[1]}`);
const artifacts = [...new Set([...required, ...apiFiles, ...webFiles])].sort().map(inventory);
const receipt = {
  schema: "gp.mac-owner.candidate-audit.v1",
  status: "BUILD_AND_DELIVERY_CHECKED_NATIVE_ACCEPTANCE_PENDING",
  scope: "Owner-unlock source, desktop inclusion, built API and native-profile Guardian QS only; not all-product workflow acceptance.",
  artifacts, inventorySha256: hash(JSON.stringify(artifacts)),
  gates: { productionFrontend: "PASS", nativeFrontendProfile: "PASS", ownerSourceAndDesktopInclusion: "PASS",
    compiledApiOwnerGates: "PASS", nativeKeychain: "NOT_VERIFIED", reviewedExistingAccountBinding: "NOT_VERIFIED",
    historicalClerkCustody: "NOT_VERIFIED", installedWorkflowAcceptance: "NOT_VERIFIED",
    appleSigningNotarizationGatekeeper: "NOT_VERIFIED", independentReleaseSignature: "NOT_VERIFIED" },
  installationReady: false,
  whyNotReady: "No Mac access or independently signed native release was supplied. Build hashes do not establish target acceptance.",
};
if (process.argv[2] !== "--output" || !process.argv[3] || process.argv.length !== 4)
  throw Error("Usage: node scripts/offline/check-mac-owner-candidate.mjs --output NEW_RECEIPT_PATH");
const output = path.resolve(process.argv[3]);
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify(receipt, null, 2) + "\n", { flag: "wx", mode: 0o600 });
console.log(JSON.stringify({ status: receipt.status, installationReady: false,
  inventorySha256: receipt.inventorySha256, deliveredFiles: artifacts.length, receipt: process.argv[3] }));
