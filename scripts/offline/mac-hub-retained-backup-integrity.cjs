"use strict";

// Reads only explicitly selected backup sets. Never executes an archive or SQL.
function verifyRetainedBackups(options, deps = {}) {
  const fs = deps.fs || require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
  const home = deps.home || require("node:os").homedir(), uid = deps.uid ?? process.getuid?.();
  const clock = deps.now || Date.now, deadline = clock() + 60000;
  const report = { schema: "gp.mac-hub.retained-backup-integrity.v1", status: "NOT_READY", backups: [],
    filesWritten: false, databaseConnected: false, backupCreated: false, restoreExecuted: false,
    servicesChanged: false, rawFileContentsReturned: false, signaturesVerified: false,
    acceptedRecovery: "NOT_VERIFIED", productionReady: false, activationAuthorized: false };
  const codes = new Set(["NATIVE_MAC_NORMAL_USER_REQUIRED", "APPROVED_BACKUP_SET_REQUIRED",
    "BOUND_DATABASE_IDENTITY_REQUIRED", "DIRECTORY_METADATA_REQUIRES_REVIEW",
    "PRIVATE_FILE_METADATA_REQUIRES_REVIEW", "FILE_CHANGED", "BACKUP_RECEIPT_REQUIRES_REVIEW",
    "BYTE_BUDGET_REACHED", "TIME_BUDGET_REACHED", "ENOENT", "EACCES", "EPERM", "ENOTDIR", "ELOOP"]);
  const stop = code => { throw Object.assign(new Error("STOP"), { safeCode: code }); };
  const reason = error => codes.has(error?.safeCode) ? error.safeCode :
    codes.has(error?.code) ? error.code : "VERIFICATION_UNAVAILABLE";
  const same = (a, b) => ["dev", "ino", "uid", "mode", "size", "mtimeMs", "ctimeMs", "nlink"]
    .every(key => a[key] === b[key]);
  const time = () => { if (clock() >= deadline) stop("TIME_BUDGET_REACHED"); };
  let totalBytes = 0;
  const directory = (file, privateMode = false) => {
    time();
    const stat = fs.lstatSync(file);
    if (!stat.isDirectory() || stat.isSymbolicLink() || stat.uid !== uid ||
        (stat.mode & (privateMode ? 0o077 : 0o022))) stop("DIRECTORY_METADATA_REQUIRES_REVIEW");
    return stat;
  };
  const read = (file, maxBytes, expectedBytes, hashOnly) => {
    time();
    const before = fs.lstatSync(file);
    if (!before.isFile() || before.isSymbolicLink() || before.uid !== uid ||
        (before.mode & 0o077) || before.nlink !== 1 || !Number.isSafeInteger(before.size) ||
        before.size < 1 || before.size > maxBytes) stop("PRIVATE_FILE_METADATA_REQUIRES_REVIEW");
    if (expectedBytes !== null && before.size !== expectedBytes)
      return { bytesMatch: false, checksumVerified: false, status: "SIZE_MISMATCH_NOT_READ" };
    if (totalBytes + before.size > 256 * 1024 * 1024) stop("BYTE_BUDGET_REACHED");
    let fd, buffer;
    try {
      fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      if (!same(before, fs.fstatSync(fd))) stop("FILE_CHANGED");
      buffer = Buffer.alloc(hashOnly ? 65536 : before.size);
      const digest = hashOnly ? crypto.createHash("sha256") : null;
      let offset = 0;
      while (offset < before.size) {
        time();
        const count = fs.readSync(fd, buffer, hashOnly ? 0 : offset,
          Math.min(buffer.length, before.size - offset), offset);
        if (!Number.isInteger(count) || count <= 0) stop("FILE_CHANGED");
        if (digest) digest.update(buffer.subarray(0, count));
        offset += count; totalBytes += count;
      }
      if (!same(before, fs.fstatSync(fd)) || !same(before, fs.lstatSync(file))) stop("FILE_CHANGED");
      return digest ? { bytesMatch: true, checksumVerified: true, digest: digest.digest("hex") } :
        buffer.toString("utf8");
    } finally { buffer?.fill(0); if (fd !== undefined) fs.closeSync(fd); }
  };
  try {
    if ((deps.platform || process.platform) !== "darwin" || !Number.isInteger(uid) || uid <= 0 ||
        !path.isAbsolute(home) || home === "/" || /[\x00-\x1f\x7f]/.test(home))
      stop("NATIVE_MAC_NORMAL_USER_REQUIRED");
    if (!Array.isArray(options?.relativeBackups) || options.relativeBackups.length < 1 ||
        options.relativeBackups.length > 4 || new Set(options.relativeBackups).size !== options.relativeBackups.length ||
        options.relativeBackups.some(item => typeof item !== "string" ||
          !/^(?:Builds\/)?GuardianPosseHub-recovery\/(?:backup_[a-f0-9]{24,64}|\d{8}_\d{6})$/.test(item)))
      stop("APPROVED_BACKUP_SET_REQUIRED");
    const identity = options.observedIdentity;
    if (identity?.schema !== "gp.mac-api.database-identity-observation.v1" ||
        identity.status !== "BOUND_API_DATABASE_IDENTITY_METADATA_OBSERVED" ||
        identity.apiWorkingDirectoryMatch !== true || identity.readOnlyIdentitySession !== true ||
        identity.customerTableQueries !== false ||
        !/^[a-f0-9]{64}$/.test(identity.clusterFingerprint) ||
        !/^[a-f0-9]{64}$/.test(identity.databaseFingerprint))
      stop("BOUND_DATABASE_IDENTITY_REQUIRED");
    directory(home);
    const names = ["database.dump", "archive-list.txt", "schema-review.sql"];
    for (const relative of options.relativeBackups) {
      const row = { location: "$HOME/" + relative, status: "NOT_VERIFIED", files: [],
        receiptIdentityClaimsMatchObservedDatabase: null, signaturesVerified: false,
        freshness: "NOT_ESTABLISHED", restoredSuccessfully: "NOT_TESTED" };
      report.backups.push(row);
      try {
        const parts = relative.split("/"), parents = [home];
        for (let i = 0; i < parts.length; i++) parents.push(path.join(home, ...parts.slice(0, i + 1)));
        const before = parents.map((parent, index) => directory(parent, index >= parents.length - 2));
        const target = path.join(home, relative), receiptFile = path.join(target, "backup-receipt.json");
        const text = read(receiptFile, 65536, null, false), receipt = JSON.parse(text);
        if (receipt?.schema !== "gp.mac-hub.pinned-backup.v1" ||
            receipt.status !== "BACKUP_RETAINED_ARCHIVE_REVIEW_PENDING" ||
            !Array.isArray(receipt.files) || receipt.files.length !== names.length ||
            new Set(receipt.files.map(item => item?.name)).size !== names.length ||
            receipt.files.some(item => !item || !names.includes(item.name) ||
              !Number.isSafeInteger(item.bytes) || item.bytes <= 0 || item.bytes > 128 * 1024 * 1024 ||
              !/^[a-f0-9]{64}$/.test(item.sha256)) ||
            !/^[a-f0-9]{64}$/.test(receipt.clusterFingerprint) ||
            !/^[a-f0-9]{64}$/.test(receipt.databaseFingerprint))
          stop("BACKUP_RECEIPT_REQUIRES_REVIEW");
        const claimsMatch = receipt.clusterFingerprint === identity.clusterFingerprint &&
          receipt.databaseFingerprint === identity.databaseFingerprint;
        for (const name of names) {
          const expected = receipt.files.find(item => item.name === name);
          const actual = read(path.join(target, name), 128 * 1024 * 1024, expected.bytes, true);
          row.files.push({ name, bytesMatch: actual.bytesMatch, checksumVerified: actual.checksumVerified,
            checksumMatchesReceipt: actual.checksumVerified ? actual.digest === expected.sha256 : null,
            ...(actual.status ? { status: actual.status } : {}) });
        }
        if (text !== read(receiptFile, 65536, null, false) ||
            parents.some((parent, index) => !same(before[index],
              directory(parent, index >= parents.length - 2)))) stop("FILE_CHANGED");
        row.receiptIdentityClaimsMatchObservedDatabase = claimsMatch;
        row.status = row.files.every(file => file.bytesMatch && file.checksumVerified && file.checksumMatchesReceipt) ?
          "CHECKSUMS_MATCH_UNSIGNED_RECEIPT" : "RETAINED_FILE_MISMATCH";
      } catch (error) { row.status = "VERIFICATION_STOPPED"; row.reason = reason(error); }
    }
    report.observation = "SELECTED_BACKUP_CHECKS_COMPLETED_WITH_PER_SET_RESULTS";
  } catch (error) { report.observation = "STOPPED"; report.reason = reason(error); }
  report.bytesRead = totalBytes;
  return report;
}

