#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { inspectPackageLink, verifyPackageLinks } from "./reviewed-package-links.mjs";

const { products } = createRequire(import.meta.url)("../mac-isolated-build-source.cjs");
const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const APP = "mac/GuardianPosseHub.app";
const LAUNCHER = `${APP}/Contents/MacOS/GuardianPosseHub`;
const MAC_NODE = `${APP}/Contents/Resources/runtime/bin/node`;
const HUB = `${APP}/Contents/Resources/hub`;
const PI_NODE = "pi-fleet-agent/runtime/bin/node";
const sha256 = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const insist = (condition, code) => { if (!condition) throw Error(code); };
const within = (parent, child) => child === parent || child.startsWith(parent + path.sep);

function realDirectory(value) {
  const absolute = path.resolve(value);
  const stat = fs.lstatSync(absolute);
  insist(stat.isDirectory() && !stat.isSymbolicLink() &&
    fs.realpathSync(absolute) === absolute && stat.uid === process.getuid() &&
    !(stat.mode & 0o7022), "REAL_CANONICAL_DIRECTORY_REQUIRED");
  return absolute;
}

function readRegular(file, maximum) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const before = fs.fstatSync(fd);
    insist(before.isFile() && before.uid === process.getuid() &&
      before.size <= maximum && !(before.mode & 0o7022),
      "UNSAFE_OR_OVERSIZED_INPUT");
    const bytes = Buffer.alloc(before.size);
    let offset = 0;
    while (offset < bytes.length) {
      const count = fs.readSync(fd, bytes, offset, bytes.length - offset);
      insist(count > 0, "INPUT_TRUNCATED_DURING_READ");
      offset += count;
    }
    const after = fs.fstatSync(fd);
    insist(bytes.length === before.size && before.size === after.size &&
      before.mtimeMs === after.mtimeMs && before.ctimeMs === after.ctimeMs,
    "INPUT_CHANGED_DURING_READ");
    return { bytes, mode: before.mode & 0o111 ? 0o755 : 0o644 };
  } finally { fs.closeSync(fd); }
}

function safeRelative(value) {
  return typeof value === "string" && value.length < 1024 &&
    !path.isAbsolute(value) && !/[\\\x00-\x1f\x7f]/.test(value) &&
    value.split("/").every(part => part && part !== "." && part !== "..");
}

function exactKeys(value, keys) {
  insist(value && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).sort().join("\0") === [...keys].sort().join("\0"),
  "UNEXPECTED_REVIEW_FIELDS");
}

