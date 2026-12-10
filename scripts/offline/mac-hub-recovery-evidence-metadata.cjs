"use strict";

// Deliberately independent of the database/config-reading recovery preflights.
function inspectRecoveryEvidenceMetadata(deps = {}) {
  const fs = deps.fs || require("node:fs"), path = require("node:path");
  const home = deps.home || require("node:os").homedir();
  const uid = deps.uid ?? process.getuid?.(), clock = deps.now || Date.now;
  const deadline = clock() + 15000;
  const report = {
    schema: "gp.mac-hub.recovery-evidence-metadata.v1",
    status: "NOT_READY",
    scope: "TWO_KNOWN_RECOVERY_LOCATIONS_ONLY",
    locations: [],
    filesWritten: false, servicesChanged: false, databaseConnected: false,
    configFilesRead: false, customerRecordsRead: false, backupPayloadsRead: false,
    receiptMetadataRead: false, backupCreated: false, restoreExecuted: false,
    applicationCodeExecuted: false, credentialsReturned: false,
    signatureVerification: "NOT_PERFORMED", payloadIntegrity: "NOT_VERIFIED",
    databaseBinding: "NOT_VERIFIED", backupCoverage: "NOT_VERIFIED",
    storageEncryption: "NOT_VERIFIED", aclAccess: "NOT_VERIFIED",
    syncExclusion: "NOT_VERIFIED", acceptedRecovery: "NOT_VERIFIED",
    productionReady: false, activationAuthorized: false
  };
  const stop = code => { throw Object.assign(new Error("STOP"), { safeCode: code }); };
  const checkTime = () => { if (clock() >= deadline) stop("OBSERVATION_BUDGET_REACHED"); };
  const reason = error => error?.safeCode ||
    (["ENOENT", "EACCES", "EPERM", "ENOTDIR", "ELOOP"].includes(error?.code) ? error.code : "UNAVAILABLE");
  const stable = (a, b) => ["dev", "ino", "uid", "mode", "size", "mtimeMs", "ctimeMs", "nlink"]
    .every(key => a[key] === b[key]);
  const directory = (target, privateMode) => {
    checkTime();
    const stat = fs.lstatSync(target);
    if (!stat.isDirectory() || stat.isSymbolicLink() || stat.uid !== uid ||
        (stat.mode & (privateMode ? 0o077 : 0o022))) stop("DIRECTORY_METADATA_REQUIRES_REVIEW");
    return stat;
  };
  const attributes = file => {
    checkTime();
    try {
      const stat = fs.lstatSync(file);
      return { status: "PRESENT", regularFile: stat.isFile(), symlink: stat.isSymbolicLink(),
        ownerMatches: stat.uid === uid, groupOrOtherAccessBits: !!(stat.mode & 0o077),
        linkCount: stat.nlink, bytes: stat.size,
        modifiedAt: Number.isFinite(stat.mtimeMs) ? new Date(stat.mtimeMs).toISOString() : "UNKNOWN" };
    } catch (error) { return { status: reason(error) }; }
  };
  const receiptMetadata = (target, candidate) => {
    const file = path.join(target, "backup-receipt.json");
    let fd, bytes;
    try {
      checkTime();
      const before = fs.lstatSync(file);
      if (!before.isFile() || before.isSymbolicLink() || before.uid !== uid ||
          (before.mode & 0o077) || before.nlink !== 1 ||
          !Number.isSafeInteger(before.size) || before.size < 1 || before.size > 65536)
        stop("RECEIPT_METADATA_REQUIRES_REVIEW");
      fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      if (!stable(before, fs.fstatSync(fd))) stop("RECEIPT_CHANGED");
      bytes = Buffer.alloc(before.size);
      let offset = 0;
      while (offset < bytes.length) {
        checkTime();
        const count = fs.readSync(fd, bytes, offset, bytes.length - offset, offset);
        if (!Number.isInteger(count) || count <= 0) stop("RECEIPT_CHANGED");
        offset += count;
      }
      if (!stable(before, fs.fstatSync(fd)) || !stable(before, fs.lstatSync(file)))
        stop("RECEIPT_CHANGED");
      report.receiptMetadataRead = true;
      const value = JSON.parse(bytes.toString("utf8"));
      const expected = ["database.dump", "archive-list.txt", "schema-review.sql"];
      const recognized = value?.schema === "gp.mac-hub.pinned-backup.v1" &&
        value.status === "BACKUP_RETAINED_ARCHIVE_REVIEW_PENDING" &&
        Array.isArray(value.files) && value.files.length === expected.length &&
        new Set(value.files.map(item => item?.name)).size === expected.length &&
        value.files.every(item => item && expected.includes(item.name) &&
          Number.isSafeInteger(item.bytes) && item.bytes > 0 && /^[a-f0-9]{64}$/.test(item.sha256)) &&
        /^[a-f0-9]{64}$/.test(value.clusterFingerprint) && /^[a-f0-9]{64}$/.test(value.databaseFingerprint);
      if (!recognized) return { status: "UNRECOGNIZED_RECEIPT_RAW_CONTENT_WITHHELD" };
      return { status: "UNSIGNED_BACKUP_RECEIPT_METADATA_OBSERVED",
        identityClaimsPresent: true, identityClaimsVerified: false,
        files: expected.map(name => {
          const observed = candidate.files.find(item => item.name === name);
          return { name, sizeMatchesReceipt: observed.status === "PRESENT" && observed.regularFile &&
            !observed.symlink && observed.bytes === value.files.find(item => item.name === name).bytes,
          checksumVerified: false };
        }) };
    } catch (error) { return { status: "RECEIPT_NOT_VERIFIED", reason: reason(error) }; }
    finally { bytes?.fill(0); if (fd !== undefined) fs.closeSync(fd); }
  };
  try {
    if ((deps.platform || process.platform) !== "darwin" || !Number.isInteger(uid) || uid <= 0 ||
        !path.isAbsolute(home) || home === "/" || /[\x00-\x1f\x7f]/.test(home))
      stop("NATIVE_MAC_NORMAL_USER_REQUIRED");
    directory(home, false);
    for (const parent of [home, path.join(home, "Builds")]) {
      const location = { location: "$HOME" + parent.slice(home.length) + "/GuardianPosseHub-recovery",
        status: "NOT_INSPECTED", candidates: [] };
      report.locations.push(location);
      let handle;
      try {
        directory(parent, false);
        const base = path.join(parent, "GuardianPosseHub-recovery");
        const baseBefore = directory(base, true);
        handle = fs.opendirSync(base);
        let entries = 0;
        for (;;) {
          checkTime();
          if (entries >= 64 || location.candidates.length >= 8) { location.scanIncomplete = true; break; }
          const entry = handle.readSync();
          if (!entry) break;
          entries++;
          if (!/^(?:backup_[a-f0-9]{24,64}|\d{8}_\d{6})$/.test(entry.name)) continue;
          const candidate = { location: location.location + "/" + entry.name, files: [] };
          location.candidates.push(candidate);
          try {
            const target = path.join(base, entry.name), before = directory(target, true);
            for (const name of ["backup-receipt.json", "database.dump", "archive-list.txt", "schema-review.sql"])
              candidate.files.push({ name, ...attributes(path.join(target, name)) });
            candidate.receipt = receiptMetadata(target, candidate);
            const after = directory(target, true);
            candidate.status = stable(before, after) ? "METADATA_OBSERVED_NOT_RECOVERY_PROOF" : "DIRECTORY_CHANGED";
          } catch (error) { candidate.status = "NOT_VERIFIED"; candidate.reason = reason(error); }
        }
        location.entriesExamined = entries;
        location.status = stable(baseBefore, directory(base, true)) ?
          "SCOPED_DIRECTORY_OBSERVED" : "DIRECTORY_CHANGED";
      } catch (error) { location.status = "NOT_VERIFIED"; location.reason = reason(error); }
      finally { if (handle) handle.closeSync(); }
    }
    report.observation = "SCOPED_METADATA_INSPECTION_COMPLETED_WITH_EXPLICIT_GAPS";
  } catch (error) { report.observation = "STOPPED"; report.reason = reason(error); }
  return report;
}

module.exports = { inspectRecoveryEvidenceMetadata };
if (require.main === module) {
  console.log(JSON.stringify(inspectRecoveryEvidenceMetadata(), null, 2));
  process.exitCode = 20;
}
