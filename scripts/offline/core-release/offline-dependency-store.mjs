import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { directory, hash, insist, inventory, json, read, relative, within } from "./production-dependency-inputs.mjs";

export const STORE_IMPORT_CONSENT = "EXPLICIT_PINNED_OFFLINE_STORE_COPY_ONLY";
const LIMIT = { entries: 20000, file: 32 * 1024 ** 2, total: 256 * 1024 ** 2 };
const closed = (item, keys) => insist(item && Object.getPrototypeOf(item) === Object.prototype &&
  isDeepStrictEqual(Object.keys(item).sort(), keys.sort()), "EXACT_OFFLINE_STORE_OPTIONS_REQUIRED");

function snapshot(root) {
  directory(root);
  const directories = [], names = new Set();
  let entries = 0, total = 0;
  function walk(parent, prefix = "") {
    for (const name of fs.readdirSync(parent).sort()) {
      const rel = relative(prefix + name), file = path.join(root, rel);
      insist(++entries <= LIMIT.entries, "OFFLINE_STORE_ENTRY_LIMIT");
      insist(["v10", "v10/files", "v10/index"].includes(rel) ||
        rel.startsWith("v10/files/") || rel.startsWith("v10/index/"), "OFFLINE_STORE_NAMESPACE_REQUIRED");
      const folded = rel.normalize("NFC").toLowerCase();
      insist(!names.has(folded), "OFFLINE_STORE_NAME_COLLISION"); names.add(folded);
      const st = fs.lstatSync(file);
      insist(!st.isSymbolicLink(), "OFFLINE_STORE_LINK_REFUSED");
      if (st.isDirectory()) {
        directory(file); directories.push(rel); walk(file, rel + "/");
      } else {
        insist(st.isFile() && st.nlink === 1 && st.size <= LIMIT.file,
          "OFFLINE_STORE_REGULAR_SINGLE_LINK_FILE_REQUIRED");
        total += st.size;
        insist(total <= LIMIT.total, "OFFLINE_STORE_BYTE_LIMIT");
      }
    }
  }
  walk(root);
  insist(["v10", "v10/files", "v10/index"].every(name => directories.includes(name)),
    "OFFLINE_STORE_NAMESPACE_REQUIRED");
  const actual = inventory(root);
  insist(actual.files.length > 0, "EMPTY_OFFLINE_STORE_REFUSED");
  return { directories, files: actual.files, bytes: actual.bytes };
}

export function reviewOfflineStore(options, binding) {
  closed(options, ["source", "manifestFile", "manifestSha256", "approvalFile", "approvalSha256", "consent"]);
  insist(options.consent === STORE_IMPORT_CONSENT, "SEPARATE_OFFLINE_STORE_CONSENT_REQUIRED");
  insist(binding.networkMode === "OFFLINE_NO_FALLBACK", "OFFLINE_STORE_REQUIRES_OFFLINE_PLAN");
  const source = directory(options.source), work = binding.work;
  insist(!within(source, work) && !within(work, source), "OFFLINE_STORE_WORK_OVERLAP");
  for (const file of [options.manifestFile, options.approvalFile])
    insist(typeof file === "string" && path.isAbsolute(file) && !within(work, file) &&
      !within(source, file), "EXTERNAL_OFFLINE_STORE_EVIDENCE_REQUIRED");
  const expected = {
    schema: "gp.offline-dependency-store-snapshot.v1", packageManager: "pnpm@10.26.1",
    target: { platform: "darwin", architecture: "arm64" },
    sourceCommit: binding.sourceCommit, rootLockSha256: binding.rootLockSha256,
    ...snapshot(source),
  };
  insist(isDeepStrictEqual(json(options.manifestFile, options.manifestSha256, 8 * 1024 ** 2).value, expected),
    "OFFLINE_STORE_MANIFEST_MISMATCH");
  const approval = {
    schema: "gp.offline-dependency-store-import-approval.v1",
    scope: "COPY_PINNED_STORE_INTO_SINGLE_FRESH_PREPARATION",
    source, workingDirectory: work, planSha256: binding.planSha256,
    readbackSha256: binding.readbackSha256, preparationApprovalSha256: binding.approvalSha256,
    manifestSha256: options.manifestSha256, networkMode: binding.networkMode,
    copyAuthorized: true, nativeAdmissionAuthorized: false, releaseReady: false,
  };
  insist(isDeepStrictEqual(json(options.approvalFile, options.approvalSha256).value, approval),
    "EXACT_OFFLINE_STORE_APPROVAL_REQUIRED");
  return expected;
}

export function copyOfflineStore(options, binding, target) {
  const expected = reviewOfflineStore(options, binding);
  insist(target === path.join(binding.work, "store"), "FIXED_OFFLINE_STORE_DESTINATION_REQUIRED");
  directory(target);
  insist(fs.statSync(target).uid === process.getuid() && !(fs.statSync(target).mode & 0o077) &&
    fs.readdirSync(target).length === 0, "EMPTY_PRIVATE_OFFLINE_STORE_REQUIRED");
  for (const name of expected.directories) fs.mkdirSync(path.join(target, name), { mode: 0o700 });
  for (const row of expected.files) {
    const item = read(path.join(options.source, row.path), LIMIT.file);
    insist(item.sha256 === row.sha256 && item.mode === row.mode && item.bytes.length === row.size &&
      fs.lstatSync(path.join(options.source, row.path)).nlink === 1, "OFFLINE_STORE_COPY_DRIFT");
    const fd = fs.openSync(path.join(target, row.path),
      fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
    try {
      insist(fs.writeSync(fd, item.bytes, 0, item.bytes.length) === item.bytes.length,
        "OFFLINE_STORE_SHORT_WRITE");
      fs.fchmodSync(fd, row.mode); fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
  }
  insist(isDeepStrictEqual(snapshot(target), {
    directories: expected.directories, files: expected.files, bytes: expected.bytes,
  }), "OFFLINE_STORE_OUTPUT_MISMATCH");
  insist(isDeepStrictEqual(reviewOfflineStore(options, binding), expected), "OFFLINE_STORE_INPUT_DRIFT");
  return { schema: "gp.offline-dependency-store-copy.v1", manifestSha256: options.manifestSha256,
    approvalSha256: options.approvalSha256, fileCount: expected.files.length, bytes: expected.bytes,
    copiedInventorySha256: hash(Buffer.from(JSON.stringify(expected))),
    status: "PINNED_STORE_COPIED_NOT_CACHE_COMPLETENESS", authenticated: false,
    cacheCompletenessVerified: false, nativeAdmissionAuthorized: false, releaseReady: false };
}

export function verifyCopiedOfflineStore(target, expected) {
  insist(isDeepStrictEqual(snapshot(target), {
    directories: expected.directories, files: expected.files, bytes: expected.bytes,
  }), "OFFLINE_STORE_OUTPUT_DRIFT");
}
