"use strict";
// Approved private-manager recovery. No global package activation or Hub startup.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto"), zlib = require("node:zlib");
const ARCHIVE_SHA256 = "e8e6e499128f6804f5c92223cd1f2e3f62557102c0c6e254cc99bb2aa229bbf9";
const ARCHIVE_SRI = "sha512-ZkB0q8Nn0skyT9wYA3CXzgqPEmA0Fg9wmSjp6fldmHFDRwROXDFk1lvV2mxZxr42KxB1Rikqjuy3mZGW5c5Y+g==";
const sha = b => crypto.createHash("sha256").update(b).digest("hex");
function safeName(name) {
  if (!name || path.isAbsolute(name) || /[\x00-\x1f\x7f\\]/.test(name) ||
      name.split("/").some(x => !x || x === "." || x === "..")) throw Error("STOP: unsafe archive path");
  return name;
}
function regular(root, name) {
  safeName(name);
  const p = path.join(root, name), st = fs.lstatSync(p);
  if (!st.isFile() || st.isSymbolicLink() || !fs.realpathSync(p).startsWith(root + path.sep))
    throw Error("STOP: linked or non-regular tool input");
  return fs.readFileSync(p);
}
function ownedDirectory(p) {
  const st = fs.lstatSync(p);
  if (!st.isDirectory() || st.isSymbolicLink() || (process.getuid && st.uid !== process.getuid()))
    throw Error("STOP: invalid private tool directory");
  return fs.realpathSync(p);
}
function tarEntries(compressed) {
  const tar = zlib.gunzipSync(compressed, { maxOutputLength: 32 * 1024 * 1024 });
  const entries = [], seen = new Map();
  let offset = 0, total = 0, ended = false;
  const octal = bytes => {
    const text = bytes.toString("ascii").replace(/\0.*$/s, "").trim();
    if (!/^[0-7]+$/.test(text)) throw Error("STOP: unsupported tar number");
    return parseInt(text, 8);
  };
  const text = bytes => bytes.toString("utf8").replace(/\0.*$/s, "");
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every(x => x === 0)) {
      if (tar.length - offset < 1024 || !tar.subarray(offset).every(x => x === 0))
        throw Error("STOP: malformed tar ending");
      ended = true; break;
    }
    let checksum = 0;
    for (let i = 0; i < 512; i++) checksum += i >= 148 && i < 156 ? 32 : header[i];
    if (checksum !== octal(header.subarray(148, 156))) throw Error("STOP: invalid tar header checksum");
    const prefix = text(header.subarray(345, 500));
    const name = safeName((prefix ? prefix + "/" : "") + text(header.subarray(0, 100)));
    if (!name.startsWith("package/") || !["0", "\0"].includes(text(header.subarray(156, 157)) || "\0") ||
        text(header.subarray(157, 257))) throw Error("STOP: non-regular or out-of-package tar member");
    for (let n = 1, parts = name.split("/"); n <= parts.length; n++) {
      const p = parts.slice(0, n).join("/"), key = p.normalize("NFC").toLowerCase();
      if (seen.has(key) && seen.get(key) !== p) throw Error("STOP: ambiguous tar paths");
      seen.set(key, p);
    }
    if (entries.some(x => x.path === name)) throw Error("STOP: duplicate tar member");
    const size = octal(header.subarray(124, 136)), end = offset + 512 + size;
    total += size;
    if (end > tar.length || total > 24 * 1024 * 1024 || entries.length >= 2000)
      throw Error("STOP: tar outside extraction limits");
    entries.push({ path: name, bytes: tar.subarray(offset + 512, end) });
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  if (!ended || !entries.length) throw Error("STOP: incomplete tar");
  return entries;
}
function verifiedArchive(toolRoot) {
  const archive = regular(toolRoot, "pnpm-10.26.1.tgz");
  if (archive.length > 8 * 1024 * 1024 || sha(archive) !== ARCHIVE_SHA256 ||
      "sha512-" + crypto.createHash("sha512").update(archive).digest("base64") !== ARCHIVE_SRI)
    throw Error("STOP: private pnpm archive integrity mismatch");
  const entries = tarEntries(archive);
  const manifest = entries.find(x => x.path === "package/package.json");
  const pkg = manifest && JSON.parse(manifest.bytes);
  if (entries.length !== 1068 || !pkg || pkg.name !== "pnpm" || pkg.version !== "10.26.1" ||
      !entries.some(x => x.path === "package/bin/pnpm.cjs")) throw Error("STOP: unexpected pnpm package");
  return entries;
}
function verifyBundle(toolRoot) {
  const required = ["recover-staged-mac-hub-pnpm10.cjs", "stage-mac-hub-governance-source.cjs",
    "build-staged-mac-hub-governance.cjs", "pnpm-10.26.1.tgz", "README.md", "validation.json"];
  const checks = regular(toolRoot, "CHECKSUMS.sha256").toString("utf8").trim().split("\n");
  const names = new Set();
  for (const line of checks) {
    const match = /^([a-f0-9]{64})  (.+)$/.exec(line);
    if (!match || names.has(match[2]) || !required.includes(match[2]) ||
        sha(regular(toolRoot, match[2])) !== match[1]) throw Error("STOP: recovery tool checksum mismatch");
    names.add(match[2]);
  }
  if (names.size !== required.length) throw Error("STOP: incomplete recovery tool inventory");
  // The outer ZIP digest, checked by the operator, is the trust reference.
  return verifiedArchive(toolRoot);
}
function installPrivateManager(stage, entries) {
  stage = ownedDirectory(stage);
  const root = path.join(stage, "private-pnpm-10.26.1");
  fs.mkdirSync(root, { mode: 0o700 }); // No recursive overwrite.
  const inventory = [];
  for (const entry of entries) {
    const name = safeName(entry.path), p = path.join(root, name);
    fs.mkdirSync(path.dirname(p), { recursive: true, mode: 0o700 });
    fs.writeFileSync(p, entry.bytes, { flag: "wx", mode: 0o600 });
    inventory.push([name, sha(regular(root, name))]);
  }
  const inventoryBytes = Buffer.from(JSON.stringify(inventory.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) + "\n");
  fs.writeFileSync(path.join(root, "inventory.json"), inventoryBytes, { flag: "wx", mode: 0o600 });
  const toolsBin = path.join(root, "build-bin");
  fs.mkdirSync(toolsBin, { mode: 0o700 });
  const quote = s => "'" + s.replace(/'/g, "'\\''") + "'";
  const pnpmEntry = path.join(root, "package/bin/pnpm.cjs");
  for (const [name, args] of [["node", []], ["pnpm", [pnpmEntry]]]) {
    const script = "#!/bin/sh\nexec " + [process.execPath, ...args].map(quote).join(" ") + ' "$@"\n';
    fs.writeFileSync(path.join(toolsBin, name), script, { flag: "wx", mode: 0o700 });
  }
  const report = { status: "PRIVATE_BUILD_MANAGER_PREPARED", pnpm: "10.26.1",
    archiveSha256: ARCHIVE_SHA256, registrySri: ARCHIVE_SRI,
    registrySignature: "NOT_INDEPENDENTLY_VERIFIED", extractedFiles: entries.length,
    inventorySha256: sha(inventoryBytes), node: process.versions.node,
    globalActivation: "NOT_RUN", productionReady: false };
  fs.writeFileSync(path.join(root, "receipt.json"), JSON.stringify(report, null, 2) + "\n",
    { flag: "wx", mode: 0o600 });
  return { pnpmEntry, toolsBin };
}
function recover({ toolRoot, review, source, destination, stageSource, buildCandidate }) {
  toolRoot = ownedDirectory(toolRoot);
  const entries = verifyBundle(toolRoot); // Complete verification before importing helpers.
  stageSource ||= require(path.join(toolRoot, "stage-mac-hub-governance-source.cjs")).stageSource;
  buildCandidate ||= require(path.join(toolRoot, "build-staged-mac-hub-governance.cjs")).buildCandidate;
  console.log("Rechecking approved source and creating the new private stage...");
  stageSource({ review, source, destination });
  destination = ownedDirectory(destination);
  try {
    console.log("Preparing the archive-verified private pnpm 10.26.1...");
    const tools = installPrivateManager(destination, entries);
    console.log("Running frozen dependency installation and approved compiler steps...");
    return buildCandidate({ stage: destination, ...tools });
  } catch (error) {
    fs.writeFileSync(path.join(destination, "recovery-failed.json"), JSON.stringify({
      status: "RECOVERY_FAILED", retainedForReview: true, productionReady: false,
      globalActivation: "NOT_RUN", installation: "NOT_RUN", restart: "NOT_RUN"
    }, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    throw error;
  }
}
module.exports = { recover, tarEntries, verifiedArchive, installPrivateManager, verifyBundle, ARCHIVE_SHA256 };
if (require.main === module) {
  try {
    if (process.platform !== "darwin" || process.getuid?.() === 0 ||
        Number(process.versions.node.split(".")[0]) < 22 || process.argv.length !== 2 || !process.env.HOME)
      throw Error("STOP: run this tool on the Mac, as its operator with existing Node 22+, without arguments or sudo");
    console.log(JSON.stringify(recover({ toolRoot: __dirname,
      review: path.join(process.env.HOME, "Downloads/mac-hub-fresh-automatic-verification-source-review"),
      source: path.join(process.env.HOME, "GuardianPosseHub-fresh"),
      destination: path.join(process.env.HOME, "GuardianPosseHub-governance-stage-pnpm10")
    }), null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}