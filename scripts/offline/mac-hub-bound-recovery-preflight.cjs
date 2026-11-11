"use strict";
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const custody = require("./mac-api-account-custody-readonly.cjs");
const shared = require("./mac-same-cluster-account-discovery-readonly.cjs");
const core = require("./mac-hub-local-db-preflight.cjs");
const recovery = require("./mac-hub-recovery-preflight.cjs");
const catalog = require("./mac-hub-recovery-catalog.cjs");
const routineMetadata = require("./mac-hub-routine-review-metadata.cjs");
function stop(code) { throw Object.assign(new Error(code), { code }); }
const STAGES = new Set(["API_BINDING", "APPROVAL_BINDING", "HUB_DIRECTORY_METADATA",
  "SOCKET_METADATA", "CLIENT_PATH_METADATA", "CLIENT_VERSION",
  "RECOVERY_CATALOG", "DATABASE_DIRECTORY_METADATA", "BACKUP_DIRECTORY_METADATA",
  "FILEVAULT_STATUS", "STARTUP_VOLUME_METADATA", "BACKUP_VOLUME_METADATA",
  "DATABASE_VOLUME_METADATA", "BACKUP_ACL_METADATA", "DATABASE_ACL_METADATA",
  "BACKUP_FREE_SPACE", "DATABASE_FREE_SPACE", "FINAL_SOCKET_METADATA",
  "EXTENSION_CATALOG", "ROUTINE_METADATA"]);
