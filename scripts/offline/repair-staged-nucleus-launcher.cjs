"use strict";
// Creates one staged launcher only. Never invokes the CLI, pnpm or the Hub.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const PIN = "6c595022fa0875974e757991d1794e63bccf64c5";
const SOURCE_HASH = "1b05dc451f6796dac8fee3b83b05733a73401a1f8388af8cc72cbab90c6ba316";
const ARTIFACT_HASH = "a0355cc43882340126280b1520d716728c8c3cbedc259093d58e5460aace9c73";
const TARGET = "source/lib/nucleus-sdk/dist/bin/nucleus-field.js";
const LAUNCHER = "source/artifacts/api-server/node_modules/.bin/nucleus-field";
const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const quote = value => "'" + value.replace(/'/g, "'\\''") + "'";
function safe(relative) {
  if (typeof relative !== "string" || path.isAbsolute(relative) ||
      /[\x00-\x1f\x7f\\]/.test(relative) || relative.split("/").some(p => !p || p === "." || p === ".."))
    throw Error("STOP: unsafe staged path");
}
function ownedDirectory(file) {
  const st = fs.lstatSync(file);
  if (!st.isDirectory() || st.isSymbolicLink() || (st.mode & 0o022) ||
      (process.getuid && st.uid !== process.getuid())) throw Error("STOP: unsafe operator directory");
  return fs.realpathSync(file);
}
function location(root, relative, directory = false) {
  safe(relative);
  const parts = relative.split("/");
  for (let i = 1; i < parts.length + (directory ? 1 : 0); i++) {
    const p = path.join(root, ...parts.slice(0, i));
    if (ownedDirectory(p) !== p) throw Error("STOP: linked staged directory");
  }
  return path.join(root, relative);
}
function read(root, relative) {
  const p = location(root, relative), st = fs.lstatSync(p);
  if (!st.isFile() || st.isSymbolicLink() || st.size > 8 * 1024 * 1024 ||
      (process.getuid && st.uid !== process.getuid()) || fs.realpathSync(p) !== p)
    throw Error("STOP: unsafe staged input");
  return fs.readFileSync(p);
}
function repairLauncher({ stage, sourceHash = SOURCE_HASH, artifactHash = ARTIFACT_HASH, artifactCount = 225 }) {
  if (!stage || /[\x00-\x1f\x7f]/.test(stage + process.execPath)) throw Error("STOP: invalid stage or Node path");
  stage = ownedDirectory(path.resolve(stage));
  if (fs.statSync(stage).mode & 0o077) throw Error("STOP: stage must remain private (0700)");
  const receipt = JSON.parse(read(stage, "build-receipt.json"));
  if (receipt.schema !== "gp.mac-hub.native-build.v1" ||
      receipt.status !== "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED" || receipt.baseline !== PIN ||
      receipt.platform !== "darwin" || receipt.architecture !== "arm64" ||
      receipt.node !== process.versions.node || receipt.pnpm !== "10.26.1" ||
      receipt.toolchainSelection !== "PRIVATE_STAGE_COPY" || receipt.productionReady !== false ||
      receipt.sourceInventorySha256 !== sourceHash || receipt.artifactInventorySha256 !== artifactHash ||
      receipt.artifactCount !== artifactCount || receipt.artifactInventoryFile !== "build-artifact-inventory.json" ||
      receipt.installHooks !== "DISABLED" || receipt.lockfile !== "UNCHANGED" ||
      receipt.installation !== "NOT_RUN" || receipt.restart !== "NOT_RUN" ||
      !Array.isArray(receipt.changedSourceFiles) || receipt.changedSourceFiles.length)
    throw Error("STOP: build receipt or selected Node differs from the approved native build");
  const sourceBytes = read(stage, "source-inventory.json");
  if (sha(sourceBytes) !== sourceHash) throw Error("STOP: source inventory changed");
  const sourceEntries = JSON.parse(sourceBytes), sourceMap = new Map(sourceEntries);
  if (!Array.isArray(sourceEntries) || sourceMap.size !== sourceEntries.length)
    throw Error("STOP: invalid source inventory");
  const inventoryBytes = read(stage, "build-artifact-inventory.json");
  if (sha(inventoryBytes) !== artifactHash) throw Error("STOP: build inventory changed");
  const inventory = JSON.parse(inventoryBytes), names = new Set();
  if (!Array.isArray(inventory) || inventory.length !== artifactCount) throw Error("STOP: invalid build inventory");
  for (const item of inventory) {
    safe(item.path);
    if (names.has(item.path) || !/^[a-f0-9]{64}$/.test(item.sha256) ||
        !Number.isSafeInteger(item.bytes) || item.bytes < 0) throw Error("STOP: invalid build inventory entry");
    names.add(item.path);
  }
  const targetEntry = inventory.find(x => x.path === TARGET), targetBytes = read(stage, TARGET);
  if (!targetEntry || !targetBytes.length || targetEntry.bytes !== targetBytes.length ||
      sha(targetBytes) !== targetEntry.sha256) throw Error("STOP: compiled CLI differs from the native build");
  for (const relative of ["pnpm-lock.yaml", "lib/nucleus-sdk/package.json"]) {
    if (sha(read(stage, "source/" + relative)) !== sourceMap.get(relative))
      throw Error("STOP: source configuration or lockfile changed");
  }
  const sdk = JSON.parse(read(stage, "source/lib/nucleus-sdk/package.json"));
  if (sdk.name !== "@guardian-posse/nucleus-sdk" || sdk.bin?.["nucleus-field"] !== "dist/bin/nucleus-field.js")
    throw Error("STOP: unexpected SDK bin declaration");
  const nodeWrapper = "#!/bin/sh\nexec " + quote(process.execPath) + ' "$@"\n';
  if (read(stage, "private-pnpm-10.26.1/build-bin/node").toString("utf8") !== nodeWrapper)
    throw Error("STOP: use the original build's Node executable; no global tool change is permitted");
  const output = location(stage, LAUNCHER);
  try { fs.lstatSync(output); throw Error("STOP: launcher path is occupied; no replacement permitted"); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  const retained = ["build-receipt.json", "build-attempt.json", "staging-receipt.json",
    "source-inventory.json", "build-artifact-inventory.json", "source/pnpm-lock.yaml", TARGET];
  const before = retained.map(p => [p, sha(read(stage, p))]);
  const script = "#!/bin/sh\nexec " + quote(process.execPath) + " " + quote(path.join(stage, TARGET)) + ' "$@"\n';
  // Exclusive creation also refuses a broken symlink or a path occupied since the check.
  const fd = fs.openSync(output, "wx", 0o700);
  try { fs.writeFileSync(fd, script); fs.fchmodSync(fd, 0o700); fs.fsyncSync(fd); }
  finally { fs.closeSync(fd); }
  if (read(stage, LAUNCHER).toString("utf8") !== script ||
      (fs.statSync(output).mode & 0o777) !== 0o700 ||
      before.some(([p, digest]) => sha(read(stage, p)) !== digest))
    throw Error("STOP: post-repair verification failed; retain the stage and do not rerun");
  return { schema: "gp.mac-hub.staged-cli-launcher-repair.v1",
    status: "STAGED_LAUNCHER_CREATED_NOT_EXECUTED", launcher: LAUNCHER,
    launcherSha256: sha(Buffer.from(script)), compiledCliSha256: targetEntry.sha256,
    selectedNode: process.versions.node, nativeBuildRecords: "UNCHANGED", lockfile: "UNCHANGED",
    filesCreatedInStage: 1, packageReinstall: "NOT_RUN", cliExecution: "NOT_RUN",
    installation: "NOT_RUN", restart: "NOT_RUN", signing: "NOT_RUN",
    nativeAcceptance: "NOT_VERIFIED", productionReady: false };
}
module.exports = { repairLauncher, PIN, SOURCE_HASH, ARTIFACT_HASH, TARGET, LAUNCHER };
if (require.main === module) {
  try {
    if (process.platform !== "darwin" || process.arch !== "arm64" || process.getuid?.() === 0 ||
        process.argv.length !== 2 || !process.env.HOME)
      throw Error("STOP: run on the Apple Silicon Mac as its operator, without arguments or sudo");
    console.log(JSON.stringify(repairLauncher({
      stage: path.join(process.env.HOME, "GuardianPosseHub-governance-stage-pnpm10")
    }), null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}