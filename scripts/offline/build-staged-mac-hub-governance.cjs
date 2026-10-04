"use strict";
// Approved dependency installation and compilation only. No runtime launch or DB commands.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const PIN = "6c595022fa0875974e757991d1794e63bccf64c5";
const TREE = "610a40c1d50c8e7a031e551fc53d4c9c01961fc5";
const REVIEW_HASH = "944930d9c9741af6387ccaa7f8dd4f268e96c94463e5064f7665a1bc96dfdc4c";
const INVENTORY_HASH = "1b05dc451f6796dac8fee3b83b05733a73401a1f8388af8cc72cbab90c6ba316";
const REQUIRED_PNPM = "10.26.1";
const sha = b => crypto.createHash("sha256").update(b).digest("hex");
function read(root, relative) {
  if (path.isAbsolute(relative) || /[\x00-\x1f\x7f\\]/.test(relative) ||
      relative.split("/").some(x => !x || x === "." || x === ".."))
    throw Error("STOP: unsafe relative path");
  const file = path.join(root, relative), st = fs.lstatSync(file);
  if (!st.isFile() || st.isSymbolicLink() || !fs.realpathSync(file).startsWith(root + path.sep))
    throw Error("STOP: source file is linked or not regular: " + relative);
  return fs.readFileSync(file);
}
function files(root, relative = "") {
  const result = [];
  for (const name of fs.readdirSync(path.join(root, relative))) {
    const p = relative ? relative + "/" + name : name, st = fs.lstatSync(path.join(root, p));
    if (st.isSymbolicLink()) throw Error("STOP: linked input directory/file");
    if (st.isDirectory()) result.push(...files(root, p));
    else if (st.isFile()) result.push(p);
    else throw Error("STOP: special file in staged source");
  }
  return result.sort();
}
function directory(file) {
  const st = fs.lstatSync(file);
  if (!st.isDirectory() || st.isSymbolicLink() ||
      (process.getuid && st.uid !== process.getuid())) throw Error("STOP: invalid operator directory");
  return fs.realpathSync(file);
}
function childEnvironment(stage) {
  const env = {
    PATH: process.env.PATH || "/usr/bin:/bin",
    HOME: process.env.HOME,
    TMPDIR: path.join(stage, "build-tmp"),
    XDG_CONFIG_HOME: path.join(stage, "build-config"),
    XDG_CACHE_HOME: path.join(stage, "build-cache"),
    NPM_CONFIG_USERCONFIG: path.join(stage, "build-config", "empty-user.npmrc"),
    NPM_CONFIG_GLOBALCONFIG: path.join(stage, "build-config", "empty-global.npmrc"),
    NPM_CONFIG_CACHE: path.join(stage, "build-cache"),
    COREPACK_ENABLE_NETWORK: "0",
    COREPACK_ENABLE_PROJECT_SPEC: "0",
    COREPACK_ENABLE_DOWNLOAD_PROMPT: "0",
    CI: "true",
  };
  if (process.env.COREPACK_HOME) env.COREPACK_HOME = process.env.COREPACK_HOME;
  return env;
}
function runner(command, args, options) {
  const result = spawnSync(command, args,
    { cwd: options.cwd, env: options.env, encoding: "utf8",
      stdio: options.capture ? ["ignore", "pipe", "pipe"] : ["ignore", "inherit", "inherit"],
      maxBuffer: 1024 * 1024 });
  if (result.error || result.signal || result.status !== 0)
    throw Error("STOP: " + options.step + " failed" +
      (result.signal ? " (" + result.signal + ")" : " (exit " + result.status + ")") +
      (result.error?.code ? " [" + result.error.code + "]" : ""));
  return result.stdout || "";
}
function buildCandidate({ stage, expectedInventoryHash = INVENTORY_HASH, run = runner, pnpmEntry, toolsBin }) {
  stage = directory(stage);
  if (fs.statSync(stage).mode & 0o077) throw Error("STOP: staging directory must be private (0700)");
  const source = directory(path.join(stage, "source"));
  const receipt = JSON.parse(read(stage, "staging-receipt.json"));
  if (receipt.status !== "SOURCE_STAGED_NOT_BUILT" || receipt.baseline !== PIN ||
      receipt.tree !== TREE || receipt.reviewManifestSha256 !== REVIEW_HASH ||
      receipt.productionReady !== false || receipt.dependenciesInstalled !== false ||
      receipt.finalSourceInventorySha256 !== expectedInventoryHash ||
      receipt.sourceDirectory !== source) throw Error("STOP: staging receipt differs from approved source");
  const input = read(stage, "source-inventory.json");
  if (input.length > 8 * 1024 * 1024 || sha(input) !== expectedInventoryHash)
    throw Error("STOP: staging inventory integrity mismatch");
  const entries = JSON.parse(input), expected = new Map(entries);
  if (!Array.isArray(entries) || expected.size !== entries.length || !entries.length)
    throw Error("STOP: invalid staging inventory");
  if (JSON.stringify(files(source)) !== JSON.stringify([...expected.keys()].sort()))
    throw Error("STOP: source inventory changed or dependencies already installed");
  for (const [relative, digest] of expected)
    if (!/^[a-f0-9]{64}$/.test(digest) || sha(read(source, relative)) !== digest)
      throw Error("STOP: staged source changed: " + relative);
  const reserved = ["build-attempt.json", "build-receipt.json", "build-failed.json", "build-artifact-inventory.json",
    "build-config", "build-cache", "build-tmp", "pnpm-store", "governance-monitor-build"];
  for (const relative of reserved) {
    try { fs.lstatSync(path.join(stage, relative)); throw Error("STOP: prior build path exists: " + relative); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
  }
  for (const relative of ["build-config", "build-cache", "build-tmp"])
    fs.mkdirSync(path.join(stage, relative), { mode: 0o700 });
  for (const name of ["empty-user.npmrc", "empty-global.npmrc"])
    fs.writeFileSync(path.join(stage, "build-config", name), "", { flag: "wx", mode: 0o600 });
  fs.writeFileSync(path.join(stage, "build-attempt.json"),
    JSON.stringify({ status: "BUILD_ATTEMPT_STARTED", productionReady: false }) + "\n",
    { flag: "wx", mode: 0o600 });
  const env = childEnvironment(stage), completed = [];
  if (pnpmEntry || toolsBin) {
    if (!pnpmEntry || !toolsBin) throw Error("STOP: incomplete private toolchain selection");
    pnpmEntry = path.resolve(pnpmEntry);
    read(stage, path.relative(stage, pnpmEntry));
    toolsBin = directory(toolsBin);
    if (!toolsBin.startsWith(stage + path.sep)) throw Error("STOP: private toolchain escaped stage");
    env.PATH = toolsBin + path.delimiter + env.PATH +
      path.delimiter + ["/usr/bin", "/bin", "/usr/sbin", "/sbin"].join(path.delimiter);
  }
  const common = ["--config.manage-package-manager-versions=false", "--config.package-manager-strict=false"];
  let step = "existing-pnpm-version", pnpmVersion = null;
  function execute(label, command, args, capture = false) {
    step = label;
    const result = run(command === "pnpm" && pnpmEntry ? process.execPath : command,
      command === "pnpm" && pnpmEntry ? [pnpmEntry, ...args] : args,
      { cwd: source, env, step, capture });
    completed.push(label);
    return result;
  }
  try {
    pnpmVersion = execute(step, "pnpm", [...common, "--version"], true).trim();
    step = "pnpm-compatibility-check";
    if (pnpmVersion !== REQUIRED_PNPM)
      throw Error("STOP: this approved frozen source requires pnpm " + REQUIRED_PNPM +
        "; observed " + pnpmVersion + ". No package-manager change or dependency install was performed.");
    execute("frozen-dependency-install", "pnpm", [...common, "install", "--frozen-lockfile",
      "--ignore-scripts", "--ignore-pnpmfile", "--prod=false", "--store-dir", path.join(stage, "pnpm-store")]);
    execute("shared-library-types", "pnpm", [...common, "exec", "tsc", "--build"]);
    execute("nucleus-sdk-build", "pnpm", [...common, "--filter", "@guardian-posse/nucleus-sdk", "exec", "tsc", "-p", "tsconfig.json"]);
    execute("guardian-qs-typecheck", "pnpm", [...common, "--filter", "@workspace/guardian-qs", "exec", "tsc", "-p", "tsconfig.json", "--noEmit"]);
    execute("api-server-typecheck", "pnpm", [...common, "--filter", "@workspace/api-server", "exec", "tsc", "-p", "tsconfig.json", "--noEmit"]);
    execute("api-server-build", "pnpm", [...common, "--filter", "@workspace/api-server", "exec", "tsx", "./build.ts"]);
    execute("product-catalog-generation", process.execPath, ["artifacts/guardian-qs/scripts/generate-product-catalog.mjs"]);
    execute("product-catalog-check", process.execPath, ["artifacts/guardian-qs/scripts/generate-product-catalog.mjs", "--check"]);
    execute("guardian-qs-build", "pnpm", [...common, "--filter", "@workspace/guardian-qs", "exec", "vite", "build", "--config", "vite.config.ts"]);
    execute("monitor-build", process.execPath, ["scripts/offline/build-hub-governance-monitor.mjs",
      path.join(stage, "governance-monitor-build")]);
    step = "final-artifact-checks";
    const artifactPaths = ["artifacts/api-server/dist/index.mjs",
      "artifacts/api-server/dist/build-inputs.sha256", "artifacts/guardian-qs/dist/public/index.html",
      "lib/nucleus-sdk/dist/index.js"];
    const artifacts = artifactPaths.map(relative => {
      const bytes = read(source, relative);
      if (!bytes.length) throw Error("STOP: empty build output");
      return { path: relative, bytes: bytes.length, sha256: sha(bytes) };
    });
    const monitor = directory(path.join(stage, "governance-monitor-build"));
    const monitorFiles = files(monitor);
    if (!monitorFiles.includes("hub-governance-monitor.mjs")) throw Error("STOP: missing monitor build output");
    if (!/^[a-f0-9]{64}\n?$/.test(read(source, "artifacts/api-server/dist/build-inputs.sha256").toString("utf8")))
      throw Error("STOP: invalid API input fingerprint");
    const allArtifacts = [];
    for (const relative of ["artifacts/api-server/dist", "artifacts/guardian-qs/dist/public", "lib/nucleus-sdk/dist"]) {
      const root = directory(path.join(source, relative));
      for (const name of files(root)) {
        const bytes = read(root, name);
        allArtifacts.push({ path: "source/" + relative + "/" + name, bytes: bytes.length, sha256: sha(bytes) });
      }
    }
    for (const relative of monitorFiles) {
      const bytes = read(monitor, relative);
      allArtifacts.push({ path: "governance-monitor-build/" + relative, bytes: bytes.length, sha256: sha(bytes) });
    }
    const allowedChanges = new Set(["artifacts/api-server/src/services/legalVerifyVerifierAssets.generated.ts",
      "artifacts/guardian-qs/public/product-catalog.json"]);
    const changedSourceFiles = [];
    for (const [relative, digest] of expected)
      if (sha(read(source, relative)) !== digest) {
        if (!allowedChanges.has(relative)) throw Error("STOP: unexpected source change during build: " + relative);
        changedSourceFiles.push(relative);
      }
    const artifactInventory = Buffer.from(JSON.stringify(allArtifacts.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)) + "\n");
    fs.writeFileSync(path.join(stage, "build-artifact-inventory.json"), artifactInventory, { flag: "wx", mode: 0o600 });
    const report = { schema: "gp.mac-hub.native-build.v1", status: "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED",
      baseline: PIN, tree: TREE, sourceInventorySha256: expectedInventoryHash,
      node: process.versions.node, pnpm: pnpmVersion, platform: process.platform, architecture: process.arch,
      toolchainSelection: pnpmEntry ? "PRIVATE_STAGE_COPY" : "EXISTING_PATH",
      completedSteps: completed, entrypointHashes: artifacts, changedSourceFiles,
      artifactInventoryFile: "build-artifact-inventory.json", artifactCount: allArtifacts.length,
      artifactInventorySha256: sha(artifactInventory),
      dependenciesInstalled: true, installHooks: "DISABLED", lockfile: "UNCHANGED",
      signing: "NOT_PERFORMED_OR_VERIFIED", nativeAcceptance: "NOT_VERIFIED",
      schemaExecution: "NOT_RUN", stateMigration: "NOT_RUN", installation: "NOT_RUN",
      restart: "NOT_RUN", productionReady: false };
    fs.writeFileSync(path.join(stage, "build-receipt.json"), JSON.stringify(report, null, 2) + "\n",
      { flag: "wx", mode: 0o600 });
    return report;
  } catch (error) {
    fs.writeFileSync(path.join(stage, "build-failed.json"),
      JSON.stringify({ status: "NATIVE_BUILD_FAILED", failedStep: step, completedSteps: completed,
        node: process.versions.node, pnpm: pnpmVersion, requiredPnpm: REQUIRED_PNPM,
        baseline: PIN, sourceInventorySha256: expectedInventoryHash,
        signing: "NOT_PERFORMED_OR_VERIFIED", nativeAcceptance: "NOT_VERIFIED",
        installation: "NOT_RUN", restart: "NOT_RUN", productionReady: false }, null, 2) + "\n",
      { flag: "wx", mode: 0o600 });
    throw error;
  }
}
module.exports = { buildCandidate, childEnvironment, PIN, TREE, REVIEW_HASH, INVENTORY_HASH, REQUIRED_PNPM };
if (require.main === module) {
  try {
    if (process.platform !== "darwin" || process.getuid?.() === 0 ||
        Number(process.versions.node.split(".")[0]) < 22)
      throw Error("STOP: run on the Mac with the existing Node 22+ toolchain, without sudo");
    const args = process.argv.slice(2);
    if (args.length !== 2 || args[0] !== "--stage") throw Error("Usage: node build-staged-mac-hub-governance.cjs --stage <approved-stage>");
    console.log(JSON.stringify(buildCandidate({ stage: args[1] }), null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}