export function inspectPackageInputs(input, reviewedLinks, isolated = false) {
  const root = realDirectory(input), files = [], links = [], names = new Set();
  let total = 0, linkReads = 0, entries = 0;
  insist(JSON.stringify(fs.readdirSync(root).sort()) === JSON.stringify(["mac", "pi-fleet-agent"]),
    "EXACT_MAC_AND_PI_INPUT_ROOTS_REQUIRED");
  realDirectory(path.join(root, "mac"));
  insist(JSON.stringify(fs.readdirSync(path.join(root, "mac"))) ===
    JSON.stringify(["GuardianPosseHub.app"]), "EXACTLY_ONE_CORE_APP_REQUIRED");
  function walk(relative) {
    insist(++entries <= 100000 && safeRelative(relative) &&
      relative.split("/").length <= 64, "INPUT_TREE_LIMIT_OR_UNSAFE_PATH");
    const key = relative.normalize("NFC").toLowerCase();
    insist(!names.has(key), "CASE_OR_UNICODE_COLLISION");
    names.add(key);
    const parts = relative.split("/");
    insist(!parts.some(part => /^(?:\.env(?:\..*)?|\.git|node_modules-cache|uploads|logs|credentials|\.ssh|\.aws|\.gnupg)$/i.test(part)) &&
      !/\.(?:key|pem|p12|pfx|keychain(?:-db)?|sqlite(?:3)?|db)$/i.test(relative),
    "PRIVATE_OR_OPERATIONAL_INPUT_REFUSED");
    insist(!parts.some((part, index) => part.endsWith(".app") &&
      parts.slice(0, index + 1).join("/") !== APP), "UNEXPECTED_APP_BUNDLE");
    const full = path.join(root, relative), stat = fs.lstatSync(full);
    if (stat.isSymbolicLink()) {
      insist(reviewedLinks !== undefined, "LINKED_INPUT_REFUSED");
      const link = inspectPackageLink(root, relative, HUB, isolated);
      links.push(link.row); linkReads += link.manifestBytes;
      insist(total + linkReads <= 2 * 1024 ** 3, "INPUT_BYTE_LIMIT");
    } else if (stat.isDirectory()) {
      insist(stat.uid === process.getuid() && !(stat.mode & 0o7022), "UNSAFE_INPUT_DIRECTORY");
      const children = fs.readdirSync(full).sort();
      insist(children.length > 0, "EMPTY_INPUT_DIRECTORY");
      for (const child of children) walk(`${relative}/${child}`);
    } else {
      insist(!isolated || stat.nlink === 1, "ISOLATED_PACKAGE_HARDLINK_REFUSED");
      const { bytes, mode } = readRegular(full, 512 * 1024 * 1024);
      total += bytes.length;
      insist(total + linkReads <= 2 * 1024 ** 3, "INPUT_BYTE_LIMIT");
      files.push({ path: relative, size: bytes.length, sha256: sha256(bytes), mode });
    }
  }
  for (const name of ["mac", "pi-fleet-agent"]) walk(name);
  files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  if (reviewedLinks !== undefined) verifyPackageLinks(root, links, reviewedLinks, files, isolated);
  const required = [LAUNCHER, MAC_NODE, `${APP}/Contents/Info.plist`,
    `${HUB}/artifacts/api-server/dist/index.mjs`, `${HUB}/lib/nucleus-sdk/dist/index.js`,
    "pi-fleet-agent/pi-fleet-agent.mjs", "pi-fleet-agent/install-pi-fleet-agent.sh", PI_NODE,
    ...products(repository).map(p => `${HUB}/${p.output}/index.html`)];
  for (const name of required)
    insist(files.some(f => f.path === name && f.size > 0), "REQUIRED_RUNTIME_ENTRY_MISSING");
  insist(JSON.stringify(fs.readdirSync(path.join(root, APP, "Contents/MacOS"))) ===
    JSON.stringify(["GuardianPosseHub"]), "EXACTLY_ONE_APP_EXECUTABLE_REQUIRED");
  for (const name of [LAUNCHER, MAC_NODE]) {
    const { bytes, mode } = readRegular(path.join(root, name), 512 * 1024 * 1024);
    insist(mode === 0o755 && bytes.length >= 32 && bytes.readUInt32LE(0) === 0xfeedfacf &&
      bytes.readUInt32LE(4) === 0x0100000c && bytes.readUInt32LE(12) === 2,
    "THIN_ARM64_MACH_O_EXECUTABLE_REQUIRED");
  }
  const { bytes: elf, mode } = readRegular(path.join(root, PI_NODE), 512 * 1024 * 1024);
  insist(mode === 0o755 && elf.length >= 64 &&
    elf.subarray(0, 6).equals(Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1])) &&
    [2, 3].includes(elf.readUInt16LE(16)) && elf.readUInt16LE(18) === 183,
  "AARCH64_LITTLE_ENDIAN_ELF_RUNTIME_REQUIRED");
  return { root, files, bytes: total, links };
}

