#!/usr/bin/env node
// Read-only candidate byte comparison. Never imports an application module.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const digest = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const check = (ok, reason) => { if (!ok) throw Error(reason); };

function read(base, relative, maximum = 8 * 1024 * 1024) {
  check(typeof relative === "string" && relative.length > 0 && !relative.includes("\\") &&
    !path.isAbsolute(relative) && relative.split("/").every(p => p && p !== "." && p !== ".."),
  "UNSAFE_CANDIDATE_PATH");
  let file = base;
  for (const part of relative.split("/")) {
    file = path.join(file, part);
    check(!fs.lstatSync(file).isSymbolicLink(), "SYMLINK_REFUSED");
  }
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const st = fs.fstatSync(fd);
    check(st.isFile() && st.size <= maximum, "UNSAFE_CANDIDATE_FILE");
    const bytes = fs.readFileSync(fd);
    const after = fs.fstatSync(fd), pathname = fs.lstatSync(file);
    check(st.dev === pathname.dev && st.ino === pathname.ino && st.size === after.size &&
      st.mtimeMs === after.mtimeMs && st.ctimeMs === after.ctimeMs &&
      !pathname.isSymbolicLink(), "CANDIDATE_CHANGED");
    return bytes;
  } finally { fs.closeSync(fd); }
}

function list(base, relative = "") {
  return fs.readdirSync(path.join(base, relative), { withFileTypes: true }).flatMap(item => {
    check(!item.isSymbolicLink(), "SYMLINK_REFUSED");
    const name = relative ? relative + "/" + item.name : item.name;
    check(item.isFile() || item.isDirectory(), "SPECIAL_FILE_REFUSED");
    return item.isDirectory() ? list(base, name) : [name];
  });
}

export function verify(directory, expectedManifestSha256) {
  check(/^[a-f0-9]{64}$/.test(expectedManifestSha256 ?? ""), "EXTERNAL_MANIFEST_PIN_REQUIRED");
  const base = path.resolve(directory);
  check(fs.realpathSync(base) === base && fs.lstatSync(base).isDirectory(), "UNSAFE_CANDIDATE_ROOT");
  const bytes = read(base, "candidate.json", 4 * 1024 * 1024);
  check(digest(bytes) === expectedManifestSha256, "MANIFEST_HASH_MISMATCH");
  const m = JSON.parse(bytes.toString("utf8"));
  check(m.schema === "gp.pi1-nucleus.repair-candidate.v1" &&
    m.status === "UNSIGNED_NOT_APPROVED_FOR_INSTALLATION" &&
    m.target?.role === "existing-pi1-encoder" && m.target.platform === "linux" && m.target.arch === "arm64" &&
    m.boundaries?.signatureVerified === false && m.boundaries.physicalAcceptance === false &&
    m.boundaries.installationAuthorized === false &&
    m.runtimeEntry === "runtime/bin/nucleus-field.js" &&
    m.nc2Runtime?.path === "runtime/nc2Binary.js" && /^[a-f0-9]{64}$/.test(m.nc2Runtime.sha256) &&
    Array.isArray(m.files) && m.files.length > 0 && m.files.length <= 1000, "INVALID_CANDIDATE");
  const names = new Set(["candidate.json"]);
  for (const item of m.files) {
    check(!names.has(item.path) && Number.isSafeInteger(item.bytes) && item.bytes >= 0 &&
      /^[a-f0-9]{64}$/.test(item.sha256), "INVALID_FILE_INVENTORY");
    const bytes = read(base, item.path);
    check(bytes.length === item.bytes && digest(bytes) === item.sha256, "CANDIDATE_BYTES_MISMATCH");
    names.add(item.path);
  }
  check(names.has(m.runtimeEntry) && names.has(m.nc2Runtime.path) &&
    digest(read(base, m.nc2Runtime.path)) === m.nc2Runtime.sha256, "RUNTIME_BINDING_MISSING");
  const actual = list(base);
  check(actual.length === names.size && actual.every(name => names.has(name)), "UNLISTED_CANDIDATE_CONTENT");
  return { status: "CANDIDATE_BYTES_MATCH_NOT_RELEASE_ACCEPTANCE", files: actual.length,
    nc2RuntimeSha256: m.nc2Runtime.sha256, signatureVerified: false, installationAuthorized: false,
    physicalAcceptance: false };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 4) throw Error("Usage: verify-candidate.mjs DIRECTORY EXTERNALLY_RETAINED_MANIFEST_SHA256");
    console.log(JSON.stringify(verify(process.argv[2], process.argv[3]), null, 2));
  } catch (error) {
    console.error(`CANDIDATE_VERIFICATION_FAILED: ${error.message}`);
    process.exitCode = 1;
  }
}
