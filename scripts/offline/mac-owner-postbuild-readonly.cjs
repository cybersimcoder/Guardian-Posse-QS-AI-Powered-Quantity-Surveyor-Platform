"use strict";
// Standalone diagnostic library; loading it performs no native operation.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { spawnSync } = require("node:child_process");
const hash = value => createHash("sha256").update(value).digest("hex");
function insist(condition, code) { if (!condition) throw Error(code); }
function validateBinding(binding) {
  insist(binding && /^GuardianPosseHub-isolated-build\.[A-Za-z0-9]+$/.test(binding.folder) &&
    /^[a-f0-9]{40}$/.test(binding.commit) && /^[a-f0-9]{64}$/.test(binding.ownerDigest) &&
    Number.isSafeInteger(binding.artifacts) && binding.artifacts > 0 &&
    Number.isSafeInteger(binding.frontends) && binding.frontends > 0,
    "INVALID_OPERATOR_BUILD_BINDING");
}
function regularBelow(root, relative, leafType = "file") {
  insist(typeof relative === "string" && relative.length > 0 &&
    !relative.includes("\\") && !relative.includes("\0") && !path.isAbsolute(relative),
    "UNSAFE_INVENTORY_PATH");
  const parts = relative.split("/");
  insist(parts.every(p => p && p !== "." && p !== ".."), "UNSAFE_INVENTORY_PATH");
  let file = root;
  parts.forEach((part, i) => {
    file = path.join(file, part);
    const stat = fs.lstatSync(file);
    insist(!stat.isSymbolicLink() &&
      (i === parts.length - 1 && leafType === "file" ? stat.isFile() : stat.isDirectory()),
      "LINKED_OR_INVALID_INVENTORY_PATH");
  });
  return file;
}
function read(root, relative) { return fs.readFileSync(regularBelow(root, relative)); }
function checkRows(root, rows, sourceInventory = false) {
  insist(Array.isArray(rows) && rows.length > 0, "EMPTY_INVENTORY");
  const seen = new Set();
  for (const row of rows) {
    insist(row && typeof row.path === "string" && !seen.has(row.path) &&
      /^[a-f0-9]{64}$/.test(row.sha256) && Number.isSafeInteger(row.bytes) &&
      row.bytes >= 0, "INVALID_OR_DUPLICATE_INVENTORY_ROW");
    seen.add(row.path);
    try {
      let bytes;
      if (sourceInventory)
        insist(["100644", "100755", "120000"].includes(row.mode), "INVALID_SOURCE_MODE");
      if (sourceInventory && row.mode === "120000") {
        // Same exact alias admitted by mac-isolated-build-source.cjs.
        insist(row.path === "artifacts/guardian-qs/public/kojie-tools", "UNAPPROVED_SOURCE_LINK");
        const parent = regularBelow(root, path.posix.dirname(row.path), "directory");
        const file = path.join(parent, path.posix.basename(row.path));
        insist(fs.lstatSync(file).isSymbolicLink(), "EXPECTED_SOURCE_LINK_MISSING");
        const targetText = fs.readlinkSync(file);
        insist(targetText === "../../kojie-tools/public", "UNAPPROVED_SOURCE_LINK");
        const target = regularBelow(root, "artifacts/kojie-tools/public", "directory");
        insist(fs.realpathSync(file) === fs.realpathSync(target), "SOURCE_LINK_TARGET_MISMATCH");
        // Hash the Git link preimage; never read the linked directory as a file.
        bytes = Buffer.from(targetText);
      } else {
        const file = regularBelow(root, row.path);
        if (sourceInventory)
          insist(Boolean(fs.lstatSync(file).mode & 0o111) === (row.mode === "100755"),
            "SOURCE_EXECUTABLE_MODE_CHANGED");
        bytes = fs.readFileSync(file);
      }
      insist(bytes.length === row.bytes && hash(bytes) === row.sha256, "RETAINED_BYTES_CHANGED");
    } catch (error) {
      error.inventoryPath = row.path;
      throw error;
    }
  }
}
function verify(stage, binding) {
  validateBinding(binding);
  const stat = fs.lstatSync(stage);
  insist(stat.isDirectory() && !stat.isSymbolicLink() &&
    stat.uid === process.getuid(), "STAGE_NOT_OWNED_REGULAR_DIRECTORY");
  const source = path.join(stage, "source");
  const sourceStat = fs.lstatSync(source);
  insist(sourceStat.isDirectory() && !sourceStat.isSymbolicLink(), "INVALID_SOURCE_DIRECTORY");
  const report = JSON.parse(read(stage, "build-receipt.json"));
  insist(report.schema === "gp.mac-hub.isolated-build.v1" &&
    report.status === "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED" &&
    report.sourceCommit === binding.commit && report.node === "22.23.1" &&
    report.platform === "darwin" && report.architecture === "arm64" &&
    report.requiredPnpm === "10.26.1" && report.frontendCount === binding.frontends &&
    report.artifactCount === binding.artifacts && report.productionReady === false &&
    path.resolve(report.stage) === stage &&
    path.basename(stage) === binding.folder, "BUILD_RECEIPT_BINDING_MISMATCH");
  const owner = JSON.parse(read(stage, "owner-candidate-receipt.json"));
  insist(owner.schema === "gp.mac-owner.candidate-audit.v1" &&
    owner.status === "BUILD_AND_DELIVERY_CHECKED_NATIVE_ACCEPTANCE_PENDING" &&
    owner.installationReady === false && owner.inventorySha256 === binding.ownerDigest &&
    hash(JSON.stringify(owner.artifacts)) === binding.ownerDigest, "OWNER_INVENTORY_BINDING_MISMATCH");
  try { checkRows(source, owner.artifacts); }
  catch (error) { error.inventory = "owner-candidate-receipt.json"; throw error; }
  for (const [name, field] of [
    ["build-artifact-inventory.json", "artifactInventorySha256"],
    ["postbuild-source-inventory.json", "postbuildSourceInventorySha256"],
  ]) {
    const bytes = read(stage, name);
    insist(hash(bytes) === report[field], "LOCAL_INVENTORY_DIGEST_MISMATCH");
    const rows = JSON.parse(bytes);
    if (name === "build-artifact-inventory.json")
      insist(rows.length === binding.artifacts, "ARTIFACT_COUNT_CHANGED");
    try { checkRows(source, rows, name === "postbuild-source-inventory.json"); }
    catch (error) { error.inventory = name; throw error; }
  }
  return { status: "RETAINED_BUILD_BYTES_CHECKED_RUNTIME_ACCEPTANCE_PENDING",
    stageFolder: "$HOME/" + path.basename(stage),
    compiledArtifactCount: report.artifactCount, frontendCount: report.frontendCount,
    ownerInventoryMatchesOperatorSuppliedHash: true,
    widerInventories: "CONSISTENT_WITH_LOCAL_UNSIGNED_BUILD_RECEIPT",
    independentReleaseSignature: "NOT_VERIFIED",
    nativeAcceptance: "NOT_VERIFIED", databaseAccessed: false,
    ownerEnrollment: "NOT_RUN", servicesChanged: false, productionReady: false };
}
function main(binding) {
  try {
    validateBinding(binding);
    insist(process.platform === "darwin" && process.arch === "arm64" &&
      process.getuid?.() > 0 && process.versions.node === "22.23.1", "WRONG_NATIVE_TOOLCHAIN_OR_USER");
    const stage = path.join(process.env.HOME, binding.folder);
    console.log(JSON.stringify(verify(stage, binding)));
    const observed = spawnSync("/usr/sbin/lsof",
      ["-nP", "-iTCP", "-sTCP:LISTEN", "-F", "pn"],
      { encoding: "utf8", timeout: 10000, maxBuffer: 1024 * 1024 });
    insist(!observed.error && [0, 1].includes(observed.status) &&
      !observed.stderr.trim(), "LISTENER_OBSERVATION_INCOMPLETE");
    let pid;
    const listeners = [];
    for (const line of observed.stdout.split("\n")) {
      if (/^p\d+$/.test(line)) pid = Number(line.slice(1));
      if (line.startsWith("n")) {
        const match = line.match(/:(\d+)$/);
        insist(pid && match, "UNRECOGNIZED_LISTENER_OUTPUT");
        listeners.push({ pid, port: Number(match[1]),
          binding: /^n(?:127\.0\.0\.1|\[::1\]):/.test(line)
            ? "LOOPBACK" : "OTHER_OR_WILDCARD" });
      }
    }
    console.log(JSON.stringify({ status: "VISIBLE_LISTENERS_OBSERVED", listeners,
      scope: "Current-user-visible sockets only; ports do not establish service identity.",
      apiOrUiSelected: false, servicesChanged: false }));
  } catch (error) {
    console.log(JSON.stringify({ status: "READONLY_POSTBUILD_CHECK_STOPPED",
      reason: /^[A-Z_]+$/.test(error.message) ? error.message : "PRESERVE_STAGE_AND_REVIEW",
      ...(error.inventoryPath ? { inventoryPath: error.inventoryPath } : {}),
      ...(error.inventory ? { inventory: error.inventory } : {}),
      automaticRepair: false, productionReady: false }));
    process.exitCode = 1;
  }
}
module.exports = { verify, hash, main, validateBinding };