function reviewedInputs({ input, review, reviewSha256, expectedSource }) {
  insist(/^[0-9a-f]{64}$/.test(reviewSha256 || "") &&
    /^[0-9a-f]{40}$/.test(expectedSource || ""), "EXTERNAL_REVIEW_HASH_AND_SOURCE_REQUIRED");
  const reviewPath = path.resolve(review);
  realDirectory(path.dirname(reviewPath));
  const { bytes } = readRegular(reviewPath, 32 * 1024 * 1024);
  insist(sha256(bytes) === reviewSha256, "REVIEW_HASH_MISMATCH");
  const declared = JSON.parse(bytes);
  const isolated = declared.schema === "gp.core-package-isolated-input-review.v1";
  const linked = isolated || declared.schema === "gp.core-package-linked-input-review.v1";
  exactKeys(declared, ["schema", "sourceCommit", "version", "runtimeRequirements", "files",
    ...(linked ? ["links"] : []), ...(isolated ? ["rootLockSha256"] : [])]);
  insist((linked || declared.schema === "gp.core-package-input-review.v1") &&
    declared.sourceCommit === expectedSource && /^\d+\.\d+\.\d+$/.test(declared.version),
  "REVIEW_SOURCE_VERSION_OR_SCHEMA_MISMATCH");
  exactKeys(declared.runtimeRequirements, ["macOS", "linuxArm64"]);
  for (const requirements of Object.values(declared.runtimeRequirements))
    insist(Array.isArray(requirements) && requirements.length > 0 && requirements.length <= 64 &&
      requirements.every(item => typeof item === "string" && item.length > 0 &&
        item.length <= 512 && !/[\x00-\x1f\x7f]/.test(item)), "RUNTIME_REQUIREMENTS_REVIEW_REQUIRED");
  insist(Array.isArray(declared.files) && declared.files.length <= 100000, "REVIEW_FILES_REQUIRED");
  for (const file of declared.files) {
    exactKeys(file, ["path", "size", "sha256", "mode"]);
    insist(safeRelative(file.path) && Number.isSafeInteger(file.size) && file.size >= 0 &&
      /^[0-9a-f]{64}$/.test(file.sha256) && [0o644, 0o755].includes(file.mode),
    "INVALID_REVIEW_FILE");
  }
  const inspected = inspectPackageInputs(input, linked ? declared.links : undefined, isolated);
  if (isolated) {
    insist(/^[a-f0-9]{64}$/.test(declared.rootLockSha256 ?? "") &&
      inspected.files.find(file => file.path === `${HUB}/pnpm-lock.yaml`)?.sha256 === declared.rootLockSha256,
    "ISOLATED_PACKAGE_LOCK_BINDING_REQUIRED");
    insist([`${HUB}/package.json`, `${HUB}/pnpm-workspace.yaml`,
      `${HUB}/node_modules/.pnpm/lock.yaml`, `${HUB}/artifacts/api-server/dist/aiEscapeSimulationWorker.mjs`,
      `${APP}/Contents/Resources/runtime/LICENSE`].every(name =>
      inspected.files.some(file => file.path === name && file.size > 0)), "ISOLATED_PACKAGE_INPUTS_REQUIRED");
  }
  insist(!within(inspected.root, reviewPath), "REVIEW_MUST_BE_OUTSIDE_PAYLOAD");
  const normalized = declared.files.map(({ path: name, size, sha256: hash, mode }) =>
    ({ path: name, size, sha256: hash, mode }));
  insist(JSON.stringify(inspected.files) === JSON.stringify(normalized),
    "EXACT_REVIEWED_FILE_SET_MISMATCH");
  return { ...inspected, declared, linked, isolated };
}

