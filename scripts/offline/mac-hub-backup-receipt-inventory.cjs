"use strict";
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const FILES = ["database.dump", "archive-list.txt", "schema-review.sql"];
function stop(code) { throw Object.assign(new Error("Receipt inventory stopped"), { code }); }
function directory(io, target, uid) {
  const st = io.lstatSync(target);
  if (!st.isDirectory() || st.isSymbolicLink() || st.uid !== uid || (st.mode & 0o077))
    stop("PRIVATE_BACKUP_DIRECTORY_UNVERIFIED");
  return st;
}
function stable(a, b) {
  return ["dev", "ino", "uid", "mode", "size", "nlink", "mtimeMs", "ctimeMs"].every(k => a[k] === b[k]);
}
function readReceipt(io, file, uid) {
  const before = io.lstatSync(file);
  const safe = st => st.isFile() && !st.isSymbolicLink() && st.uid === uid &&
    !(st.mode & 0o077) && st.nlink === 1 && st.size > 0 && st.size <= 65536;
  if (!safe(before)) stop("PRIVATE_RECEIPT_METADATA_UNVERIFIED");
  const fd = io.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  let bytes;
  try {
    const opened = io.fstatSync(fd);
    if (!safe(opened) || !stable(before, opened)) stop("RECEIPT_CHANGED_DURING_READ");
    bytes = Buffer.alloc(before.size);
    let offset = 0;
    while (offset < bytes.length) {
      const length = Math.min(16384, bytes.length - offset);
      const read = io.readSync(fd, bytes, offset, length, offset);
      if (!Number.isInteger(read) || read <= 0 || read > length)
        stop("RECEIPT_CHANGED_DURING_READ");
      offset += read;
    }
    if (!stable(opened, io.fstatSync(fd)) ||
        !stable(before, io.lstatSync(file))) stop("RECEIPT_CHANGED_DURING_READ");
    try { return JSON.parse(bytes.toString("utf8")); }
    catch { stop("RECEIPT_JSON_UNSUPPORTED"); }
  } finally { bytes?.fill(0); io.closeSync(fd); }
}
function project(value, name, approval) {
  if (!value || value.schema !== "gp.mac-hub.pinned-backup.v1" ||
      value.status !== "BACKUP_RETAINED_ARCHIVE_REVIEW_PENDING")
    stop("RECEIPT_SCHEMA_UNSUPPORTED");
  if (value.clusterFingerprint !== approval.expectedClusterFingerprint ||
      value.databaseFingerprint !== approval.expectedBoundDatabaseFingerprint) return null;
  if (!Array.isArray(value.files) || value.files.length !== FILES.length ||
      new Set(value.files.map(f => f?.name)).size !== FILES.length ||
      !value.files.every(f => f && FILES.includes(f.name) && Number.isSafeInteger(f.bytes) &&
        f.bytes > 0 && typeof f.sha256 === "string" && /^[a-f0-9]{64}$/.test(f.sha256)))
    stop("RECEIPT_FILE_MANIFEST_UNSUPPORTED");
  return { location: "$HOME/GuardianPosseHub-recovery/" + name,
    files: FILES.map(name => {
      const f = value.files.find(f => f.name === name);
      return { name, bytes: f.bytes, sha256: f.sha256 };
    }),
    declaredArchiveReadable: value.archiveReadableByPgRestore === true,
    declaredSchemaExtractedNotExecuted: value.schemaExtractedNotExecuted === true,
    declaredLocalStorageExclusionAtBackup: value.operatorDeclaredLocalStorageExclusion === true,
    receiptSignature: "UNVERIFIED", retainedFileIntegrity: "NOT_CHECKED",
    archiveReview: "NOT_VERIFIED", acceptedRecovery: "NOT_VERIFIED" };
}
function collect({ approvalBinding, ...deps } = {}) {
  if (!approvalBinding || !["expectedClusterFingerprint", "expectedBoundDatabaseFingerprint"]
    .every(k => typeof approvalBinding[k] === "string" && /^[a-f0-9]{64}$/.test(approvalBinding[k])))
    stop("EXPECTED_SOURCE_FINGERPRINTS_REQUIRED");
  const uid = deps.uid ?? process.getuid?.();
  if ((deps.platform ?? process.platform) !== "darwin" || !Number.isInteger(uid) || uid <= 0)
    stop("NATIVE_MAC_NONROOT_REQUIRED");
  const io = deps.fs || fs, home = io.realpathSync(deps.home || os.userInfo().homedir);
  const base = path.join(home, "GuardianPosseHub-recovery");
  const result = { schema: "gp.mac-hub.backup-receipt-inventory.v1",
    status: "BACKUP_RECEIPT_METADATA_OBSERVED", matchingReceipts: [],
    sourceBinding: "LAST_OBSERVED_FINGERPRINTS_NOT_LIVE_DATABASE_RECHECK",
    sourceFingerprints: approvalBinding, archiveContentsRead: false,
    routineDefinitionsRead: false, configFilesRead: false, databaseAccessed: false,
    filesWritten: false, servicesChanged: false, productionReady: false };
  try { io.lstatSync(base); }
  catch (error) {
    if (error?.code === "ENOENT") return { ...result, status: "BACKUP_RECEIPT_DIRECTORY_NOT_PRESENT" };
    throw error;
  }
  const root = directory(io, base, uid), handle = io.opendirSync(base);
  let count = 0, candidates = 0;
  try {
    for (let entry; (entry = handle.readSync()) !== null;) {
      if (++count > 128) stop("BACKUP_DIRECTORY_ENTRY_BOUND_EXCEEDED");
      if (!/^backup_[a-f0-9]{24}$/.test(entry.name)) continue;
      if (++candidates > 24) stop("BACKUP_RECEIPT_COUNT_BOUND_EXCEEDED");
      const target = path.join(base, entry.name), before = directory(io, target, uid);
      const file = path.join(target, "backup-receipt.json");
      if (!io.existsSync(file)) continue;
      const projected = project(readReceipt(io, file, uid), entry.name, approvalBinding);
      const after = directory(io, target, uid);
      if (!stable(before, after)) stop("BACKUP_DIRECTORY_CHANGED");
      if (projected) result.matchingReceipts.push(projected);
    }
  } finally { handle.closeSync(); }
  if (!stable(root, directory(io, base, uid))) stop("BACKUP_DIRECTORY_CHANGED");
  return result;
}
function failure(error) {
  const codes = new Set(["PRIVATE_BACKUP_DIRECTORY_UNVERIFIED", "PRIVATE_RECEIPT_METADATA_UNVERIFIED",
    "RECEIPT_CHANGED_DURING_READ", "RECEIPT_JSON_UNSUPPORTED", "RECEIPT_SCHEMA_UNSUPPORTED",
    "RECEIPT_FILE_MANIFEST_UNSUPPORTED", "EXPECTED_SOURCE_FINGERPRINTS_REQUIRED",
    "NATIVE_MAC_NONROOT_REQUIRED", "BACKUP_DIRECTORY_ENTRY_BOUND_EXCEEDED",
    "BACKUP_RECEIPT_COUNT_BOUND_EXCEEDED", "BACKUP_DIRECTORY_CHANGED"]);
  return { schema: "gp.mac-hub.backup-receipt-inventory.v1", status: "STOPPED",
    reason: codes.has(error?.code) ? error.code : "RECEIPT_INVENTORY_UNAVAILABLE",
    ...( ["ENOENT", "EACCES", "EPERM", "ENOTDIR", "ELOOP"].includes(error?.code)
      ? { nativeErrorCode: error.code } : {}),
    archiveContentsRead: false, configFilesRead: false, databaseAccessed: false,
    filesWritten: false, servicesChanged: false, productionReady: false };
}
module.exports = { collect, failure, readReceipt, project };