function stageFailure(error, stage) {
  // Do not trust exception messages, paths or arbitrary attached properties.
  const wrapped = Object.assign(new Error("Bound preflight stopped"), {
    code: typeof error?.code === "string" ? error.code : undefined,
    failureStage: STAGES.has(stage) ? stage : "UNKNOWN",
    nativeErrorCode: ["ENOENT", "EACCES", "EPERM", "ENOTDIR", "ELOOP", "EIO"].includes(error?.code)
      ? error.code : undefined,
    errorKind: ["TypeError", "RangeError", "SyntaxError"].includes(error?.name) ? error.name : undefined
  });
  return wrapped;
}
function clientDirectory(client) {
  if (typeof client !== "string" ||
      client.split("/").some(part => part === "." || part === "..") ||
      !/^\/(?:opt\/homebrew|usr\/local)\/Cellar\/(?:postgresql(?:@\d+)?|libpq)\/[A-Za-z0-9_.-]+\/bin\/psql$/.test(client))
    stop("BOUND_CLIENT_LOCATION_REQUIRES_REVIEW");
  return path.dirname(client);
}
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
function pinnedMetadataSql(sql) {
  const match = /^BEGIN READ ONLY;\n([\s\S]+);\nROLLBACK;$/.exec(sql);
  if (!match) stop("RECOVERY_QUERY_FORMAT_CHANGED");
  return `WITH bound_observation(value) AS (${match[1]})
SELECT pg_catalog.json_build_object(
  'databaseOid', (SELECT oid::text FROM pg_catalog.pg_database
    WHERE datname = pg_catalog.current_database()),
  'systemIdentifier', (SELECT system_identifier::text FROM pg_catalog.pg_control_system()),
  'metadata', (SELECT value FROM bound_observation));`;
}
function verifyMetadata(value, context) {
  if (value.guard) stop("DISCOVERY_CLUSTER_SESSION_MISMATCH");
  const v = value.metadata;
  if (value.databaseOid !== context.databaseOid || value.systemIdentifier !== context.cluster ||
      !v || v.database !== context.database || v.readOnly !== "on")
    stop("RECOVERY_DATABASE_BINDING_CHANGED");
  if (v.version !== "160014") stop("SERVER_VERSION_CHANGED");
  return v;
}
async function inspectCatalog(context, approval, referenceLabels) {
  let stage = "APPROVAL_BINDING";
  try {
    assertBinding(context, approval);
    if (!Array.isArray(referenceLabels) || !referenceLabels.length || referenceLabels.length > 1000 ||
        !referenceLabels.every(label => typeof label === "string" && /^[a-z_]{1,63}$/.test(label)) ||
        new Set(referenceLabels).size !== referenceLabels.length)
      stop("REFERENCE_LABELS_REQUIRED");
    const read = sql => verifyMetadata(context.read(context.database,
      shared.guardedSql(context.cluster, pinnedMetadataSql(sql))), context);
    stage = "EXTENSION_CATALOG";
    const extensionInventory = catalog.summarize(read(catalog.SQL));
    stage = "ROUTINE_METADATA";
    const routines = routineMetadata.summarize(read(routineMetadata.SQL),
      referenceLabels.map(label => ({ label })));
    if (extensionInventory.customRoutineCount !== routines.customRoutineCount)
      stop("CATALOG_CHANGED_DURING_OBSERVATION");
    return { status: "BOUND_RESTORE_CATALOG_METADATA_OBSERVED",
      ...extensionInventory, routineMetadata: routines,
      observations: "SEPARATE_PINNED_READ_ONLY_SESSIONS_NOT_AN_ATOMIC_SNAPSHOT",
      routineNamesBodiesDefaultsOwnersAndConfigValues: "NOT_RETURNED",
      routineDefinitionsRead: false, applicationTableContentsRead: false,
      restoreApproval: "NOT_GRANTED_BY_INVENTORY",
      sourceBinding: "PINNED_CLUSTER_AND_DATABASE_OID_IN_EACH_CATALOG_SESSION",
      configuredCredentialsUsed: false, filesWritten: false, backupCreated: false,
      restoreExecuted: false, schemaChanged: false, productionReady: false };
  } catch (error) { throw stageFailure(error, stage); }
}
async function inspect(context, approval, deps = {}) {
  let stage = "APPROVAL_BINDING";
  try {
  assertBinding(context, approval);
  const io = deps.fs || fs, uid = deps.uid ?? process.getuid();
  stage = "HUB_DIRECTORY_METADATA";
  const home = io.realpathSync(deps.home || os.userInfo().homedir);
  recovery.requireDirectory(io, home, uid);
  recovery.requireDirectory(io, path.join(home, "GuardianPosseHub"), uid);
  stage = "SOCKET_METADATA";
  verifySocket(io, context.localClient, uid);
  const base = { HOME: "/nonexistent", PATH: "/usr/bin:/bin:/usr/sbin:/sbin", LANG: "C", LC_ALL: "C" };
  stage = "CLIENT_PATH_METADATA";
  const clients = clientDirectory(context.localClient.path);
  for (const name of ["psql", "pg_dump", "pg_restore"]) {
    stage = "CLIENT_PATH_METADATA";
    const file = path.join(clients, name), real = io.realpathSync(file);
    if (real !== file) stop("PINNED_CLIENT_METADATA_REQUIRES_REVIEW");
    const st = io.lstatSync(real);
    if (!st.isFile() || st.isSymbolicLink() ||
        ![0, uid].includes(st.uid) || (st.mode & 0o022) || !(st.mode & 0o111))
      stop("PINNED_CLIENT_METADATA_REQUIRES_REVIEW");
    stage = "CLIENT_VERSION";
    const text = core.execRead(real, ["--version"], base, undefined, deps.execute);
    if (!new RegExp(`^${name} \\(PostgreSQL\\) 16\\.14(?:\\s|$)`).test(text))
      stop("PINNED_CLIENT_VERSION_CHANGED");
    if (name === "psql" && context.localClient.path !== real)
      stop("BOUND_SQL_CLIENT_DIFFERS_FROM_PINNED_CLIENT");
  }
  const stamp = (deps.now || new Date()).toISOString().replace(/[-:]/g, "").replace("T", "_").slice(0, 15);
  const restoreName = `gp_hub_recovery_${stamp}`;
  stage = "RECOVERY_CATALOG";
  const v = verifyCatalog(context.read(context.database,
    shared.guardedSql(context.cluster, catalogSql(restoreName))), context);
  const checks = recovery.restoreChecks(v);
  if (!checks.databaseSizeRecognized || !checks.controlIdentifierRecognized)
    stop("RECOVERY_SIZE_OR_CONTROL_IDENTIFIER_UNRECOGNIZED");
  if (typeof v.dataDirectory !== "string" || !path.isAbsolute(v.dataDirectory) ||
      v.dataDirectory.length > 4096 || /[\0\r\n]/.test(v.dataDirectory))
    stop("DATA_DIRECTORY_UNRECOGNIZED");
  stage = "DATABASE_DIRECTORY_METADATA";
  const dataDirectory = io.realpathSync(v.dataDirectory);
  recovery.requireDirectory(io, dataDirectory, uid, true);
  const backupBase = path.join(home, "GuardianPosseHub-recovery");
  stage = "BACKUP_DIRECTORY_METADATA";
  const exists = io.existsSync(backupBase);
  if (exists) recovery.requireDirectory(io, backupBase, uid, true);
  const parent = exists ? backupBase : home;
  if (io.existsSync(path.join(backupBase, stamp))) stop("RECOVERY_DIRECTORY_COLLISION");
  stage = "FILEVAULT_STATUS";
  if (core.execRead("/usr/bin/fdesetup", ["status"], base, undefined, deps.execute) !== "FileVault is On.")
    stop("STARTUP_FILEVAULT_NOT_CONFIRMED");
  stage = "STARTUP_VOLUME_METADATA";
  const startup = recovery.volumeInfo("/System/Volumes/Data", base, deps.execute);
  stage = "BACKUP_VOLUME_METADATA";
  const backupVolume = recovery.volumeInfo(parent, base, deps.execute);
  stage = "DATABASE_VOLUME_METADATA";
  const databaseVolume = recovery.volumeInfo(dataDirectory, base, deps.execute);
  const required = v.databaseBytes * 3 + 2 * 1024 ** 3;
  if (!Number.isSafeInteger(required)) stop("SPACE_ESTIMATE_UNRECOGNIZED");
  const storageChecks = {
    backupVolumeProtected: recovery.encryptedVolume(backupVolume, startup),
    databaseVolumeProtected: recovery.encryptedVolume(databaseVolume, startup)
  };
  stage = "BACKUP_ACL_METADATA";
  storageChecks.backupParentACLAcceptable = recovery.noGrantingACL(parent, base, deps.execute, !exists);
  stage = "DATABASE_ACL_METADATA";
  storageChecks.databaseDirectoryACLAcceptable = recovery.noGrantingACL(dataDirectory, base, deps.execute);
  stage = "BACKUP_FREE_SPACE";
  storageChecks.backupSpaceAvailable = recovery.availableBytes(io, parent) >= required;
  stage = "DATABASE_FREE_SPACE";
  storageChecks.databaseSpaceAvailable = recovery.availableBytes(io, dataDirectory) >= required;
  stage = "FINAL_SOCKET_METADATA";
  verifySocket(io, context.localClient, uid);
  const allChecks = { ...checks, ...storageChecks };
  return {
    status: Object.values(allChecks).every(Boolean)
      ? "BOUND_RECOVERY_PREFLIGHT_METADATA_OBSERVED" : "BOUND_RECOVERY_PREFLIGHT_REQUIRES_REVIEW",
    checks: allChecks, failedChecks: Object.keys(allChecks).filter(k => !allChecks[k]),
    serverVersion: "16.14", clientVersion: "16.14",
    clientSelection: "VERIFIED_BOUND_PSQL_AND_SAME_CELLAR_SIBLINGS",
    estimatedRequiredGiB: Math.ceil(required / 1024 ** 3),
    plannedRestoreDatabase: restoreName,
    plannedBackupLocation: "$HOME/GuardianPosseHub-recovery/" + stamp,
    sourceBinding: "PINNED_CLUSTER_AND_DATABASE_OID_IN_READ_ONLY_CATALOG_SESSION",
    archiveReview: "NOT_RUN_REQUIRED_BEFORE_RESTORE",
    syncOrExternalBackupExclusion: "NOT_ESTABLISHED_REQUIRES_OPERATOR_CONFIRMATION",
    backupCreated: false, restoreExecuted: false, schemaChanged: false, filesWritten: false
  };
  } catch (error) { throw stageFailure(error, stage); }
}
async function collect({ approvalBinding, mode = "preflight", referenceLabels, ...deps } = {}) {
  let stage = "APPROVAL_BINDING";
  try {
  const approval = shared.validateApprovalBinding(approvalBinding);
  if (!["preflight", "catalog"].includes(mode)) stop("UNSUPPORTED_BOUND_RECOVERY_MODE");
  stage = "API_BINDING";
  const base = await custody.collect({ ...deps,
    afterBoundObservation: context => mode === "catalog"
      ? inspectCatalog(context, approval, referenceLabels) : inspect(context, approval, deps) });
  const { additionalDatabases: preflight, ...observation } = base;
  return { ...observation, ...preflight, schema: "gp.mac-hub.bound-recovery-preflight.v1",
    apiConnectionBinding: "OBSERVED_AND_RECHECKED_AT_PREFLIGHT_METADATA_ONLY",
    configuredCredentialsUsed: false, productionReady: false };
  } catch (error) {
    if (STAGES.has(error?.failureStage)) throw error;
    throw stageFailure(error, stage);
  }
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
    "NATIVE_CLIENT_QUERY_FAILED_NO_RAW_OUTPUT", "BOUND_CLIENT_LOCATION_REQUIRES_REVIEW",
    "REFERENCE_LABELS_REQUIRED", "UNSUPPORTED_BOUND_RECOVERY_MODE",
    "CATALOG_CHANGED_DURING_OBSERVATION", "CATALOG_METADATA_UNRECOGNIZED",
    "ROUTINE_REVIEW_METADATA_UNRECOGNIZED"]);
  return { ...custody.failure(error), schema: "gp.mac-hub.bound-recovery-preflight.v1",
    reason: reasons.has(error?.code) ? error.code : custody.failure(error).reason,
    failureStage: STAGES.has(error?.failureStage) ? error.failureStage : "UNKNOWN",
    ...( ["ENOENT", "EACCES", "EPERM", "ENOTDIR", "ELOOP", "EIO"].includes(error?.nativeErrorCode)
      ? { nativeErrorCode: error.nativeErrorCode } : {}),
    ...( ["TypeError", "RangeError", "SyntaxError"].includes(error?.errorKind)
      ? { errorKind: error.errorKind } : {}),
    configuredCredentialsUsed: false, backupCreated: false, restoreExecuted: false,
    schemaChanged: false, filesWritten: false, productionReady: false };
}
module.exports = { assertBinding, catalogSql, verifyCatalog, verifySocket, inspect, collect, failure,
  stageFailure, clientDirectory, pinnedMetadataSql, verifyMetadata, inspectCatalog };