export function preparePackages(options, run = (file, args) => execFileSync(file, args, {
  env: { PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LANG: "C", LC_ALL: "C" },
  stdio: ["ignore", "pipe", "pipe"], timeout: 120000, maxBuffer: 1024 * 1024,
}), host = { platform: process.platform, arch: process.arch, uid: process.getuid?.() }) {
  insist(["plan", "stage", "package"].includes(options.mode), "EXPLICIT_MODE_REQUIRED");
  if (options.mode === "package")
    insist(host.platform === "darwin" && host.arch === "arm64" &&
      Number.isSafeInteger(host.uid) && host.uid > 0, "NATIVE_ARM64_MAC_NON_ROOT_REQUIRED");
  const inspected = reviewedInputs(options);
  const report = {
    schema: "gp.core-package-preparation.v1", status: "REVIEWED_INPUT_BYTES_MATCH_NOT_ACCEPTED",
    sourceCommit: options.expectedSource, reviewSha256: options.reviewSha256,
    fileCount: inspected.files.length, bytes: inspected.bytes,
    dependencyClosure: "DECLARED_FILE_SET_VERIFIED_NOT_RUNTIME_TESTED",
    sourceBinding: "REVIEW_DECLARATION_NOT_BUILD_ATTESTATION",
    signingPerformed: false, appExecuted: false, servicesChanged: false,
    installed: false, published: false, releaseReady: false,
    ...(inspected.linked ? { resourceLinkCount: inspected.links.length } : {}),
    ...(inspected.isolated ? { isolatedLayoutReview: true,
      rootLockSha256: inspected.declared.rootLockSha256 } : {}),
  };
  if (options.mode === "plan") return report;
  insist(typeof options.output === "string", "FRESH_OUTPUT_REQUIRED");
  const output = path.resolve(options.output);
  insist(!within(inspected.root, output) && !within(output, inspected.root) &&
    !within(output, path.resolve(options.review)), "OUTPUT_MUST_BE_SEPARATE");
  realDirectory(path.dirname(output));
  fs.mkdirSync(output, { mode: 0o700 });
  const receipt = path.join(output, "preparation-receipt.json");
  const writeReceipt = () => fs.writeFileSync(receipt, JSON.stringify(report, null, 2) + "\n",
    { mode: 0o600, flag: "w" });
  report.status = "STAGING_STARTED_NOT_ACCEPTED";
  writeReceipt();
  try {
    const payload = path.join(output, "payload");
    fs.mkdirSync(payload, { mode: 0o700 });
    for (const file of inspected.files) {
      const { bytes, mode } = readRegular(path.join(inspected.root, file.path), 512 * 1024 * 1024);
      insist(sha256(bytes) === file.sha256 && mode === file.mode, "INPUT_CHANGED_BEFORE_COPY");
      const destination = path.join(payload, file.path);
      fs.mkdirSync(path.dirname(destination), { recursive: true, mode: 0o755 });
      fs.writeFileSync(destination, bytes, { flag: "wx", mode: file.mode });
      fs.chmodSync(destination, file.mode);
    }
    for (const link of inspected.links) {
      const destination = path.join(payload, link.path);
      fs.mkdirSync(path.dirname(destination), { recursive: true, mode: 0o755 });
      fs.symlinkSync(link.target, destination);
    }
    const links = inspected.linked ? inspected.declared.links : undefined;
    insist(JSON.stringify(inspectPackageInputs(payload, links, inspected.isolated).files) === JSON.stringify(inspected.files),
      "STAGED_FILE_SET_MISMATCH");
    const pi = path.join(output, "pi-fleet-agent-linux-arm64.tar.gz");
    run("/usr/bin/tar", ["-czf", pi, "-C", payload, "pi-fleet-agent"]);
    const artifacts = [{ file: path.basename(pi), ...artifact(pi) }];
    if (options.mode === "package") {
      const app = path.join(payload, APP);
      for (const [key, expected] of [
        ["CFBundleExecutable", "GuardianPosseHub"],
        ["CFBundleIdentifier", "com.guardianposse.hub"],
        ["CFBundlePackageType", "APPL"],
        ["CFBundleShortVersionString", inspected.declared.version],
      ]) insist(String(run("/usr/bin/plutil", ["-extract", key, "raw", "-o", "-",
        path.join(app, "Contents/Info.plist")])).trim() === expected, "APP_BUNDLE_METADATA_MISMATCH");
      run("/usr/bin/codesign", ["--verify", "--deep", "--strict", app]);
      const mac = path.join(output, "mac-hub-arm64.pkg");
      run("/usr/bin/pkgbuild", ["--root", path.join(payload, "mac"), "--identifier",
        "com.guardianposse.hub", "--version", inspected.declared.version,
        "--install-location", "/Applications", mac]);
      artifacts.push({ file: path.basename(mac), ...artifact(mac) });
    }
    insist(JSON.stringify(inspectPackageInputs(inspected.root, links, inspected.isolated).files) === JSON.stringify(inspected.files) &&
      JSON.stringify(inspectPackageInputs(payload, links, inspected.isolated).files) === JSON.stringify(inspected.files),
    "INPUT_OR_STAGE_CHANGED_DURING_PACKAGING");
    insist(sha256(readRegular(path.resolve(options.review), 32 * 1024 * 1024).bytes) === options.reviewSha256,
      "PACKAGE_REVIEW_DRIFT");
    report.status = options.mode === "package"
      ? "UNSIGNED_CORE_PACKAGES_CREATED_NOT_RELEASE_READY"
      : "CORE_INPUTS_STAGED_PI_ARCHIVED_MAC_PACKAGE_NOT_BUILT";
    report.artifacts = artifacts;
    writeReceipt();
    return report;
  } catch (error) {
    report.status = "PACKAGING_STOPPED_PRESERVE_OUTPUT";
    writeReceipt();
    throw error;
  }
}

function artifact(file) {
  const { bytes } = readRegular(file, 2 * 1024 ** 3);
  insist(bytes.length > 0, "EMPTY_PACKAGE");
  return { size: bytes.length, sha256: sha256(bytes) };
}

export function main(args) {
  const options = {}, flags = {
    "--input": "input", "--review": "review", "--review-sha256": "reviewSha256",
    "--expected-source": "expectedSource", "--output": "output",
  };
  for (let i = 0; i < args.length; i++) {
    if (["--plan", "--stage", "--package"].includes(args[i])) {
      insist(!options.mode, "DUPLICATE_MODE");
      options.mode = args[i].slice(2);
    } else {
      const key = Object.hasOwn(flags, args[i]) && flags[args[i]];
      insist(key && !options[key] && args[i + 1] && !args[i + 1].startsWith("--"), "INVALID_ARGUMENT");
      options[key] = args[++i];
    }
  }
  insist(options.input && options.review && options.expectedSource &&
    options.reviewSha256 && (options.mode !== "plan" || !options.output), "REQUIRED_ARGUMENTS");
  return preparePackages(options);
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try { console.log(JSON.stringify(main(process.argv.slice(2)), null, 2)); }
  catch { console.error("PACKAGING_REFUSED: preserve all inputs and any newly created output; review validation and host requirements."); process.exitCode = 1; }
}
