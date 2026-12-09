#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { inspectPackageLink, verifyPackageLinks } from "./reviewed-package-links.mjs";

const { inspectSource, readInput, products } = createRequire(import.meta.url)("../mac-isolated-build-source.cjs");
const SOURCE = "scripts/offline/core-release/native-app/GuardianPosseHub.swift";
const OWNER = "scripts/offline/mac-owner-access.mjs";
const PROTOCOL = "artifacts/api-server/src/lib/macOwnerProtocol.cjs";
const digest = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const insist = (condition, reason) => { if (!condition) throw Error(reason); };
const within = (parent, child) => child === parent || child.startsWith(parent + path.sep);

function directory(value) {
  const full = path.resolve(value), stat = fs.lstatSync(full);
  insist(stat.isDirectory() && !stat.isSymbolicLink() && fs.realpathSync(full) === full &&
    stat.uid === process.getuid() && !(stat.mode & 0o7022), "PRIVATE_CANONICAL_DIRECTORY_REQUIRED");
  return full;
}

function read(file, maximum = 512 * 1024 * 1024) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const before = fs.fstatSync(fd);
    insist(before.isFile() && before.uid === process.getuid() &&
      !(before.mode & 0o7022) && before.size <= maximum, "UNSAFE_INPUT_FILE");
    const bytes = Buffer.alloc(before.size);
    let offset = 0;
    while (offset < bytes.length) {
      const count = fs.readSync(fd, bytes, offset, bytes.length - offset);
      insist(count > 0, "INPUT_TRUNCATED"); offset += count;
    }
    const after = fs.fstatSync(fd);
    insist(bytes.length === before.size && before.size === after.size &&
      before.mtimeMs === after.mtimeMs && before.ctimeMs === after.ctimeMs, "INPUT_CHANGED");
    return { bytes, mode: before.mode & 0o111 ? 0o755 : 0o644 };
  } finally { fs.closeSync(fd); }
}

export { read as readResource };

function arm64(bytes) {
  return bytes.length >= 32 && bytes.readUInt32LE(0) === 0xfeedfacf &&
    bytes.readUInt32LE(4) === 0x0100000c && bytes.readUInt32LE(12) === 2;
}

export function inventoryResources(input, reviewedLinks, isolated = false) {
  const root = directory(input), files = [], links = [], names = new Set();
  let total = 0, linkReads = 0, count = 0;
  insist(JSON.stringify(fs.readdirSync(root).sort()) === JSON.stringify(["hub", "runtime"]),
    "EXACT_HUB_AND_RUNTIME_RESOURCES_REQUIRED");
  function walk(relative) {
    insist(++count <= 100000 && relative.length < 1024 && relative.split("/").length <= 64 &&
      !/[\\\x00-\x1f\x7f]/.test(relative), "UNSAFE_RESOURCE_PATH_OR_LIMIT");
    const key = relative.normalize("NFC").toLowerCase(), parts = relative.split("/");
    insist(!names.has(key), "CASE_OR_UNICODE_COLLISION"); names.add(key);
    insist(!parts.some(p => /^(?:\.env(?:\..*)?|\.git|\.nucleus|\.guardian-posse|\.guardianposse|\.gp-nucleus|\.lsoa|\.spiderclaw|node_modules-cache|uploads|logs|credentials|\.ssh|\.aws|\.gnupg)$/i.test(p) ||
      p.endsWith(".app")) && !/\.(?:key|pem|p12|pfx|keychain(?:-db)?|sqlite(?:3)?|db)$/i.test(relative),
    "PRIVATE_RESOURCE_REFUSED");
    const file = path.join(root, relative), stat = fs.lstatSync(file);
    if (stat.isSymbolicLink()) {
      insist(reviewedLinks !== undefined, "RESOURCE_LINK_REFUSED");
      const link = inspectPackageLink(root, relative, "hub", isolated);
      links.push(link.row); linkReads += link.manifestBytes;
      insist(total + linkReads <= 2 * 1024 ** 3, "RESOURCE_BYTE_LIMIT");
    } else if (stat.isDirectory()) {
      directory(file);
      const children = fs.readdirSync(file).sort();
      insist(children.length, "EMPTY_RESOURCE_DIRECTORY");
      for (const child of children) walk(`${relative}/${child}`);
    } else {
      insist(!isolated || stat.nlink === 1, "ISOLATED_RESOURCE_HARDLINK_REFUSED");
      const { bytes, mode } = read(file); total += bytes.length;
      insist(total + linkReads <= 2 * 1024 ** 3, "RESOURCE_BYTE_LIMIT");
      files.push({ path: relative, size: bytes.length, sha256: digest(bytes), mode });
    }
  }
  for (const name of ["hub", "runtime"]) walk(name);
  files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  if (reviewedLinks !== undefined) verifyPackageLinks(root, links, reviewedLinks, files, isolated);
  return { root, files, bytes: total, links };
}

