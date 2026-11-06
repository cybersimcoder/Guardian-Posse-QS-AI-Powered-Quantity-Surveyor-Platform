"use strict";
// Source staging only. Never installs dependencies, builds or starts applications.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const REPOSITORY = "https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git";
const BUILDER = "scripts/offline/build-isolated-mac-hub.cjs";
const INSPECTOR = "scripts/offline/mac-isolated-build-source.cjs";
// Delivery adapter only: the downloaded build source remains at this exact pin.
const TWELVE_REVIEW = Object.freeze({
  folder: "GuardianPosseHub-twelve-ccbab141b6e1-review",
  commit: "ccbab141b6e1101fefea2924ebe296e42d53d053",
  tree: "171e7555dcdb3b66550a389399c591a017aecf7a",
  branch: "review/mac-twelve-frontends-20261105",
});
const TWELVE_PLAN_INPUTS = Object.freeze([BUILDER, INSPECTOR,
  "scripts/offline/mac-generated-timestamp-guard.cjs",
  "scripts/offline/ensure-staged-nucleus-launcher.cjs",
  "scripts/offline/write-launcher-exclusively.cjs"]);
const NETWORK_REVIEW_FOLDERS = [
  "GuardianPosseHub-network-nucleus-review",
  "GuardianPosseHub-network-nucleus-retry-review",
];
const OWNER_REVIEW_FOLDER = "GuardianPosseHub-owner-review";
const OWNER_REVIEW_FOLDERS = [OWNER_REVIEW_FOLDER, "GuardianPosseHub-owner-master-review"];
const OWNER_SOURCE_FILES = [
  "artifacts/api-server/src/app.ts",
  "artifacts/api-server/src/middleware/security.ts",
  "artifacts/api-server/src/routes/platform-auth.ts",
  "artifacts/api-server/src/lib/macOwnerAccess.ts",
  "artifacts/api-server/src/lib/macOwnerProtocol.cjs",
  "artifacts/api-server/src/routes/mac-owner-auth.ts",
  "artifacts/guardian-qs/package.json",
  "artifacts/guardian-qs/scripts/build-production.mjs",
  "lib/api-client-react/src/local-operator.ts",
  "lib/api-client-react/src/local-operator-gate.ts",
  "scripts/offline/mac-owner-access.mjs",
  "scripts/offline/check-mac-owner-candidate.mjs",
  "scripts/offline/start.sh",
  "scripts/offline/build-macos-app.sh",
  "scripts/offline/macos-app/main.js",
  "scripts/offline/macos-app/owner-window.cjs",
  "scripts/offline/macos-app/owner-access-error.html",
  "scripts/offline/macos-app/electron-builder.json",
  "docs/offline-edition/TRUSTED-MAC-OWNER-ACCESS.md",
];
const NETWORK_SOURCE_FILES = [
  "artifacts/api-server/src/services/networkNucleusWitness.ts",
  "artifacts/api-server/src/services/networkNucleusEvidence.ts",
  "artifacts/api-server/src/services/networkNucleusCustody.ts",
  "artifacts/api-server/src/routes/network-nucleus.ts",
  "artifacts/api-server/src/routes/index.ts",
  "scripts/offline/collect-hub-pi1-operations.mjs",
  "scripts/offline/mac-network-nucleus-witness.md",
];
const sha = b => crypto.createHash("sha256").update(b).digest("hex");
const stop = code => { throw Object.assign(new Error(code), { code }); };
function reviewFolder(manifest) {
  const name = manifest?.reviewFolder ?? "GuardianPosseHub-codec-review";
  if (!["GuardianPosseHub-codec-review", "GuardianPosseHub-codec-buildfix-review",
    "GuardianPosseHub-codec-finalfix-review", TWELVE_REVIEW.folder,
    ...OWNER_REVIEW_FOLDERS, ...NETWORK_REVIEW_FOLDERS].includes(name))
    stop("UNAPPROVED_REVIEW_FOLDER");
  return name;
}
function validate(manifest) {
  reviewFolder(manifest);
  if (manifest?.schema !== "gp.mac-nucleus.update-review.v1" ||
      manifest.cloneUrl !== REPOSITORY ||
      !/^[a-f0-9]{40}$/.test(manifest.reviewCommit ?? "") ||
      !/^[a-f0-9]{40}$/.test(manifest.reviewTree ?? "") ||
      !Array.isArray(manifest.files) || manifest.files.length < 2) stop("INVALID_SOURCE_MANIFEST");
  if (manifest.reviewBranch !== undefined &&
      !/^review\/[A-Za-z0-9_-]{1,120}$/.test(manifest.reviewBranch)) stop("INVALID_REVIEW_BRANCH");
  if (reviewFolder(manifest) === "GuardianPosseHub-network-nucleus-retry-review" &&
      !manifest.reviewBranch) stop("SOURCE_ACCESS_PREFLIGHT_REQUIRED");
  const names = new Set();
  for (const f of manifest.files) {
    if (typeof f.path !== "string" || path.isAbsolute(f.path) ||
        /[\x00-\x1f\x7f\\]/.test(f.path) ||
        f.path.split("/").some(p => !p || p === "." || p === ".." || p === ".git" || p.startsWith(".env")) ||
        !/^[a-f0-9]{64}$/.test(f.sha256 ?? "") ||
        !["100644", "100755"].includes(f.mode) || names.has(f.path)) stop("INVALID_SOURCE_MANIFEST");
    names.add(f.path);
  }
  if (!names.has(BUILDER) || !names.has(INSPECTOR)) stop("UNPINNED_PLAN_CODE");
  if (reviewFolder(manifest) === TWELVE_REVIEW.folder &&
      (manifest.reviewCommit !== TWELVE_REVIEW.commit || manifest.reviewTree !== TWELVE_REVIEW.tree ||
       manifest.reviewBranch !== TWELVE_REVIEW.branch ||
       TWELVE_PLAN_INPUTS.some(file => !names.has(file)))) stop("INVALID_TWELVE_REVIEW_BINDING");
  if (NETWORK_REVIEW_FOLDERS.includes(reviewFolder(manifest)) &&
      NETWORK_SOURCE_FILES.some(file => !names.has(file))) stop("UNPINNED_NETWORK_SOURCE");
  if (OWNER_REVIEW_FOLDERS.includes(reviewFolder(manifest)) &&
      (!manifest.reviewBranch || OWNER_SOURCE_FILES.some(file => !names.has(file))))
    stop("UNPINNED_OWNER_SOURCE");
  if (reviewFolder(manifest) === "GuardianPosseHub-codec-finalfix-review" &&
      !names.has("scripts/offline/mac-generated-timestamp-guard.cjs")) stop("UNPINNED_TIMESTAMP_GUARD");
}
function processGroupGone(pid) {
  try { process.kill(-pid, 0); return false; }
  catch (e) { if (e.code === "ESRCH") return true; throw e; }
}
function run(command, args, options) {
  const r = spawnSync(command, args, {
    cwd: options.cwd, env: options.env, detached: true,
    timeout: options.timeout ?? 300000, killSignal: "SIGKILL",
    stdio: ["ignore", "pipe", "pipe"], maxBuffer: 16 * 1024 * 1024,
  });
  if (r.error || r.signal || r.status !== 0) {
    if (r.pid > 0 && !processGroupGone(r.pid)) {
      try { process.kill(-r.pid, "SIGKILL"); } catch (e) { if (e.code !== "ESRCH") stop("TERMINATION_UNVERIFIED"); }
      for (let i = 0; i < 50 && !processGroupGone(r.pid); i++)
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
      if (!processGroupGone(r.pid)) stop("TERMINATION_UNVERIFIED");
    }
    // Never print Git stderr: it can include local/private authentication details.
    stop(options.failure);
  }
  if (r.pid > 0 && !processGroupGone(r.pid)) stop("CHILD_GROUP_STILL_RUNNING");
  return r.stdout.toString("utf8");
}
function stageSource({ manifest, home = process.env.HOME, host = {
  platform: process.platform, architecture: process.arch,
  nodeMajor: Number(process.versions.node.split(".")[0]), uid: process.getuid?.(),
}, execute = run, parentEnvironment = process.env }) {
  validate(manifest);
  if (host.platform !== "darwin" || host.architecture !== "arm64" ||
      host.nodeMajor < 22 || !Number.isInteger(host.uid) || host.uid === 0) stop("NATIVE_MAC_NODE22_USER_REQUIRED");
  if (!path.isAbsolute(home || "")) stop("INVALID_HOME");
  const hs = fs.lstatSync(home);
  if (!hs.isDirectory() || hs.isSymbolicLink() || hs.uid !== host.uid) stop("UNSAFE_HOME");
  home = fs.realpathSync(home);
  const destination = path.join(home, reviewFolder(manifest));
  try { fs.lstatSync(destination); stop("REVIEW_FOLDER_OCCUPIED"); }
  catch (e) { if (e.code !== "ENOENT") throw e; }
  const space = fs.statfsSync(home);
  if (Number(space.bavail) * Number(space.bsize) < 10 * 1024 ** 3) stop("INSUFFICIENT_SOURCE_STAGING_SPACE");
  const env = { HOME: home, PATH: parentEnvironment.PATH || "/usr/bin:/bin:/usr/sbin:/sbin",
    LANG: "C", LC_ALL: "C", GIT_TERMINAL_PROMPT: "0", GIT_NO_REPLACE_OBJECTS: "1",
    GIT_OPTIONAL_LOCKS: "0" };
  // Existing local GitHub authentication only; no application secrets/preloads.
  for (const key of ["TMPDIR", "XDG_CONFIG_HOME", "SSH_AUTH_SOCK", "GH_TOKEN", "GITHUB_TOKEN"])
    if (parentEnvironment[key]) env[key] = parentEnvironment[key];
  const fixed = ["-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false",
    "-c", "core.autocrlf=false", "-c", "core.eol=lf", "-c", "submodule.recurse=false",
    "-c", "maintenance.auto=false", "-c", "gc.auto=0", "-c", "http.followRedirects=false",
    "-c", "protocol.file.allow=never", "-c", "protocol.ext.allow=never"];
  const git = (args, failure, cwd = home, timeout = 300000) => execute("git", [...fixed, ...args],
    { cwd, env, failure, timeout });
  // Disable configured checkout filters while preserving existing credential helpers.
  const filterOutput = git(["config", "--name-only", "--list"], "GIT_CONFIGURATION_UNAVAILABLE");
  for (const key of new Set(filterOutput.split("\n").filter(k => /^filter\./i.test(k)))) {
    if (!/^filter\.[A-Za-z0-9_-]+\.(smudge|clean|process|required)$/i.test(key)) stop("UNSUPPORTED_GIT_FILTER_CONFIGURATION");
    fixed.push("-c", `${key}=${/\.required$/i.test(key) ? "false" : ""}`);
  }
  if (manifest.reviewBranch) {
    const ref = "refs/heads/" + manifest.reviewBranch;
    const remote = git(["ls-remote", "--exit-code", "--heads", REPOSITORY, ref],
      "SOURCE_ACCESS_PREFLIGHT_FAILED", home, 30000).trim();
    if (remote !== `${manifest.reviewCommit}\t${ref}`) stop("SOURCE_ACCESS_PREFLIGHT_PIN_MISMATCH");
  }
  fs.mkdirSync(destination, { mode: 0o700 }); // Exclusive; never replaces an occupied path.
  git(["init", "--quiet", "--template=", destination], "SOURCE_INIT_FAILED");
  git(["-C", destination, "remote", "add", "origin", REPOSITORY], "SOURCE_REMOTE_FAILED");
  git(["-C", destination, "fetch", "--quiet", "--no-tags", "--depth=1",
    "--no-recurse-submodules", "origin", manifest.reviewCommit], "EXACT_SOURCE_FETCH_FAILED");
  git(["-C", destination, "checkout", "--quiet", "--detach", manifest.reviewCommit], "SOURCE_CHECKOUT_FAILED");
  if (git(["-C", destination, "rev-parse", "HEAD"], "SOURCE_IDENTITY_FAILED").trim() !== manifest.reviewCommit ||
      git(["-C", destination, "rev-parse", "HEAD^{tree}"], "SOURCE_IDENTITY_FAILED").trim() !== manifest.reviewTree)
    stop("SOURCE_PIN_OR_TREE_MISMATCH");
  for (const f of manifest.files) {
    const parts = f.path.split("/");
    for (let i = 1; i < parts.length; i++) {
      const s = fs.lstatSync(path.join(destination, ...parts.slice(0, i)));
      if (!s.isDirectory() || s.isSymbolicLink()) stop("UNSAFE_SELECTED_SOURCE_PATH");
    }
    const p = path.join(destination, f.path), s = fs.lstatSync(p);
    if (!s.isFile() || s.isSymbolicLink() || s.uid !== host.uid ||
        Boolean(s.mode & 0o111) !== (f.mode === "100755") ||
        sha(fs.readFileSync(p)) !== f.sha256) stop("SELECTED_SOURCE_BYTES_MISMATCH");
  }
  if (git(["-C", destination, "status", "--porcelain", "--untracked-files=all",
    "--ignore-submodules=none"], "SOURCE_STATUS_FAILED").trim()) stop("SOURCE_CHECKOUT_NOT_CLEAN");
  const planEnv = { HOME: home, PATH: env.PATH, LANG: "C", LC_ALL: "C" };
  const output = execute(process.execPath, [path.join(destination, BUILDER), "--plan",
    "--source", destination, "--expected-commit", manifest.reviewCommit],
    { cwd: destination, env: planEnv, failure: "SOURCE_PLAN_FAILED" });
  let plan; try { plan = JSON.parse(output); } catch { stop("INVALID_PLAN_RESULT"); }
  if (plan.status !== "PLAN_ONLY" || plan.sourceCommit !== manifest.reviewCommit ||
      plan.writes !== false || plan.packageManagerInvoked !== false ||
      plan.productionReady !== false) stop("INVALID_PLAN_RESULT");
  if (reviewFolder(manifest) === TWELVE_REVIEW.folder &&
      (!Array.isArray(plan.products) || plan.products.length !== 12 ||
       new Set(plan.products.map(p => p.dir)).size !== 12 ||
       !plan.products.some(p => p.dir === "bfs-recruiter-guide-reference" &&
         p.basePath === "/bfs-recruiter-guide-reference/")))
    stop("INVALID_TWELVE_FRONTEND_PLAN");
  const receipt = { schema: "gp.mac-nucleus.source-stage.v1", status: "SOURCE_STAGED_PLAN_ONLY",
    sourceCommit: manifest.reviewCommit, sourceTree: manifest.reviewTree,
    selectedSourceHashesVerified: manifest.files.length, stagingFolder: "$HOME/" + reviewFolder(manifest),
    sourcePlan: "PASS", sourceStagingWrites: true, dependenciesInstalled: false,
    sourceAccessPreflight: manifest.reviewBranch ? "PASS" : "NOT_REQUESTED",
    buildPerformed: false, servicesRestarted: false, workingHubChanged: false,
    nucleusKeysAccessed: false, stateCopied: false, databaseAccessed: false,
    releaseSignaturesVerified: false, nativeRuntimeAccepted: false, productionReady: false };
  fs.writeFileSync(path.join(destination, ".git", "gp-source-staging.json"),
    JSON.stringify(receipt, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  return receipt;
}
module.exports = { stageSource, validate, reviewFolder, REPOSITORY, BUILDER, INSPECTOR,
  TWELVE_REVIEW, TWELVE_PLAN_INPUTS,
  NETWORK_SOURCE_FILES, NETWORK_REVIEW_FOLDERS, OWNER_REVIEW_FOLDER, OWNER_REVIEW_FOLDERS, OWNER_SOURCE_FILES };
