"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { validate, reviewFolder, stageSource, TWELVE_REVIEW } = require("./mac-nucleus-source-stage.cjs");
const { verifyCachedPnpm } = require("./verify-cached-pnpm.cjs");
function nativeBuild({ manifest, home = process.env.HOME, host = {
  platform: process.platform, arch: process.arch, node: Number(process.versions.node.split(".")[0]),
  uid: process.getuid?.(),
}, inspect, invoke, verifyManager = verifyCachedPnpm }) {
  validate(manifest);
  const fail = code => { throw Object.assign(Error(code), { code }); };
  const cached = manifest.managerSelection === "verified-home-corepack-10.26.1";
  if (manifest.managerSelection !== undefined && !cached) fail("INVALID_MANAGER_SELECTION");
  if (cached && reviewFolder(manifest) !== TWELVE_REVIEW.folder) fail("INVALID_MANAGER_SELECTION");
  if (host.platform !== "darwin" || host.arch !== "arm64" || host.node < 22 ||
      !Number.isInteger(host.uid) || host.uid === 0)
    fail("NATIVE_MAC_NODE22_USER_REQUIRED");
  const sha = b => crypto.createHash("sha256").update(b).digest("hex");
  function regular(root, relative) {
    if (path.isAbsolute(relative) || relative.split("/").some(p => !p || p === "." || p === "..") || /[\\\x00-\x1f\x7f]/.test(relative))
      fail("UNSAFE_BUILD_INPUT");
    const parts = relative.split("/");
    for (let i = 1; i <= parts.length; i++) {
      const s = fs.lstatSync(path.join(root, ...parts.slice(0, i)));
      if (s.isSymbolicLink() || s.uid !== host.uid ||
          (i < parts.length ? !s.isDirectory() : !s.isFile())) fail("UNSAFE_BUILD_INPUT");
    }
    return fs.readFileSync(path.join(root, relative));
  }
  const hs = fs.lstatSync(home);
  if (!hs.isDirectory() || hs.isSymbolicLink() || hs.uid !== host.uid) fail("UNSAFE_HOME");
  home = fs.realpathSync(home);
  const source = path.join(home, reviewFolder(manifest));
  const ss = fs.lstatSync(source);
  if (!ss.isDirectory() || ss.isSymbolicLink() || ss.uid !== host.uid) fail("UNSAFE_REVIEW_SOURCE");
  for (const f of manifest.files) {
    if (sha(regular(source, f.path)) !== f.sha256) fail("REVIEW_SOURCE_HASH_MISMATCH");
  }
  // Both helpers are hash-bound above before any source code is imported.
  const inspectorPath = "scripts/offline/mac-isolated-build-source.cjs";
  inspect ||= require(path.join(source, inspectorPath)).inspectSource;
  inspect(source, manifest.reviewCommit, home);

  let pnpm, cacheVerification;
  if (cached) {
    cacheVerification = verifyManager({ home, uid: host.uid,
      inventoryGzipBase64: manifest.cachedManagerInventoryGzipBase64 });
    pnpm = cacheVerification.entry;
  } else {
  // Reuse the previously prepared private manager; no automatic cache fallback.
  const toolRoot = path.join(home, "GuardianPosseHub-governance-stage-pnpm10", "private-pnpm-10.26.1");
  let rootStat;
  try { rootStat = fs.lstatSync(toolRoot); } catch { fail("EXISTING_PRIVATE_PNPM_REQUIRED"); }
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink() || rootStat.uid !== host.uid ||
      fs.realpathSync(toolRoot) !== toolRoot) fail("UNSAFE_EXISTING_PNPM");
  const inventoryBytes = regular(toolRoot, "inventory.json");
  const inventory = JSON.parse(inventoryBytes), receipt = JSON.parse(regular(toolRoot, "receipt.json"));
  if (receipt.status !== "PRIVATE_BUILD_MANAGER_PREPARED" || receipt.pnpm !== "10.26.1" ||
      receipt.inventorySha256 !== sha(inventoryBytes) || !Array.isArray(inventory) ||
      !inventory.length || inventory.length !== receipt.extractedFiles) fail("PNPM_INVENTORY_MISMATCH");
  const names = new Set();
  for (const row of inventory) {
    if (!Array.isArray(row) || row.length !== 2 || typeof row[0] !== "string" ||
        !row[0].startsWith("package/") ||
        !/^[a-f0-9]{64}$/.test(row[1] ?? "") || names.has(row[0]) ||
        sha(regular(toolRoot, row[0])) !== row[1]) fail("PNPM_INVENTORY_MISMATCH");
    names.add(row[0]);
  }
  if (!names.has("package/bin/pnpm.cjs") || !names.has("package/package.json")) fail("PNPM_ENTRY_NOT_IN_INVENTORY");
  const pkg = JSON.parse(regular(toolRoot, "package/package.json"));
  if (pkg.name !== "pnpm" || pkg.version !== "10.26.1") fail("PNPM_VERSION_MISMATCH");
  pnpm = path.join(toolRoot, "package/bin/pnpm.cjs");
  }
  invoke ||= require(path.join(source, "scripts/offline/build-isolated-mac-hub.cjs")).main;
  function validStage(p) {
    if (typeof p !== "string" || path.dirname(p) !== home ||
        !/^GuardianPosseHub-isolated-build\.[A-Za-z0-9]+$/.test(path.basename(p))) return false;
    const s = fs.lstatSync(p);
    return s.isDirectory() && !s.isSymbolicLink() && s.uid === host.uid;
  }
  // The build runs in a separate new stage. Original/review source is not modified.
  // This receipt/inventory comparison is local tool custody, not registry signing.
  const saved = { ...process.env };
  let report;
  try {
    for (const key of Object.keys(process.env)) delete process.env[key];
    Object.assign(process.env, { HOME: home, PATH: saved.PATH || "/usr/bin:/bin:/usr/sbin:/sbin",
      LANG: "C", LC_ALL: "C" });
    try {
      report = invoke(["--build", "--source", source, "--expected-commit", manifest.reviewCommit, "--pnpm", pnpm]);
    } catch (e) {
      // Keep private diagnostics local. Only read a declared new stage's receipt.
      if (!validStage(e.stage))
        fail("NATIVE_BUILD_STOPPED_BEFORE_REPORT");
      try { report = JSON.parse(regular(e.stage, "build-receipt.json")); }
      catch { fail("NATIVE_BUILD_STOPPED_PRIVATE_STAGE_RETAINED"); }
    }
  } finally {
    for (const key of Object.keys(process.env)) delete process.env[key];
    Object.assign(process.env, saved);
  }
  if (cached) verifyManager({ home, uid: host.uid,
    inventoryGzipBase64: manifest.cachedManagerInventoryGzipBase64 });
  if (report.schema !== "gp.mac-hub.isolated-build.v1" || report.sourceCommit !== manifest.reviewCommit ||
      !["NATIVE_BUILD_FAILED", "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED"].includes(report.status) ||
      report.productionReady !== false || !validStage(report.stage)) fail("INVALID_NATIVE_BUILD_REPORT");
  if (reviewFolder(manifest) === TWELVE_REVIEW.folder &&
      report.status === "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED" &&
      (report.frontendCount !== 12 || report.targets?.length !== 15 ||
       report.targets.some(t => t.status !== "COMPILED_NOT_ACCEPTED")))
    fail("INCOMPLETE_TWELVE_FRONTEND_BUILD");
  const safeId = s => typeof s === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(s) ? s : "UNCLASSIFIED";
  return { schema: "gp.mac-nucleus.native-build-summary.v1", status: report.status,
    sourceCommit: report.sourceCommit, stageFolder: path.basename(report.stage),
    dependenciesInstalled: report.dependenciesInstalled === true,
    originalSourceReverification: report.originalSourceReverification === "PASS" ? "PASS" : "NOT_COMPLETED",
    steps: (report.steps || []).map(s => ({ id: safeId(s.id), status: ["PASS", "FAILED", "RUNNING"].includes(s.status) ? s.status : "UNKNOWN" })),
    targets: (report.targets || []).map(t => ({ id: safeId(t.id), status: ["FAILED", "COMPILED_NOT_ACCEPTED"].includes(t.status) ? t.status : "UNKNOWN" })),
    artifactCount: Number.isSafeInteger(report.artifactCount) ? report.artifactCount : null,
    frontendCount: Number.isSafeInteger(report.frontendCount) ? report.frontendCount : null,
    packageManagerSource: cached ? "VERIFIED_HOME_COREPACK_CACHE" : "RETAINED_INVENTORIED_MANAGER",
    cachedManagerFilesVerified: cacheVerification?.filesVerified ?? null,
    cachedManagerReverification: cached ? "PASS" : "NOT_APPLICABLE",
    artifactInventorySha256: /^[a-f0-9]{64}$/.test(report.artifactInventorySha256 || "") ? report.artifactInventorySha256 : null,
    signing: "NOT_PERFORMED_OR_VERIFIED", nativeAcceptance: "NOT_VERIFIED",
    buildProcessTermination: "NOT_INDEPENDENTLY_VERIFIED",
    runtimeStart: "NOT_REQUESTED", servicesRestarted: false, databaseAccess: "NOT_REQUESTED",
    stateMigration: "NOT_REQUESTED", productionReady: false };
}
function stageAndBuild({ manifest, home = process.env.HOME, stage = stageSource, compile = nativeBuild }) {
  validate(manifest);
  if (!["GuardianPosseHub-codec-buildfix-review", TWELVE_REVIEW.folder].includes(reviewFolder(manifest)))
    throw Object.assign(Error("BUILD_FIX_FOLDER_REQUIRED"), { code: "BUILD_FIX_FOLDER_REQUIRED" });
  const staged = stage({ manifest, home });
  if (staged.status !== "SOURCE_STAGED_PLAN_ONLY" || staged.sourceCommit !== manifest.reviewCommit ||
      staged.sourceTree !== manifest.reviewTree || staged.sourcePlan !== "PASS" ||
      staged.stagingFolder !== "$HOME/" + reviewFolder(manifest) ||
      staged.selectedSourceHashesVerified !== manifest.files.length || staged.productionReady !== false)
    throw Object.assign(Error("INVALID_STAGING_HANDOFF"), { code: "INVALID_STAGING_HANDOFF" });
  return { ...compile({ manifest, home }), sourceStaging: {
    status: staged.status, stagingFolder: staged.stagingFolder,
    selectedSourceHashesVerified: staged.selectedSourceHashesVerified, sourcePlan: staged.sourcePlan,
  } };
}
module.exports = { nativeBuild, stageAndBuild };