export function requiredResources(source) {
  return ["hub/artifacts/api-server/dist/index.mjs", "hub/lib/nucleus-sdk/dist/index.js",
    `hub/${OWNER}`, `hub/${PROTOCOL}`, "runtime/bin/node",
    ...products(source).map(p => `hub/${p.output}/index.html`)];
}

export function inspectResources(input, source, reviewedLinks, isolated = false) {
  const inspected = inventoryResources(input, reviewedLinks, isolated);
  for (const name of requiredResources(source))
    insist(inspected.files.some(f => f.path === name && f.size > 0), "REQUIRED_RESOURCE_MISSING");
  const node = read(path.join(inspected.root, "runtime/bin/node"));
  insist(node.mode === 0o755 && arm64(node.bytes), "ARM64_MAC_NODE_REQUIRED");
  return inspected;
}

function reviewInputs(options) {
  insist(/^[0-9a-f]{40}$/.test(options.expectedSource || "") &&
    /^[0-9a-f]{64}$/.test(options.reviewSha256 || ""), "SOURCE_AND_EXTERNAL_REVIEW_HASH_REQUIRED");
  const snapshot = inspectSource(options.source, options.expectedSource, os.homedir());
  const sourceBytes = name => {
    const row = snapshot.rows.find(row => row.path === name);
    insist(row && row.mode === "100644", "PINNED_NATIVE_SOURCE_REQUIRED");
    return readInput(snapshot.source, row);
  };
  const swift = sourceBytes(SOURCE), owner = sourceBytes(OWNER), protocol = sourceBytes(PROTOCOL);
  const reviewPath = path.resolve(options.review);
  directory(path.dirname(reviewPath));
  const bytes = read(reviewPath, 32 * 1024 * 1024).bytes;
  insist(digest(bytes) === options.reviewSha256, "RESOURCE_REVIEW_HASH_MISMATCH");
  const review = JSON.parse(bytes);
  const linked = review.schema === "gp.native-hub-linked-resource-review.v1";
  const isolated = review.schema === "gp.native-hub-isolated-resource-review.v1";
  insist(Object.keys(review).sort().join(",") === (isolated
    ? "files,links,macOSRequirements,rootLockSha256,schema,sourceCommit,version" : linked
    ? "candidateInventorySha256,files,links,macOSRequirements,schema,sourceCommit,version"
    : "files,macOSRequirements,schema,sourceCommit,version") &&
    (isolated || linked || review.schema === "gp.native-hub-resource-review.v1") && review.sourceCommit === snapshot.pin &&
    /^\d+\.\d+\.\d+$/.test(review.version) && review.version.length < 40 &&
    Array.isArray(review.macOSRequirements) && review.macOSRequirements.length > 0 &&
    review.macOSRequirements.length <= 64 && review.macOSRequirements.every(
      v => typeof v === "string" && v.length > 0 && v.length <= 512 && !/[\x00-\x1f\x7f]/.test(v)) &&
    Array.isArray(review.files) && review.files.length <= 100000, "INVALID_RESOURCE_REVIEW");
  insist(linked ? typeof options.candidate === "string" : options.candidate === undefined,
    "SEPARATE_MAPPED_CANDIDATE_REQUIRED");
  const inspected = inspectResources(options.input, snapshot.source,
    linked || isolated ? review.links : undefined, isolated);
  if (isolated) {
    insist(/^[a-f0-9]{64}$/.test(review.rootLockSha256 ?? "") &&
      digest(sourceBytes("pnpm-lock.yaml")) === review.rootLockSha256 &&
      inspected.files.find(file => file.path === "hub/pnpm-lock.yaml")?.sha256 === review.rootLockSha256,
    "ISOLATED_SOURCE_LOCK_BINDING_REQUIRED");
    insist(["hub/artifacts/api-server/dist/aiEscapeSimulationWorker.mjs", "runtime/LICENSE",
      "hub/package.json", "hub/pnpm-workspace.yaml", "hub/node_modules/.pnpm/lock.yaml"]
      .every(name => inspected.files.some(file => file.path === name && file.size > 0)),
    "ISOLATED_RUNTIME_INPUTS_REQUIRED");
  }
  insist(!within(inspected.root, reviewPath) && JSON.stringify(review.files.map(f => {
    insist(f && Object.keys(f).sort().join(",") === "mode,path,sha256,size", "INVALID_REVIEW_FILE");
    return { path: f.path, size: f.size, sha256: f.sha256, mode: f.mode };
  })) === JSON.stringify(inspected.files), "EXACT_RESOURCE_REVIEW_MISMATCH");
  let candidateBytes;
  if (linked) {
    const candidatePath = path.resolve(options.candidate);
    directory(path.dirname(candidatePath));
    insist(!within(inspected.root, candidatePath), "CANDIDATE_MUST_BE_OUTSIDE_RESOURCES");
    candidateBytes = read(candidatePath, 32 * 1024 * 1024).bytes;
    insist(/^[a-f0-9]{64}$/.test(review.candidateInventorySha256 ?? "") &&
      digest(candidateBytes) === review.candidateInventorySha256, "MAPPED_CANDIDATE_HASH_MISMATCH");
    const candidate = JSON.parse(candidateBytes);
    insist(Object.keys(candidate).sort().join(",") ===
      "files,inputApproval,links,mapSha256,nativeProductionIntegrationEnabled,qualification,releaseReady,schema,sourceCommit" &&
      candidate.schema === "gp.source-only.mapped-bundle-candidate.v1" &&
      candidate.sourceCommit === snapshot.pin && /^[a-f0-9]{64}$/.test(candidate.mapSha256 ?? "") &&
      candidate.qualification === "EXACT_SOURCE_ONLY_COPY_NOT_NATIVE_RESOURCE_APPROVAL" &&
      candidate.nativeProductionIntegrationEnabled === false &&
      candidate.inputApproval === "NOT_GRANTED" && candidate.releaseReady === false &&
      isDeepStrictEqual(candidate.files, inspected.files) && isDeepStrictEqual(candidate.links, inspected.links),
    "MAPPED_CANDIDATE_SOURCE_OR_INVENTORY_MISMATCH");
    insist(["hub/artifacts/api-server/dist/aiEscapeSimulationWorker.mjs", "runtime/LICENSE"]
      .every(name => inspected.files.some(file => file.path === name && file.size > 0)),
    "MAPPED_WORKER_AND_RUNTIME_LICENSE_REQUIRED");
  }
  insist(read(path.join(inspected.root, "hub", OWNER)).bytes.equals(owner) &&
    read(path.join(inspected.root, "hub", PROTOCOL)).bytes.equals(protocol), "OWNER_HELPER_SOURCE_MISMATCH");
  return { snapshot, swift, review, inspected, candidateBytes, isolated };
}