async function collectApiBoundRecovery(options, deps = {}) {
  const custody = deps.custody || require("./mac-api-account-custody-readonly.cjs");
  const observe = deps.observeDatabase || (input => custody.collect(input));
  const verify = deps.verifyBackups || (input => verifyRetainedBackups(input, deps));
  const result = { schema: "gp.mac-hub.api-bound-recovery-verification.v1",
    status: "READ_ONLY_VERIFICATION_STOPPED", stage: "INITIAL_DATABASE_BINDING",
    database: null, integrity: null, databaseBindingAcrossChecks: "NOT_VERIFIED",
    filesWritten: false, backupCreated: false, restoreExecuted: false, schemaChanged: false,
    servicesChanged: false, customerTableQueries: false, rawFileContentsReturned: false,
    acceptedRecovery: "NOT_VERIFIED", productionReady: false, activationAuthorized: false };
  const input = { metadataOnly: true, expectedApiWorkingDirectory: options?.expectedApiWorkingDirectory,
    ...(options?.clientPath ? { clientPath: options.clientPath } : {}) };
  const valid = value => value?.schema === "gp.mac-api.database-identity-observation.v1" &&
    value.status === "BOUND_API_DATABASE_IDENTITY_METADATA_OBSERVED" &&
    value.customerTableQueries === false && value.apiWorkingDirectoryMatch === true &&
    value.readOnlyIdentitySession === true &&
    /^[a-f0-9]{64}$/.test(value.clusterFingerprint) && /^[a-f0-9]{64}$/.test(value.databaseFingerprint);
  try {
    const first = await observe(input);
    if (!valid(first)) throw Object.assign(new Error("STOP"), { code: "BOUND_DATABASE_METADATA_UNVERIFIED" });
    result.database = first;
    result.stage = "BACKUP_CHECKSUMS";
    result.integrity = verify({ relativeBackups: options.relativeBackups, observedIdentity: first });
    if (result.integrity?.observation !== "SELECTED_BACKUP_CHECKS_COMPLETED_WITH_PER_SET_RESULTS") {
      result.reason = "BACKUP_VERIFICATION_STOPPED";
      return result;
    }
    result.stage = "FINAL_DATABASE_BINDING";
    const after = await observe(input);
    if (!valid(after) || first.clusterFingerprint !== after.clusterFingerprint ||
        first.databaseFingerprint !== after.databaseFingerprint)
      throw Object.assign(new Error("STOP"), { code: "BINDING_CHANGED_DURING_OBSERVATION" });
    result.databaseBindingAcrossChecks = "MATCHING_BEFORE_AND_AFTER_OBSERVATIONS_NOT_ATOMIC";
    result.stage = "READ_ONLY_OBSERVATIONS_COMPLETED";
    result.status = "READ_ONLY_VERIFICATION_COMPLETED_NOT_RECOVERY_ACCEPTED";
  } catch (error) {
    result.reason = custody.failure(error).reason;
    for (const backup of result.integrity?.backups || [])
      backup.receiptIdentityClaimsMatchObservedDatabase = null;
  }
  return result;
}

module.exports = { verifyRetainedBackups, collectApiBoundRecovery };
