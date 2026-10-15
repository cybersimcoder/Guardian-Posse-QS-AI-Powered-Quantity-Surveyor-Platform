"use strict";
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const custody = require("./mac-api-account-custody-readonly.cjs");
const shared = require("./mac-same-cluster-account-discovery-readonly.cjs");
const core = require("./mac-hub-local-db-preflight.cjs");
const recovery = require("./mac-hub-recovery-preflight.cjs");
function stop(code) { throw Object.assign(new Error(code), { code }); }
function assertBinding(context, approval) {
  if (custody.fingerprint("pg-system-identifier", context.cluster) !== approval.expectedClusterFingerprint)
    stop("APPROVED_CLUSTER_FINGERPRINT_MISMATCH");
  if (shared.databaseFingerprint(context.cluster, context.databaseOid, context.database) !==
      approval.expectedBoundDatabaseFingerprint)
    stop("APPROVED_API_DATABASE_FINGERPRINT_MISMATCH");
}
function catalogSql(name) {
  // Reuse the maintained recovery predicates without nesting its transaction.
  // Fail explicitly if its statement format changes.
  const match = /^BEGIN READ ONLY;\nSELECT ([\s\S]+);\nROLLBACK;$/.exec(recovery.metadataSQL(name));
  if (!match) stop("RECOVERY_QUERY_FORMAT_CHANGED");
  return `SELECT pg_catalog.json_build_object(
    'databaseOid', (SELECT oid::text FROM pg_catalog.pg_database
      WHERE datname = pg_catalog.current_database()),
    'recovery', (${match[1]}));`;
}
function verifyCatalog(value, context) {
  if (value.guard) stop("DISCOVERY_CLUSTER_SESSION_MISMATCH");
  const v = value.recovery;
  if (value.databaseOid !== context.databaseOid || !v ||
      v.database !== context.database || v.systemIdentifier !== context.cluster ||
      v.readOnly !== "on") stop("RECOVERY_DATABASE_BINDING_CHANGED");
  if (v.version !== "160014") stop("SERVER_VERSION_CHANGED");
  return v;
}
function verifySocket(io, client, uid) {
  const st = io.lstatSync(client.socket), before = client.socketIdentity;
  if (!st.isSocket() || st.uid !== uid || st.dev !== before.dev || st.ino !== before.ino)
    stop("POSTGRES_SOCKET_CHANGED");
}
async function inspect(context, approval, deps = {}) {
  assertBinding(context, approval);
  const io = deps.fs || fs, uid = deps.uid ?? process.getuid();
  const home = io.realpathSync(deps.home || os.userInfo().homedir());
  recovery.requireDirectory(io, home, uid);
  recovery.requireDirectory(io, path.join(home, "GuardianPosseHub"), uid);
  verifySocket(io, context.localClient, uid);
  const base = { HOME: "/nonexistent", PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LANG: "C", LC_ALL: "C" };
  for (const name of ["psql", "pg_dump", "pg_restore"]) {
    const file = path.join(recovery.CLIENT_DIR, name), real = io.realpathSync(file);
    if (real !== file) stop("PINNED_CLIENT_METADATA_REQUIRES_REVIEW");
    const st = io.lstatSync(real);
    if (!st.isFile() || st.isSymbolicLink() ||
        ![0, uid].includes(st.uid) || (st.mode & 0o022) || !(st.mode & 0o111))
      stop("PINNED_CLIENT_METADATA_REQUIRES_REVIEW");
    const text = core.execRead(real, ["--version"], base, undefined, deps.execute);
    if (!new RegExp(`^${name} \\(PostgreSQL\\) 16\\.14(?:\\s|$)`).test(text))
      stop("PINNED_CLIENT_VERSION_CHANGED");
    if (name === "psql" && context.localClient.path !== real)
      stop("BOUND_SQL_CLIENT_DIFFERS_FROM_PINNED_CLIENT");
  }
  const stamp = (deps.now || new Date()).toISOString().replace(/[-:]/g, "").replace("T", "_").slice(0, 15);
  const restoreName = `gp_hub_recovery_${stamp}`;
  const v = verifyCatalog(context.read(context.database,
    shared.guardedSql(context.cluster, catalogSql(restoreName))), context);
  const checks = recovery.restoreChecks(v);
  if (!checks.databaseSizeRecognized || !checks.controlIdentifierRecognized)
    stop("RECOVERY_SIZE_OR_CONTROL_IDENTIFIER_UNRECOGNIZED");
  if (typeof v.dataDirectory !== "string" || !path.isAbsolute(v.dataDirectory) ||
      v.dataDirectory.length > 4096 || /[\0\r\n]/.test(v.dataDirectory))
    stop("DATA_DIRECTORY_UNRECOGNIZED");
  const dataDirectory = io.realpathSync(v.dataDirectory);
  recovery.requireDirectory(io, dataDirectory, uid, true);
  const backupBase = path.join(home, "GuardianPosseHub-recovery");
  const exists = io.existsSync(backupBase);
  if (exists) recovery.requireDirectory(io, backupBase, uid, true);
  const parent = exists ? backupBase : home;
  if (io.existsSync(path.join(backupBase, stamp))) stop("RECOVERY_DIRECTORY_COLLISION");
  if (core.execRead("/usr/bin/fdesetup", ["status"], base, undefined, deps.execute) !== "FileVault is On.")
    stop("STARTUP_FILEVAULT_NOT_CONFIRMED");
  const startup = recovery.volumeInfo("/System/Volumes/Data", base, deps.execute);
  const backupVolume = recovery.volumeInfo(parent, base, deps.execute);
  const databaseVolume = recovery.volumeInfo(dataDirectory, base, deps.execute);
  const required = v.databaseBytes * 3 + 2 * 1024 ** 3;
  if (!Number.isSafeInteger(required)) stop("SPACE_ESTIMATE_UNRECOGNIZED");
  const storageChecks = {
    backupVolumeProtected: recovery.encryptedVolume(backupVolume, startup),
    databaseVolumeProtected: recovery.encryptedVolume(databaseVolume, startup),
    backupParentACLAcceptable: recovery.noGrantingACL(parent, base, deps.execute, !exists),
    databaseDirectoryACLAcceptable: recovery.noGrantingACL(dataDirectory, base, deps.execute),
    backupSpaceAvailable: recovery.availableBytes(io, parent) >= required,
    databaseSpaceAvailable: recovery.availableBytes(io, dataDirectory) >= required
  };
  verifySocket(io, context.localClient, uid);
  const allChecks = { ...checks, ...storageChecks };
  return {
    status: Object.values(allChecks).every(Boolean)
      ? "BOUND_RECOVERY_PREFLIGHT_METADATA_OBSERVED" : "BOUND_RECOVERY_PREFLIGHT_REQUIRES_REVIEW",
    checks: allChecks, failedChecks: Object.keys(allChecks).filter(k => !allChecks[k]),
    serverVersion: "16.14", clientVersion: "16.14",
    estimatedRequiredGiB: Math.ceil(required / 1024 ** 3),
    plannedRestoreDatabase: restoreName,
    plannedBackupLocation: "$HOME/GuardianPosseHub-recovery/" + stamp,
    sourceBinding: "PINNED_CLUSTER_AND_DATABASE_OID_IN_READ_ONLY_CATALOG_SESSION",
    archiveReview: "NOT_RUN_REQUIRED_BEFORE_RESTORE",
    syncOrExternalBackupExclusion: "NOT_ESTABLISHED_REQUIRES_OPERATOR_CONFIRMATION",
    backupCreated: false, restoreExecuted: false, schemaChanged: false, filesWritten: false
  };
}
async function collect({ approvalBinding, ...deps } = {}) {
  const approval = shared.validateApprovalBinding(approvalBinding);
  const base = await custody.collect({ ...deps,
    afterBoundObservation: context => inspect(context, approval, deps) });
  const { additionalDatabases: preflight, ...observation } = base;
  return { ...observation, ...preflight, schema: "gp.mac-hub.bound-recovery-preflight.v1",
    apiConnectionBinding: "OBSERVED_AND_RECHECKED_AT_PREFLIGHT_METADATA_ONLY",
    configuredCredentialsUsed: false, productionReady: false };
}
function failure(error) {
  const reasons = new Set(["RECOVERY_QUERY_FORMAT_CHANGED", "RECOVERY_DATABASE_BINDING_CHANGED",
    "SERVER_VERSION_CHANGED", "POSTGRES_SOCKET_CHANGED", "PINNED_CLIENT_METADATA_REQUIRES_REVIEW",
    "PINNED_CLIENT_VERSION_CHANGED", "BOUND_SQL_CLIENT_DIFFERS_FROM_PINNED_CLIENT",
    "RECOVERY_SIZE_OR_CONTROL_IDENTIFIER_UNRECOGNIZED", "DATA_DIRECTORY_UNRECOGNIZED",
    "RECOVERY_DIRECTORY_COLLISION", "STARTUP_FILEVAULT_NOT_CONFIRMED",
    "SPACE_ESTIMATE_UNRECOGNIZED", "DIRECTORY_ACCESS_METADATA_REQUIRES_REVIEW",
    "FREE_SPACE_UNRECOGNIZED", "VOLUME_MAPPING_UNRECOGNIZED", "VOLUME_METADATA_UNRECOGNIZED",
    "VOLUME_IDENTITY_UNRECOGNIZED", "ACL_METADATA_UNRECOGNIZED",
    "NATIVE_CLIENT_QUERY_FAILED_NO_RAW_OUTPUT"]);
  return { ...custody.failure(error), schema: "gp.mac-hub.bound-recovery-preflight.v1",
    reason: reasons.has(error?.code) ? error.code : custody.failure(error).reason,
    configuredCredentialsUsed: false, backupCreated: false, restoreExecuted: false,
    schemaChanged: false, filesWritten: false, productionReady: false };
}
module.exports = { assertBinding, catalogSql, verifyCatalog, verifySocket, inspect, collect, failure };