const runNative = (file, args) => execFileSync(file, args, {
  env: { PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LANG: "C", LC_ALL: "C" },
  timeout: 240000, maxBuffer: 1024 * 1024, stdio: ["ignore", "pipe", "pipe"],
});

export function buildNativeApp(options, run = runNative,
  host = { platform: process.platform, arch: process.arch, uid: process.getuid?.() }) {
  insist(["plan", "build"].includes(options.mode), "EXPLICIT_NATIVE_APP_MODE_REQUIRED");
  if (options.mode === "build")
    insist(host.platform === "darwin" && host.arch === "arm64" && host.uid > 0,
      "ARM64_MAC_NON_ROOT_BUILD_REQUIRED");
  const { snapshot, swift, review, inspected, candidateBytes, isolated } = reviewInputs(options);
  const linked = candidateBytes !== undefined;
  const frontends = products(snapshot.source).map(product => product.dir);
  insist(frontends.length <= 32 && frontends.every(name => name.length <= 64 && !/[^a-z0-9-]/.test(name)),
    "INVALID_PREFLIGHT_FRONTEND_LIST");
  const report = {
    schema: "gp.native-hub-app-build.v1", status: "NATIVE_APP_PLAN_ONLY_NOT_BUILT",
    sourceCommit: snapshot.pin, launcherSourceSha256: digest(swift),
    resourceReviewSha256: options.reviewSha256, resourceFileCount: inspected.files.length,
    dependencyClosure: "DECLARED_RESOURCE_BYTES_VERIFIED_NOT_RUNTIME_TESTED",
    compiledArtifactSourceBinding: "EXTERNAL_REVIEW_DECLARATION_NOT_BUILD_ATTESTATION",
    developerIdSigningPerformed: false, notarizationPerformed: false,
    appExecuted: false, servicesChanged: false,
    installed: false, published: false, releaseReady: false,
    ...(linked ? { resourceLinkCount: inspected.links.length,
      candidateInventorySha256: review.candidateInventorySha256 } : {}),
    ...(isolated ? { resourceLinkCount: inspected.links.length,
      rootLockSha256: review.rootLockSha256, isolatedLayoutReview: true } : {}),
  };
  if (options.mode === "plan") return report;
  insist(typeof options.output === "string", "FRESH_NATIVE_OUTPUT_REQUIRED");
  const output = path.resolve(options.output), reviewPath = path.resolve(options.review);
  insist(![snapshot.source, inspected.root, reviewPath, ...(linked ? [path.resolve(options.candidate)] : [])]
    .some(p => within(p, output) || within(output, p)),
    "SEPARATE_NATIVE_OUTPUT_REQUIRED");
  directory(path.dirname(output));
  fs.mkdirSync(output, { mode: 0o700 });
  const receipt = path.join(output, "native-app-build-receipt.json");
  const record = () => fs.writeFileSync(receipt, JSON.stringify(report, null, 2) + "\n", { mode: 0o600 });
  report.status = "NATIVE_APP_BUILD_STARTED_NOT_ACCEPTED"; record();
  try {
    const app = path.join(output, "mac/GuardianPosseHub.app"), contents = path.join(app, "Contents");
    const resources = path.join(contents, "Resources"), build = path.join(output, "build");
    fs.mkdirSync(path.join(contents, "MacOS"), { recursive: true, mode: 0o755 });
    fs.mkdirSync(build, { mode: 0o700 });
    fs.writeFileSync(path.join(build, "GuardianPosseHub.swift"), swift, { flag: "wx", mode: 0o600 });
    for (const file of inspected.files) {
      const current = read(path.join(inspected.root, file.path));
      insist(digest(current.bytes) === file.sha256 && current.mode === file.mode, "RESOURCE_CHANGED_BEFORE_COPY");
      const destination = path.join(resources, file.path);
      fs.mkdirSync(path.dirname(destination), { recursive: true, mode: 0o755 });
      fs.writeFileSync(destination, current.bytes, { flag: "wx", mode: file.mode });
      fs.chmodSync(destination, file.mode);
    }
    for (const link of inspected.links) {
      const destination = path.join(resources, link.path);
      fs.mkdirSync(path.dirname(destination), { recursive: true, mode: 0o755 });
      fs.symlinkSync(link.target, destination);
    }
    const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>GuardianPosseHub</string>
<key>CFBundleIdentifier</key><string>com.guardianposse.hub</string>
<key>CFBundleName</key><string>Guardian Posse Hub</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>${review.version}</string>
<key>CFBundleVersion</key><string>${review.version}</string>
<key>LSMinimumSystemVersion</key><string>12.0</string>
<key>NSHighResolutionCapable</key><true/>
<key>GPFirstInstallFrontendProducts</key><array>${frontends.map(name => `<string>${name}</string>`).join("")}</array>
<key>GPFirstInstallResourceLayout</key><string>${isolated ? "isolated" : linked ? "linked" : "flat"}</string>
</dict></plist>
`;
    const plistPath = path.join(contents, "Info.plist");
    fs.writeFileSync(plistPath, plist, { flag: "wx", mode: 0o644 });
    const executable = path.join(contents, "MacOS/GuardianPosseHub");
    run("/usr/bin/xcrun", ["--sdk", "macosx", "swiftc", "-parse-as-library", "-swift-version", "5",
      "-target", "arm64-apple-macosx12.0", "-framework", "Cocoa", "-module-cache-path",
      path.join(build, "module-cache"), path.join(build, "GuardianPosseHub.swift"), "-o", executable]);
    const compiled = read(executable);
    insist(compiled.mode === 0o755 && arm64(compiled.bytes), "ARM64_LAUNCHER_BUILD_REQUIRED");
    insist(read(path.join(build, "GuardianPosseHub.swift")).bytes.equals(swift), "STAGED_LAUNCHER_SOURCE_DRIFT");
    run("/usr/bin/plutil", ["-lint", plistPath]);
    insist(read(plistPath).bytes.equals(Buffer.from(plist)), "STAGED_APP_METADATA_DRIFT");
    insist(JSON.stringify(inspectResources(resources, snapshot.source,
      linked || isolated ? review.links : undefined, isolated).files) === JSON.stringify(inspected.files) &&
      JSON.stringify(inspectResources(inspected.root, snapshot.source,
        linked || isolated ? review.links : undefined, isolated).files) === JSON.stringify(inspected.files),
    "RESOURCE_DRIFT_DURING_BUILD");
    insist(digest(read(reviewPath, 32 * 1024 * 1024).bytes) === options.reviewSha256, "RESOURCE_REVIEW_DRIFT");
    if (linked) insist(read(path.resolve(options.candidate), 32 * 1024 * 1024).bytes.equals(candidateBytes),
      "MAPPED_CANDIDATE_DRIFT");
    inspectSource(snapshot.source, snapshot.pin, os.homedir());
    report.status = "NATIVE_APP_BUILT_DEVELOPER_ID_UNSIGNED_NOT_EXECUTED";
    report.launcherSha256 = digest(compiled.bytes);
    report.appPath = "mac/GuardianPosseHub.app";
    record(); return report;
  } catch (error) {
    report.status = "NATIVE_APP_BUILD_STOPPED_PRESERVE_OUTPUT"; record(); throw error;
  }
}

export function main(args) {
  const options = {}, flags = { "--source": "source", "--input": "input", "--review": "review",
    "--review-sha256": "reviewSha256", "--expected-source": "expectedSource", "--output": "output",
    "--candidate": "candidate" };
  for (let i = 0; i < args.length; i++) {
    if (["--plan", "--build"].includes(args[i])) {
      insist(!options.mode, "DUPLICATE_MODE"); options.mode = args[i].slice(2);
    } else {
      const key = Object.hasOwn(flags, args[i]) && flags[args[i]];
      insist(key && !options[key] && args[i + 1] && !args[i + 1].startsWith("--"), "INVALID_ARGUMENT");
      options[key] = args[++i];
    }
  }
  insist(options.source && options.input && options.review &&
    (options.mode !== "plan" || !options.output), "REQUIRED_NATIVE_BUILD_ARGUMENTS");
  return buildNativeApp(options);
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try { console.log(JSON.stringify(main(process.argv.slice(2)), null, 2)); }
  catch { console.error("NATIVE_APP_BUILD_REFUSED: preserve inputs and any new output; inspect review, source and host requirements."); process.exitCode = 1; }
}
