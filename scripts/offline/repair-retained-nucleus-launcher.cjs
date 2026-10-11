"use strict";
// One new staged launcher. No CLI execution, dependency install or receipt rewrite.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const PIN = "03ef2952a0f2a7dbf88e2d1b260a51756e1d693d";
const HISTORICAL_HASH = "f65fc61af6634d529d16d7300efe4a35480c53a160c2f60c5391995591ecce74";
const SOURCE_HASH = "c9b67180d0b50366136122c64e835ca2c44c299ce52329a2681d05177996a536";
const ARTIFACT_HASH = "949a1bb09db783fdb296942d8282e4153e642a618233c97b4b3665267e7532da";
const TARGET = "source/lib/nucleus-sdk/dist/bin/nucleus-field.js";
const LAUNCHER = "source/artifacts/api-server/node_modules/.bin/nucleus-field";
const RECORD = "remaining-compilation/";
const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const quote = value => "'" + value.replace(/'/g, "'\\''") + "'";
function ownedDirectory(file) {
  const s = fs.lstatSync(file);
  if (!s.isDirectory() || s.isSymbolicLink() || (s.mode & 0o022) ||
      (process.getuid && s.uid !== process.getuid()))
    throw Error("STOP: unsafe operator directory");
  return fs.realpathSync(file);
}
function location(root, relative) {
  if (typeof relative !== "string" || path.isAbsolute(relative) ||
      /[\x00-\x1f\x7f\\]/.test(relative) ||
      relative.split("/").some(p => !p || p === "." || p === ".."))
    throw Error("STOP: unsafe staged path");
  const parts = relative.split("/");
  for (let i = 1; i < parts.length; i++) {
    const p = path.join(root, ...parts.slice(0, i));
    if (ownedDirectory(p) !== p) throw Error("STOP: linked staged directory");
  }
  return path.join(root, relative);
}
function read(root, relative) {
  const p = location(root, relative), s = fs.lstatSync(p);
  if (!s.isFile() || s.isSymbolicLink() || s.size > 8 * 1024 * 1024 ||
      (process.getuid && s.uid !== process.getuid()))
    throw Error("STOP: unsafe staged input");
  return fs.readFileSync(p);
}
function repairRetainedLauncher({ stage, historicalHash = HISTORICAL_HASH,
  sourceHash = SOURCE_HASH, artifactHash = ARTIFACT_HASH, artifactCount = 1062 }) {
  if (!stage || /[\x00-\x1f\x7f]/.test(stage + process.execPath))
    throw Error("STOP: invalid stage or Node path");
  stage = ownedDirectory(path.resolve(stage));
  if (fs.statSync(stage).mode & 0o077) throw Error("STOP: stage must remain private (0700)");
  const historical = read(stage, "build-receipt.json");
  if (sha(historical) !== historicalHash) throw Error("STOP: historical receipt differs");
  const old = JSON.parse(historical);
  const receipt = JSON.parse(read(stage, RECORD + "receipt.json"));
  if (old.sourceCommit !== PIN || old.node !== process.versions.node ||
      old.platform !== "darwin" || old.architecture !== "arm64" ||
      old.status !== "NATIVE_BUILD_FAILED" ||
      !old.steps?.some(s => s.id === "frozen-dependency-install" && s.status === "FAILED") ||
      receipt.schema !== "gp.mac-hub.retained-compilation.v1" ||
      receipt.status !== "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED" ||
      receipt.sourceCommit !== PIN || receipt.node !== process.versions.node ||
      receipt.historicalReceiptSha256 !== historicalHash ||
      receipt.postbuildSourceInventorySha256 !== sourceHash ||
      receipt.artifactInventorySha256 !== artifactHash ||
      receipt.artifactCount !== artifactCount || receipt.frontendCount !== 12 ||
      receipt.productionReady !== false || receipt.installation !== "NOT_RUN" ||
      receipt.applicationStart !== "NOT_RUN" || receipt.deviceActions !== "NOT_RUN" ||
      !Array.isArray(receipt.steps) || !receipt.steps.length ||
      receipt.steps.some(s => s.status !== "PASS"))
    throw Error("STOP: completion receipt or selected Node differs");
  const sourceBytes = read(stage, RECORD + "postbuild-source-inventory.json");
  const artifactBytes = read(stage, RECORD + "build-artifact-inventory.json");
  if (sha(sourceBytes) !== sourceHash || sha(artifactBytes) !== artifactHash ||
      sha(read(stage, "source-inventory.json")) !== old.sourceInventorySha256)
    throw Error("STOP: inventory differs");
  const sources = JSON.parse(sourceBytes), inventory = JSON.parse(artifactBytes);
  function index(rows) {
    if (!Array.isArray(rows)) throw Error("STOP: invalid inventory");
    const map = new Map();
    for (const row of rows) {
      location(stage, "source/" + row.path);
      if (map.has(row.path) || !/^[a-f0-9]{64}$/.test(row.sha256) ||
          !Number.isSafeInteger(row.bytes) || row.bytes < 0)
        throw Error("STOP: invalid inventory entry");
      map.set(row.path, row);
    }
    return map;
  }
  const sourceMap = index(sources), artifactMap = index(inventory);
  if (inventory.length !== artifactCount) throw Error("STOP: artifact count differs");
  const cli = read(stage, TARGET), entry = artifactMap.get(TARGET.slice(7));
  if (!entry || !cli.length || cli.length !== entry.bytes || sha(cli) !== entry.sha256)
    throw Error("STOP: compiled CLI differs");
  for (const relative of ["pnpm-lock.yaml", "lib/nucleus-sdk/package.json"]) {
    const bytes = read(stage, "source/" + relative), row = sourceMap.get(relative);
    if (!row || bytes.length !== row.bytes || sha(bytes) !== row.sha256)
      throw Error("STOP: lockfile or SDK declaration differs");
  }
  const sdk = JSON.parse(read(stage, "source/lib/nucleus-sdk/package.json"));
  if (sdk.name !== "@guardian-posse/nucleus-sdk" ||
      sdk.bin?.["nucleus-field"] !== "dist/bin/nucleus-field.js")
    throw Error("STOP: unexpected SDK bin declaration");
  const manager = path.join(path.dirname(stage),
    "guardian-pnpm-10.26.1.fEJeMS/node_modules/pnpm/bin/pnpm.cjs");
  const wrapper = "#!/bin/sh\nexec " + quote(process.execPath) + " " + quote(manager) + ' "$@"\n';
  if (read(stage, "build-tools/pnpm").toString("utf8") !== wrapper)
    throw Error("STOP: original build's Node/pnpm selection differs");
  const output = location(stage, LAUNCHER);
  try { fs.lstatSync(output); throw Error("STOP: launcher path is occupied; no replacement permitted"); }
  catch (e) { if (e.code !== "ENOENT") throw e; }
  const retained = ["build-receipt.json", "source-inventory.json", RECORD + "receipt.json",
    RECORD + "postbuild-source-inventory.json", RECORD + "build-artifact-inventory.json",
    "source/pnpm-lock.yaml", "source/lib/nucleus-sdk/package.json", "build-tools/pnpm", TARGET];
  const before = retained.map(p => [p, sha(read(stage, p))]);
  const script = "#!/bin/sh\nexec " + quote(process.execPath) + " " +
    quote(path.join(stage, TARGET)) + ' "$@"\n';
  const fd = fs.openSync(output, "wx", 0o700);
  try { fs.writeFileSync(fd, script); fs.fchmodSync(fd, 0o700); fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
  if (read(stage, LAUNCHER).toString("utf8") !== script ||
      (fs.statSync(output).mode & 0o777) !== 0o700 ||
      before.some(([p, hash]) => sha(read(stage, p)) !== hash))
    throw Error("STOP: post-repair verification failed; retain stage and do not rerun");
  return { status: "STAGED_LAUNCHER_CREATED_NOT_EXECUTED", launcher: LAUNCHER,
    launcherSha256: sha(Buffer.from(script)), compiledCliSha256: entry.sha256,
    selectedNode: process.versions.node, buildRecords: "UNCHANGED", lockfile: "UNCHANGED",
    filesCreatedInStage: 1, cliExecution: "NOT_RUN", packageReinstall: "NOT_RUN",
    installation: "NOT_RUN", restart: "NOT_RUN", deviceActions: "NOT_RUN",
    nativeAcceptance: "NOT_VERIFIED", productionReady: false };
}
function main() {
  if (process.platform !== "darwin" || process.arch !== "arm64" || process.getuid?.() === 0)
    throw Error("STOP: run on the Apple Silicon Mac without sudo");
  console.log(JSON.stringify(repairRetainedLauncher({
    stage: path.join(process.env.HOME, "GuardianPosseHub-isolated-build.P9N64Y")
  }), null, 2));
}
module.exports = { repairRetainedLauncher, main, PIN, TARGET, LAUNCHER };
if (require.main === module) {
  try { main(); } catch (e) { console.error(e.message); process.exitCode = 1; }
}
